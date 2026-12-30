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

TEST_SECRET = "phase5-test-supabase-jwt-secret-key-32chars"
TEST_ISSUER_BASE = "https://phase5-example.supabase.co"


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


def test_messaging_authorization_read_receipts_and_notifications(client):
    alice_id, bob_id, eve_id = [str(uuid4()) for _ in range(3)]
    alice_h = _headers(alice_id, "alice@uni.edu", "Alice")
    bob_h = _headers(bob_id, "bob@uni.edu", "Bob")
    eve_h = _headers(eve_id, "eve@uni.edu", "Eve")

    for h in (alice_h, bob_h, eve_h):
        client.get("/api/v1/auth/me", headers=h)

    # Cannot message non-connected user
    blocked = client.post(f"/api/v1/conversations/with/{bob_id}", headers=alice_h)
    assert blocked.status_code == 403

    # Connect Alice & Bob
    req_id = client.post(
        "/api/v1/connections/request",
        json={"recipient_id": bob_id},
        headers=alice_h,
    ).json()["data"]["id"]
    client.patch(f"/api/v1/connections/requests/{req_id}", json={"action": "accept"}, headers=bob_h)

    # Open conversation
    conv = client.post(f"/api/v1/conversations/with/{bob_id}", headers=alice_h)
    assert conv.status_code == 200
    cid = conv.json()["data"]["id"]

    # Stranger cannot read or send messages
    assert client.get(f"/api/v1/conversations/{cid}/messages", headers=eve_h).status_code == 403
    assert client.post(
        f"/api/v1/conversations/{cid}/messages", json={"body": "Sneaky"}, headers=eve_h
    ).status_code == 403

    # Alice sends a message
    sent = client.post(
        f"/api/v1/conversations/{cid}/messages",
        json={"body": "Hey Bob! Ready for Python ↔ UI/UX tonight?"},
        headers=alice_h,
    )
    assert sent.status_code == 201

    # Bob sees unread_count = 1 in conversation list
    bob_convs = client.get("/api/v1/conversations", headers=bob_h).json()["data"]
    assert len(bob_convs) == 1
    assert bob_convs[0]["unread_count"] == 1

    # Bob reads messages -> marks read_at and resets unread_count
    msgs = client.get(f"/api/v1/conversations/{cid}/messages", headers=bob_h).json()["data"]
    assert len(msgs) == 1
    assert msgs[0]["read_at"] is not None
    assert client.get("/api/v1/conversations", headers=bob_h).json()["data"][0]["unread_count"] == 0

    # Notifications check (Bob got connection_request + new_message)
    bob_notes = client.get("/api/v1/notifications", headers=bob_h).json()["data"]
    assert bob_notes["unread_count"] >= 2
    first_nid = bob_notes["items"][0]["id"]

    # Eve cannot mark Bob's notification read
    assert client.patch(f"/api/v1/notifications/{first_nid}/read", headers=eve_h).status_code == 403

    # Bob marks one read, then all read
    assert client.patch(f"/api/v1/notifications/{first_nid}/read", headers=bob_h).status_code == 200
    assert client.post("/api/v1/notifications/read-all", headers=bob_h).status_code == 200
    assert client.get("/api/v1/notifications", headers=bob_h).json()["data"]["unread_count"] == 0
