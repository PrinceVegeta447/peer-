import logging
from collections.abc import Generator

from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.core.exceptions import AppError

logger = logging.getLogger("peerloop.db")

_engine: Engine | None = None
_session_factory: sessionmaker[Session] | None = None


def _normalize_database_url(url: str) -> str:
    """Ensure SQLAlchemy uses psycopg v3 when given a standard postgres:// URL."""
    trimmed = url.strip()
    if trimmed.startswith("postgres://"):
        return trimmed.replace("postgres://", "postgresql+psycopg://", 1)
    if trimmed.startswith("postgresql://") and "+psycopg" not in trimmed:
        return trimmed.replace("postgresql://", "postgresql+psycopg://", 1)
    return trimmed


def get_engine() -> Engine | None:
    """Lazily construct the SQLAlchemy engine when DATABASE_URL is configured."""
    global _engine, _session_factory
    if _engine is not None:
        return _engine

    settings = get_settings()
    if not settings.is_database_configured:
        return None

    normalized_url = _normalize_database_url(settings.DATABASE_URL)
    engine_kwargs: dict = {"pool_pre_ping": True}
    if normalized_url.startswith("sqlite"):
        engine_kwargs["connect_args"] = {"check_same_thread": False}
    else:
        engine_kwargs.update({"pool_size": 5, "max_overflow": 10})

    _engine = create_engine(normalized_url, **engine_kwargs)
    _session_factory = sessionmaker(autocommit=False, autoflush=False, bind=_engine)
    return _engine


def get_db() -> Generator[Session, None, None]:
    """Yield a database session per request, raising HTTP 503 if DB is unconfigured."""
    engine = get_engine()
    if engine is None or _session_factory is None:
        raise AppError(
            message="Database connection is not configured. Set DATABASE_URL in backend/.env.",
            status_code=503,
            code="DATABASE_NOT_CONFIGURED",
        )

    db = _session_factory()
    try:
        yield db
    finally:
        db.close()


def get_db_optional() -> Generator[Session | None, None, None]:
    """Yield a database session if configured, or None when DB env vars are absent."""
    engine = get_engine()
    if engine is None or _session_factory is None:
        yield None
        return

    db = _session_factory()
    try:
        yield db
    finally:
        db.close()


def check_database_status() -> str:
    """Return honest DB health state: 'connected', 'unconfigured', or 'unreachable'."""
    settings = get_settings()
    if not settings.is_database_configured:
        return "unconfigured"
    try:
        engine = get_engine()
        if engine is None:
            return "unconfigured"
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return "connected"
    except Exception as exc:
        logger.warning("Database health check failed: %s", exc.__class__.__name__)
        return "unreachable"
