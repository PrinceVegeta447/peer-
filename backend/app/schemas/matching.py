from datetime import datetime
from typing import List, Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.enums import LearningMode, RequestStatus, TimeSlot
from app.schemas.profile import AvailabilitySlotOut, UserSkillOut

MatchMode = Literal["skill_exchange", "study_partner"]
ConnectionRelation = Literal["none", "connected", "pending_sent", "pending_received"]


class ScoreBreakdown(BaseModel):
    skills_score: int
    availability_score: int
    language_score: int
    preference_score: int
    completeness_score: int


class MatchStudentOut(BaseModel):
    user_id: UUID
    full_name: str
    avatar_url: str | None = None
    college: str | None = None
    course_branch: str | None = None
    academic_year: str | None = None
    location: str | None = None
    bio: str | None = None
    preferred_language: str
    learning_mode: LearningMode
    avg_rating: float
    review_count: int
    total_xp: int
    sessions_completed: int
    completion_percentage: int
    teach_skills: List[UserSkillOut]
    learn_skills: List[UserSkillOut]
    availability: List[AvailabilitySlotOut]

    mode: MatchMode
    compatibility_score: int
    score_breakdown: ScoreBreakdown
    match_reasons: List[str]
    shared_interests: List[str]
    they_can_teach_me: List[str]
    i_can_teach_them: List[str]
    connection_status: ConnectionRelation = "none"
    connection_request_id: UUID | None = None
    connection_id: UUID | None = None


class PaginatedMatchesOut(BaseModel):
    items: List[MatchStudentOut]
    total: int
    page: int
    page_size: int
    total_pages: int


class ConnectionRequestCreateIn(BaseModel):
    recipient_id: UUID
    message: str | None = Field(default=None, max_length=400)


class ConnectionRequestActionIn(BaseModel):
    action: Literal["accept", "reject", "cancel"]


class PeerSummaryOut(BaseModel):
    user_id: UUID
    full_name: str
    avatar_url: str | None = None
    college: str | None = None
    course_branch: str | None = None
    location: str | None = None
    avg_rating: float
    total_xp: int
    teach_skills: List[UserSkillOut]
    learn_skills: List[UserSkillOut]


class ConnectionRequestOut(BaseModel):
    id: UUID
    sender_id: UUID
    recipient_id: UUID
    message: str | None = None
    status: RequestStatus
    created_at: datetime
    responded_at: datetime | None = None
    peer: PeerSummaryOut


class ConnectionRequestsListOut(BaseModel):
    incoming: List[ConnectionRequestOut]
    outgoing: List[ConnectionRequestOut]


class ConnectionOut(BaseModel):
    id: UUID
    connected_at: datetime
    peer: PeerSummaryOut


class DiscoveryFilterParams(BaseModel):
    q: str | None = None
    skill: str | None = None
    college: str | None = None
    language: str | None = None
    location: str | None = None
    availability: TimeSlot | None = None
    learning_mode: LearningMode | None = None
    sort: Literal["compatibility", "rating", "recent"] = "compatibility"
    mode: MatchMode = "skill_exchange"
    page: int = 1
    page_size: int = 12
