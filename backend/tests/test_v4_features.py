from datetime import datetime, timedelta, timezone
from uuid import uuid4

import httpx
import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.core.config import Settings, get_settings
from app.db.base import Base
from app.db.session import get_db, get_db_optional
from app.main import create_application

TEST_SECRET = "v4-test-supabase-jwt-secret-key-32chars"
TEST_ISSUER_BASE = "https://v4-example.supabase.co"


def _make_settings() -> Settings:
    return Settings(
        SUPABASE_URL=TEST_ISSUER_BASE,
        SUPABASE_JWKS_URL="",
        SUPABASE_JWT_SECRET=TEST_SECRET,
        DATABASE_URL="sqlite:///:memory:",
        ENVIRONMENT="test",
    )


def _headers(user_id: str, email: str, name: str) -> dict[str, str]:
    now = datetime.now(timezone.utc)
    token = jwt.encode(
        {
            "sub": user_id,
            "email": email,
            "aud": "authenticated",
            "iss": f"{TEST_ISSUER_BASE}/auth/v1",
            "role": "authenticated",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(hours=1)).timestamp()),
            "user_metadata": {"full_name": name, "email_verified": True},
        },
        TEST_SECRET,
        algorithm="HS256",
    )
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app = create_application()
    app.dependency_overrides[get_settings] = _make_settings
    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_db_optional] = override_get_db

    with TestClient(app) as tc:
        yield tc

    Base.metadata.drop_all(bind=engine)


def test_snapshots_interviews_and_certificate(client):
    host_id, peer_id, eve_id = [str(uuid4()) for _ in range(3)]
    host_h = _headers(host_id, "host@uni.edu", "Host")
    peer_h = _headers(peer_id, "peer@uni.edu", "Peer")
    eve_h = _headers(eve_id, "eve@uni.edu", "Eve")

    for h in (host_h, peer_h, eve_h):
        client.get("/api/v1/auth/me", headers=h)

    req_id = client.post(
        "/api/v1/connections/request",
        json={"recipient_id": peer_id},
        headers=host_h,
    ).json()["data"]["id"]
    client.patch(f"/api/v1/connections/requests/{req_id}", json={"action": "accept"}, headers=peer_h)

    future_dt = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
    sid = client.post(
        "/api/v1/sessions",
        json={
            "title": "DSA Mock Interview",
            "topic": "Algorithms",
            "scheduled_at": future_dt,
            "duration_minutes": 60,
            "invite_user_ids": [peer_id],
        },
        headers=host_h,
    ).json()["data"]["id"]

    # Cloud Snapshots: outsider blocked (403)
    assert (
        client.put(
            f"/api/v1/sessions/{sid}/snapshots/notes",
            json={"payload_json": '{"text":"hack"}'},
            headers=eve_h,
        ).status_code
        == 403
    )

    # Participant saves & updates snapshot
    saved = client.put(
        f"/api/v1/sessions/{sid}/snapshots/code",
        json={"payload_json": '{"code":"print(42)","language":"python"}'},
        headers=host_h,
    )
    assert saved.status_code == 200
    snaps = client.get(f"/api/v1/sessions/{sid}/snapshots", headers=peer_h).json()["data"]
    assert len(snaps) == 1
    assert snaps[0]["kind"] == "code"

    # Mock Interview Scorecard: self-review blocked (400), outsider blocked (403)
    assert (
        client.post(
            "/api/v1/interviews/scorecards",
            json={
                "session_id": sid,
                "candidate_id": host_id,
                "role_track": "DSA",
                "problem_title": "Two Sum",
                "communication": 4,
                "problem_solving": 5,
                "code_quality": 4,
                "technical_depth": 4,
                "recommendation": "hire",
            },
            headers=host_h,
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/v1/interviews/scorecards",
            json={
                "session_id": sid,
                "candidate_id": peer_id,
                "role_track": "DSA",
                "problem_title": "Two Sum",
                "communication": 4,
                "problem_solving": 5,
                "code_quality": 4,
                "technical_depth": 4,
                "recommendation": "hire",
            },
            headers=eve_h,
        ).status_code
        == 403
    )

    # Valid scorecard created
    sc = client.post(
        "/api/v1/interviews/scorecards",
        json={
            "session_id": sid,
            "candidate_id": peer_id,
            "role_track": "DSA",
            "problem_title": "LRU Cache",
            "communication": 5,
            "problem_solving": 4,
            "code_quality": 4,
            "technical_depth": 5,
            "strengths": "Clear trade-off analysis",
            "improvements": "Trace edge cases earlier",
            "recommendation": "strong_hire",
        },
        headers=host_h,
    )
    assert sc.status_code == 201
    assert sc.json()["data"]["overall_score"] == 4.5

    my_cards = client.get("/api/v1/interviews/me", headers=peer_h).json()["data"]
    assert len(my_cards) == 1
    assert my_cards[0]["problem_title"] == "LRU Cache"

    # Complete session -> verify public certificate & 100% reliability
    assert client.post(f"/api/v1/sessions/{sid}/complete", headers=host_h).status_code == 200
    cert_res = client.get(f"/api/v1/profiles/{host_id}/certificate")
    assert cert_res.status_code == 200
    cert = cert_res.json()["data"]
    assert cert["eligible"] is True
    assert cert["sessions_hosted_completed"] == 1
    assert cert["reliability_pct"] == 100
    assert cert["total_teaching_hours"] == 1.0
    assert cert["certificate_id"].startswith("PL-")


def test_code_run_endpoint_with_mocked_runner(client, monkeypatch):
    uid = str(uuid4())
    h = _headers(uid, "coder@uni.edu", "Coder")

    class FakeResp:
        status_code = 200

        def json(self):
            return {"run": {"stdout": "42\n", "stderr": "", "code": 0, "signal": None}}

    async def fake_post(self, url, json=None):
        assert json["language"] == "python"
        return FakeResp()

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)

    res = client.post(
        "/api/v1/code/run",
        json={"language": "python", "code": "print(42)", "stdin": ""},
        headers=h,
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["stdout"] == "42\n"
    assert data["exit_code"] == 0
