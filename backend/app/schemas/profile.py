from datetime import datetime
from typing import List
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import LearningMode, LearningStyle, ProficiencyLevel, SkillType, TimeSlot


class SkillOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    slug: str
    category: str
    is_approved: bool


class UserSkillOut(BaseModel):
    skill_id: UUID
    name: str
    slug: str
    category: str
    skill_type: SkillType
    proficiency_level: ProficiencyLevel


class SkillSuggestIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    category: str = Field(default="General", min_length=2, max_length=60)

    @field_validator("name", "category")
    @classmethod
    def strip_text(cls, v: str) -> str:
        cleaned = " ".join(v.strip().split())
        if len(cleaned) < 2:
            raise ValueError("Must be at least 2 characters.")
        return cleaned


class UserSkillSelectionIn(BaseModel):
    skill_id: UUID
    proficiency_level: ProficiencyLevel = ProficiencyLevel.INTERMEDIATE


class UserSkillsUpdateIn(BaseModel):
    teach: List[UserSkillSelectionIn] = Field(default_factory=list, max_length=30)
    learn: List[UserSkillSelectionIn] = Field(default_factory=list, max_length=30)


class AvailabilitySlotIn(BaseModel):
    day_of_week: int = Field(..., ge=0, le=6)
    time_slot: TimeSlot


class AvailabilitySlotOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    day_of_week: int
    time_slot: TimeSlot


class ProfileUpdateIn(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    avatar_url: str | None = Field(default=None, max_length=500)
    college: str | None = Field(default=None, max_length=180)
    course_branch: str | None = Field(default=None, max_length=150)
    academic_year: str | None = Field(default=None, max_length=50)
    location: str | None = Field(default=None, max_length=120)
    bio: str | None = Field(default=None, max_length=800)
    preferred_language: str | None = Field(default=None, min_length=2, max_length=60)
    learning_mode: LearningMode | None = None
    learning_style: LearningStyle | None = None
    weekly_goal_hours: int | None = Field(default=None, ge=0, le=80)
    timezone: str | None = Field(default=None, min_length=2, max_length=64)
    availability: List[AvailabilitySlotIn] | None = Field(default=None, max_length=28)
    complete_onboarding: bool | None = None

    @field_validator("avatar_url")
    @classmethod
    def validate_avatar_url(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None
        cleaned = v.strip()
        if not (cleaned.startswith("https://") or cleaned.startswith("http://")):
            raise ValueError("Avatar URL must start with http:// or https://")
        return cleaned


class ProfileOut(BaseModel):
    user_id: UUID
    email: str | None = None
    full_name: str
    avatar_url: str | None = None
    college: str | None = None
    course_branch: str | None = None
    academic_year: str | None = None
    location: str | None = None
    bio: str | None = None
    preferred_language: str
    learning_mode: LearningMode
    learning_style: LearningStyle
    weekly_goal_hours: int
    timezone: str
    onboarding_completed: bool
    completion_percentage: int
    avg_rating: float
    review_count: int
    total_xp: int
    sessions_completed: int
    total_learning_minutes: int
    teach_skills: List[UserSkillOut]
    learn_skills: List[UserSkillOut]
    availability: List[AvailabilitySlotOut]
    updated_at: datetime


class PublicProfileOut(BaseModel):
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
    learning_style: LearningStyle
    weekly_goal_hours: int
    completion_percentage: int
    avg_rating: float
    review_count: int
    total_xp: int
    sessions_completed: int
    teach_skills: List[UserSkillOut]
    learn_skills: List[UserSkillOut]
    availability: List[AvailabilitySlotOut]


class PortfolioAchievementOut(BaseModel):
    code: str
    name: str
    description: str
    icon: str
    unlocked_at: datetime | None = None


class PortfolioReviewOut(BaseModel):
    reviewer_name: str
    rating: int
    comment: str | None = None
    created_at: datetime


class PublicPortfolioOut(BaseModel):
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
    learning_style: LearningStyle
    avg_rating: float
    review_count: int
    total_xp: int
    sessions_completed: int
    total_learning_hours: float
    current_streak_days: int
    longest_streak_days: int
    member_since: datetime
    teach_skills: List[UserSkillOut]
    learn_skills: List[UserSkillOut]
    achievements: List[PortfolioAchievementOut]
    recent_reviews: List[PortfolioReviewOut]
