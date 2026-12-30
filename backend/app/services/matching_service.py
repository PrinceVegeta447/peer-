from math import ceil
from uuid import UUID

from fastapi import status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppError
from app.models.collaboration import Connection, ConnectionRequest
from app.models.enums import LearningMode, RequestStatus, SkillType, TimeSlot
from app.models.user import User, UserSkill
from app.schemas.matching import (
    ConnectionRelation,
    MatchMode,
    MatchStudentOut,
    PaginatedMatchesOut,
    ScoreBreakdown,
)
from app.services.profile_service import _map_availability, _map_skills


def _relation_maps(
    db: Session, current_user_id: UUID
) -> tuple[dict[UUID, UUID], dict[UUID, tuple[ConnectionRelation, UUID]]]:
    """
    Bulk-load accepted connections and pending requests for the current user (2 queries total).
    Returns:
      - connected_map: peer_user_id -> connection_id
      - pending_map: peer_user_id -> (relation_status, request_id)
    """
    connections = db.scalars(
        select(Connection).where(
            or_(Connection.user_a_id == current_user_id, Connection.user_b_id == current_user_id)
        )
    ).all()
    connected_map: dict[UUID, UUID] = {}
    for conn in connections:
        peer_id = conn.user_b_id if conn.user_a_id == current_user_id else conn.user_a_id
        connected_map[peer_id] = conn.id

    pending_requests = db.scalars(
        select(ConnectionRequest).where(
            ConnectionRequest.status == RequestStatus.PENDING,
            or_(
                ConnectionRequest.sender_id == current_user_id,
                ConnectionRequest.recipient_id == current_user_id,
            ),
        )
    ).all()
    pending_map: dict[UUID, tuple[ConnectionRelation, UUID]] = {}
    for req in pending_requests:
        if req.sender_id == current_user_id:
            pending_map[req.recipient_id] = ("pending_sent", req.id)
        else:
            pending_map[req.sender_id] = ("pending_received", req.id)

    return connected_map, pending_map


def _load_candidates(db: Session, exclude_user_id: UUID) -> list[User]:
    stmt = (
        select(User)
        .where(User.id != exclude_user_id, User.is_active.is_(True))
        .options(
            selectinload(User.profile),
            selectinload(User.user_skills).selectinload(UserSkill.skill),
            selectinload(User.availability_slots),
        )
    )
    return list(db.scalars(stmt).all())


def _load_single_user(db: Session, user_id: UUID) -> User | None:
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


