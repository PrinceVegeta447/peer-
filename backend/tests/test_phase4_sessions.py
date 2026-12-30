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

TEST_SECRET = "phase4-test-supabase-jwt-secret-key-32chars"
TEST_ISSUER_BASE = "https://phase4-example.supabase.co"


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


def test_session_lifecycle_authorization_and_xp(client):
    host_id, peer_id, stranger_id = [str(uuid4()) for _ in range(3)]
    host_h = _headers(host_id, "host@uni.edu", "Host")
    peer_h = _headers(peer_id, "peer@uni.edu", "Peer")
    stranger_h = _headers(stranger_id, "stranger@uni.edu", "Stranger")

    client.get("/api/v1/auth/me", headers=host_h)
    client.get("/api/v1/auth/me", headers=peer_h)
    client.get("/api/v1/auth/me", headers=stranger_h)

    future_dt = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()

    # Inviting a non-connected user directly is forbidden
    bad_invite = client.post(
        "/api/v1/sessions",
        json={
            "title": "Async Python Deep Dive",
            "topic": "Python",
            "scheduled_at": future_dt,
            "duration_minutes": 60,
            "invite_user_ids": [peer_id],
        },
        headers=host_h,
    )
    assert bad_invite.status_code == 403

    # Create open session with private meeting link
    created = client.post(
        "/api/v1/sessions",
        json={
            "title": "Async Python Deep Dive",
            "topic": "Python",
            "scheduled_at": future_dt,
            "duration_minutes": 60,
            "meeting_link": "https://meet.example.com/private-room",
            "max_participants": 3,
        },
        headers=host_h,
    )
    assert created.status_code == 201
    sid = created.json()["data"]["id"]

    # Non-participant MUST NOT see private meeting_link
    stranger_view = client.get(f"/api/v1/sessions/{sid}", headers=stranger_h)
    assert stranger_view.status_code == 200
    assert stranger_view.json()["data"]["meeting_link"] is None

    # Peer requests to join
    join_res = client.post(f"/api/v1/sessions/{sid}/join", json={"message": "Would love to join!"}, headers=peer_h)
    assert join_res.status_code == 200
    assert join_res.json()["data"]["my_request_status"] == "pending"

    # Host inspects request and accepts
    host_detail = client.get(f"/api/v1/sessions/{sid}", headers=host_h).json()["data"]
    assert len(host_detail["requests"]) == 1
    req_id = host_detail["requests"][0]["id"]

    # Non-host cannot accept
    bad_accept = client.patch(
        f"/api/v1/sessions/{sid}/requests/{req_id}",
        json={"action": "accept"},
        headers=stranger_h,
    )
    assert bad_accept.status_code == 403

    ok_accept = client.patch(
        f"/api/v1/sessions/{sid}/requests/{req_id}",
        json={"action": "accept"},
        headers=host_h,
    )
    assert ok_accept.status_code == 200

    # Accepted participant can now see meeting_link
    peer_view = client.get(f"/api/v1/sessions/{sid}", headers=peer_h).json()["data"]
    assert peer_view["meeting_link"] == "https://meet.example.com/private-room"
    assert peer_view["participant_count"] == 2

    # Non-host cannot complete
    assert client.post(f"/api/v1/sessions/{sid}/complete", headers=peer_h).status_code == 403

    # Host completes session -> host gets 50+30=80 XP, peer gets 50 XP
    comp = client.post(f"/api/v1/sessions/{sid}/complete", headers=host_h)
    assert comp.status_code == 200
    assert comp.json()["data"]["status"] == "completed"

    host_profile = client.get("/api/v1/profiles/me", headers=host_h).json()["data"]
    peer_profile = client.get("/api/v1/profiles/me", headers=peer_h).json()["data"]
    assert host_profile["total_xp"] == 80
    assert peer_profile["total_xp"] == 50
    assert peer_profile["sessions_completed"] == 1
    assert peer_profile["total_learning_minutes"] == 60

    # Double complete rejected
    assert client.post(f"/api/v1/sessions/{sid}/complete", headers=host_h).status_code == 409


