from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppError
from app.core.security import AuthenticatedUser
from app.models.collaboration import LearningSession, SessionParticipant
from app.models.enums import SessionStatus, SkillType, XPReason
from app.models.gamification import Achievement, Review, UserAchievement, XPTransaction
from app.models.mixins import utcnow
from app.models.user import Availability, Profile, User, UserSkill
from app.schemas.profile import (
    AvailabilitySlotOut,
    PortfolioAchievementOut,
    PortfolioReviewOut,
    ProfileOut,
    ProfileUpdateIn,
    PublicPortfolioOut,
    PublicProfileOut,
    UserSkillOut,
)


PROFILE_COMPLETE_XP = 20


def ensure_user_and_profile(db: Session, auth_user: AuthenticatedUser) -> tuple[User, Profile]:
    """Idempotently initialize the application user & starter profile for a verified Supabase JWT."""
    user = db.get(User, auth_user.user_id)
    now = utcnow()
    changed = False

    if user is None:
        user = User(
            id=auth_user.user_id,
            email=auth_user.email,
            is_active=True,
            is_demo=False,
            last_active_at=now,
        )
        db.add(user)
        db.flush()
        changed = True
    else:
        if auth_user.email and user.email != auth_user.email:
            user.email = auth_user.email
            changed = True
        user.last_active_at = now
        changed = True

    profile = db.scalar(select(Profile).where(Profile.user_id == auth_user.user_id))
    if profile is None:
        profile = Profile(
            user_id=auth_user.user_id,
            full_name=(auth_user.full_name or "").strip(),
            onboarding_completed=False,
            completion_percentage=0,
        )
        profile.completion_percentage = calculate_completion_percentage(profile, 0, 0, 0)
        db.add(profile)
        changed = True

    if changed:
        try:
            db.commit()
            db.refresh(user)
            db.refresh(profile)
        except IntegrityError:
            # Handle concurrent first-login requests initializing the same user/profile
            db.rollback()
            user = db.get(User, auth_user.user_id)
            profile = db.scalar(select(Profile).where(Profile.user_id == auth_user.user_id))
            if user is None or profile is None:
                raise

    return user, profile


def calculate_completion_percentage(
    profile: Profile, teach_count: int, learn_count: int, availability_count: int
) -> int:
    """Compute a transparent 0–100 profile completion score from real persisted fields."""
    score = 0
    if profile.full_name and len(profile.full_name.strip()) >= 2:
        score += 10
    if profile.college and profile.college.strip():
        score += 10
    if profile.course_branch and profile.course_branch.strip():
        score += 10
    if profile.academic_year and profile.academic_year.strip():
        score += 5
    if profile.location and profile.location.strip():
        score += 5
    if profile.bio and len(profile.bio.strip()) >= 15:
        score += 15
    if profile.avatar_url and profile.avatar_url.strip():
        score += 5
    if teach_count >= 1:
        score += 15
    if learn_count >= 1:
        score += 15
    if availability_count >= 1:
        score += 10
    return min(score, 100)


def _load_user_bundle(db: Session, user_id: UUID) -> User | None:
    stmt = (
        select(User)
        .where(User.id == user_id)
        .options(
            selectinload(User.profile),
            selectinload(User.user_skills).selectinload(UserSkill.skill),
            selectinload(User.availability_slots),
        )
    )
    return db.scalar(stmt)


def refresh_profile_completion_and_xp(db: Session, user_id: UUID) -> Profile:
    """Recalculate completion score from persisted relations and award +20 XP once at 100%."""
    user = _load_user_bundle(db, user_id)
    if user is None or user.profile is None:
        raise AppError("Profile not found.", status.HTTP_404_NOT_FOUND, "PROFILE_NOT_FOUND")

    teach_count = sum(1 for us in user.user_skills if us.skill_type == SkillType.TEACH)
    learn_count = sum(1 for us in user.user_skills if us.skill_type == SkillType.LEARN)
    availability_count = len(user.availability_slots)

    pct = calculate_completion_percentage(user.profile, teach_count, learn_count, availability_count)
    user.profile.completion_percentage = pct

    if pct == 100:
        existing_tx = db.scalar(
            select(XPTransaction).where(
                XPTransaction.user_id == user_id,
                XPTransaction.reason == XPReason.PROFILE_COMPLETED,
                XPTransaction.source_type == "profile",
                XPTransaction.source_id == user.profile.id,
            )
        )
        if existing_tx is None:
            db.add(
                XPTransaction(
                    user_id=user_id,
                    amount=PROFILE_COMPLETE_XP,
                    reason=XPReason.PROFILE_COMPLETED,
                    source_type="profile",
                    source_id=user.profile.id,
                    description="Completed 100% of PeerLoop student profile",
                )
            )
            user.profile.total_xp += PROFILE_COMPLETE_XP

    return user.profile


