import re
from uuid import UUID, uuid4

from fastapi import status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.models.collaboration import LearningSession
from app.models.user import Profile
from app.models.v3 import StudyCircle, StudyCircleMember, StudyCirclePost
from app.schemas.v3 import (
    CircleCreateIn,
    CircleDetailOut,
    CircleMemberOut,
    CirclePostCreateIn,
    CirclePostOut,
    CircleSummaryOut,
)


def _slugify(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "circle"
    return f"{base[:90]}-{uuid4().hex[:6]}"


def _load_profile_map(db: Session, user_ids: set[UUID]) -> dict[UUID, Profile]:
    if not user_ids:
        return {}
    return {
        p.user_id: p for p in db.scalars(select(Profile).where(Profile.user_id.in_(user_ids))).all()
    }


def create_circle(db: Session, creator_id: UUID, payload: CircleCreateIn) -> CircleDetailOut:
    circle = StudyCircle(
        name=payload.name,
        slug=_slugify(payload.name),
        topic=payload.topic,
        description=payload.description.strip() if payload.description else None,
        creator_id=creator_id,
        is_public=payload.is_public,
        member_count=1,
    )
    db.add(circle)
    db.flush()

    db.add(
        StudyCircleMember(
            circle_id=circle.id,
            user_id=creator_id,
            role="owner",
        )
    )
    db.commit()
    db.refresh(circle)
    return get_circle_detail(db, circle.id, creator_id)


def list_circles(
    db: Session,
    user_id: UUID,
    q: str | None = None,
    scope: str = "all",
) -> list[CircleSummaryOut]:
    memberships = {
        m.circle_id: m.role
        for m in db.scalars(
            select(StudyCircleMember).where(StudyCircleMember.user_id == user_id)
        ).all()
    }

    stmt = select(StudyCircle)
    if scope == "mine":
        if not memberships:
            return []
        stmt = stmt.where(StudyCircle.id.in_(memberships.keys()))
    else:
        stmt = stmt.where(
            or_(StudyCircle.is_public.is_(True), StudyCircle.id.in_(memberships.keys()) if memberships else False)
        )

    if q and q.strip():
        pattern = f"%{q.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(StudyCircle.name).like(pattern),
                func.lower(StudyCircle.topic).like(pattern),
                func.lower(func.coalesce(StudyCircle.description, "")).like(pattern),
            )
        )

    circles = db.scalars(stmt.order_by(StudyCircle.member_count.desc(), StudyCircle.created_at.desc())).all()
    if not circles:
        return []

    circle_ids = [c.id for c in circles]
    post_counts = dict(
        db.execute(
            select(StudyCirclePost.circle_id, func.count(StudyCirclePost.id))
            .where(StudyCirclePost.circle_id.in_(circle_ids))
            .group_by(StudyCirclePost.circle_id)
        ).all()
    )
    creator_map = _load_profile_map(db, {c.creator_id for c in circles})

    return [
        CircleSummaryOut(
            id=c.id,
            name=c.name,
            slug=c.slug,
            topic=c.topic,
            description=c.description,
            creator_id=c.creator_id,
            creator_name=creator_map[c.creator_id].full_name if c.creator_id in creator_map else "Student",
            is_public=c.is_public,
            member_count=c.member_count,
            post_count=int(post_counts.get(c.id, 0)),
            is_member=c.id in memberships,
            my_role=memberships.get(c.id),
            created_at=c.created_at,
        )
        for c in circles
    ]


def get_circle_detail(db: Session, circle_id: UUID, viewer_id: UUID) -> CircleDetailOut:
    circle = db.get(StudyCircle, circle_id)
    if circle is None:
        raise AppError("Study circle not found.", status.HTTP_404_NOT_FOUND, "CIRCLE_NOT_FOUND")

    members_rows = db.scalars(
        select(StudyCircleMember)
        .where(StudyCircleMember.circle_id == circle_id)
        .order_by(StudyCircleMember.created_at.asc())
    ).all()
    membership_map = {m.user_id: m.role for m in members_rows}
    is_member = viewer_id in membership_map

    if not circle.is_public and not is_member:
        raise AppError(
            "This study circle is private. Only members can view its contents.",
            status.HTTP_403_FORBIDDEN,
            "CIRCLE_PRIVATE",
        )

    posts_rows = db.scalars(
        select(StudyCirclePost)
        .where(StudyCirclePost.circle_id == circle_id)
        .order_by(StudyCirclePost.created_at.desc())
        .limit(50)
    ).all()

    user_ids = {circle.creator_id} | {m.user_id for m in members_rows} | {p.author_id for p in posts_rows}
    profile_map = _load_profile_map(db, user_ids)

    session_ids = {p.session_id for p in posts_rows if p.session_id is not None}
    session_titles = (
        dict(
            db.execute(
                select(LearningSession.id, LearningSession.title).where(
                    LearningSession.id.in_(session_ids)
                )
            ).all()
        )
        if session_ids
        else {}
    )

    members = [
        CircleMemberOut(
            user_id=m.user_id,
            full_name=profile_map[m.user_id].full_name if m.user_id in profile_map else "Student",
            avatar_url=profile_map[m.user_id].avatar_url if m.user_id in profile_map else None,
            college=profile_map[m.user_id].college if m.user_id in profile_map else None,
            role=m.role,
            joined_at=m.created_at,
        )
        for m in members_rows
    ]

    posts = [
        CirclePostOut(
            id=p.id,
            circle_id=p.circle_id,
            author_id=p.author_id,
            author_name=profile_map[p.author_id].full_name if p.author_id in profile_map else "Student",
            author_avatar_url=profile_map[p.author_id].avatar_url if p.author_id in profile_map else None,
            body=p.body,
            session_id=p.session_id,
            session_title=session_titles.get(p.session_id) if p.session_id else None,
            created_at=p.created_at,
        )
        for p in posts_rows
    ]

    return CircleDetailOut(
        id=circle.id,
        name=circle.name,
        slug=circle.slug,
        topic=circle.topic,
        description=circle.description,
        creator_id=circle.creator_id,
        creator_name=profile_map[circle.creator_id].full_name if circle.creator_id in profile_map else "Student",
        is_public=circle.is_public,
        member_count=len(members_rows),
        post_count=len(posts_rows),
        is_member=is_member,
        my_role=membership_map.get(viewer_id),
        created_at=circle.created_at,
        members=members,
        posts=posts,
    )


