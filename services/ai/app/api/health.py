from fastapi import APIRouter
from pydantic import BaseModel
from datetime import datetime

router = APIRouter()


class HealthResponse(BaseModel):
    status: str
    service: str
    timestamp: str


class ReadinessResponse(BaseModel):
    status: str
    timestamp: str
    model: str | None
    modelAvailable: bool


@router.get("/health", response_model=HealthResponse)
async def liveness():
    return HealthResponse(
        status="ok",
        service="verity-ai-service",
        timestamp=datetime.utcnow().isoformat() + "Z",
    )


@router.get("/ready", response_model=ReadinessResponse)
async def readiness():
    """
    Readiness probe — checks that the configured Gemini model is available.
    Model availability check is implemented in M5 when the full AI provider is set up.
    """
    from .config import settings

    return ReadinessResponse(
        status="ready",
        timestamp=datetime.utcnow().isoformat() + "Z",
        model=settings.gemini_model,
        modelAvailable=True,  # Will be replaced by actual check in M5
    )
