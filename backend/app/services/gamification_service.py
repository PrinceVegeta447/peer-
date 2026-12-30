from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppError
from app.models.collaboration import Connection, LearningSession, SessionParticipant
from app.models.enums import NotificationType, SessionStatus, XPReason
from app.models.gamification import Achievement, Review, UserAchievement, XPTransaction
from app.models.messaging import Notification
from app.models.user import Profile, User
from app.schemas.gamification import (
    AchievementOut,
    ActivityPointOut,
    DailyActivityPointOut,
    DashboardAnalyticsOut,
    LeaderboardEntryOut,
    ReviewCreateIn,
    ReviewOut,
    UserReviewsOut,
    XPBreakdownItemOut,
    XPTransactionOut,
)
from app.services.matching_service import get_matches_for_user
from app.services.messaging_service import list_conversations
from app.services.notification_service import list_notifications
from app.services.session_service import list_sessions

POSITIVE_REVIEW_XP = 20

DEFAULT_ACHIEVEMENTS: list[dict] = [
    {
        "code": "first_connection",
        "name": "First Connection",
        "description": "Connected with your first peer learning partner.",
        "icon": "users",
        "xp_bonus": 0,
    },
    {
        "code": "first_learning_session",
        "name": "First Learning Session",
        "description": "Completed your first learning session on PeerLoop.",
        "icon": "book-open",
        "xp_bonus": 0,
    },
    {
        "code": "first_teaching_session",
        "name": "First Teaching Session",
        "description": "Hosted and completed your first peer session.",
        "icon": "graduation-cap",
        "xp_bonus": 0,
    },
    {
        "code": "knowledge_sharer",
        "name": "Knowledge Sharer",
        "description": "Hosted 3 completed learning sessions.",
        "icon": "sparkles",
        "xp_bonus": 0,
    },
    {
        "code": "dedicated_learner",
        "name": "Dedicated Learner",
        "description": "Completed 5 learning sessions.",
        "icon": "flame",
        "xp_bonus": 0,
    },
    {
        "code": "ten_sessions_completed",
        "name": "10 Sessions Completed",
        "description": "Reached 10 completed collaborative learning sessions.",
        "icon": "trophy",
        "xp_bonus": 0,
    },
]


def ensure_default_achievements(db: Session) -> dict[str, Achievement]:
    existing = {a.code: a for a in db.scalars(select(Achievement)).all()}
    added = False
    for spec in DEFAULT_ACHIEVEMENTS:
        if spec["code"] not in existing:
            ach = Achievement(**spec)
            db.add(ach)
            existing[spec["code"]] = ach
            added = True
    if added:
        db.flush()
    return existing


def evaluate_and_unlock_achievements(db: Session, user_id: UUID) -> list[str]:
    """Idempotently evaluate and unlock earned achievements for a user from real DB state."""
    ach_map = ensure_default_achievements(db)
    already_unlocked = set(
        db.scalars(
            select(UserAchievement.achievement_id).where(UserAchievement.user_id == user_id)
        ).all()
    )

    conns_count = db.scalar(
        select(func.count(Connection.id)).where(
            or_(Connection.user_a_id == user_id, Connection.user_b_id == user_id)
        )
    ) or 0

    completed_hosted = db.scalar(
        select(func.count(LearningSession.id)).where(
            LearningSession.host_id == user_id,
            LearningSession.status == SessionStatus.COMPLETED,
        )
    ) or 0

    profile = db.scalar(select(Profile).where(Profile.user_id == user_id))
    sessions_completed = profile.sessions_completed if profile else 0

    earned_codes: list[str] = []
    if conns_count >= 1:
        earned_codes.append("first_connection")
    if sessions_completed >= 1:
        earned_codes.append("first_learning_session")
    if completed_hosted >= 1:
        earned_codes.append("first_teaching_session")
    if completed_hosted >= 3:
        earned_codes.append("knowledge_sharer")
    if sessions_completed >= 5:
        earned_codes.append("dedicated_learner")
    if sessions_completed >= 10:
        earned_codes.append("ten_sessions_completed")

    unlocked_now: list[str] = []
    for code in earned_codes:
        ach = ach_map.get(code)
        if ach is None or ach.id in already_unlocked:
            continue
        db.add(UserAchievement(user_id=user_id, achievement_id=ach.id))
        db.add(
            Notification(
                user_id=user_id,
                type=NotificationType.ACHIEVEMENT_UNLOCKED,
                title=f"Achievement unlocked: {ach.name}",
                body=ach.description,
                entity_type="achievement",
                entity_id=ach.id,
            )
        )
        unlocked_now.append(code)
    return unlocked_now


def submit_review(db: Session, reviewer_id: UUID, payload: ReviewCreateIn) -> ReviewOut:
    if reviewer_id == payload.reviewee_id:
        raise AppError("You cannot review yourself.", status.HTTP_400_BAD_REQUEST, "SELF_REVIEW")

    session_obj = db.scalar(
        select(LearningSession)
        .where(LearningSession.id == payload.session_id)
        .options(selectinload(LearningSession.participants))
    )
    if session_obj is None:
        raise AppError("Session not found.", status.HTTP_404_NOT_FOUND, "SESSION_NOT_FOUND")
    if session_obj.status != SessionStatus.COMPLETED:
        raise AppError(
            "Reviews can only be submitted after a session is completed.",
            status.HTTP_409_CONFLICT,
            "SESSION_NOT_COMPLETED",
        )

    member_ids = {session_obj.host_id} | {p.user_id for p in session_obj.participants}
    if reviewer_id not in member_ids:
        raise AppError(
            "Only actual session participants can submit reviews.",
            status.HTTP_403_FORBIDDEN,
            "NOT_PARTICIPANT",
        )
    if payload.reviewee_id not in member_ids:
        raise AppError(
            "The selected user did not participate in this session.",
            status.HTTP_400_BAD_REQUEST,
            "REVIEWEE_NOT_PARTICIPANT",
        )

    existing = db.scalar(
        select(Review).where(
            Review.session_id == payload.session_id,
            Review.reviewer_id == reviewer_id,
            Review.reviewee_id == payload.reviewee_id,
        )
    )
    if existing is not None:
        raise AppError(
            "You have already reviewed this peer for this session.",
            status.HTTP_409_CONFLICT,
            "DUPLICATE_REVIEW",
        )

    review = Review(
        session_id=payload.session_id,
        reviewer_id=reviewer_id,
        reviewee_id=payload.reviewee_id,
        rating=payload.rating,
        comment=payload.comment.strip() if payload.comment else None,
    )
    db.add(review)
    db.flush()

    # Recompute average rating server-side
    avg_val, count_val = db.execute(
        select(func.avg(Review.rating), func.count(Review.id)).where(
            Review.reviewee_id == payload.reviewee_id
        )
    ).one()
    reviewee_profile = db.scalar(select(Profile).where(Profile.user_id == payload.reviewee_id))
    if reviewee_profile is not None:
        reviewee_profile.avg_rating = round(float(avg_val or 0.0), 2)
        reviewee_profile.review_count = int(count_val or 0)

        # Award +20 XP once for a positive review (rating >= 4)
        if payload.rating >= 4:
            existing_tx = db.scalar(
                select(XPTransaction).where(
                    XPTransaction.user_id == payload.reviewee_id,
                    XPTransaction.reason == XPReason.POSITIVE_REVIEW,
                    XPTransaction.source_type == "review",
                    XPTransaction.source_id == review.id,
                )
            )
            if existing_tx is None:
                db.add(
                    XPTransaction(
                        user_id=payload.reviewee_id,
                        amount=POSITIVE_REVIEW_XP,
                        reason=XPReason.POSITIVE_REVIEW,
                        source_type="review",
                        source_id=review.id,
                        description=f"Received a {payload.rating}-star session review",
                    )
                )
                reviewee_profile.total_xp += POSITIVE_REVIEW_XP

    reviewer_user = db.scalar(
        select(User).where(User.id == reviewer_id).options(selectinload(User.profile))
    )
    reviewer_name = reviewer_user.profile.full_name if reviewer_user and reviewer_user.profile else "A peer"
    db.add(
        Notification(
            user_id=payload.reviewee_id,
            type=NotificationType.REVIEW_RECEIVED,
            title="New peer review received",
            body=f"{reviewer_name} rated your session {payload.rating}/5.",
            entity_type="session",
            entity_id=payload.session_id,
        )
    )

    db.commit()
    db.refresh(review)

    return ReviewOut(
        id=review.id,
        session_id=review.session_id,
        reviewer_id=review.reviewer_id,
        reviewer_name=reviewer_name,
        reviewer_avatar_url=reviewer_user.profile.avatar_url if reviewer_user and reviewer_user.profile else None,
        reviewee_id=review.reviewee_id,
        rating=review.rating,
        comment=review.comment,
        created_at=review.created_at,
    )


def get_user_reviews(db: Session, target_user_id: UUID) -> UserReviewsOut:
    profile = db.scalar(select(Profile).where(Profile.user_id == target_user_id))
    if profile is None:
        raise AppError("Student profile not found.", status.HTTP_404_NOT_FOUND, "PROFILE_NOT_FOUND")

    rows = db.scalars(
        select(Review)
        .where(Review.reviewee_id == target_user_id)
        .order_by(Review.created_at.desc())
    ).all()

    reviewer_ids = {r.reviewer_id for r in rows}
    reviewers = (
        {
            u.id: u
            for u in db.scalars(
                select(User).where(User.id.in_(reviewer_ids)).options(selectinload(User.profile))
            ).all()
        }
        if reviewer_ids
        else {}
    )

    items = [
        ReviewOut(
            id=r.id,
            session_id=r.session_id,
            reviewer_id=r.reviewer_id,
            reviewer_name=(
                reviewers[r.reviewer_id].profile.full_name
                if r.reviewer_id in reviewers and reviewers[r.reviewer_id].profile
                else "Student"
            ),
            reviewer_avatar_url=(
                reviewers[r.reviewer_id].profile.avatar_url
                if r.reviewer_id in reviewers and reviewers[r.reviewer_id].profile
                else None
            ),
            reviewee_id=r.reviewee_id,
            rating=r.rating,
            comment=r.comment,
            created_at=r.created_at,
        )
        for r in rows
    ]

    return UserReviewsOut(
        user_id=target_user_id,
        avg_rating=profile.avg_rating,
        review_count=profile.review_count,
        items=items,
    )


def get_leaderboard(db: Session, limit: int = 25) -> list[LeaderboardEntryOut]:
    rows = db.scalars(
        select(Profile)
        .join(User, User.id == Profile.user_id)
        .where(User.is_active.is_(True))
        .order_by(
            Profile.total_xp.desc(),
            Profile.sessions_completed.desc(),
            Profile.avg_rating.desc(),
            Profile.full_name.asc(),
        )
        .limit(limit)
    ).all()

    return [
        LeaderboardEntryOut(
            rank=idx,
            user_id=p.user_id,
            full_name=p.full_name or "Student",
            avatar_url=p.avatar_url,
            college=p.college,
            total_xp=p.total_xp,
            sessions_completed=p.sessions_completed,
            avg_rating=p.avg_rating,
            review_count=p.review_count,
        )
        for idx, p in enumerate(rows, start=1)
    ]