def compute_match(
    me: User,
    candidate: User,
    mode: MatchMode,
    connected_map: dict[UUID, UUID],
    pending_map: dict[UUID, tuple[ConnectionRelation, UUID]],
) -> MatchStudentOut:
    """Pure, deterministic 0–100 compatibility scoring with human-readable match reasons."""
    my_p = me.profile
    cand_p = candidate.profile
    assert my_p is not None and cand_p is not None

    my_teach = {us.skill_id: us.skill.name for us in me.user_skills if us.skill_type == SkillType.TEACH}
    my_learn = {us.skill_id: us.skill.name for us in me.user_skills if us.skill_type == SkillType.LEARN}
    cand_teach = {us.skill_id: us.skill.name for us in candidate.user_skills if us.skill_type == SkillType.TEACH}
    cand_learn = {us.skill_id: us.skill.name for us in candidate.user_skills if us.skill_type == SkillType.LEARN}

    they_teach_me_ids = sorted(set(cand_teach) & set(my_learn), key=lambda sid: cand_teach[sid].lower())
    i_teach_them_ids = sorted(set(my_teach) & set(cand_learn), key=lambda sid: my_teach[sid].lower())
    shared_learn_ids = sorted(set(my_learn) & set(cand_learn), key=lambda sid: my_learn[sid].lower())

    they_can_teach_me = [cand_teach[sid] for sid in they_teach_me_ids]
    i_can_teach_them = [my_teach[sid] for sid in i_teach_them_ids]
    shared_interests = [my_learn[sid] for sid in shared_learn_ids]

    reasons: list[str] = []

    # 1. Skills score
    if mode == "skill_exchange":
        # 45 pts max: reciprocal exchange weighted heavily over one-way matches
        if they_can_teach_me and i_can_teach_them:
            direction_bonus = 27
            depth = min(len(they_can_teach_me), 3) + min(len(i_can_teach_them), 3)
            skills_score = min(45, direction_bonus + depth * 3)
            reasons.append(f"They can teach you {', '.join(they_can_teach_me[:2])}.")
            reasons.append(f"You can teach them {', '.join(i_can_teach_them[:2])}.")
        elif they_can_teach_me:
            skills_score = min(24, 14 + len(they_can_teach_me) * 4)
            reasons.append(f"They can teach you {', '.join(they_can_teach_me[:2])}.")
        elif i_can_teach_them:
            skills_score = min(20, 10 + len(i_can_teach_them) * 4)
            reasons.append(f"You can teach them {', '.join(i_can_teach_them[:2])}.")
        elif shared_interests:
            skills_score = min(12, 6 + len(shared_interests) * 2)
            reasons.append(f"Both want to learn {', '.join(shared_interests[:2])}.")
        else:
            skills_score = 0
    else:
        # study_partner mode: 45 pts max centered on shared learning goals
        if shared_interests:
            skills_score = min(45, 22 + len(shared_interests) * 8)
            reasons.append(f"Both want to learn {', '.join(shared_interests[:3])}.")
        elif they_can_teach_me or i_can_teach_them:
            overlap = they_can_teach_me[:1] + i_can_teach_them[:1]
            skills_score = 12
            reasons.append(f"Complementary interest in {', '.join(overlap)}.")
        else:
            skills_score = 0

    # 2. Availability overlap (20 pts max)
    my_slots = {(s.day_of_week, s.time_slot) for s in me.availability_slots}
    cand_slots = {(s.day_of_week, s.time_slot) for s in candidate.availability_slots}
    exact_overlap = my_slots & cand_slots
    my_time_buckets = {s.time_slot for s in me.availability_slots}
    cand_time_buckets = {s.time_slot for s in candidate.availability_slots}
    bucket_overlap = my_time_buckets & cand_time_buckets

    if exact_overlap:
        availability_score = min(20, 10 + len(exact_overlap) * 3)
        sample_slot = sorted(bucket_overlap, key=lambda t: t.value)[0].value
        reasons.append(f"Both available during {sample_slot} sessions ({len(exact_overlap)} matching slot(s)).")
    elif bucket_overlap:
        availability_score = 8
        sample_slot = sorted(bucket_overlap, key=lambda t: t.value)[0].value
        reasons.append(f"Both prefer {sample_slot} sessions.")
    else:
        availability_score = 0

    # 3. Language compatibility (15 pts max)
    my_lang = (my_p.preferred_language or "").strip().lower()
    cand_lang = (cand_p.preferred_language or "").strip().lower()
    if my_lang and cand_lang and my_lang == cand_lang:
        language_score = 15
        reasons.append(f"Both speak {cand_p.preferred_language}.")
    else:
        language_score = 0

    # 4. Learning preference compatibility (10 pts max)
    preference_score = 0
    if (
        my_p.learning_mode == cand_p.learning_mode
        or my_p.learning_mode == LearningMode.BOTH
        or cand_p.learning_mode == LearningMode.BOTH
    ):
        preference_score += 6
    if my_p.learning_style == cand_p.learning_style:
        preference_score += 4
        reasons.append(f"Both prefer {cand_p.learning_style.value.replace('_', ' ')} learning.")
    elif preference_score >= 6:
        mode_label = cand_p.learning_mode.value
        reasons.append(f"Compatible learning mode ({mode_label}).")

    # 5. Profile completeness (10 pts max)
    completeness_score = round((cand_p.completion_percentage / 100) * 10)

    total_score = min(100, skills_score + availability_score + language_score + preference_score + completeness_score)

    # Relation status
    connection_id = connected_map.get(candidate.id)
    connection_request_id: UUID | None = None
    if connection_id is not None:
        relation: ConnectionRelation = "connected"
    elif candidate.id in pending_map:
        relation, connection_request_id = pending_map[candidate.id]
    else:
        relation = "none"

    teach_out, learn_out = _map_skills(candidate)

    return MatchStudentOut(
        user_id=candidate.id,
        full_name=cand_p.full_name or "Student",
        avatar_url=cand_p.avatar_url,
        college=cand_p.college,
        course_branch=cand_p.course_branch,
        academic_year=cand_p.academic_year,
        location=cand_p.location,
        bio=cand_p.bio,
        preferred_language=cand_p.preferred_language,
        learning_mode=cand_p.learning_mode,
        avg_rating=cand_p.avg_rating,
        review_count=cand_p.review_count,
        total_xp=cand_p.total_xp,
        sessions_completed=cand_p.sessions_completed,
        completion_percentage=cand_p.completion_percentage,
        teach_skills=teach_out,
        learn_skills=learn_out,
        availability=_map_availability(candidate),
        mode=mode,
        compatibility_score=total_score,
        score_breakdown=ScoreBreakdown(
            skills_score=skills_score,
            availability_score=availability_score,
            language_score=language_score,
            preference_score=preference_score,
            completeness_score=completeness_score,
        ),
        match_reasons=reasons,
        shared_interests=shared_interests,
        they_can_teach_me=they_can_teach_me,
        i_can_teach_them=i_can_teach_them,
        connection_status=relation,
        connection_request_id=connection_request_id,
        connection_id=connection_id,
    )


