"""PeerLoop v3 models: verified peer skill endorsements & topic-based Study Circles."""

from uuid import UUID

from sqlalchemy import (
    Boolean,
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


class SkillEndorsement(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "skill_endorsements"
    __table_args__ = (
        UniqueConstraint(
            "endorser_id",
            "endorsed_user_id",
            "skill_id",
            "session_id",
            name="uq_skill_endorsements_unique",
        ),
        CheckConstraint("endorser_id <> endorsed_user_id", name="ck_skill_endorsement_not_self"),
    )

    endorser_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    endorsed_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    skill_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("skills.id", ondelete="CASCADE"), nullable=False, index=True
    )
    session_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )


class StudyCircle(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "study_circles"

    name: Mapped[str] = mapped_column(String(120), nullable=False)
    slug: Mapped[str] = mapped_column(String(140), unique=True, nullable=False, index=True)
    topic: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    creator_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    is_public: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    member_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)


class StudyCircleMember(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "study_circle_members"
    __table_args__ = (
        UniqueConstraint("circle_id", "user_id", name="uq_study_circle_member_unique"),
        CheckConstraint("role IN ('owner', 'member')", name="ck_study_circle_member_role"),
    )

    circle_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("study_circles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="member")


class StudyCirclePost(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "study_circle_posts"

    circle_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("study_circles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    author_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    body: Mapped[str] = mapped_column(Text, nullable=False)
    session_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("sessions.id", ondelete="SET NULL"), nullable=True, index=True
    )
