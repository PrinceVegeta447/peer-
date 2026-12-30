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
from app.models.user import Skill

TEST_SECRET = "v3-test-supabase-jwt-secret-key-32chars"
TEST_ISSUER_BASE = "https://v3-example.supabase.co"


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
def env():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    with TestingSession() as db:
        skill = Skill(name="Python", slug="python", category="Programming", is_approved=True)
        db.add(skill)
        db.commit()
        skill_id = str(skill.id)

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
        yield tc, skill_id

    Base.metadata.drop_all(bind=engine)


def test_skill_endorsements_rules_and_aggregation(env):
    client, skill_id = env
    host_id, peer_id, eve_id = [str(uuid4()) for _ in range(3)]
    host_h = _headers(host_id, "host@uni.edu", "Host")
    peer_h = _headers(peer_id, "peer@uni.edu", "Peer")
    eve_h = _headers(eve_id, "eve@uni.edu", "Eve")

    for h in (host_h, peer_h, eve_h):
        client.get("/api/v1/auth/me", headers=h)

    # Connect host & peer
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
            "title": "Python Mastery",
            "topic": "Python",
            "scheduled_at": future_dt,
            "duration_minutes": 60,
            "invite_user_ids": [peer_id],
        },
        headers=host_h,
    ).json()["data"]["id"]

    # Before completion -> 409
    assert (
        client.post(
            "/api/v1/endorsements",
            json={"endorsed_user_id": host_id, "skill_id": skill_id, "session_id": sid},
            headers=peer_h,
        ).status_code
        == 409
    )

    assert client.post(f"/api/v1/sessions/{sid}/complete", headers=host_h).status_code == 200

    # Self-endorsement -> 400
    assert (
        client.post(
            "/api/v1/endorsements",
            json={"endorsed_user_id": host_id, "skill_id": skill_id, "session_id": sid},
            headers=host_h,
        ).status_code
        == 400
    )

    # Non-participant -> 403
    assert (
        client.post(
            "/api/v1/endorsements",
            json={"endorsed_user_id": host_id, "skill_id": skill_id, "session_id": sid},
            headers=eve_h,
        ).status_code
        == 403
    )

    # Valid endorsement -> 201
    ok = client.post(
        "/api/v1/endorsements",
        json={"endorsed_user_id": host_id, "skill_id": skill_id, "session_id": sid},
        headers=peer_h,
    )
    assert ok.status_code == 201
    assert ok.json()["data"]["skill_name"] == "Python"

    # Duplicate -> 409
    assert (
        client.post(
            "/api/v1/endorsements",
            json={"endorsed_user_id": host_id, "skill_id": skill_id, "session_id": sid},
            headers=peer_h,
        ).status_code
        == 409
    )

    # Public aggregation works without auth
    counts = client.get(f"/api/v1/endorsements/users/{host_id}").json()["data"]
    assert len(counts) == 1
    assert counts[0]["skill_name"] == "Python"
    assert counts[0]["endorsement_count"] == 1


def test_study_circles_lifecycle_and_authorization(env):
    client, _ = env
    owner_id, member_id, outsider_id = [str(uuid4()) for _ in range(3)]
    owner_h = _headers(owner_id, "owner@uni.edu", "Owner")
    member_h = _headers(member_id, "member@uni.edu", "Member")
    outsider_h = _headers(outsider_id, "out@uni.edu", "Outsider")

    for h in (owner_h, member_h, outsider_h):
        client.get("/api/v1/auth/me", headers=h)

    # Create public circle
    created = client.post(
        "/api/v1/circles",
        json={"name": "DSA Prep Squad", "topic": "Algorithms", "description": "Daily LeetCode!", "is_public": True},
        headers=owner_h,
    )
    assert created.status_code == 201
    cid = created.json()["data"]["id"]
    assert created.json()["data"]["my_role"] == "owner"

    # Posting before joining -> 403
    assert (
        client.post(f"/api/v1/circles/{cid}/posts", json={"body": "Hi!"}, headers=member_h).status_code
        == 403
    )

    # Join public circle
    joined = client.post(f"/api/v1/circles/{cid}/join", headers=member_h)
    assert joined.status_code == 200
    assert joined.json()["data"]["member_count"] == 2

    # Member posts
    post = client.post(
        f"/api/v1/circles/{cid}/posts",
        json={"body": "Let's solve Two Pointers tonight!"},
        headers=member_h,
    )
    assert post.status_code == 201
    pid = post.json()["data"]["id"]

    # Outsider cannot delete member's post (403)
    assert client.delete(f"/api/v1/circles/{cid}/posts/{pid}", headers=outsider_h).status_code == 403

    # Owner cannot leave directly (400)
    assert client.post(f"/api/v1/circles/{cid}/leave", headers=owner_h).status_code == 400

    # Member leaves
    assert client.post(f"/api/v1/circles/{cid}/leave", headers=member_h).status_code == 200

    # Private circle hidden from non-members
    priv = client.post(
        "/api/v1/circles",
        json={"name": "Invite Only Lab", "topic": "Research", "is_public": False},
        headers=owner_h,
    ).json()["data"]["id"]
    assert client.get(f"/api/v1/circles/{priv}", headers=outsider_h).status_code == 403
    assert client.post(f"/api/v1/circles/{priv}/join", headers=outsider_h).status_code == 403

    # Search finds public circle
    listed = client.get("/api/v1/circles?q=dsa", headers=outsider_h).json()["data"]
    assert len(listed) == 1
    assert listed[0]["id"] == cid

    # Non-owner cannot delete circle (403); owner can (200)
    assert client.delete(f"/api/v1/circles/{cid}", headers=outsider_h).status_code == 403
    assert client.delete(f"/api/v1/circles/{cid}", headers=owner_h).status_code == 200
