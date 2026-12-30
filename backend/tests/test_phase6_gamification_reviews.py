from datetime import datetime, timedelta, timezone
from uuid import uuid4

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

TEST_SECRET = "phase6-test-supabase-jwt-secret-key-32chars"
TEST_ISSUER_BASE = "https://phase6-example.supabase.co"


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


def test_reviews_achievements_leaderboard_and_dashboard_analytics(client):
    host_id, peer_id, eve_id = [str(uuid4()) for _ in range(3)]
    host_h = _headers(host_id, "host@uni.edu", "Host")
    peer_h = _headers(peer_id, "peer@uni.edu", "Peer")
    eve_h = _headers(eve_id, "eve@uni.edu", "Eve")

    for h in (host_h, peer_h, eve_h):
        client.get("/api/v1/auth/me", headers=h)

    # Connect host & peer -> unlocks first_connection achievement
    req_id = client.post(
        "/api/v1/connections/request",
        json={"recipient_id": peer_id},
        headers=host_h,
    ).json()["data"]["id"]
    client.patch(f"/api/v1/connections/requests/{req_id}", json={"action": "accept"}, headers=peer_h)

    # Schedule session with invited connection
    future_dt = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
    sid = client.post(
        "/api/v1/sessions",
        json={
            "title": "System Design Walkthrough",
            "topic": "System Design",
            "scheduled_at": future_dt,
            "duration_minutes": 90,
            "invite_user_ids": [peer_id],
        },
        headers=host_h,
    ).json()["data"]["id"]

    # Review BEFORE completion must fail (409)
    early_rev = client.post(
        "/api/v1/reviews",
        json={"session_id": sid, "reviewee_id": host_id, "rating": 5},
        headers=peer_h,
    )
    assert early_rev.status_code == 409

    # Complete session -> host gets 80 XP, peer gets 50 XP + achievements
    assert client.post(f"/api/v1/sessions/{sid}/complete", headers=host_h).status_code == 200

    # Non-participant review rejected (403)
    bad_rev = client.post(
        "/api/v1/reviews",
        json={"session_id": sid, "reviewee_id": host_id, "rating": 5},
        headers=eve_h,
    )
    assert bad_rev.status_code == 403

    # Peer submits 5-star review for Host -> Host gets +20 XP (total 100 XP)
    rev = client.post(
        "/api/v1/reviews",
        json={"session_id": sid, "reviewee_id": host_id, "rating": 5, "comment": "Super clear explanations!"},
        headers=peer_h,
    )
    assert rev.status_code == 201

    # Duplicate review rejected (409)
    dup_rev = client.post(
        "/api/v1/reviews",
        json={"session_id": sid, "reviewee_id": host_id, "rating": 4},
        headers=peer_h,
    )
    assert dup_rev.status_code == 409

    # Reviews endpoint reflects backend average
    reviews = client.get(f"/api/v1/reviews/{host_id}", headers=peer_h).json()["data"]
    assert reviews["review_count"] == 1
    assert reviews["avg_rating"] == 5.0

    # Leaderboard orders Host (#1, 100 XP) > Peer (#2, 50 XP) > Eve (#3, 0 XP)
    board = client.get("/api/v1/leaderboard", headers=host_h).json()["data"]
    assert board[0]["user_id"] == host_id
    assert board[0]["total_xp"] == 100
    assert board[1]["user_id"] == peer_id
    assert board[1]["total_xp"] == 50

    # Dashboard analytics for Host includes real totals, achievements, 8-week activity
    dash = client.get("/api/v1/analytics/dashboard", headers=host_h).json()["data"]
    assert dash["total_xp"] == 100
    assert dash["sessions_completed"] == 1
    assert dash["total_learning_hours"] == 1.5
    assert dash["connections_count"] == 1
    assert len(dash["weekly_activity"]) == 8
    assert len(dash["daily_activity"]) == 84
    assert dash["current_streak_days"] >= 1
    assert dash["longest_streak_days"] >= 1
    assert dash["active_days_last_30"] >= 1
    assert 0 <= dash["weekly_goal_progress_pct"] <= 100
    assert dash["weekly_goal_completed_hours"] >= 0
    unlocked_codes = {a["code"] for a in dash["achievements"] if a["unlocked"]}
    assert {"first_connection", "first_learning_session", "first_teaching_session"}.issubset(unlocked_codes)

    # Unauthenticated public portfolio endpoint exposes verified stats without email or private fields
    portfolio_res = client.get(f"/api/v1/profiles/{host_id}/portfolio")
    assert portfolio_res.status_code == 200
    portfolio = portfolio_res.json()["data"]
    assert "email" not in portfolio
    assert portfolio["full_name"] == "Host"
    assert portfolio["total_xp"] == 100
    assert portfolio["sessions_completed"] == 1
    assert portfolio["avg_rating"] == 5.0
    assert portfolio["current_streak_days"] >= 1
    assert len(portfolio["recent_reviews"]) == 1
    assert "session_id" not in portfolio["recent_reviews"][0]
    assert len(portfolio["achievements"]) >= 3

    # Unknown portfolio returns 404
    assert client.get(f"/api/v1/profiles/{uuid4()}/portfolio").status_code == 404
