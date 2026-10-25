"""
Claim extraction endpoint.
POST /api/v1/ai/extract-claims
"""
from __future__ import annotations

import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from ..config import settings
from ..security import verify_token
from ..gemini_client import generate_json
from ..prompts import build_claim_extraction_prompt, CLAIM_EXTRACTION_SCHEMA

logger = logging.getLogger(__name__)
router = APIRouter()


# ── Request / Response models ─────────────────────────────────────────────────

class ExtractClaimsRequest(BaseModel):
    article_text: str = Field(min_length=10, max_length=100_000)
    report_language: str = Field(default="en", pattern=r"^(en|hi)$")
    context_note: Optional[str] = Field(default=None, max_length=500)
    investigation_id: Optional[str] = Field(default=None)

    @field_validator("article_text")
    @classmethod
    def truncate_article(cls, v: str) -> str:
        return v[: settings.max_article_chars]


class ClaimOut(BaseModel):
    ordinal: int
    original_text: str
    normalized_text: Optional[str] = None
    category: str = "OTHER"
    language: str = "en"
    span_start: Optional[int] = None
    span_end: Optional[int] = None
    context_snippet: Optional[str] = None
    entities: list[str] = Field(default_factory=list)
    dates_mentioned: list[str] = Field(default_factory=list)


class ExtractClaimsResponse(BaseModel):
    claims: list[ClaimOut]
    article_language: str
    article_summary: str
    mock_mode: bool = False


# ── Endpoint ──────────────────────────────────────────────────────────────────

@router.post(
    "/extract-claims",
    response_model=ExtractClaimsResponse,
    summary="Extract verifiable claims from article text",
)
async def extract_claims(
    body: ExtractClaimsRequest,
    _: None = Depends(verify_token),
) -> ExtractClaimsResponse:
    logger.info(
        "extract-claims: len=%d lang=%s inv=%s",
        len(body.article_text),
        body.report_language,
        body.investigation_id,
    )

    prompt = build_claim_extraction_prompt(
        article_text=body.article_text,
        report_language=body.report_language,
        context_note=body.context_note,
    )

    try:
        result = await generate_json(prompt, CLAIM_EXTRACTION_SCHEMA)
    except (ValueError, RuntimeError) as e:
        raise HTTPException(status_code=502, detail=str(e)) from e

    raw_claims = result.get("claims", [])
    claims = []
    for raw in raw_claims[: settings.max_claims]:
        try:
            claims.append(ClaimOut(**raw))
        except Exception:
            # Skip malformed claims rather than failing the whole request
            continue

    return ExtractClaimsResponse(
        claims=claims,
        article_language=result.get("article_language", "en"),
        article_summary=result.get("article_summary", ""),
        mock_mode=not settings.gemini_available,
    )
