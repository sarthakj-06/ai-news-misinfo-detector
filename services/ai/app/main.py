from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
import logging
import time

from .config import settings
from .security import verify_token
from .api.health import router as health_router

logging.basicConfig(level=getattr(logging, settings.log_level.upper()))
logger = logging.getLogger("verity.ai")


def create_app() -> FastAPI:
    app = FastAPI(
        title="Verity AI Service",
        version="0.0.1",
        description="Internal AI service for claim extraction, evidence mapping, and assessment",
        docs_url="/docs" if settings.log_level == "DEBUG" else None,
        redoc_url=None,
    )

    # ── Request timing ──────────────────────────────────────
    @app.middleware("http")
    async def add_timing(request: Request, call_next):
        start = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = int((time.perf_counter() - start) * 1000)
        response.headers["X-Process-Time-Ms"] = str(elapsed_ms)
        return response

    # ── Auth middleware (exempt /health and /ready) ─────────
    @app.middleware("http")
    async def authenticate(request: Request, call_next):
        exempt = {"/health", "/ready"}
        if request.url.path in exempt:
            return await call_next(request)

        auth = request.headers.get("Authorization", "")
        if not auth.startswith("Bearer "):
            return JSONResponse(
                status_code=401,
                content={"error": {"code": "UNAUTHORIZED", "message": "Missing bearer token"}},
            )

        token = auth[len("Bearer "):]
        if not verify_token(token):
            return JSONResponse(
                status_code=401,
                content={"error": {"code": "UNAUTHORIZED", "message": "Invalid token"}},
            )

        return await call_next(request)

    # ── Routes ──────────────────────────────────────────────
    app.include_router(health_router)

    # AI routes will be registered in M5
    # app.include_router(ai_router, prefix="/v1")

    return app


app = create_app()
