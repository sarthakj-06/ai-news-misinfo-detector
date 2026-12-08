"""
Gemini client wrapper using the new google.genai SDK (google-genai 2.x).
Returns mock responses when GEMINI_API_KEY is not set (dev/test mode).
"""
from __future__ import annotations

import asyncio
import json
import logging
from typing import Any

from .config import settings

logger = logging.getLogger(__name__)

# Lazy client
_client: Any = None


def _get_client() -> Any:
    global _client
    if _client is None:
        from google import genai  # type: ignore
        _client = genai.Client(api_key=settings.gemini_api_key)
    return _client


async def generate_json(prompt: str, schema_hint: str = "") -> dict:
    """
    Call Gemini with a JSON-output prompt.
    Falls back to deterministic mock when Gemini is not configured.
    """
    if not settings.gemini_available:
        logger.warning("Gemini not configured — returning mock response")
        return _mock_response(prompt)

    full_prompt = prompt
    if schema_hint:
        full_prompt = (
            f"{prompt}\n\n"
            f"Respond ONLY with valid JSON matching this schema (no markdown, no explanation):\n"
            f"{schema_hint}"
        )

    try:
        client = _get_client()

        loop = asyncio.get_event_loop()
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
        logger.error("Gemini call failed: %s", e)
        raise RuntimeError(f"AI call failed: {e}") from e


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
