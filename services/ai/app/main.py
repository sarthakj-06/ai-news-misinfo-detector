"""Verity AI Service — FastAPI application factory."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .api import health
from .api import extract_claims, assess_claim

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    mode = "LIVE (Gemini configured)" if settings.gemini_available else "MOCK (no Gemini key)"
    logger.info("Verity AI Service starting — mode: %s", mode)
    logger.info("Model: %s", settings.gemini_model)
    yield
    logger.info("Verity AI Service shutting down")


def create_app() -> FastAPI:
    app = FastAPI(
        title="Verity AI Service",
        version="0.1.0",
        description="Internal AI pipeline service for claim extraction and evidence assessment.",
        lifespan=lifespan,
        docs_url="/docs" if settings.environment != "production" else None,
        redoc_url=None,
        openapi_url="/openapi.json" if settings.environment != "production" else None,
    )

    # CORS — only allow internal server calls
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:3001", "http://127.0.0.1:3001"],
        allow_methods=["POST", "GET"],
        allow_headers=["Authorization", "Content-Type"],
    )

    # Routers
    app.include_router(health.router, prefix="/api/v1/ai", tags=["Health"])
    app.include_router(extract_claims.router, prefix="/api/v1/ai", tags=["Claims"])
    app.include_router(assess_claim.router, prefix="/api/v1/ai", tags=["Assessment"])

    return app


app = create_app()
