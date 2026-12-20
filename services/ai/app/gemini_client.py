"""
Gemini client wrapper using the new google.genai SDK (google-genai 2.x).
Returns mock responses when GEMINI_API_KEY is not set (dev/test mode).
"""
from __future__ import annotations

import asyncio
import json
import logging
import re
from typing import Any

from .config import settings

logger = logging.getLogger(__name__)

# Lazy client + serialization lock to stay within tight free-tier TPM limits
_client: Any = None
_groq_lock = asyncio.Semaphore(1)


def _parse_retry_after_seconds(res_text: str, headers: Any, fallback: float) -> float:
    retry_after = headers.get("retry-after") if headers else None
    if retry_after:
        try:
            return min(35.0, max(1.0, float(retry_after) + 1.0))
        except ValueError:
            pass
    m = re.search(r"try again in\s+([0-9]+(?:\.[0-9]+)?)\s*(ms|s)", res_text, re.IGNORECASE)
    if m:
        val = float(m.group(1))
        if m.group(2).lower() == "ms":
            val /= 1000.0
        return min(35.0, max(1.0, val + 1.0))
    return fallback


def _get_client() -> Any:
    global _client
    if _client is None:
        from google import genai  # type: ignore
        _client = genai.Client(api_key=settings.gemini_api_key)
    return _client


def _extract_json_object(text: str) -> dict:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.split("\n")
        cleaned = "\n".join(lines[1:-1]) if len(lines) > 2 else cleaned
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end > start:
            return json.loads(cleaned[start : end + 1])
        raise


async def _generate_groq_json(full_prompt: str) -> dict:
    import httpx

    headers = {
        "Authorization": f"Bearer {settings.groq_api_key}",
        "Content-Type": "application/json",
    }

    # Rotate across available Groq models so each model's 8,000 TPM bucket can be used
    candidate_models = [settings.groq_model]
    for fallback in ("qwen/qwen3.8-27b", "openai/gpt-oss-20b", "openai/gpt-oss-120b"):
        if fallback not in candidate_models:
            candidate_models.append(fallback)

    prompt_text = full_prompt
    max_tokens = min(settings.llm_max_output_tokens, 1500)

    last_err: Exception | None = None
    async with _groq_lock:
        async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
            for attempt in range(6):
                model = candidate_models[attempt % len(candidate_models)]
                payload: dict[str, Any] = {
                    "model": model,
                    "messages": [
                        {
                            "role": "system",
                            "content": "You are a precise fact-checking assistant. Respond ONLY with a single valid JSON object. No markdown fences, no commentary.",
                        },
                        {"role": "user", "content": prompt_text},
                    ],
                    "temperature": settings.llm_temperature,
                    "max_tokens": max_tokens,
                }
                if "gpt-oss" in model:
                    payload["reasoning_effort"] = "low"
                try:
                    res = await client.post(
                        "https://api.groq.com/openai/v1/chat/completions",
                        headers=headers,
                        json=payload,
                    )
                    if res.status_code == 413 and attempt < 5:
                        prompt_text = prompt_text[: max(1800, int(len(prompt_text) * 0.6))]
                        max_tokens = max(600, int(max_tokens * 0.75))
                        logger.warning(
                            "Groq 413 on %s (attempt %d/6), shrinking to %d chars / %d max_tokens",
                            model,
                            attempt + 1,
                            len(prompt_text),
                            max_tokens,
                        )
                        continue
                    if res.status_code in (429, 502, 503) and attempt < 5:
                        next_model = candidate_models[(attempt + 1) % len(candidate_models)]
                        if attempt < len(candidate_models) - 1:
                            logger.warning(
                                "Groq %d on %s (attempt %d/6), failing over to %s",
                                res.status_code,
                                model,
                                attempt + 1,
                                next_model,
                            )
                            await asyncio.sleep(0.5)
                        else:
                            delay = _parse_retry_after_seconds(
                                res.text, res.headers, fallback=min(15.0, 2.5 * (attempt + 1))
                            )
                            logger.warning(
                                "Groq %d on %s (attempt %d/6), sleeping %.1fs before %s",
                                res.status_code,
                                model,
                                attempt + 1,
                                delay,
                                next_model,
                            )
                            await asyncio.sleep(delay)
                        continue
                    if res.status_code >= 400:
                        raise RuntimeError(f"Groq {res.status_code} ({model}): {res.text[:400]}")
                    content = (res.json()["choices"][0]["message"]["content"] or "").strip()
                    if not content:
                        raise ValueError(f"Empty response from {model}")
                    return _extract_json_object(content)
                except (json.JSONDecodeError, ValueError) as e:
                    last_err = e
                    logger.warning("Groq invalid JSON from %s (attempt %d/6): %s", model, attempt + 1, e)
                    if attempt < 5:
                        continue
                    logger.error("Groq returned invalid JSON: %s", e)
                    raise ValueError(f"AI returned invalid JSON: {e}") from e
                except Exception as e:
                    last_err = e
                    if attempt < 5 and ("429" in str(e) or "503" in str(e)):
                        await asyncio.sleep(1.5)
                        continue
                    logger.error("Groq call failed: %s", e)
                    raise RuntimeError(f"AI call failed: {e}") from e

    raise RuntimeError(f"AI call failed: {last_err}")


