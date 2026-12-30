from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.core.config import Settings, get_settings
from app.db.base import Base
from app.main import create_application
from app.middleware.security import RateLimitMiddleware
from app.models.collaboration import Connection, LearningSession
from app.models.gamification import Review
from app.models.user import Skill, User
from scripts.seed_demo_data import seed_database


def test_security_headers_attached(monkeypatch):
    monkeypatch.setattr(
        "app.middleware.security.get_settings",
        lambda: Settings(ENVIRONMENT="production"),
    )
    app = create_application()
    client = TestClient(app)

    res = client.get("/health")
    assert res.status_code == 200
    assert res.headers["X-Content-Type-Options"] == "nosniff"
    assert res.headers["X-Frame-Options"] == "DENY"
    assert res.headers["Referrer-Policy"] == "strict-origin-when-cross-origin"
    assert res.headers["Cross-Origin-Opener-Policy"] == "same-origin"
    assert res.headers["X-Permitted-Cross-Domain-Policies"] == "none"
    assert "max-age=31536000" in res.headers["Strict-Transport-Security"]


def test_rate_limiter_blocks_excessive_mutating_requests(monkeypatch):
    monkeypatch.setattr(
        "app.middleware.security.get_settings",
        lambda: Settings(ENVIRONMENT="production", RATE_LIMIT_ENABLED=True, RATE_LIMIT_PER_MINUTE=2),
    )

    from fastapi import FastAPI

    mini = FastAPI()
    mini.add_middleware(RateLimitMiddleware, window_seconds=60)

    @mini.post("/api/v1/echo")
    def echo():
        return {"ok": True}

    @mini.get("/api/v1/profiles/{user_id}/portfolio")
    def portfolio(user_id: str):
        return {"user_id": user_id}

    client = TestClient(mini)
    r1 = client.post("/api/v1/echo", headers={"X-Forwarded-For": "1.2.3.4, 10.0.0.1"})
    assert r1.status_code == 200
    assert r1.headers["X-RateLimit-Limit"] == "2"
    assert r1.headers["X-RateLimit-Remaining"] == "1"

    assert client.post("/api/v1/echo", headers={"X-Forwarded-For": "1.2.3.4"}).status_code == 200
    limited = client.post("/api/v1/echo", headers={"X-Forwarded-For": "1.2.3.4"})
    assert limited.status_code == 429
    assert limited.json()["error"]["code"] == "RATE_LIMIT_EXCEEDED"
    assert "Retry-After" in limited.headers
    assert limited.headers["X-RateLimit-Remaining"] == "0"

    # A different client IP behind the same reverse proxy is NOT blocked
    other_ip = client.post("/api/v1/echo", headers={"X-Forwarded-For": "5.6.7.8"})
    assert other_ip.status_code == 200

    # Public portfolio GET endpoint is also rate-limited
    assert client.get("/api/v1/profiles/abc/portfolio", headers={"X-Forwarded-For": "9.9.9.9"}).status_code == 200
    assert client.get("/api/v1/profiles/abc/portfolio", headers={"X-Forwarded-For": "9.9.9.9"}).status_code == 200
    assert client.get("/api/v1/profiles/abc/portfolio", headers={"X-Forwarded-For": "9.9.9.9"}).status_code == 429


def test_seed_demo_data_is_idempotent_and_marks_demo_users():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    with SessionLocal() as db:
        first = seed_database(db)
        assert first["created_demo_users"] == 24
        assert first["total_skills"] >= 30
        assert first["created_sessions"] == 5

        # Running a second time creates zero duplicates
        second = seed_database(db)
        assert second["created_demo_users"] == 0
        assert second["created_sessions"] == 0

        demo_count = db.scalar(select(func.count(User.id)).where(User.is_demo.is_(True)))
        skill_count = db.scalar(select(func.count(Skill.id)))
        conn_count = db.scalar(select(func.count(Connection.id)))
        sess_count = db.scalar(select(func.count(LearningSession.id)))
        rev_count = db.scalar(select(func.count(Review.id)))

        assert demo_count == 24
        assert skill_count >= 30
        assert conn_count >= 8
        assert sess_count == 5
        assert rev_count >= 3
