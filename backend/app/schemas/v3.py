from datetime import datetime
from typing import List
from uuid import UUID

from pydantic import BaseModel, Field, field_validator


# --- Skill Endorsements ---


class EndorsementCreateIn(BaseModel):
    endorsed_user_id: UUID
    skill_id: UUID
    session_id: UUID


class SkillEndorsementCountOut(BaseModel):
    skill_id: UUID
    skill_name: str
    endorsement_count: int
    endorsed_by_me: bool = False


class EndorsementOut(BaseModel):
    id: UUID
    endorser_id: UUID
    endorsed_user_id: UUID
    skill_id: UUID
    skill_name: str
    session_id: UUID
    created_at: datetime


# --- Study Circles ---


class CircleCreateIn(BaseModel):
    name: str = Field(..., min_length=3, max_length=120)
    topic: str = Field(..., min_length=2, max_length=80)
    description: str | None = Field(default=None, max_length=1000)
    is_public: bool = True

    @field_validator("name", "topic")
    @classmethod
    def clean_text(cls, v: str) -> str:
        cleaned = " ".join(v.strip().split())
        if len(cleaned) < 2:
            raise ValueError("Must be at least 2 characters.")
        return cleaned


class CircleMemberOut(BaseModel):
    user_id: UUID
    full_name: str
    avatar_url: str | None = None
    college: str | None = None
    role: str
    joined_at: datetime


class CirclePostCreateIn(BaseModel):
    body: str = Field(..., min_length=2, max_length=2000)
    session_id: UUID | None = None

    @field_validator("body")
    @classmethod
    def strip_body(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Post must be at least 2 characters.")
        return cleaned


class CirclePostOut(BaseModel):
    id: UUID
    circle_id: UUID
    author_id: UUID
    author_name: str
    author_avatar_url: str | None = None
    body: str
    session_id: UUID | None = None
    session_title: str | None = None
    created_at: datetime


class CircleSummaryOut(BaseModel):
    id: UUID
    name: str
    slug: str
    topic: str
    description: str | None = None
    creator_id: UUID
    creator_name: str
    is_public: bool
    member_count: int
    post_count: int
    is_member: bool
    my_role: str | None = None
    created_at: datetime


class CircleDetailOut(CircleSummaryOut):
    members: List[CircleMemberOut]
    posts: List[CirclePostOut]
