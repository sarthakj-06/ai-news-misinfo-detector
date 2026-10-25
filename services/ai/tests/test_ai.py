"""
M5 AI service tests — run without Gemini key (mock mode).
All endpoints must return valid responses even without a real API key.
"""
import os
os.environ["AI_SERVICE_TOKEN"] = "dev-ai-service-token-please-change-this-32chrs"
os.environ["GEMINI_API_KEY"] = ""
os.environ["GEMINI_MODEL"] = "gemini-2.0-flash"

import pytest
from httpx import AsyncClient, ASGITransport

AI_TOKEN = "dev-ai-service-token-please-change-this-32chrs"
AUTH_HEADER = {"Authorization": f"Bearer {AI_TOKEN}"}


def get_app():
    # Import after env vars are set
    from app.main import create_app
    return create_app()


@pytest.mark.asyncio
async def test_health():
    app = get_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.get("/api/v1/ai/health", headers=AUTH_HEADER)
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["gemini_mode"] in ("LIVE", "MOCK")


@pytest.mark.asyncio
async def test_health_unauthenticated():
    app = get_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.get("/api/v1/ai/health")
    # HTTPBearer returns 403 when no token
    assert resp.status_code in (401, 403)


@pytest.mark.asyncio
async def test_extract_claims_mock_mode():
    app = get_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.post(
            "/api/v1/ai/extract-claims",
            headers=AUTH_HEADER,
            json={
                "article_text": "Scientists have confirmed that regular exercise reduces the risk "
                                "of heart disease by 35% according to a new study published in "
                                "The Lancet on January 15, 2024.",
                "report_language": "en",
            },
        )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert "claims" in body
    assert isinstance(body["claims"], list)
    assert "article_language" in body
    assert "article_summary" in body
    assert len(body["claims"]) >= 1
    claim = body["claims"][0]
    assert "ordinal" in claim
    assert "original_text" in claim
    assert "category" in claim


@pytest.mark.asyncio
async def test_extract_claims_missing_auth():
    app = get_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.post(
            "/api/v1/ai/extract-claims",
            json={"article_text": "Test article text here.", "report_language": "en"},
        )
    assert resp.status_code in (401, 403)


@pytest.mark.asyncio
async def test_extract_claims_too_short():
    app = get_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.post(
            "/api/v1/ai/extract-claims",
            headers=AUTH_HEADER,
            json={"article_text": "Hi", "report_language": "en"},
        )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_assess_claim_mock_mode():
    app = get_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.post(
            "/api/v1/ai/assess-claim",
            headers=AUTH_HEADER,
            json={
                "claim_id": "test-claim-001",
                "claim_text": "Regular exercise reduces heart disease risk by 35%",
                "evidence": [
                    {
                        "url": "https://www.thelancet.com/example",
                        "publisher_domain": "thelancet.com",
                        "source_type": "ACADEMIC",
                        "published_at": "2024-01-15",
                        "excerpt": "A meta-analysis of 50 studies found that regular physical "
                                   "activity reduces cardiovascular disease risk by approximately 35%.",
                    }
                ],
                "report_language": "en",
            },
        )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["claim_id"] == "test-claim-001"
    assert body["label"] in [
        "SUPPORTED", "CONTRADICTED", "PARTIALLY_SUPPORTED",
        "DISPUTED", "INSUFFICIENT_EVIDENCE", "NOT_VERIFIABLE",
    ]
    assert body["evidence_strength"] in ["LOW", "MODERATE", "HIGH"]
    assert body["computed_strength_label"] in ["LOW", "MODERATE", "HIGH"]
    assert "strength_components" in body
    assert "summary" in body
    assert isinstance(body["reasoning"], list)
    assert isinstance(body["limitations"], list)


@pytest.mark.asyncio
async def test_assess_claim_no_evidence():
    app = get_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.post(
            "/api/v1/ai/assess-claim",
            headers=AUTH_HEADER,
            json={
                "claim_id": "test-no-evidence",
                "claim_text": "The moon is made of cheese",
                "evidence": [],
                "report_language": "en",
            },
        )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["claim_id"] == "test-no-evidence"


@pytest.mark.asyncio
async def test_search_queries_mock_mode():
    app = get_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.post(
            "/api/v1/ai/search-queries",
            headers=AUTH_HEADER,
            json={
                "claim_text": "Regular exercise reduces heart disease risk by 35%",
                "entities": ["heart disease", "exercise"],
                "dates_mentioned": ["2024"],
                "num_queries": 3,
            },
        )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert "queries" in body
    assert isinstance(body["queries"], list)
    assert len(body["queries"]) >= 1


def test_strength_formula():
    """Verify the evidence strength formula from methodology.md."""
    from app.api.assess_claim import StrengthComponents

    # HIGH: 0.35*0.9 + 0.25*0.8 + 0.20*0.7 + 0.20*0.9 = 0.835
    high = StrengthComponents(source_quality=0.9, corroboration=0.8, recency=0.7, directness=0.9)
    assert high.strength_label() == "HIGH"
    assert abs(high.weighted_average() - 0.835) < 0.01

    # MODERATE
    mod = StrengthComponents(source_quality=0.5, corroboration=0.4, recency=0.5, directness=0.4)
    assert mod.strength_label() == "MODERATE"

    # LOW
    low = StrengthComponents(source_quality=0.0, corroboration=0.0, recency=0.0, directness=0.0)
    assert low.strength_label() == "LOW"
    assert low.weighted_average() == 0.0
