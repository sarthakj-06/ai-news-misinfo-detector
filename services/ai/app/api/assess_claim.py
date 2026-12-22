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
        mock_mode=not settings.llm_available,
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
        mock_mode=not settings.llm_available,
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
        mock_mode=not settings.llm_available,
    )


class ChatMessageIn(BaseModel):
    role: str = Field(pattern=r"^(user|assistant)$")
    content: str = Field(max_length=2000)


class ChatAssistantRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    history: list[ChatMessageIn] = Field(default_factory=list)
    user_reports_summary: str = Field(default="", max_length=4000)
    language: str = Field(default="en", pattern=r"^(en|hi)$")


class ChatAssistantResponse(BaseModel):
    reply: str
    intent: str = "HELP"  # HELP | FIND_REPORT | FACT_CHECK
    claim_to_check: Optional[str] = None
    mock_mode: bool = False


@router.post(
    "/chat",
    response_model=ChatAssistantResponse,
    summary="Floating site assistant: explains Verity AI, finds user reports, or routes factual claims to the fact-check pipeline",
)
async def chat_assistant(
    body: ChatAssistantRequest,
    _: None = Depends(verify_token),
) -> ChatAssistantResponse:
    history_text = "\n".join(f"{m.role}: {m.content[:400]}" for m in body.history[-6:])
    prompt = f"""You are the Verity AI site assistant. Reply in language '{body.language}' (English if 'en', Hindi if 'hi').

SITE RULES:
- Verity AI verifies claims using an 8-stage pipeline: URL/Text/Claim -> Claim Extraction -> Web Search -> Source Quality Scoring -> Evidence Assessment -> Citation Validation -> Report.
- Verdict labels: SUPPORTED, CONTRADICTED, PARTIALLY_SUPPORTED, DISPUTED, INSUFFICIENT_EVIDENCE, NOT_VERIFIABLE.
- Evidence strength (LOW/MODERATE/HIGH) measures retrieved evidence quality/corroboration/recency/directness, NOT truth probability.
- CRITICAL: NEVER give a truth verdict from memory! If the user asks whether a specific factual claim, news story, statistic, quote, or event is true/fake/real, set intent="FACT_CHECK" and put the clean factual claim in "claim_to_check". In "reply", say you are starting the fact-check pipeline to verify it with real sources.
- If the user asks to find one of their past reports, set intent="FIND_REPORT" and mention matching titles/IDs from USER REPORTS below.
- Otherwise set intent="HELP" and answer concisely.

USER'S OWN REPORTS (never invent any):
{body.user_reports_summary or "(none)"}

RECENT CHAT:
{history_text or "(none)"}

USER MESSAGE:
{body.message}
"""
    schema = '{"reply": "concise helpful answer", "intent": "HELP|FIND_REPORT|FACT_CHECK", "claim_to_check": null}'
    try:
        result = await generate_json(prompt, schema)
    except (ValueError, RuntimeError) as e:
        raise HTTPException(status_code=502, detail=str(e)) from e

    intent = str(result.get("intent", "HELP")).upper()
    if intent not in ("HELP", "FIND_REPORT", "FACT_CHECK"):
        intent = "HELP"
    claim_to_check = result.get("claim_to_check")
    if not isinstance(claim_to_check, str) or len(claim_to_check.strip()) < 5:
        claim_to_check = None

    return ChatAssistantResponse(
        reply=str(result.get("reply") or "How can I help you with Verity AI?"),
        intent=intent,
        claim_to_check=claim_to_check,
        mock_mode=not settings.llm_available,
    )


class ExtractMediaRequest(BaseModel):
    mime_type: str
    base64_data: str = Field(min_length=10, max_length=10_000_000)
    language_hint: str = Field(default="en", pattern=r"^(en|hi)$")


class ExtractMediaResponse(BaseModel):
    text: str
    method: str
    mock_mode: bool = False


