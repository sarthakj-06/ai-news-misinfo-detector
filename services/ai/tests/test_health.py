import pytest
from fastapi.testclient import TestClient
import sys
import os

# Set required env before importing app
os.environ.setdefault("AI_SERVICE_TOKEN", "test-ai-service-token-at-least-32-chars")
os.environ.setdefault("GEMINI_API_KEY", "test-fake-key-not-used-in-unit-tests")
os.environ.setdefault("GEMINI_MODEL", "gemini-2.0-flash")

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from app.main import app  # noqa: E402
from app.config import settings  # noqa: E402

client = TestClient(app)
VALID_TOKEN = settings.ai_service_token
AUTH_HEADER = {"Authorization": f"Bearer {VALID_TOKEN}"}


class TestHealth:
    def test_liveness_returns_ok(self):
        response = client.get("/api/v1/ai/health", headers=AUTH_HEADER)
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ok"
        assert data["service"] == "verity-ai-service"

    def test_readiness_returns_ready(self):
        response = client.get("/api/v1/ai/ready", headers=AUTH_HEADER)
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ready"


class TestAuth:
    def test_missing_token_returns_401_or_403(self):
        response = client.get("/api/v1/ai/health")
        assert response.status_code in (401, 403)

    def test_invalid_token_rejected(self):
        from app.security import _check_token
        assert _check_token(VALID_TOKEN) is True
        assert _check_token("wrong-token") is False
        assert _check_token("") is False
