"""
Gemini client wrapper.
Returns mock responses when GEMINI_API_KEY is not set (dev/test mode).
"""
from __future__ import annotations

import json
import logging
from typing import Any

from .config import settings

logger = logging.getLogger(__name__)

# Lazy-import google-generativeai only when key is available
_client: Any = None


def _get_client() -> Any:
    global _client
    if _client is None:
        import google.generativeai as genai  # type: ignore
        genai.configure(api_key=settings.gemini_api_key)
        _client = genai.GenerativeModel(
            model_name=settings.gemini_model,
            generation_config={
                "temperature": settings.llm_temperature,
                "max_output_tokens": settings.llm_max_output_tokens,
                "response_mime_type": "application/json",
            },
        )
    return _client


async def generate_json(prompt: str, schema_hint: str = "") -> dict:
    """
    Call Gemini with a JSON-output prompt.
    Falls back to deterministic mock when Gemini is not configured.
    """
    if not settings.gemini_available:
        logger.warning("Gemini not configured — returning mock response")
        return _mock_response(prompt)

    try:
        import asyncio
        model = _get_client()
        full_prompt = prompt
        if schema_hint:
            full_prompt = f"{prompt}\n\nRespond ONLY with valid JSON matching this schema:\n{schema_hint}"

        loop = asyncio.get_event_loop()
        response = await loop.run_in_executor(
            None,
            lambda: model.generate_content(full_prompt),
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
    if "extract" in prompt.lower() and "claim" in prompt.lower():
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
    elif "assess" in prompt.lower():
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
    else:
        return {"result": "mock", "note": "Gemini not configured"}