def _map_skills(user: User) -> tuple[list[UserSkillOut], list[UserSkillOut]]:
    teach: list[UserSkillOut] = []
    learn: list[UserSkillOut] = []
    for us in sorted(user.user_skills, key=lambda x: x.skill.name.lower()):
        item = UserSkillOut(
            skill_id=us.skill_id,
            name=us.skill.name,
            slug=us.skill.slug,
            category=us.skill.category,
            skill_type=us.skill_type,
            proficiency_level=us.proficiency_level,
        )
        if us.skill_type == SkillType.TEACH:
            teach.append(item)
        else:
            learn.append(item)
    return teach, learn


def _map_availability(user: User) -> list[AvailabilitySlotOut]:
    return [
        AvailabilitySlotOut(day_of_week=slot.day_of_week, time_slot=slot.time_slot)
        for slot in sorted(user.availability_slots, key=lambda s: (s.day_of_week, s.time_slot.value))
    ]


def get_profile_out(db: Session, user_id: UUID) -> ProfileOut:
    user = _load_user_bundle(db, user_id)
    if user is None or user.profile is None:
        raise AppError("Profile not found.", status.HTTP_404_NOT_FOUND, "PROFILE_NOT_FOUND")
    p = user.profile
    teach, learn = _map_skills(user)
    return ProfileOut(
        user_id=user.id,
        email=user.email,
        full_name=p.full_name,
        avatar_url=p.avatar_url,
        college=p.college,
        course_branch=p.course_branch,
        academic_year=p.academic_year,
        location=p.location,
        bio=p.bio,
        preferred_language=p.preferred_language,
        learning_mode=p.learning_mode,
        learning_style=p.learning_style,
        weekly_goal_hours=p.weekly_goal_hours,
        timezone=p.timezone,
        onboarding_completed=p.onboarding_completed,
        completion_percentage=p.completion_percentage,
        avg_rating=p.avg_rating,
        review_count=p.review_count,
        total_xp=p.total_xp,
        sessions_completed=p.sessions_completed,
        total_learning_minutes=p.total_learning_minutes,
        teach_skills=teach,
        learn_skills=learn,
        availability=_map_availability(user),
        updated_at=p.updated_at,
    )


def get_public_profile_out(db: Session, target_user_id: UUID) -> PublicProfileOut:
    user = _load_user_bundle(db, target_user_id)
    if user is None or user.profile is None or not user.is_active:
        raise AppError("Student profile not found.", status.HTTP_404_NOT_FOUND, "PROFILE_NOT_FOUND")
    p = user.profile
    teach, learn = _map_skills(user)
    return PublicProfileOut(
        user_id=user.id,
        full_name=p.full_name,
        avatar_url=p.avatar_url,
        college=p.college,
        course_branch=p.course_branch,
        academic_year=p.academic_year,
        location=p.location,
        bio=p.bio,
        preferred_language=p.preferred_language,
        learning_mode=p.learning_mode,
        learning_style=p.learning_style,
        weekly_goal_hours=p.weekly_goal_hours,
        completion_percentage=p.completion_percentage,
        avg_rating=p.avg_rating,
        review_count=p.review_count,
        total_xp=p.total_xp,
        sessions_completed=p.sessions_completed,
        teach_skills=teach,
        learn_skills=learn,
        availability=_map_availability(user),
    )