def join_circle(db: Session, circle_id: UUID, user_id: UUID) -> CircleDetailOut:
    circle = db.get(StudyCircle, circle_id)
    if circle is None:
        raise AppError("Study circle not found.", status.HTTP_404_NOT_FOUND, "CIRCLE_NOT_FOUND")
    if not circle.is_public:
        raise AppError(
            "This study circle is private and invite-only.",
            status.HTTP_403_FORBIDDEN,
            "CIRCLE_PRIVATE",
        )

    existing = db.scalar(
        select(StudyCircleMember).where(
            StudyCircleMember.circle_id == circle_id,
            StudyCircleMember.user_id == user_id,
        )
    )
    if existing is None:
        db.add(StudyCircleMember(circle_id=circle_id, user_id=user_id, role="member"))
        circle.member_count = max(1, circle.member_count + 1)
        db.commit()

    return get_circle_detail(db, circle_id, user_id)


def leave_circle(db: Session, circle_id: UUID, user_id: UUID) -> dict[str, bool]:
    circle = db.get(StudyCircle, circle_id)
    if circle is None:
        raise AppError("Study circle not found.", status.HTTP_404_NOT_FOUND, "CIRCLE_NOT_FOUND")

    membership = db.scalar(
        select(StudyCircleMember).where(
            StudyCircleMember.circle_id == circle_id,
            StudyCircleMember.user_id == user_id,
        )
    )
    if membership is None:
        raise AppError("You are not a member of this circle.", status.HTTP_404_NOT_FOUND, "NOT_MEMBER")
    if membership.role == "owner":
        raise AppError(
            "Circle owners cannot leave directly. Delete the circle instead.",
            status.HTTP_400_BAD_REQUEST,
            "OWNER_CANNOT_LEAVE",
        )

    db.delete(membership)
    circle.member_count = max(1, circle.member_count - 1)
    db.commit()
    return {"left": True}


def create_circle_post(
    db: Session, circle_id: UUID, author_id: UUID, payload: CirclePostCreateIn
) -> CirclePostOut:
    membership = db.scalar(
        select(StudyCircleMember).where(
            StudyCircleMember.circle_id == circle_id,
            StudyCircleMember.user_id == author_id,
        )
    )
    if membership is None:
        raise AppError(
            "Join this study circle before posting.",
            status.HTTP_403_FORBIDDEN,
            "NOT_CIRCLE_MEMBER",
        )

    session_title = None
    if payload.session_id is not None:
        sess = db.get(LearningSession, payload.session_id)
        if sess is None:
            raise AppError("Referenced session not found.", status.HTTP_404_NOT_FOUND, "SESSION_NOT_FOUND")
        session_title = sess.title

    post = StudyCirclePost(
        circle_id=circle_id,
        author_id=author_id,
        body=payload.body,
        session_id=payload.session_id,
    )
    db.add(post)
    db.commit()
    db.refresh(post)

    author_profile = db.scalar(select(Profile).where(Profile.user_id == author_id))
    return CirclePostOut(
        id=post.id,
        circle_id=post.circle_id,
        author_id=post.author_id,
        author_name=author_profile.full_name if author_profile else "Student",
        author_avatar_url=author_profile.avatar_url if author_profile else None,
        body=post.body,
        session_id=post.session_id,
        session_title=session_title,
        created_at=post.created_at,
    )


def delete_circle_post(
    db: Session, circle_id: UUID, post_id: UUID, actor_id: UUID
) -> dict[str, bool]:
    post = db.scalar(
        select(StudyCirclePost).where(
            StudyCirclePost.id == post_id,
            StudyCirclePost.circle_id == circle_id,
        )
    )
    if post is None:
        raise AppError("Post not found.", status.HTTP_404_NOT_FOUND, "POST_NOT_FOUND")

    membership = db.scalar(
        select(StudyCircleMember).where(
            StudyCircleMember.circle_id == circle_id,
            StudyCircleMember.user_id == actor_id,
        )
    )
    is_owner = membership is not None and membership.role == "owner"
    if post.author_id != actor_id and not is_owner:
        raise AppError(
            "Only the post author or circle owner can delete this post.",
            status.HTTP_403_FORBIDDEN,
            "FORBIDDEN",
        )

    db.delete(post)
    db.commit()
    return {"deleted": True}


def delete_circle(db: Session, circle_id: UUID, actor_id: UUID) -> dict[str, bool]:
    circle = db.get(StudyCircle, circle_id)
    if circle is None:
        raise AppError("Study circle not found.", status.HTTP_404_NOT_FOUND, "CIRCLE_NOT_FOUND")
    if circle.creator_id != actor_id:
        raise AppError(
            "Only the circle creator can delete this circle.",
            status.HTTP_403_FORBIDDEN,
            "FORBIDDEN",
        )
    db.delete(circle)
    db.commit()
    return {"deleted": True}
