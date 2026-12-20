"""
Evidence assessment endpoint.
POST /api/v1/ai/assess-claim
"""
from __future__ import annotations

import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..config import settings
from ..security import verify_token
from ..gemini_client import generate_json
from ..prompts import build_assessment_prompt, build_search_query_prompt
from ..prompts import ASSESSMENT_SCHEMA, SEARCH_QUERY_SCHEMA

logger = logging.getLogger(__name__)
router = APIRouter()


# ── Request / Response models ─────────────────────────────────────────────────

class EvidenceIn(BaseModel):
    url: str
    publisher_domain: str
    source_type: str = "OTHER"
    published_at: Optional[str] = None
    excerpt: str = Field(max_length=10_000)


class AssessClaimRequest(BaseModel):
    claim_id: str
    claim_text: str = Field(min_length=5, max_length=2000)
    evidence: list[EvidenceIn] = Field(default_factory=list)
    report_language: str = Field(default="en", pattern=r"^(en|hi)$")
    methodology_version: str = Field(default="1.0")


class StrengthComponents(BaseModel):
    source_quality: float = 0.0
    corroboration: float = 0.0
    recency: float = 0.0
    directness: float = 0.0

    def weighted_average(self) -> float:
        """From methodology.md: S = 0.35*Q + 0.25*C + 0.20*R + 0.20*D"""
        return (
            0.35 * self.source_quality
            + 0.25 * self.corroboration
            + 0.20 * self.recency
            + 0.20 * self.directness
        )

    def strength_label(self) -> str:
        avg = self.weighted_average()
        if avg >= 0.70:
            return "HIGH"
        elif avg >= 0.40:
            return "MODERATE"
        return "LOW"


class EvidenceAssessmentOut(BaseModel):
    url: str
    relationship: str = "CONTEXT"
    directness: str = "INDIRECT"
    relevance_note: str = ""


class AssessClaimResponse(BaseModel):
    claim_id: str
    label: str
    evidence_strength: str
    strength_components: StrengthComponents
    computed_strength_label: str  # Re-computed from components (override AI if differs)
    summary: str
    reasoning: list[str]
    limitations: list[str]
    evidence_assessments: list[EvidenceAssessmentOut] = Field(default_factory=list)
    model_reported_confidence: Optional[float] = None
    mock_mode: bool = False


class AskRequest(BaseModel):
    question: str = Field(min_length=3, max_length=1000)
    context: str = Field(default="", max_length=15_000)
    language: str = Field(default="en", pattern=r"^(en|hi)$")


class AskResponse(BaseModel):
    answer: str
    citations: list[str] = Field(default_factory=list)
    mock_mode: bool = False


class SearchQueriesRequest(BaseModel):
    claim_text: str = Field(min_length=5, max_length=2000)
    entities: list[str] = Field(default_factory=list)
    dates_mentioned: list[str] = Field(default_factory=list)
    num_queries: int = Field(default=3, ge=1, le=5)


class SearchQueriesResponse(BaseModel):
    queries: list[str]
    mock_mode: bool = False


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post(
    "/assess-claim",
    response_model=AssessClaimResponse,
    summary="Assess a claim against provided evidence excerpts",
)
async def assess_claim(
    body: AssessClaimRequest,
    _: None = Depends(verify_token),
) -> AssessClaimResponse:
    logger.info(
        "assess-claim: claim_id=%s evidence_count=%d lang=%s",
        body.claim_id,
        len(body.evidence),
        body.report_language,
    )

    evidence_dicts = [ev.model_dump() for ev in body.evidence[: settings.max_sources_per_claim]]

    prompt = build_assessment_prompt(
        claim_text=body.claim_text,
        evidence_excerpts=evidence_dicts,
        report_language=body.report_language,
        methodology_version=body.methodology_version,
    )

    try:
        result = await generate_json(prompt, ASSESSMENT_SCHEMA)
    except (ValueError, RuntimeError) as e:
        raise HTTPException(status_code=502, detail=str(e)) from e

    # Parse and validate strength components
    raw_components = result.get("strength_components", {})
    components = StrengthComponents(
        source_quality=float(raw_components.get("source_quality", 0.0)),
        corroboration=float(raw_components.get("corroboration", 0.0)),
        recency=float(raw_components.get("recency", 0.0)),
        directness=float(raw_components.get("directness", 0.0)),
    )

    raw_ev_assessments = result.get("evidence_assessments", [])
    ev_assessments = [
        EvidenceAssessmentOut(
            url=str(item.get("url", "")),
            relationship=str(item.get("relationship", "CONTEXT")),
            directness=str(item.get("directness", "INDIRECT")),
            relevance_note=str(item.get("relevance_note", "")),
        )
        for item in raw_ev_assessments
        if isinstance(item, dict) and item.get("url")
    ]

    return AssessClaimResponse(
        claim_id=body.claim_id,
        label=result.get("label", "INSUFFICIENT_EVIDENCE"),
        evidence_strength=result.get("evidence_strength", "LOW"),
        strength_components=components,
        computed_strength_label=components.strength_label(),
        summary=result.get("summary", ""),
        reasoning=result.get("reasoning", []),
        limitations=result.get("limitations", []),
        evidence_assessments=ev_assessments,
        model_reported_confidence=result.get("model_reported_confidence"),
        mock_mode=not settings.gemini_available,
    )


@router.post(
    "/search-queries",
    response_model=SearchQueriesResponse,
    summary="Generate search queries for a claim",
)
async def generate_search_queries(
    body: SearchQueriesRequest,
    _: None = Depends(verify_token),
) -> SearchQueriesResponse:
    prompt = build_search_query_prompt(
        claim_text=body.claim_text,
        entities=body.entities,
        dates=body.dates_mentioned,
        num_queries=body.num_queries,
    )

    try:
        result = await generate_json(prompt, SEARCH_QUERY_SCHEMA)
    except (ValueError, RuntimeError) as e:
        raise HTTPException(status_code=502, detail=str(e)) from e

    queries = result.get("queries", [])
    if not queries:
        # Fallback: use the claim itself as a query
        queries = [body.claim_text[:100]]

    return SearchQueriesResponse(
        queries=queries[: body.num_queries],
        mock_mode=not settings.gemini_available,
    )


@router.post(
    "/ask",
    response_model=AskResponse,
    summary="Answer a follow-up question grounded in investigation evidence",
)
async def ask_assistant(
    body: AskRequest,
    _: None = Depends(verify_token),
) -> AskResponse:
    prompt = (
        f"Answer the user's question ONLY using the provided evidence context. "
        f"Reply in language '{body.language}'. Be concise and note limitations if evidence is insufficient.\n\n"
        f"CONTEXT:\n{body.context[:12000]}\n\n"
        f"QUESTION:\n{body.question}"
    )
    schema = '{"answer": "concise grounded answer", "citations": ["url1"]}'
    try:
        result = await generate_json(prompt, schema)
    except (ValueError, RuntimeError) as e:
        raise HTTPException(status_code=502, detail=str(e)) from e

    answer = str(result.get("answer") or result.get("note") or "No answer available.")
    citations = [str(c) for c in result.get("citations", []) if isinstance(c, str)]
    return AskResponse(
        answer=answer,
        citations=citations,
        mock_mode=not settings.gemini_available,
    )
