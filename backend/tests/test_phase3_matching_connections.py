from datetime import datetime, timedelta, timezone
from uuid import uuid4

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.core.config import Settings, get_settings
from app.db.base import Base
from app.db.session import get_db, get_db_optional
from app.main import create_application
from app.models.messaging import Notification

TEST_SECRET = "phase3-test-supabase-jwt-secret-key-32chars"
TEST_ISSUER_BASE = "https://phase3-example.supabase.co"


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

    with TestClient(app) as client:
        yield client, TestingSession

    Base.metadata.drop_all(bind=engine)


def _seed_student(client, headers, skill_map, *, name, teach, learn, lang="English", slots=None, college="State U"):
    client.put(
        "/api/v1/skills/me",
        json={
            "teach": [{"skill_id": skill_map[s], "proficiency_level": "advanced"} for s in teach],
            "learn": [{"skill_id": skill_map[s], "proficiency_level": "beginner"} for s in learn],
        },
        headers=headers,
    )
    client.patch(
        "/api/v1/profiles/me",
        json={
            "full_name": name,
            "college": college,
            "preferred_language": lang,
            "learning_mode": "online",
            "learning_style": "hands_on",
            "bio": f"Hi, I am {name} and I love collaborative peer learning.",
            "availability": slots or [{"day_of_week": 1, "time_slot": "evening"}],
            "complete_onboarding": True,
        },
        headers=headers,
    )


def test_matching_reciprocal_and_study_partner_modes(env):
    client, _ = env
    alice_id, bob_id, cara_id, dave_id = [str(uuid4()) for _ in range(4)]
    alice_h = _headers(alice_id, "alice@uni.edu", "Alice")
    bob_h = _headers(bob_id, "bob@uni.edu", "Bob")
    cara_h = _headers(cara_id, "cara@uni.edu", "Cara")
    dave_h = _headers(dave_id, "dave@uni.edu", "Dave")

    skills = client.get("/api/v1/skills", headers=alice_h).json()["data"]
    smap = {s["slug"]: s["id"] for s in skills}

    # Alice teaches Python, wants UI/UX
    _seed_student(client, alice_h, smap, name="Alice", teach=["python"], learn=["ui-ux-design"])
    # Bob teaches UI/UX, wants Python (RECIPROCAL!)
    _seed_student(client, bob_h, smap, name="Bob", teach=["ui-ux-design"], learn=["python"])
    # Cara also wants UI/UX, teaches Calculus (STUDY PARTNER!)
    _seed_student(client, cara_h, smap, name="Cara", teach=["calculus"], learn=["ui-ux-design"])
    # Dave unrelated, different language & morning slot
    _seed_student(
        client,
        dave_h,
        smap,
        name="Dave",
        teach=["public-speaking"],
        learn=["financial-literacy"],
        lang="Spanish",
        slots=[{"day_of_week": 5, "time_slot": "morning"}],
        college="Other College",
    )

    # Skill exchange mode: Bob MUST rank #1 with reciprocal reasons
    ex = client.get("/api/v1/matches?mode=skill_exchange", headers=alice_h)
    assert ex.status_code == 200
    items = ex.json()["data"]["items"]
    assert len(items) == 3
    assert items[0]["full_name"] == "Bob"
    assert items[0]["compatibility_score"] > items[1]["compatibility_score"]
    assert any("teach you UI/UX Design" in r for r in items[0]["match_reasons"])
    assert any("teach them Python" in r for r in items[0]["match_reasons"])

    # Study partner mode: Cara MUST rank #1
    sp = client.get("/api/v1/matches?mode=study_partner", headers=alice_h)
    sp_items = sp.json()["data"]["items"]
    assert sp_items[0]["full_name"] == "Cara"
    assert "UI/UX Design" in sp_items[0]["shared_interests"]

    # Discovery search & filter
    search = client.get("/api/v1/users/search?skill=python&college=State", headers=alice_h)
    assert search.status_code == 200
    assert [i["full_name"] for i in search.json()["data"]["items"]] == ["Bob"]


def test_connection_lifecycle_authorization_and_notifications(env):
    client, SessionLocal = env
    alice_id, bob_id = str(uuid4()), str(uuid4())
    alice_h = _headers(alice_id, "alice@uni.edu", "Alice")
    bob_h = _headers(bob_id, "bob@uni.edu", "Bob")

    client.get("/api/v1/auth/me", headers=alice_h)
    client.get("/api/v1/auth/me", headers=bob_h)

    # Self-request rejected
    self_req = client.post("/api/v1/connections/request", json={"recipient_id": alice_id}, headers=alice_h)
    assert self_req.status_code == 400

    # Alice sends request to Bob
    req_res = client.post(
        "/api/v1/connections/request",
        json={"recipient_id": bob_id, "message": "Swap Python for Figma?"},
        headers=alice_h,
    )
    assert req_res.status_code == 201
    req_id = req_res.json()["data"]["id"]

    # Duplicate request (same OR reverse direction) rejected
    dup1 = client.post("/api/v1/connections/request", json={"recipient_id": bob_id}, headers=alice_h)
    dup2 = client.post("/api/v1/connections/request", json={"recipient_id": alice_id}, headers=bob_h)
    assert dup1.status_code == 409
    assert dup2.status_code == 409

    # Sender cannot accept their own outgoing request
    forbidden = client.patch(
        f"/api/v1/connections/requests/{req_id}",
        json={"action": "accept"},
        headers=alice_h,
    )
    assert forbidden.status_code == 403

    # Bob accepts
    acc = client.patch(
        f"/api/v1/connections/requests/{req_id}",
        json={"action": "accept"},
        headers=bob_h,
    )
    assert acc.status_code == 200
    assert acc.json()["data"]["status"] == "accepted"

    # Both see the connection
    alice_conns = client.get("/api/v1/connections", headers=alice_h).json()["data"]
    assert len(alice_conns) == 1
    conn_id = alice_conns[0]["id"]

    # Excluded from /matches when exclude_connected=true
    matches = client.get("/api/v1/matches?exclude_connected=true", headers=alice_h).json()["data"]["items"]
    assert all(m["user_id"] != bob_id for m in matches)

    # Notifications were created for connection request, acceptance, and First Connection achievements
    with SessionLocal() as db:
        notes = db.scalars(select(Notification)).all()
        types = [n.type.value for n in notes]
        assert "connection_request" in types
        assert "connection_accepted" in types
        assert types.count("achievement_unlocked") == 2

    # Remove connection
    rem = client.delete(f"/api/v1/connections/{conn_id}", headers=alice_h)
    assert rem.status_code == 200
    assert client.get("/api/v1/connections", headers=bob_h).json()["data"] == []
