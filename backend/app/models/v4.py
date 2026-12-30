"""PeerLoop v4 models: cloud-saved session snapshots & mock interview scorecards."""

from uuid import UUID

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class SessionSnapshot(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "session_snapshots"
    __table_args__ = (
        UniqueConstraint("session_id", "kind", name="uq_session_snapshot_kind"),
        CheckConstraint(
            "kind IN ('notes', 'whiteboard', 'code', 'kanban')",
            name="ck_session_snapshot_kind",
        ),
    )

    session_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    kind: Mapped[str] = mapped_column(String(24), nullable=False)
    payload_json: Mapped[str] = mapped_column(Text, nullable=False)
    updated_by_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class MockInterviewScorecard(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "mock_interview_scorecards"
    __table_args__ = (
        CheckConstraint("interviewer_id <> candidate_id", name="ck_interview_not_self"),
        CheckConstraint(
            "communication BETWEEN 1 AND 5 AND problem_solving BETWEEN 1 AND 5 "
            "AND code_quality BETWEEN 1 AND 5 AND technical_depth BETWEEN 1 AND 5",
            name="ck_interview_ratings_range",
        ),
        CheckConstraint(
            "recommendation IN ('strong_hire', 'hire', 'leaning_hire', 'needs_practice')",
            name="ck_interview_recommendation",
        ),
    )

    session_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    interviewer_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    candidate_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    role_track: Mapped[str] = mapped_column(String(40), nullable=False, default="DSA")
    problem_title: Mapped[str] = mapped_column(String(160), nullable=False)
    communication: Mapped[int] = mapped_column(Integer, nullable=False)
    problem_solving: Mapped[int] = mapped_column(Integer, nullable=False)
    code_quality: Mapped[int] = mapped_column(Integer, nullable=False)
    technical_depth: Mapped[int] = mapped_column(Integer, nullable=False)
    strengths: Mapped[str | None] = mapped_column(Text, nullable=True)
    improvements: Mapped[str | None] = mapped_column(Text, nullable=True)
    recommendation: Mapped[str] = mapped_column(String(30), nullable=False, default="leaning_hire")
