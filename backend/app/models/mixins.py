from datetime import datetime, timezone
from enum import Enum
from typing import Type
from uuid import UUID, uuid4

from sqlalchemy import DateTime, Enum as SAEnum, Uuid
from sqlalchemy.orm import Mapped, mapped_column


def pg_enum(enum_cls: Type[Enum], name: str) -> SAEnum:
    """SQLAlchemy Enum that persists lowercase `.value` strings to match Alembic/PostgreSQL."""
    return SAEnum(
        enum_cls,
        name=name,
        values_callable=lambda obj: [member.value for member in obj],
    )


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class UUIDPrimaryKeyMixin:
    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )
