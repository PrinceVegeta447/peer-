from datetime import datetime
from typing import List
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.enums import XPReason
from app.schemas.matching import MatchStudentOut
from app.schemas.messaging import ConversationOut, NotificationOut
from app.schemas.session import SessionOut


class ReviewCreateIn(BaseModel):
    session_id: UUID
    reviewee_id: UUID
    rating: int = Field(..., ge=1, le=5)
    comment: str | None = Field(default=None, max_length=1500)


class ReviewOut(BaseModel):
    id: UUID
    session_id: UUID
    reviewer_id: UUID
    reviewer_name: str
    reviewer_avatar_url: str | None = None
    reviewee_id: UUID
    rating: int
    comment: str | None = None
    created_at: datetime


class UserReviewsOut(BaseModel):
    user_id: UUID
    avg_rating: float
    review_count: int
    items: List[ReviewOut]


class AchievementOut(BaseModel):
    code: str
    name: str
    description: str
    icon: str
    xp_bonus: int
    unlocked: bool
    unlocked_at: datetime | None = None


class XPTransactionOut(BaseModel):
    id: UUID
    amount: int
    reason: XPReason
    description: str
    created_at: datetime


class LeaderboardEntryOut(BaseModel):
    rank: int
    user_id: UUID
    full_name: str
    avatar_url: str | None = None
    college: str | None = None
    total_xp: int
    sessions_completed: int
    avg_rating: float
    review_count: int


class ActivityPointOut(BaseModel):
    week_label: str
    hours: float
    sessions: int


class DailyActivityPointOut(BaseModel):
    date: str
    minutes: int
    sessions: int
    xp: int
    level: int


class XPBreakdownItemOut(BaseModel):
    reason: str
    amount: int


class DashboardAnalyticsOut(BaseModel):
    total_learning_hours: float
    sessions_completed: int
    connections_count: int
    total_xp: int
    completion_percentage: int
    avg_rating: float
    review_count: int
    weekly_goal_hours: int
    weekly_goal_completed_hours: float
    weekly_goal_progress_pct: int
    current_streak_days: int
    longest_streak_days: int
    active_days_last_30: int
    daily_activity: List[DailyActivityPointOut]
    weekly_activity: List[ActivityPointOut]
    xp_breakdown: List[XPBreakdownItemOut]
    achievements: List[AchievementOut]
    recent_xp: List[XPTransactionOut]
    recommended_partners: List[MatchStudentOut]
    upcoming_sessions: List[SessionOut]
    recent_messages: List[ConversationOut]
    recent_notifications: List[NotificationOut]