def _passes_filters(
    item: MatchStudentOut,
    *,
    q: str | None = None,
    skill: str | None = None,
    college: str | None = None,
    language: str | None = None,
    location: str | None = None,
    availability: TimeSlot | None = None,
    learning_mode: LearningMode | None = None,
) -> bool:
    if q and q.strip():
        needle = q.strip().lower()
        haystack = " ".join(
            [
                item.full_name,
                item.college or "",
                item.course_branch or "",
                item.bio or "",
                " ".join(s.name for s in item.teach_skills),
                " ".join(s.name for s in item.learn_skills),
            ]
        ).lower()
        if needle not in haystack:
            return False

    if skill and skill.strip():
        s_needle = skill.strip().lower()
        all_skills = [s.name.lower() for s in item.teach_skills] + [s.name.lower() for s in item.learn_skills]
        all_slugs = [s.slug.lower() for s in item.teach_skills] + [s.slug.lower() for s in item.learn_skills]
        if not any(s_needle in name or s_needle in slug for name, slug in zip(all_skills, all_slugs)):
            return False

    if college and college.strip():
        if college.strip().lower() not in (item.college or "").lower():
            return False

    if language and language.strip():
        if language.strip().lower() != (item.preferred_language or "").lower():
            return False

    if location and location.strip():
        if location.strip().lower() not in (item.location or "").lower():
            return False

    if availability is not None:
        if not any(slot.time_slot == availability for slot in item.availability):
            return False

    if learning_mode is not None:
        if item.learning_mode != learning_mode and item.learning_mode != LearningMode.BOTH:
            return False

    return True


def get_matches_for_user(
    db: Session,
    current_user_id: UUID,
    *,
    mode: MatchMode = "skill_exchange",
    q: str | None = None,
    skill: str | None = None,
    college: str | None = None,
    language: str | None = None,
    location: str | None = None,
    availability: TimeSlot | None = None,
    learning_mode: LearningMode | None = None,
    exclude_connected: bool = True,
    sort: str = "compatibility",
    page: int = 1,
    page_size: int = 12,
) -> PaginatedMatchesOut:
    me = _load_single_user(db, current_user_id)
    if me is None or me.profile is None:
        raise AppError("Profile not found.", status.HTTP_404_NOT_FOUND, "PROFILE_NOT_FOUND")

    connected_map, pending_map = _relation_maps(db, current_user_id)
    candidates = _load_candidates(db, current_user_id)

    scored: list[MatchStudentOut] = []
    for cand in candidates:
        if cand.profile is None:
            continue
        if exclude_connected and cand.id in connected_map:
            continue
        match = compute_match(me, cand, mode, connected_map, pending_map)
        if _passes_filters(
            match,
            q=q,
            skill=skill,
            college=college,
            language=language,
            location=location,
            availability=availability,
            learning_mode=learning_mode,
        ):
            scored.append(match)

    if sort == "rating":
        scored.sort(key=lambda m: (-m.avg_rating, -m.review_count, -m.compatibility_score, m.full_name.lower()))
    elif sort == "recent":
        last_active = {
            c.id: (c.last_active_at.timestamp() if c.last_active_at else 0.0) for c in candidates
        }
        scored.sort(key=lambda m: (-last_active.get(m.user_id, 0.0), -m.compatibility_score, m.full_name.lower()))
    else:
        scored.sort(
            key=lambda m: (
                -m.compatibility_score,
                -m.avg_rating,
                -m.completion_percentage,
                m.full_name.lower(),
                str(m.user_id),
            )
        )

    total = len(scored)
    total_pages = max(1, ceil(total / page_size)) if total > 0 else 1
    safe_page = max(1, min(page, total_pages))
    start = (safe_page - 1) * page_size
    items = scored[start : start + page_size]

    return PaginatedMatchesOut(
        items=items,
        total=total,
        page=safe_page,
        page_size=page_size,
        total_pages=total_pages,
    )


def get_match_detail(
    db: Session,
    current_user_id: UUID,
    target_user_id: UUID,
    mode: MatchMode = "skill_exchange",
) -> MatchStudentOut:
    if current_user_id == target_user_id:
        raise AppError("Cannot compute compatibility with yourself.", status.HTTP_400_BAD_REQUEST, "SELF_MATCH")

    me = _load_single_user(db, current_user_id)
    target = _load_single_user(db, target_user_id)
    if me is None or me.profile is None:
        raise AppError("Profile not found.", status.HTTP_404_NOT_FOUND, "PROFILE_NOT_FOUND")
    if target is None or target.profile is None or not target.is_active:
        raise AppError("Student profile not found.", status.HTTP_404_NOT_FOUND, "PROFILE_NOT_FOUND")

    connected_map, pending_map = _relation_maps(db, current_user_id)
    return compute_match(me, target, mode, connected_map, pending_map)
