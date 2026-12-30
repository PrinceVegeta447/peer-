from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.enums import LearningMode, RequestStatus, SessionParticipantRole, SessionStatus
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class ConnectionRequest(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "connection_requests"
    __table_args__ = (
        CheckConstraint("sender_id <> recipient_id", name="ck_conn_req_not_self"),
        Index("ix_conn_req_recipient_status", "recipient_id", "status"),
        Index("ix_conn_req_sender_status", "sender_id", "status"),
    )

    sender_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    recipient_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    message: Mapped[str | None] = mapped_column(String(400), nullable=True)
    status: Mapped[RequestStatus] = mapped_column(
        SAEnum(RequestStatus, name="request_status_enum"),
        nullable=False,
        default=RequestStatus.PENDING,
        index=True,
    )
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Connection(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "connections"
    __table_args__ = (
        UniqueConstraint("user_a_id", "user_b_id", name="uq_connections_pair"),
        CheckConstraint("user_a_id <> user_b_id", name="ck_connections_not_self"),
    )

    # Stored in canonical sorted order (user_a_id < user_b_id) by connection_service
    user_a_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_b_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )


class LearningSession(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "sessions"
    __table_args__ = (
        CheckConstraint("duration_minutes >= 15 AND duration_minutes <= 480", name="ck_sessions_duration"),
        CheckConstraint("max_participants >= 2 AND max_participants <= 50", name="ck_sessions_max_participants"),
        Index("ix_sessions_status_scheduled", "status", "scheduled_at"),
    )

    host_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    skill_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("skills.id", ondelete="SET NULL"), nullable=True, index=True
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    topic: Mapped[str] = mapped_column(String(120), nullable=False)
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=60)
    meeting_link: Mapped[str | None] = mapped_column(String(500), nullable=True)
    learning_mode: Mapped[LearningMode] = mapped_column(
        SAEnum(LearningMode, name="learning_mode_enum"),
        nullable=False,
        default=LearningMode.ONLINE,
    )
    max_participants: Mapped[int] = mapped_column(Integer, nullable=False, default=2)
    status: Mapped[SessionStatus] = mapped_column(
        SAEnum(SessionStatus, name="session_status_enum"),
        nullable=False,
        default=SessionStatus.SCHEDULED,
    )

    participants: Mapped[list["SessionParticipant"]] = relationship(
        back_populates="session", cascade="all, delete-orphan"
    )
    requests: Mapped[list["SessionRequest"]] = relationship(
        back_populates="session", cascade="all, delete-orphan"
    )


class SessionParticipant(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "session_participants"
    __table_args__ = (
        UniqueConstraint("session_id", "user_id", name="uq_session_participants_unique"),
    )

    session_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    role: Mapped[SessionParticipantRole] = mapped_column(
        SAEnum(SessionParticipantRole, name="session_participant_role_enum"),
        nullable=False,
        default=SessionParticipantRole.PARTICIPANT,
    )

    session: Mapped["LearningSession"] = relationship(back_populates="participants")


class SessionRequest(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "session_requests"
    __table_args__ = (
        UniqueConstraint("session_id", "requester_id", name="uq_session_requests_unique"),
    )

    session_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    requester_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    message: Mapped[str | None] = mapped_column(String(400), nullable=True)
    status: Mapped[RequestStatus] = mapped_column(
        SAEnum(RequestStatus, name="request_status_enum"),
        nullable=False,
        default=RequestStatus.PENDING,
        index=True,
    )

    session: Mapped["LearningSession"] = relationship(back_populates="requests")
