from fastapi import APIRouter, Depends
from pydantic import BaseModel
from datetime import datetime, timezone

from ..security import verify_token
from ..config import settings

router = APIRouter()


class HealthResponse(BaseModel):
    status: str
    service: str
    timestamp: str
    gemini_mode: str


class ReadinessResponse(BaseModel):
    status: str
    timestamp: str
    model: str | None
    model_available: bool
    gemini_configured: bool


@router.get("/health", response_model=HealthResponse)
async def liveness(_: None = Depends(verify_token)):
    return HealthResponse(
        status="ok",
        service="verity-ai-service",
        timestamp=datetime.now(timezone.utc).isoformat(),
        gemini_mode="LIVE" if settings.llm_available else "MOCK",
    )


@router.get("/ready", response_model=ReadinessResponse)
async def readiness(_: None = Depends(verify_token)):
    model_name = (
        settings.groq_model
        if settings.groq_available
        else (settings.gemini_model if settings.gemini_available else None)
    )
    return ReadinessResponse(
        status="ready",
        timestamp=datetime.now(timezone.utc).isoformat(),
        model=model_name,
        model_available=settings.llm_available,
        gemini_configured=settings.llm_available,
    )