def get_public_portfolio_out(db: Session, target_user_id: UUID) -> PublicPortfolioOut:
    """Return a read-only public portfolio without exposing email or private data."""
    user = _load_user_bundle(db, target_user_id)
    if user is None or user.profile is None or not user.is_active:
        raise AppError("Student portfolio not found.", status.HTTP_404_NOT_FOUND, "PORTFOLIO_NOT_FOUND")

    p = user.profile
    teach, learn = _map_skills(user)

    # Real streak metrics derived from completed sessions + XP ledger
    completed_sessions = db.scalars(
        select(LearningSession)
        .join(SessionParticipant, SessionParticipant.session_id == LearningSession.id)
        .where(
            SessionParticipant.user_id == target_user_id,
            LearningSession.status == SessionStatus.COMPLETED,
        )
    ).all()
    xp_dates = db.scalars(
        select(XPTransaction.created_at).where(XPTransaction.user_id == target_user_id)
    ).all()

    active_dates_set = set()
    for s in completed_sessions:
        s_dt = (
            s.scheduled_at.replace(tzinfo=timezone.utc)
            if s.scheduled_at.tzinfo is None
            else s.scheduled_at.astimezone(timezone.utc)
        )
        active_dates_set.add(s_dt.date())
    for ts in xp_dates:
        t_dt = (
            ts.replace(tzinfo=timezone.utc)
            if ts.tzinfo is None
            else ts.astimezone(timezone.utc)
        )
        active_dates_set.add(t_dt.date())

    today = datetime.now(timezone.utc).date()
    current_streak = 0
    cursor = today if today in active_dates_set else today - timedelta(days=1)
    while cursor in active_dates_set:
        current_streak += 1
        cursor -= timedelta(days=1)

    longest_streak = 0
    run = 0
    prev_day = None
    for d in sorted(active_dates_set):
        if prev_day is not None and (d - prev_day).days == 1:
            run += 1
        else:
            run = 1
        if run > longest_streak:
            longest_streak = run
        prev_day = d

    # Only unlocked public achievements
    unlocked_rows = db.execute(
        select(Achievement, UserAchievement.unlocked_at)
        .join(UserAchievement, UserAchievement.achievement_id == Achievement.id)
        .where(UserAchievement.user_id == target_user_id)
        .order_by(UserAchievement.unlocked_at.desc())
    ).all()
    achievements = [
        PortfolioAchievementOut(
            code=ach.code,
            name=ach.name,
            description=ach.description,
            icon=ach.icon,
            unlocked_at=unlocked_at,
        )
        for ach, unlocked_at in unlocked_rows
    ]

    # Recent public reviews (no reviewer email or session IDs exposed)
    review_rows = db.scalars(
        select(Review)
        .where(Review.reviewee_id == target_user_id)
        .order_by(Review.created_at.desc())
        .limit(5)
    ).all()
    reviewer_ids = {r.reviewer_id for r in review_rows}
    reviewer_names = (
        {
            prof.user_id: prof.full_name
            for prof in db.scalars(select(Profile).where(Profile.user_id.in_(reviewer_ids))).all()
        }
        if reviewer_ids
        else {}
    )
    recent_reviews = [
        PortfolioReviewOut(
            reviewer_name=reviewer_names.get(r.reviewer_id) or "PeerLoop Student",
            rating=r.rating,
            comment=r.comment,
            created_at=r.created_at,
        )
        for r in review_rows
    ]

    return PublicPortfolioOut(
        user_id=user.id,
        full_name=p.full_name or "PeerLoop Student",
        avatar_url=p.avatar_url,
        college=p.college,
        course_branch=p.course_branch,
        academic_year=p.academic_year,
        location=p.location,
        bio=p.bio,
        preferred_language=p.preferred_language,
        learning_mode=p.learning_mode,
        learning_style=p.learning_style,
        avg_rating=p.avg_rating,
        review_count=p.review_count,
        total_xp=p.total_xp,
        sessions_completed=p.sessions_completed,
        total_learning_hours=round(p.total_learning_minutes / 60, 1),
        current_streak_days=current_streak,
        longest_streak_days=longest_streak,
        member_since=user.created_at,
        teach_skills=teach,
        learn_skills=learn,
        achievements=achievements,
        recent_reviews=recent_reviews,
    )


def update_profile_me(db: Session, user_id: UUID, payload: ProfileUpdateIn) -> ProfileOut:
    profile = db.scalar(select(Profile).where(Profile.user_id == user_id))
    if profile is None:
        raise AppError("Profile not found.", status.HTTP_404_NOT_FOUND, "PROFILE_NOT_FOUND")

    update_fields = [
        "full_name",
        "avatar_url",
        "college",
        "course_branch",
        "academic_year",
        "location",
        "bio",
        "preferred_language",
        "learning_mode",
        "learning_style",
        "weekly_goal_hours",
        "timezone",
    ]
    data = payload.model_dump(exclude_unset=True)
    for field in update_fields:
        if field in data:
            val = data[field]
            if isinstance(val, str):
                val = val.strip()
            setattr(profile, field, val)

    if payload.availability is not None:
        existing_slots = db.scalars(select(Availability).where(Availability.user_id == user_id)).all()
        for slot in existing_slots:
            db.delete(slot)
        db.flush()

        seen: set[tuple[int, str]] = set()
        for slot_in in payload.availability:
            key = (slot_in.day_of_week, slot_in.time_slot.value)
            if key in seen:
                continue
            seen.add(key)
            db.add(
                Availability(
                    user_id=user_id,
                    day_of_week=slot_in.day_of_week,
                    time_slot=slot_in.time_slot,
                )
            )

    db.flush()
    profile = refresh_profile_completion_and_xp(db, user_id)

    if payload.complete_onboarding is True:
        if not profile.full_name or len(profile.full_name.strip()) < 2:
            raise AppError(
                "Please provide your full name before completing onboarding.",
                status.HTTP_400_BAD_REQUEST,
                "ONBOARDING_INCOMPLETE",
            )
        profile.onboarding_completed = True

    db.commit()
    return get_profile_out(db, user_id)
