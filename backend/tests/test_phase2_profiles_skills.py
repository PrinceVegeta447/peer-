from datetime import datetime, timedelta, timezone
from uuid import uuid4

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.core.config import Settings, get_settings
from app.db.base import Base
from app.db.session import get_db, get_db_optional
from app.main import create_application

TEST_SECRET = "phase2-test-supabase-jwt-secret-key-32chars"
TEST_ISSUER_BASE = "https://phase2-example.supabase.co"


def _make_settings() -> Settings:
    return Settings(
        SUPABASE_URL=TEST_ISSUER_BASE,
        SUPABASE_JWKS_URL="",
        SUPABASE_JWT_SECRET=TEST_SECRET,
        DATABASE_URL="sqlite:///:memory:",
        ENVIRONMENT="test",
    )


def _token_for(user_id: str, email: str = "maya@uni.edu", full_name: str = "Maya Patel") -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {
            "sub": user_id,
            "email": email,
            "aud": "authenticated",
            "iss": f"{TEST_ISSUER_BASE}/auth/v1",
            "role": "authenticated",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(hours=1)).timestamp()),
            "user_metadata": {"full_name": full_name, "email_verified": True},
        },
        TEST_SECRET,
        algorithm="HS256",
    )


@pytest.fixture()
def client_and_db():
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
        yield client, engine

    Base.metadata.drop_all(bind=engine)


def test_schema_creates_all_18_tables(client_and_db):
    _, engine = client_and_db
    tables = set(inspect(engine).get_table_names())
    expected = {
        "users",
        "profiles",
        "skills",
        "user_skills",
        "availability",
        "connection_requests",
        "connections",
        "sessions",
        "session_participants",
        "session_requests",
        "conversations",
        "conversation_participants",
        "messages",
        "notifications",
        "reviews",
        "achievements",
        "user_achievements",
        "xp_transactions",
    }
    assert expected.issubset(tables)
    assert len(expected) == 18


def test_auth_me_initializes_user_and_profile(client_and_db):
    client, _ = client_and_db
    user_id = str(uuid4())
    headers = {"Authorization": f"Bearer {_token_for(user_id)}"}

    res = client.get("/api/v1/auth/me", headers=headers)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["id"] == user_id
    assert data["profile_exists"] is True
    assert data["onboarding_completed"] is False


def test_skills_catalog_suggest_and_duplicate_prevention(client_and_db):
    client, _ = client_and_db
    headers = {"Authorization": f"Bearer {_token_for(str(uuid4()))}"}

    list_res = client.get("/api/v1/skills", headers=headers)
    assert list_res.status_code == 200
    skills = list_res.json()["data"]
    assert len(skills) >= 30

    # Filter by query
    py_res = client.get("/api/v1/skills?q=python", headers=headers)
    assert any(s["slug"] == "python" for s in py_res.json()["data"])

    # Suggest custom skill
    s1 = client.post(
        "/api/v1/skills/suggest",
        json={"name": "Rust Systems", "category": "Programming"},
        headers=headers,
    )
    assert s1.status_code == 201
    created_id = s1.json()["data"]["id"]

    # Re-suggest same skill (different casing) returns existing row without duplicate
    s2 = client.post(
        "/api/v1/skills/suggest",
        json={"name": "rust  systems", "category": "Programming"},
        headers=headers,
    )
    assert s2.status_code == 201
    assert s2.json()["data"]["id"] == created_id


def test_full_onboarding_completion_and_idempotent_xp(client_and_db):
    client, _ = client_and_db
    user_id = str(uuid4())
    headers = {"Authorization": f"Bearer {_token_for(user_id)}"}

    # Fetch skills to pick teach & learn IDs
    skills = client.get("/api/v1/skills", headers=headers).json()["data"]
    python_skill = next(s for s in skills if s["slug"] == "python")
    uiux_skill = next(s for s in skills if s["slug"] == "ui-ux-design")

    # Save skills
    skill_res = client.put(
        "/api/v1/skills/me",
        json={
            "teach": [{"skill_id": python_skill["id"], "proficiency_level": "advanced"}],
            "learn": [{"skill_id": uiux_skill["id"], "proficiency_level": "beginner"}],
        },
        headers=headers,
    )
    assert skill_res.status_code == 200
    assert len(skill_res.json()["data"]["teach_skills"]) == 1
    assert len(skill_res.json()["data"]["learn_skills"]) == 1

    # Complete profile to 100%
    patch_payload = {
        "full_name": "Maya Patel",
        "avatar_url": "https://example.com/maya.png",
        "college": "State Tech University",
        "course_branch": "Computer Science",
        "academic_year": "3rd Year",
        "location": "Bengaluru",
        "bio": "Love building full-stack apps and exchanging Python tutoring for UI/UX feedback!",
        "preferred_language": "English",
        "learning_mode": "online",
        "learning_style": "hands_on",
        "weekly_goal_hours": 6,
        "availability": [
            {"day_of_week": 1, "time_slot": "evening"},
            {"day_of_week": 3, "time_slot": "evening"},
        ],
        "complete_onboarding": True,
    }
    res1 = client.patch("/api/v1/profiles/me", json=patch_payload, headers=headers)
    assert res1.status_code == 200
    p1 = res1.json()["data"]
    assert p1["completion_percentage"] == 100
    assert p1["onboarding_completed"] is True
    assert p1["total_xp"] == 20

    # Updating again at 100% MUST NOT award duplicate XP
    res2 = client.patch("/api/v1/profiles/me", json={"bio": patch_payload["bio"] + " Yay!"}, headers=headers)
    assert res2.status_code == 200
    assert res2.json()["data"]["total_xp"] == 20

    # Public profile endpoint works for another authenticated user
    other_headers = {"Authorization": f"Bearer {_token_for(str(uuid4()), email='other@uni.edu')}"}
    pub = client.get(f"/api/v1/profiles/{user_id}", headers=other_headers)
    assert pub.status_code == 200
    pub_data = pub.json()["data"]
    assert pub_data["full_name"] == "Maya Patel"
    assert "email" not in pub_data

    # Unknown user returns 404
    missing = client.get(f"/api/v1/profiles/{uuid4()}", headers=other_headers)
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "PROFILE_NOT_FOUND"


def test_unknown_skill_id_rejected(client_and_db):
    client, _ = client_and_db
    headers = {"Authorization": f"Bearer {_token_for(str(uuid4()))}"}

    res = client.put(
        "/api/v1/skills/me",
        json={"teach": [{"skill_id": str(uuid4()), "proficiency_level": "intermediate"}], "learn": []},
        headers=headers,
    )
    assert res.status_code == 400
    assert res.json()["error"]["code"] == "UNKNOWN_SKILL_ID"
