from datetime import datetime, timedelta, timezone
from uuid import uuid4

import jwt
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import create_application

TEST_SECRET = "test-supabase-jwt-secret-key-for-unit-tests-only-32chars"
TEST_ISSUER_BASE = "https://example-project.supabase.co"


def _make_test_settings(
    *,
    supabase_jwt_secret: str = TEST_SECRET,
    supabase_url: str = TEST_ISSUER_BASE,
    database_url: str = "",
) -> Settings:
    return Settings(
        SUPABASE_URL=supabase_url,
        SUPABASE_JWKS_URL="",
        SUPABASE_JWT_SECRET=supabase_jwt_secret,
        DATABASE_URL=database_url,
        ENVIRONMENT="test",
    )


def _create_hs256_token(
    *,
    sub: str,
    email: str = "student@peerloop.test",
    full_name: str = "Maya Patel",
    expires_delta: timedelta = timedelta(hours=1),
    secret: str = TEST_SECRET,
    audience: str = "authenticated",
    issuer: str = f"{TEST_ISSUER_BASE}/auth/v1",
) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": sub,
        "email": email,
        "aud": audience,
        "iss": issuer,
        "role": "authenticated",
        "iat": int(now.timestamp()),
        "exp": int((now + expires_delta).timestamp()),
        "user_metadata": {"full_name": full_name, "email_verified": True},
    }
    return jwt.encode(payload, secret, algorithm="HS256")


def test_health_endpoint_reports_unconfigured_state_honestly():
    app = create_application()
    app.dependency_overrides[get_settings] = lambda: _make_test_settings(
        supabase_jwt_secret="", supabase_url="", database_url=""
    )
    client = TestClient(app)
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["data"]["service"] == "PeerLoop API"
    assert "X-Request-ID" in res.headers


def test_auth_me_requires_bearer_token():
    app = create_application()
    app.dependency_overrides[get_settings] = _make_test_settings
    client = TestClient(app)

    res = client.get("/api/v1/auth/me")
    assert res.status_code == 401
    assert res.json()["success"] is False
    assert res.json()["error"]["code"] == "MISSING_TOKEN"


def test_auth_me_returns_verified_user_identity():
    user_id = str(uuid4())
    token = _create_hs256_token(sub=user_id, email="alex@uni.edu", full_name="Alex Kim")

    app = create_application()
    app.dependency_overrides[get_settings] = _make_test_settings
    client = TestClient(app)

    res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["id"] == user_id
    assert data["email"] == "alex@uni.edu"
    assert data["full_name"] == "Alex Kim"
    assert data["email_verified"] is True
    assert data["onboarding_completed"] is False


def test_auth_me_rejects_expired_token():
    token = _create_hs256_token(sub=str(uuid4()), expires_delta=timedelta(minutes=-5))
    app = create_application()
    app.dependency_overrides[get_settings] = _make_test_settings
    client = TestClient(app)

    res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "TOKEN_EXPIRED"


def test_auth_me_rejects_invalid_signature():
    token = _create_hs256_token(sub=str(uuid4()), secret="wrong-secret-key-0123456789abcdef")
    app = create_application()
    app.dependency_overrides[get_settings] = _make_test_settings
    client = TestClient(app)

    res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "INVALID_TOKEN"


def test_auth_me_rejects_unsigned_token():
    token = jwt.encode(
        {"sub": str(uuid4()), "exp": int((datetime.now(timezone.utc) + timedelta(hours=1)).timestamp())},
        key=None,
        algorithm="none",
    )
    app = create_application()
    app.dependency_overrides[get_settings] = _make_test_settings
    client = TestClient(app)

    res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "INVALID_TOKEN_ALG"


def test_auth_me_returns_503_when_auth_not_configured():
    app = create_application()
    app.dependency_overrides[get_settings] = lambda: _make_test_settings(
        supabase_jwt_secret="", supabase_url=""
    )
    client = TestClient(app)

    res = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer any.fake.token"})
    assert res.status_code == 503
    assert res.json()["error"]["code"] == "AUTH_NOT_CONFIGURED"


def test_auth_me_allows_minor_clock_skew_on_iat():
    user_id = str(uuid4())
    now = datetime.now(timezone.utc)
    token = jwt.encode(
        {
            "sub": user_id,
            "email": "skew@uni.edu",
            "aud": "authenticated",
            "iss": f"{TEST_ISSUER_BASE}/auth/v1",
            "role": "authenticated",
            "iat": int((now + timedelta(seconds=5)).timestamp()),
            "exp": int((now + timedelta(hours=1)).timestamp()),
            "user_metadata": {"full_name": "Skew User", "email_verified": True},
        },
        TEST_SECRET,
        algorithm="HS256",
    )
    app = create_application()
    app.dependency_overrides[get_settings] = _make_test_settings
    client = TestClient(app)

    res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    assert res.json()["data"]["id"] == user_id