async def generate_json(prompt: str, schema_hint: str = "") -> dict:
    """
    Call configured LLM (Groq preferred if GROQ_API_KEY is set, else Gemini) with JSON output.
    Falls back to deterministic mock when neither is configured.
    """
    if not settings.llm_available:
        logger.warning("No LLM configured — returning mock response")
        return _mock_response(prompt)

    full_prompt = prompt
    if schema_hint:
        full_prompt = (
            f"{prompt}\n\n"
            f"Respond ONLY with valid JSON matching this schema (no markdown, no explanation):\n"
            f"{schema_hint}"
        )

    if settings.groq_available:
        return await _generate_groq_json(full_prompt)

    client = _get_client()
    loop = asyncio.get_running_loop()
    last_err: Exception | None = None

    for attempt in range(4):
        try:
            response = await loop.run_in_executor(
                None,
                lambda: client.models.generate_content(
                    model=settings.gemini_model,
                    contents=full_prompt,
                    config={
                        "temperature": settings.llm_temperature,
                        "max_output_tokens": settings.llm_max_output_tokens,
                        "response_mime_type": "application/json",
                    },
                ),
            )

            text = response.text.strip()

            # Strip markdown code fences if present
            if text.startswith("```"):
                lines = text.split("\n")
                text = "\n".join(lines[1:-1]) if len(lines) > 2 else text

            return json.loads(text)

        except json.JSONDecodeError as e:
            logger.error("Gemini returned invalid JSON: %s", e)
            raise ValueError(f"AI returned invalid JSON: {e}") from e
        except Exception as e:
            last_err = e
            msg = str(e)
            transient = "503" in msg or "429" in msg or "UNAVAILABLE" in msg or "RESOURCE_EXHAUSTED" in msg
            if transient and attempt < 3:
                delay = 1.5 * (2**attempt)
                logger.warning("Gemini transient error (attempt %d/4), retrying in %.1fs: %s", attempt + 1, delay, msg)
                await asyncio.sleep(delay)
                continue
            logger.error("Gemini call failed: %s", e)
            raise RuntimeError(f"AI call failed: {e}") from e

    raise RuntimeError(f"AI call failed: {last_err}")


def _mock_response(prompt: str) -> dict:
    """Deterministic mock for tests / dev without Gemini key."""
    prompt_lower = prompt.lower()
    if "extract" in prompt_lower and "claim" in prompt_lower:
        return {
            "claims": [
                {
                    "ordinal": 1,
                    "original_text": "Mock claim extracted from article",
                    "normalized_text": "Mock claim extracted from article",
                    "category": "OTHER",
                    "language": "en",
                    "span_start": 0,
                    "span_end": 35,
                    "context_snippet": "Mock context",
                    "entities": [],
                    "dates_mentioned": [],
                }
            ],
            "article_language": "en",
            "article_summary": "Mock article summary for testing",
        }
    elif "assess" in prompt_lower:
        return {
            "label": "INSUFFICIENT_EVIDENCE",
            "evidence_strength": "LOW",
            "strength_components": {
                "source_quality": 0.5,
                "corroboration": 0.0,
                "recency": 0.5,
                "directness": 0.0,
            },
            "summary": "Mock assessment: Gemini not configured. Add GEMINI_API_KEY to enable real analysis.",
            "reasoning": ["No real evidence evaluated — mock mode active"],
            "limitations": ["GEMINI_API_KEY not set"],
            "model_reported_confidence": 0.0,
        }
    elif "search" in prompt_lower or "quer" in prompt_lower:
        return {
            "queries": [
                "mock search query for fact checking",
                "mock second query evidence",
                "mock third query verification",
            ]
        }
    else:
        return {"result": "mock", "note": "Gemini not configured"}
