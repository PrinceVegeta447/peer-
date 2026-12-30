from datetime import datetime
from typing import TYPE_CHECKING, List
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Enum as SAEnum,
    Float,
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
from app.models.enums import LearningMode, LearningStyle, ProficiencyLevel, SkillType, TimeSlot
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.gamification import UserAchievement, XPTransaction


class User(TimestampMixin, Base):
    """Application user record keyed directly to the Supabase Auth UUID (no passwords stored)."""

    __tablename__ = "users"

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, index=True, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    last_active_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    profile: Mapped["Profile | None"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    user_skills: Mapped[List["UserSkill"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    availability_slots: Mapped[List["Availability"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    achievements: Mapped[List["UserAchievement"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    xp_transactions: Mapped[List["XPTransaction"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class Profile(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "profiles"
    __table_args__ = (
        CheckConstraint("weekly_goal_hours >= 0 AND weekly_goal_hours <= 80", name="ck_profiles_weekly_goal"),
        CheckConstraint("completion_percentage >= 0 AND completion_percentage <= 100", name="ck_profiles_completion"),
        CheckConstraint("avg_rating >= 0 AND avg_rating <= 5", name="ck_profiles_avg_rating"),
        Index("ix_profiles_college_location", "college", "location"),
    )

    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    full_name: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    avatar_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    college: Mapped[str | None] = mapped_column(String(180), nullable=True, index=True)
    course_branch: Mapped[str | None] = mapped_column(String(150), nullable=True)
    academic_year: Mapped[str | None] = mapped_column(String(50), nullable=True)
    location: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    bio: Mapped[str | None] = mapped_column(Text, nullable=True)

    preferred_language: Mapped[str] = mapped_column(String(60), nullable=False, default="English", index=True)
    learning_mode: Mapped[LearningMode] = mapped_column(
        SAEnum(LearningMode, name="learning_mode_enum"),
        nullable=False,
        default=LearningMode.ONLINE,
        index=True,
    )
    learning_style: Mapped[LearningStyle] = mapped_column(
        SAEnum(LearningStyle, name="learning_style_enum"),
        nullable=False,
        default=LearningStyle.MIXED,
    )
    weekly_goal_hours: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    timezone: Mapped[str] = mapped_column(String(64), nullable=False, default="UTC")

    onboarding_completed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    completion_percentage: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    # Denormalized read-optimized metrics maintained strictly by backend services
    avg_rating: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    review_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_xp: Mapped[int] = mapped_column(Integer, nullable=False, default=0, index=True)
    sessions_completed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_learning_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    user: Mapped["User"] = relationship(back_populates="profile")


class Skill(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "skills"

    name: Mapped[str] = mapped_column(String(80), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(60), nullable=False, default="General", index=True)
    is_approved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    created_by_user_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    user_skills: Mapped[List["UserSkill"]] = relationship(back_populates="skill")


class UserSkill(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "user_skills"
    __table_args__ = (
        UniqueConstraint("user_id", "skill_id", "skill_type", name="uq_user_skills_user_skill_type"),
        Index("ix_user_skills_skill_type", "skill_id", "skill_type"),
    )

    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    skill_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("skills.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    skill_type: Mapped[SkillType] = mapped_column(
        SAEnum(SkillType, name="skill_type_enum"),
        nullable=False,
    )
    proficiency_level: Mapped[ProficiencyLevel] = mapped_column(
        SAEnum(ProficiencyLevel, name="proficiency_level_enum"),
        nullable=False,
        default=ProficiencyLevel.INTERMEDIATE,
    )

    user: Mapped["User"] = relationship(back_populates="user_skills")
    skill: Mapped["Skill"] = relationship(back_populates="user_skills")


class Availability(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "availability"
    __table_args__ = (
        UniqueConstraint("user_id", "day_of_week", "time_slot", name="uq_availability_user_day_slot"),
        CheckConstraint("day_of_week >= 0 AND day_of_week <= 6", name="ck_availability_day_of_week"),
    )

    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # 0 = Monday ... 6 = Sunday
    day_of_week: Mapped[int] = mapped_column(Integer, nullable=False)
    time_slot: Mapped[TimeSlot] = mapped_column(
        SAEnum(TimeSlot, name="time_slot_enum"),
        nullable=False,
    )

    user: Mapped["User"] = relationship(back_populates="availability_slots")
