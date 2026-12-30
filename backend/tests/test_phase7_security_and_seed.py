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


def test_security_headers_attached():
    app = create_application()
    app.dependency_overrides[get_settings] = lambda: Settings(ENVIRONMENT="test")
    client = TestClient(app)

    res = client.get("/health")
    assert res.status_code == 200
    assert res.headers["X-Content-Type-Options"] == "nosniff"
    assert res.headers["X-Frame-Options"] == "DENY"
    assert res.headers["Referrer-Policy"] == "strict-origin-when-cross-origin"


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

    client = TestClient(mini)
    assert client.post("/api/v1/echo").status_code == 200
    assert client.post("/api/v1/echo").status_code == 200
    limited = client.post("/api/v1/echo")
    assert limited.status_code == 429
    assert limited.json()["error"]["code"] == "RATE_LIMIT_EXCEEDED"
    assert "Retry-After" in limited.headers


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