@router.post(
    "/extract-media",
    response_model=ExtractMediaResponse,
    summary="Extract text (English or Hindi) from an uploaded image or PDF",
)
async def extract_media_text(
    body: ExtractMediaRequest,
    _: None = Depends(verify_token),
) -> ExtractMediaResponse:
    import asyncio
    import base64
    import io
    import os
    import subprocess
    import tempfile

    raw = base64.b64decode(body.base64_data)

    # 1. Fast local PDF text extraction via pypdf (works offline for English & Hindi Unicode PDFs)
    if body.mime_type == "application/pdf":
        try:
            from pypdf import PdfReader  # type: ignore

            reader = PdfReader(io.BytesIO(raw))
            pages_text = [(page.extract_text() or "").strip() for page in reader.pages[:20]]
            pdf_text = "\n\n".join(t for t in pages_text if t).strip()
            if len(pdf_text) >= 20:
                return ExtractMediaResponse(text=pdf_text[:20000], method="pypdf", mock_mode=False)
        except Exception as e:
            logger.warning("pypdf extraction failed: %s", e)

    # 2. Fast local Windows OCR for English images (takes ~1s, zero external API quota)
    async def _run_windows_ocr() -> str:
        if not (body.mime_type.startswith("image/") and os.name == "nt"):
            return ""
        ext_map = {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp"}
        suffix = ext_map.get(body.mime_type, ".png")
        tmp_path = ""
        try:
            with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as f:
                f.write(raw)
                tmp_path = f.name
            ps_script = (
                "$ErrorActionPreference='Stop';"
                "Add-Type -AssemblyName System.Runtime.WindowsRuntime;"
                "$asTaskGeneric=([System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'})[0];"
                "function Await($op,$t){$m=$asTaskGeneric.MakeGenericMethod($t);$task=$m.Invoke($null,@($op));$task.Wait();return $task.Result};"
                "[Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]|Out-Null;"
                "[Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]|Out-Null;"
                "[Windows.Media.Ocr.OcrEngine,Windows.Media.Ocr,ContentType=WindowsRuntime]|Out-Null;"
                f"$file=Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync('{tmp_path}')) ([Windows.Storage.StorageFile]);"
                "$stream=Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream]);"
                "$dec=Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder]);"
                "$bmp=Await ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap]);"
                "$engine=[Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages();"
                "$res=Await ($engine.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult]);"
                "Write-Output $res.Text"
            )
            loop = asyncio.get_running_loop()
            proc = await loop.run_in_executor(
                None,
                lambda: subprocess.run(
                    ["powershell", "-NoProfile", "-Command", ps_script],
                    capture_output=True,
                    text=True,
                    timeout=12,
                ),
            )
            return (proc.stdout or "").strip() if proc.returncode == 0 else ""
        except Exception as e:
            logger.warning("Windows OCR failed: %s", e)
            return ""
        finally:
            if tmp_path and os.path.exists(tmp_path):
                try:
                    os.unlink(tmp_path)
                except OSError:
                    pass

    if body.language_hint == "en" and body.mime_type.startswith("image/"):
        win_text = await _run_windows_ocr()
        if len(win_text) >= 10:
            return ExtractMediaResponse(text=win_text[:20000], method="windows_ocr", mock_mode=False)

    # 3. Gemini multimodal OCR with per-model 12s timeout (handles Hindi Devanagari & scanned PDFs)
    if settings.gemini_available:
        try:
            from google import genai  # type: ignore
            from google.genai import types  # type: ignore

            client = genai.Client(api_key=settings.gemini_api_key)
            prompt = (
                "Extract ALL readable text verbatim from this file (preserve English and/or Hindi Devanagari text accurately). "
                "Do not summarize or add commentary. Return plain text only."
            )
            models_to_try: list[str] = []
            for m in ("gemini-2.5-flash", settings.gemini_model):
                if m and m not in models_to_try:
                    models_to_try.append(m)

            loop = asyncio.get_running_loop()
            for model_name in models_to_try:
                try:
                    response = await asyncio.wait_for(
                        loop.run_in_executor(
                            None,
                            lambda mn=model_name: client.models.generate_content(
                                model=mn,
                                contents=[
                                    types.Part.from_bytes(data=raw, mime_type=body.mime_type),
                                    prompt,
                                ],
                            ),
                        ),
                        timeout=12.0,
                    )
                    text = (response.text or "").strip()
                    if text:
                        return ExtractMediaResponse(text=text, method=f"gemini_ocr:{model_name}", mock_mode=False)
                except Exception as e:
                    logger.warning("Gemini OCR failed on %s: %s", model_name, e)
        except Exception as e:
            logger.warning("Gemini OCR init failed: %s", e)

    # 4. Windows OCR fallback if language_hint was 'hi' and Gemini was unavailable
    if body.language_hint != "en" and body.mime_type.startswith("image/"):
        win_text = await _run_windows_ocr()
        if win_text:
            return ExtractMediaResponse(text=win_text[:20000], method="windows_ocr", mock_mode=False)

    # 4. Basic PDF stream fallback
    if body.mime_type == "application/pdf":
        import re
        decoded = raw.decode("latin-1", errors="ignore")
        chunks = re.findall(r"\(([^()]{3,})\)", decoded)
        text = " ".join(c for c in chunks if re.search(r"[A-Za-z0-9\u0900-\u097F]", c)).strip()
        if len(text) >= 20:
            return ExtractMediaResponse(text=text[:20000], method="pdf_basic", mock_mode=False)

    raise HTTPException(
        status_code=503,
        detail="Could not extract text automatically (OCR quota unavailable or no readable text detected). Please paste the text manually or try again later.",
    )
