from datetime import datetime
from typing import List
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.models.enums import NotificationType


class ConversationPeerOut(BaseModel):
    user_id: UUID
    full_name: str
    avatar_url: str | None = None
    college: str | None = None


class ConversationOut(BaseModel):
    id: UUID
    peer: ConversationPeerOut
    last_message_preview: str | None = None
    last_message_at: datetime | None = None
    unread_count: int = 0
    created_at: datetime


class MessageCreateIn(BaseModel):
    body: str = Field(..., min_length=1, max_length=2000)

    @field_validator("body")
    @classmethod
    def strip_non_empty(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Message cannot be empty.")
        return cleaned


class MessageOut(BaseModel):
    id: UUID
    conversation_id: UUID
    sender_id: UUID
    body: str
    read_at: datetime | None = None
    created_at: datetime


class NotificationOut(BaseModel):
    id: UUID
    type: NotificationType
    title: str
    body: str
    entity_type: str | None = None
    entity_id: UUID | None = None
    is_read: bool
    read_at: datetime | None = None
    created_at: datetime


class NotificationListOut(BaseModel):
    items: List[NotificationOut]
    unread_count: int
