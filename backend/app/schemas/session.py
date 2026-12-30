from datetime import datetime, timezone
from typing import List, Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.models.enums import LearningMode, RequestStatus, SessionParticipantRole, SessionStatus


class SessionCreateIn(BaseModel):
    title: str = Field(..., min_length=3, max_length=160)
    topic: str = Field(..., min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=2000)
    skill_id: UUID | None = None
    scheduled_at: datetime
    duration_minutes: int = Field(default=60, ge=15, le=480)
    meeting_link: str | None = Field(default=None, max_length=500)
    learning_mode: LearningMode = LearningMode.ONLINE
    max_participants: int = Field(default=2, ge=2, le=50)
    invite_user_ids: List[UUID] = Field(default_factory=list, max_length=20)

    @field_validator("scheduled_at")
    @classmethod
    def require_tz_or_utc(cls, v: datetime) -> datetime:
        if v.tzinfo is None:
            return v.replace(tzinfo=timezone.utc)
        return v.astimezone(timezone.utc)

    @field_validator("meeting_link")
    @classmethod
    def validate_link(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None
        cleaned = v.strip()
        if not (cleaned.startswith("https://") or cleaned.startswith("http://")):
            raise ValueError("Meeting link must start with http:// or https://")
        return cleaned


class SessionUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=160)
    topic: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=2000)
    scheduled_at: datetime | None = None
    duration_minutes: int | None = Field(default=None, ge=15, le=480)
    meeting_link: str | None = Field(default=None, max_length=500)
    learning_mode: LearningMode | None = None
    max_participants: int | None = Field(default=None, ge=2, le=50)

    @field_validator("scheduled_at")
    @classmethod
    def require_tz_or_utc(cls, v: datetime | None) -> datetime | None:
        if v is None:
            return None
        return v.replace(tzinfo=timezone.utc) if v.tzinfo is None else v.astimezone(timezone.utc)

    @field_validator("meeting_link")
    @classmethod
    def validate_link(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None
        cleaned = v.strip()
        if not (cleaned.startswith("https://") or cleaned.startswith("http://")):
            raise ValueError("Meeting link must start with http:// or https://")
        return cleaned


class SessionJoinRequestIn(BaseModel):
    message: str | None = Field(default=None, max_length=400)


class SessionRequestActionIn(BaseModel):
    action: Literal["accept", "reject"]


class SessionInviteBatchIn(BaseModel):
    user_ids: List[UUID] = Field(..., min_length=1, max_length=20)
    auto_expand_capacity: bool = True


class SessionInviteBatchOut(BaseModel):
    added_count: int
    already_joined_count: int
    session: "SessionOut"


class SessionUserMiniOut(BaseModel):
    user_id: UUID
    full_name: str
    avatar_url: str | None = None
    college: str | None = None


class SessionParticipantOut(BaseModel):
    user_id: UUID
    full_name: str
    avatar_url: str | None = None
    college: str | None = None
    role: SessionParticipantRole
    joined_at: datetime


class SessionRequestOut(BaseModel):
    id: UUID
    session_id: UUID
    requester: SessionUserMiniOut
    message: str | None = None
    status: RequestStatus
    created_at: datetime


class SessionOut(BaseModel):
    id: UUID
    host_id: UUID
    host: SessionUserMiniOut
    skill_id: UUID | None = None
    skill_name: str | None = None
    title: str
    description: str | None = None
    topic: str
    scheduled_at: datetime
    duration_minutes: int
    meeting_link: str | None = None
    learning_mode: LearningMode
    max_participants: int
    status: SessionStatus
    participant_count: int
    is_participant: bool
    is_host: bool
    my_request_status: RequestStatus | None = None
    participants: List[SessionParticipantOut]
    requests: List[SessionRequestOut] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class SessionRoomOut(BaseModel):
    session_id: UUID
    title: str
    topic: str
    provider: Literal["webrtc", "daily"]
    room_name: str
    room_url: str | None = None
    domain: str | None = None
    token: str | None = None
    ice_servers: List[dict] = Field(default_factory=list)
    display_name: str
    scheduled_at: datetime
    duration_minutes: int
    is_host: bool
    external_meeting_link: str | None = None
    status: SessionStatus
    participants: List[SessionParticipantOut]