def get_dashboard_analytics(db: Session, user_id: UUID) -> DashboardAnalyticsOut:
    ach_map = ensure_default_achievements(db)
    evaluate_and_unlock_achievements(db, user_id)
    db.commit()

    profile = db.scalar(select(Profile).where(Profile.user_id == user_id))
    if profile is None:
        raise AppError("Profile not found.", status.HTTP_404_NOT_FOUND, "PROFILE_NOT_FOUND")

    connections_count = db.scalar(
        select(func.count(Connection.id)).where(
            or_(Connection.user_a_id == user_id, Connection.user_b_id == user_id)
        )
    ) or 0

    # 8-week learning activity series built from real completed sessions
    now = datetime.now(timezone.utc)
    start_of_current_week = (now - timedelta(days=now.weekday())).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    week_buckets: list[tuple[datetime, str]] = [
        (
            start_of_current_week - timedelta(weeks=offset),
            (start_of_current_week - timedelta(weeks=offset)).strftime("%b %d"),
        )
        for offset in range(7, -1, -1)
    ]

    completed_sessions = db.scalars(
        select(LearningSession)
        .join(SessionParticipant, SessionParticipant.session_id == LearningSession.id)
        .where(
            SessionParticipant.user_id == user_id,
            LearningSession.status == SessionStatus.COMPLETED,
        )
    ).all()

    activity_by_label = {label: [0, 0] for _, label in week_buckets}
    for s in completed_sessions:
        dt = s.scheduled_at.replace(tzinfo=timezone.utc) if s.scheduled_at.tzinfo is None else s.scheduled_at.astimezone(timezone.utc)
        for idx in range(len(week_buckets) - 1, -1, -1):
            start_dt, label = week_buckets[idx]
            if dt >= start_dt and dt < start_dt + timedelta(days=7):
                activity_by_label[label][0] += s.duration_minutes
                activity_by_label[label][1] += 1
                break

    weekly_activity = [
        ActivityPointOut(
            week_label=label,
            hours=round(activity_by_label[label][0] / 60, 2),
            sessions=activity_by_label[label][1],
        )
        for _, label in week_buckets
    ]

    # XP breakdown & recent transactions
    xp_rows = db.scalars(
        select(XPTransaction)
        .where(XPTransaction.user_id == user_id)
        .order_by(XPTransaction.created_at.desc())
    ).all()

    # Daily activity heatmap (last 84 days / 12 weeks) & real study streaks
    today = now.date()
    daily_stats: dict = {}

    for s in completed_sessions:
        s_dt = (
            s.scheduled_at.replace(tzinfo=timezone.utc)
            if s.scheduled_at.tzinfo is None
            else s.scheduled_at.astimezone(timezone.utc)
        )
        d = s_dt.date()
        bucket = daily_stats.setdefault(d, {"minutes": 0, "sessions": 0, "xp": 0})
        bucket["minutes"] += s.duration_minutes
        bucket["sessions"] += 1

    for tx in xp_rows:
        t_dt = (
            tx.created_at.replace(tzinfo=timezone.utc)
            if tx.created_at.tzinfo is None
            else tx.created_at.astimezone(timezone.utc)
        )
        d = t_dt.date()
        bucket = daily_stats.setdefault(d, {"minutes": 0, "sessions": 0, "xp": 0})
        bucket["xp"] += tx.amount

    active_dates = sorted(
        d
        for d, val in daily_stats.items()
        if val["sessions"] > 0 or val["minutes"] > 0 or val["xp"] > 0
    )
    active_set = set(active_dates)

    # Current streak stays alive if user studied today or yesterday
    current_streak = 0
    cursor = today if today in active_set else today - timedelta(days=1)
    while cursor in active_set:
        current_streak += 1
        cursor -= timedelta(days=1)

    longest_streak = 0
    run = 0
    prev_day = None
    for d in active_dates:
        if prev_day is not None and (d - prev_day).days == 1:
            run += 1
        else:
            run = 1
        if run > longest_streak:
            longest_streak = run
        prev_day = d

    thirty_days_ago = today - timedelta(days=29)
    active_days_last_30 = sum(1 for d in active_dates if thirty_days_ago <= d <= today)

    def _activity_level(minutes: int, xp: int) -> int:
        if minutes == 0 and xp == 0:
            return 0
        if minutes >= 120 or xp >= 130:
            return 4
        if minutes >= 60 or xp >= 80:
            return 3
        if minutes >= 30 or xp >= 40:
            return 2
        return 1

    daily_activity: list[DailyActivityPointOut] = []
    for offset in range(83, -1, -1):
        d = today - timedelta(days=offset)
        val = daily_stats.get(d, {"minutes": 0, "sessions": 0, "xp": 0})
        daily_activity.append(
            DailyActivityPointOut(
                date=d.isoformat(),
                minutes=val["minutes"],
                sessions=val["sessions"],
                xp=val["xp"],
                level=_activity_level(val["minutes"], val["xp"]),
            )
        )

    current_week_hours = weekly_activity[-1].hours if weekly_activity else 0.0
    goal_target = max(1, profile.weekly_goal_hours or 1)
    weekly_goal_progress_pct = min(100, round((current_week_hours / goal_target) * 100))

    breakdown_map: dict[str, int] = {}
    for tx in xp_rows:
        key = tx.reason.value.replace("_", " ").title()
        breakdown_map[key] = breakdown_map.get(key, 0) + tx.amount
    xp_breakdown = [XPBreakdownItemOut(reason=k, amount=v) for k, v in breakdown_map.items()]

    recent_xp = [
        XPTransactionOut(
            id=tx.id,
            amount=tx.amount,
            reason=tx.reason,
            description=tx.description,
            created_at=tx.created_at,
        )
        for tx in xp_rows[:10]
    ]

    # Achievements
    unlocked_rows = {
        ua.achievement_id: ua.unlocked_at
        for ua in db.scalars(
            select(UserAchievement).where(UserAchievement.user_id == user_id)
        ).all()
    }
    achievements = [
        AchievementOut(
            code=ach.code,
            name=ach.name,
            description=ach.description,
            icon=ach.icon,
            xp_bonus=ach.xp_bonus,
            unlocked=ach.id in unlocked_rows,
            unlocked_at=unlocked_rows.get(ach.id),
        )
        for ach in ach_map.values()
    ]

    matches = get_matches_for_user(db, user_id, mode="skill_exchange", exclude_connected=True, page=1, page_size=3)
    upcoming = list_sessions(db, user_id, scope="upcoming")[:3]
    convs = list_conversations(db, user_id)[:3]
    notes = list_notifications(db, user_id, limit=5).items

    return DashboardAnalyticsOut(
        total_learning_hours=round(profile.total_learning_minutes / 60, 1),
        sessions_completed=profile.sessions_completed,
        connections_count=int(connections_count),
        total_xp=profile.total_xp,
        completion_percentage=profile.completion_percentage,
        avg_rating=profile.avg_rating,
        review_count=profile.review_count,
        weekly_goal_hours=profile.weekly_goal_hours,
        weekly_goal_completed_hours=current_week_hours,
        weekly_goal_progress_pct=weekly_goal_progress_pct,
        current_streak_days=current_streak,
        longest_streak_days=longest_streak,
        active_days_last_30=active_days_last_30,
        daily_activity=daily_activity,
        weekly_activity=weekly_activity,
        xp_breakdown=xp_breakdown,
        achievements=achievements,
        recent_xp=recent_xp,
        recommended_partners=matches.items,
        upcoming_sessions=upcoming,
        recent_messages=convs,
        recent_notifications=notes,
    )
