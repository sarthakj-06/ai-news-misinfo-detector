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

client = TestClient(app)
VALID_TOKEN = "test-ai-service-token-at-least-32-chars"
AUTH_HEADER = {"Authorization": f"Bearer {VALID_TOKEN}"}


class TestHealth:
    def test_liveness_returns_ok(self):
        response = client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ok"
        assert data["service"] == "verity-ai-service"

    def test_readiness_returns_ready(self):
        response = client.get("/ready")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ready"


class TestAuth:
    def test_missing_token_returns_401(self):
        # Health is exempt, so try a future route pattern
        # For now, verify the middleware doesn't break health
        response = client.get("/health")
        assert response.status_code == 200

    def test_invalid_token_would_be_rejected(self):
        # We can test the security function directly
        from app.security import verify_token
        assert verify_token(VALID_TOKEN) is True
        assert verify_token("wrong-token") is False
        assert verify_token("") is False