def test_session_room_authorization_and_unguessable_names(client):
    host_id, peer_id, stranger_id = [str(uuid4()) for _ in range(3)]
    host_h = _headers(host_id, "rhost@uni.edu", "Room Host")
    peer_h = _headers(peer_id, "rpeer@uni.edu", "Room Peer")
    stranger_h = _headers(stranger_id, "rstranger@uni.edu", "Stranger")

    for h in (host_h, peer_h, stranger_h):
        client.get("/api/v1/auth/me", headers=h)

    future_dt = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    sid1 = client.post(
        "/api/v1/sessions",
        json={"title": "Room Test 1", "topic": "React", "scheduled_at": future_dt, "duration_minutes": 45},
        headers=host_h,
    ).json()["data"]["id"]
    sid2 = client.post(
        "/api/v1/sessions",
        json={"title": "Room Test 2", "topic": "Python", "scheduled_at": future_dt, "duration_minutes": 45},
        headers=host_h,
    ).json()["data"]["id"]

    # Non-participant cannot enter room
    assert client.get(f"/api/v1/sessions/{sid1}/room", headers=stranger_h).status_code == 403

    # Host gets native PeerLoop WebRTC room with unpredictable name and STUN servers
    room1 = client.get(f"/api/v1/sessions/{sid1}/room", headers=host_h)
    assert room1.status_code == 200
    r1 = room1.json()["data"]
    assert r1["provider"] == "webrtc"
    assert r1["room_name"].startswith("PeerLoop-")
    assert len(r1["ice_servers"]) >= 1

    # Distinct sessions get distinct room names
    r2 = client.get(f"/api/v1/sessions/{sid2}/room", headers=host_h).json()["data"]
    assert r1["room_name"] != r2["room_name"]

    # Cancelled session room is closed (409)
    assert client.post(f"/api/v1/sessions/{sid2}/cancel", headers=host_h).status_code == 200
    assert client.get(f"/api/v1/sessions/{sid2}/room", headers=host_h).status_code == 409

    # Accepted participant can enter room
    client.post(f"/api/v1/sessions/{sid1}/join", json={}, headers=peer_h)
    req_id = client.get(f"/api/v1/sessions/{sid1}", headers=host_h).json()["data"]["requests"][0]["id"]
    client.patch(f"/api/v1/sessions/{sid1}/requests/{req_id}", json={"action": "accept"}, headers=host_h)
    peer_room = client.get(f"/api/v1/sessions/{sid1}/room", headers=peer_h)
    assert peer_room.status_code == 200
    assert peer_room.json()["data"]["room_name"] == r1["room_name"]


def test_batch_invite_multiple_members_and_auto_expand(client):
    host_id, p1_id, p2_id, stranger_id = [str(uuid4()) for _ in range(4)]
    host_h = _headers(host_id, "bhost@uni.edu", "Host")
    p1_h = _headers(p1_id, "bp1@uni.edu", "Peer 1")
    p2_h = _headers(p2_id, "bp2@uni.edu", "Peer 2")
    stranger_h = _headers(stranger_id, "bstr@uni.edu", "Stranger")

    for h in (host_h, p1_h, p2_h, stranger_h):
        client.get("/api/v1/auth/me", headers=h)

    # Connect host with both p1 and p2
    for pid, ph in ((p1_id, p1_h), (p2_id, p2_h)):
        rid = client.post("/api/v1/connections/request", json={"recipient_id": pid}, headers=host_h).json()["data"]["id"]
        client.patch(f"/api/v1/connections/requests/{rid}", json={"action": "accept"}, headers=ph)

    # Create session with max_participants=2
    future_dt = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
    sid = client.post(
        "/api/v1/sessions",
        json={"title": "Group Study", "topic": "DSA", "scheduled_at": future_dt, "max_participants": 2},
        headers=host_h,
    ).json()["data"]["id"]

    # Non-host cannot batch invite
    assert client.post(f"/api/v1/sessions/{sid}/invite", json={"user_ids": [p1_id]}, headers=p1_h).status_code == 403

    # Cannot invite non-connected user
    assert client.post(f"/api/v1/sessions/{sid}/invite", json={"user_ids": [stranger_id]}, headers=host_h).status_code == 403

    # Batch invite BOTH p1 and p2 -> auto-expands max_participants to 3!
    res = client.post(
        f"/api/v1/sessions/{sid}/invite",
        json={"user_ids": [p1_id, p2_id], "auto_expand_capacity": True},
        headers=host_h,
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["added_count"] == 2
    assert data["already_joined_count"] == 0
    assert data["session"]["participant_count"] == 3
    assert data["session"]["max_participants"] == 3

    # Re-inviting is idempotent
    res2 = client.post(
        f"/api/v1/sessions/{sid}/invite",
        json={"user_ids": [p1_id, p2_id]},
        headers=host_h,
    )
    assert res2.status_code == 200
    assert res2.json()["data"]["added_count"] == 0
    assert res2.json()["data"]["already_joined_count"] == 2

    # Both newly invited members can enter the room
    assert client.get(f"/api/v1/sessions/{sid}/room", headers=p1_h).status_code == 200
    assert client.get(f"/api/v1/sessions/{sid}/room", headers=p2_h).status_code == 200
