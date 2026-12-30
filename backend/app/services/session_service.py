from datetime import datetime, timezone
import hashlib
import hmac
import logging
from uuid import UUID

import httpx
from fastapi import status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.models.collaboration import (
    Connection,
    LearningSession,
    SessionParticipant,
    SessionRequest,
)
from app.models.enums import (
    NotificationType,
    RequestStatus,
    SessionParticipantRole,
    SessionStatus,
    XPReason,
)
from app.models.gamification import XPTransaction
from app.models.messaging import Notification
from app.models.mixins import utcnow
from app.models.user import Skill, User
from app.schemas.session import (
    SessionCreateIn,
    SessionInviteBatchIn,
    SessionInviteBatchOut,
    SessionJoinRequestIn,
    SessionOut,
    SessionParticipantOut,
    SessionRequestActionIn,
    SessionRequestOut,
    SessionRoomOut,
    SessionUpdateIn,
    SessionUserMiniOut,
)

logger = logging.getLogger("peerloop.sessions")

XP_SESSION_COMPLETED = 50
XP_SESSION_HOSTED = 30


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _load_users_map(db: Session, user_ids: set[UUID]) -> dict[UUID, User]:
    if not user_ids:
        return {}
    rows = db.scalars(
        select(User).where(User.id.in_(user_ids)).options(selectinload(User.profile))
    ).all()
    return {u.id: u for u in rows}


def _mini(user: User | None, fallback_id: UUID) -> SessionUserMiniOut:
    if user is None or user.profile is None:
        return SessionUserMiniOut(user_id=fallback_id, full_name="Student")
    return SessionUserMiniOut(
        user_id=user.id,
        full_name=user.profile.full_name or "Student",
        avatar_url=user.profile.avatar_url,
        college=user.profile.college,
    )


def _load_session_bundle(db: Session, session_id: UUID) -> LearningSession | None:
    stmt = (
        select(LearningSession)
        .where(LearningSession.id == session_id)
        .options(
            selectinload(LearningSession.participants),
            selectinload(LearningSession.requests),
        )
    )
    return db.scalar(stmt)


def _serialize_session(
    s: LearningSession,
    current_user_id: UUID,
    users_map: dict[UUID, User],
    skills_map: dict[UUID, str],
    *,
    include_requests: bool = False,
) -> SessionOut:
    participant_ids = {p.user_id for p in s.participants}
    is_host = s.host_id == current_user_id
    is_participant = is_host or current_user_id in participant_ids

    my_req = next((r for r in s.requests if r.requester_id == current_user_id), None)

    participants_out = [
        SessionParticipantOut(
            user_id=p.user_id,
            full_name=_mini(users_map.get(p.user_id), p.user_id).full_name,
            avatar_url=_mini(users_map.get(p.user_id), p.user_id).avatar_url,
            college=_mini(users_map.get(p.user_id), p.user_id).college,
            role=p.role,
            joined_at=p.created_at,
        )
        for p in sorted(s.participants, key=lambda x: (0 if x.role == SessionParticipantRole.HOST else 1, x.created_at))
    ]

    requests_out: list[SessionRequestOut] = []
    if include_requests and is_host:
        requests_out = [
            SessionRequestOut(
                id=r.id,
                session_id=r.session_id,
                requester=_mini(users_map.get(r.requester_id), r.requester_id),
                message=r.message,
                status=r.status,
                created_at=r.created_at,
            )
            for r in sorted(s.requests, key=lambda x: x.created_at, reverse=True)
            if r.status == RequestStatus.PENDING
        ]

    return SessionOut(
        id=s.id,
        host_id=s.host_id,
        host=_mini(users_map.get(s.host_id), s.host_id),
        skill_id=s.skill_id,
        skill_name=skills_map.get(s.skill_id) if s.skill_id else None,
        title=s.title,
        description=s.description,
        topic=s.topic,
        scheduled_at=_ensure_utc(s.scheduled_at),
        duration_minutes=s.duration_minutes,
        # Strictly protect private meeting link for participants only
        meeting_link=s.meeting_link if is_participant else None,
        learning_mode=s.learning_mode,
        max_participants=s.max_participants,
        status=s.status,
        participant_count=len(s.participants),
        is_participant=is_participant,
        is_host=is_host,
        my_request_status=my_req.status if my_req else None,
        participants=participants_out,
        requests=requests_out,
        created_at=s.created_at,
        updated_at=s.updated_at,
    )


def _get_connected_user_ids(db: Session, user_id: UUID) -> set[UUID]:
    conns = db.scalars(
        select(Connection).where(or_(Connection.user_a_id == user_id, Connection.user_b_id == user_id))
    ).all()
    return {c.user_b_id if c.user_a_id == user_id else c.user_a_id for c in conns}


def create_session(db: Session, host_id: UUID, payload: SessionCreateIn) -> SessionOut:
    now = utcnow()
    if payload.scheduled_at <= now:
        raise AppError("Session date and time must be in the future.", status.HTTP_400_BAD_REQUEST, "INVALID_SCHEDULE_TIME")

    if payload.skill_id is not None and db.get(Skill, payload.skill_id) is None:
        raise AppError("Selected skill does not exist.", status.HTTP_400_BAD_REQUEST, "UNKNOWN_SKILL_ID")

    invite_ids = [uid for uid in dict.fromkeys(payload.invite_user_ids) if uid != host_id]
    if invite_ids:
        connected_ids = _get_connected_user_ids(db, host_id)
        not_connected = [str(uid) for uid in invite_ids if uid not in connected_ids]
        if not_connected:
            raise AppError(
                "You can only directly invite users you are connected with.",
                status.HTTP_403_FORBIDDEN,
                "INVITE_NOT_CONNECTED",
            )
        if len(invite_ids) + 1 > payload.max_participants:
            raise AppError(
                "Invited participants exceed max_participants limit.",
                status.HTTP_400_BAD_REQUEST,
                "CAPACITY_EXCEEDED",
            )

    session_obj = LearningSession(
        host_id=host_id,
        skill_id=payload.skill_id,
        title=payload.title.strip(),
        description=payload.description.strip() if payload.description else None,
        topic=payload.topic.strip(),
        scheduled_at=payload.scheduled_at,
        duration_minutes=payload.duration_minutes,
        meeting_link=payload.meeting_link,
        learning_mode=payload.learning_mode,
        max_participants=payload.max_participants,
        status=SessionStatus.SCHEDULED,
    )
    db.add(session_obj)
    db.flush()

    db.add(
        SessionParticipant(
            session_id=session_obj.id,
            user_id=host_id,
            role=SessionParticipantRole.HOST,
        )
    )

    host_user = db.scalar(select(User).where(User.id == host_id).options(selectinload(User.profile)))
    host_name = host_user.profile.full_name if host_user and host_user.profile else "A peer"

    for uid in invite_ids:
        db.add(
            SessionParticipant(
                session_id=session_obj.id,
                user_id=uid,
                role=SessionParticipantRole.PARTICIPANT,
            )
        )
        db.add(
            Notification(
                user_id=uid,
                type=NotificationType.SESSION_INVITATION,
                title="Session invitation",
                body=f"{host_name} added you to \"{session_obj.title}\".",
                entity_type="session",
                entity_id=session_obj.id,
            )
        )

    db.commit()
    return get_session_detail(db, host_id, session_obj.id)


def list_sessions(
    db: Session,
    current_user_id: UUID,
    *,
    scope: str = "upcoming",
    session_status: SessionStatus | None = None,
) -> list[SessionOut]:
    stmt = select(LearningSession).options(
        selectinload(LearningSession.participants),
        selectinload(LearningSession.requests),
    )
    if session_status is not None:
        stmt = stmt.where(LearningSession.status == session_status)

    all_sessions = list(db.scalars(stmt.order_by(LearningSession.scheduled_at.asc())).all())
    now = utcnow()

    filtered: list[LearningSession] = []
    for s in all_sessions:
        is_member = s.host_id == current_user_id or any(p.user_id == current_user_id for p in s.participants)
        sched = _ensure_utc(s.scheduled_at)
        if scope == "mine":
            if is_member:
                filtered.append(s)
        elif scope == "upcoming":
            if is_member and s.status in {SessionStatus.SCHEDULED, SessionStatus.ONGOING}:
                filtered.append(s)
        elif scope == "past":
            if is_member and (s.status in {SessionStatus.COMPLETED, SessionStatus.CANCELLED} or sched < now):
                filtered.append(s)
        elif scope == "discover":
            if (
                not is_member
                and s.status == SessionStatus.SCHEDULED
                and len(s.participants) < s.max_participants
            ):
                filtered.append(s)
        else:
            if is_member:
                filtered.append(s)

    if scope == "past":
        filtered.sort(key=lambda x: _ensure_utc(x.scheduled_at), reverse=True)

    user_ids: set[UUID] = set()
    skill_ids: set[UUID] = set()
    for s in filtered:
        user_ids.add(s.host_id)
        for p in s.participants:
            user_ids.add(p.user_id)
        if s.skill_id:
            skill_ids.add(s.skill_id)

    users_map = _load_users_map(db, user_ids)
    skills_map = (
        {sk.id: sk.name for sk in db.scalars(select(Skill).where(Skill.id.in_(skill_ids))).all()}
        if skill_ids
        else {}
    )
    return [_serialize_session(s, current_user_id, users_map, skills_map) for s in filtered]


def get_session_detail(db: Session, current_user_id: UUID, session_id: UUID) -> SessionOut:
    s = _load_session_bundle(db, session_id)
    if s is None:
        raise AppError("Session not found.", status.HTTP_404_NOT_FOUND, "SESSION_NOT_FOUND")

    user_ids = {s.host_id} | {p.user_id for p in s.participants} | {r.requester_id for r in s.requests}
    users_map = _load_users_map(db, user_ids)
    skills_map: dict[UUID, str] = {}
    if s.skill_id:
        skill = db.get(Skill, s.skill_id)
        if skill:
            skills_map[skill.id] = skill.name

    return _serialize_session(s, current_user_id, users_map, skills_map, include_requests=True)


def update_session(
    db: Session, current_user_id: UUID, session_id: UUID, payload: SessionUpdateIn
) -> SessionOut:
    s = _load_session_bundle(db, session_id)
    if s is None:
        raise AppError("Session not found.", status.HTTP_404_NOT_FOUND, "SESSION_NOT_FOUND")
    if s.host_id != current_user_id:
        raise AppError("Only the session host can update session details.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")
    if s.status in {SessionStatus.COMPLETED, SessionStatus.CANCELLED}:
        raise AppError("Cannot modify a completed or cancelled session.", status.HTTP_409_CONFLICT, "SESSION_CLOSED")

    data = payload.model_dump(exclude_unset=True)
    for field in ["title", "topic", "description", "scheduled_at", "duration_minutes", "meeting_link", "learning_mode", "max_participants"]:
        if field in data:
            val = data[field]
            if field == "max_participants" and val < len(s.participants):
                raise AppError(
                    "max_participants cannot be lower than current participant count.",
                    status.HTTP_400_BAD_REQUEST,
                    "CAPACITY_TOO_LOW",
                )
            setattr(s, field, val.strip() if isinstance(val, str) else val)

    db.commit()
    return get_session_detail(db, current_user_id, session_id)


def request_to_join_session(
    db: Session, requester_id: UUID, session_id: UUID, payload: SessionJoinRequestIn
) -> SessionOut:
    s = _load_session_bundle(db, session_id)
    if s is None:
        raise AppError("Session not found.", status.HTTP_404_NOT_FOUND, "SESSION_NOT_FOUND")
    if s.status != SessionStatus.SCHEDULED:
        raise AppError("You can only request to join scheduled sessions.", status.HTTP_409_CONFLICT, "SESSION_NOT_OPEN")
    if s.host_id == requester_id or any(p.user_id == requester_id for p in s.participants):
        raise AppError("You are already a participant in this session.", status.HTTP_409_CONFLICT, "ALREADY_PARTICIPANT")
    if len(s.participants) >= s.max_participants:
        raise AppError("This session is already full.", status.HTTP_409_CONFLICT, "SESSION_FULL")
    if any(r.requester_id == requester_id and r.status == RequestStatus.PENDING for r in s.requests):
        raise AppError("You already have a pending join request for this session.", status.HTTP_409_CONFLICT, "DUPLICATE_REQUEST")

    req = db.scalar(
        select(SessionRequest).where(
            SessionRequest.session_id == session_id,
            SessionRequest.requester_id == requester_id,
        )
    )
    if req is not None:
        req.status = RequestStatus.PENDING
        req.message = payload.message.strip() if payload.message else None
    else:
        req = SessionRequest(
            session_id=session_id,
            requester_id=requester_id,
            message=payload.message.strip() if payload.message else None,
            status=RequestStatus.PENDING,
        )
        db.add(req)

    requester_user = db.scalar(select(User).where(User.id == requester_id).options(selectinload(User.profile)))
    requester_name = requester_user.profile.full_name if requester_user and requester_user.profile else "A student"
    db.add(
        Notification(
            user_id=s.host_id,
            type=NotificationType.SESSION_REQUEST,
            title="New session join request",
            body=f"{requester_name} requested to join \"{s.title}\".",
            entity_type="session",
            entity_id=s.id,
        )
    )
    db.commit()
    return get_session_detail(db, requester_id, session_id)


def respond_to_session_request(
    db: Session,
    host_id: UUID,
    session_id: UUID,
    request_id: UUID,
    payload: SessionRequestActionIn,
) -> SessionOut:
    s = _load_session_bundle(db, session_id)
    if s is None:
        raise AppError("Session not found.", status.HTTP_404_NOT_FOUND, "SESSION_NOT_FOUND")
    if s.host_id != host_id:
        raise AppError("Only the session host can respond to join requests.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")

    req = next((r for r in s.requests if r.id == request_id), None)
    if req is None:
        raise AppError("Session request not found.", status.HTTP_404_NOT_FOUND, "REQUEST_NOT_FOUND")
    if req.status != RequestStatus.PENDING:
        raise AppError("This request has already been handled.", status.HTTP_409_CONFLICT, "REQUEST_NOT_PENDING")

    if payload.action == "accept":
        if len(s.participants) >= s.max_participants:
            raise AppError("Session is full.", status.HTTP_409_CONFLICT, "SESSION_FULL")
        req.status = RequestStatus.ACCEPTED
        if not any(p.user_id == req.requester_id for p in s.participants):
            db.add(
                SessionParticipant(
                    session_id=s.id,
                    user_id=req.requester_id,
                    role=SessionParticipantRole.PARTICIPANT,
                )
            )
        db.add(
            Notification(
                user_id=req.requester_id,
                type=NotificationType.SESSION_REQUEST_ACCEPTED,
                title="Session request accepted",
                body=f"You're confirmed for \"{s.title}\"!",
                entity_type="session",
                entity_id=s.id,
            )
        )
    else:
        req.status = RequestStatus.REJECTED

    db.commit()
    return get_session_detail(db, host_id, session_id)


def _award_xp_idempotent(
    db: Session,
    *,
    user: User,
    amount: int,
    reason: XPReason,
    source_id: UUID,
    description: str,
) -> None:
    if user.profile is None:
        return
    exists = db.scalar(
        select(XPTransaction).where(
            XPTransaction.user_id == user.id,
            XPTransaction.reason == reason,
            XPTransaction.source_type == "session",
            XPTransaction.source_id == source_id,
        )
    )
    if exists is not None:
        return
    db.add(
        XPTransaction(
            user_id=user.id,
            amount=amount,
            reason=reason,
            source_type="session",
            source_id=source_id,
            description=description,
        )
    )
    user.profile.total_xp += amount


def complete_session(db: Session, current_user_id: UUID, session_id: UUID) -> SessionOut:
    s = _load_session_bundle(db, session_id)
    if s is None:
        raise AppError("Session not found.", status.HTTP_404_NOT_FOUND, "SESSION_NOT_FOUND")
    if s.host_id != current_user_id:
        raise AppError("Only the session host can mark this session completed.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")
    if s.status == SessionStatus.COMPLETED:
        raise AppError("Session is already completed.", status.HTTP_409_CONFLICT, "ALREADY_COMPLETED")
    if s.status == SessionStatus.CANCELLED:
        raise AppError("Cancelled sessions cannot be marked completed.", status.HTTP_409_CONFLICT, "SESSION_CANCELLED")

    s.status = SessionStatus.COMPLETED
    member_ids = {p.user_id for p in s.participants} | {s.host_id}
    users_map = _load_users_map(db, member_ids)

    for uid, user in users_map.items():
        if user.profile is not None:
            user.profile.sessions_completed += 1
            user.profile.total_learning_minutes += s.duration_minutes
        _award_xp_idempotent(
            db,
            user=user,
            amount=XP_SESSION_COMPLETED,
            reason=XPReason.SESSION_COMPLETED,
            source_id=s.id,
            description=f"Completed session: {s.title}",
        )
        if uid == s.host_id:
            _award_xp_idempotent(
                db,
                user=user,
                amount=XP_SESSION_HOSTED,
                reason=XPReason.SESSION_HOSTED,
                source_id=s.id,
                description=f"Hosted session: {s.title}",
            )
        if uid != current_user_id:
            db.add(
                Notification(
                    user_id=uid,
                    type=NotificationType.SESSION_COMPLETED,
                    title="Session completed",
                    body=f"\"{s.title}\" is complete! You earned +{XP_SESSION_COMPLETED} XP.",
                    entity_type="session",
                    entity_id=s.id,
                )
            )

    db.commit()
    from app.services.gamification_service import evaluate_and_unlock_achievements
    for uid in member_ids:
        evaluate_and_unlock_achievements(db, uid)
    db.commit()
    return get_session_detail(db, current_user_id, session_id)


def cancel_session(db: Session, current_user_id: UUID, session_id: UUID) -> SessionOut:
    s = _load_session_bundle(db, session_id)
    if s is None:
        raise AppError("Session not found.", status.HTTP_404_NOT_FOUND, "SESSION_NOT_FOUND")
    if s.host_id != current_user_id:
        raise AppError("Only the session host can cancel this session.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")
    if s.status in {SessionStatus.COMPLETED, SessionStatus.CANCELLED}:
        raise AppError("This session is already closed.", status.HTTP_409_CONFLICT, "SESSION_CLOSED")

    s.status = SessionStatus.CANCELLED
    for p in s.participants:
        if p.user_id != current_user_id:
            db.add(
                Notification(
                    user_id=p.user_id,
                    type=NotificationType.SESSION_REMINDER,
                    title="Session cancelled",
                    body=f"\"{s.title}\" was cancelled by the host.",
                    entity_type="session",
                    entity_id=s.id,
                )
            )
    db.commit()
    return get_session_detail(db, current_user_id, session_id)


def invite_members_to_session(
    db: Session,
    host_id: UUID,
    session_id: UUID,
    payload: SessionInviteBatchIn,
) -> SessionInviteBatchOut:
    """Host-only batch invite adding multiple accepted connections to a session room atomically."""
    s = _load_session_bundle(db, session_id)
    if s is None:
        raise AppError("Session not found.", status.HTTP_404_NOT_FOUND, "SESSION_NOT_FOUND")
    if s.host_id != host_id:
        raise AppError("Only the session host can invite members.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")
    if s.status in {SessionStatus.COMPLETED, SessionStatus.CANCELLED}:
        raise AppError("Cannot invite members to a closed session.", status.HTTP_409_CONFLICT, "SESSION_CLOSED")

    unique_ids = [uid for uid in dict.fromkeys(payload.user_ids) if uid != host_id]
    if not unique_ids:
        raise AppError("Select at least one peer to invite.", status.HTTP_400_BAD_REQUEST, "EMPTY_INVITES")

    connected_ids = _get_connected_user_ids(db, host_id)
    not_connected = [str(uid) for uid in unique_ids if uid not in connected_ids]
    if not_connected:
        raise AppError(
            "You can only directly invite students you are connected with.",
            status.HTTP_403_FORBIDDEN,
            "INVITE_NOT_CONNECTED",
        )

    existing_member_ids = {s.host_id} | {p.user_id for p in s.participants}
    to_add = [uid for uid in unique_ids if uid not in existing_member_ids]
    already_joined = len(unique_ids) - len(to_add)

    if to_add:
        projected_total = len(existing_member_ids) + len(to_add)
        if projected_total > s.max_participants:
            if payload.auto_expand_capacity and projected_total <= 50:
                s.max_participants = projected_total
            else:
                raise AppError(
                    f"Adding {len(to_add)} member(s) exceeds max capacity ({s.max_participants}).",
                    status.HTTP_400_BAD_REQUEST,
                    "CAPACITY_EXCEEDED",
                )

        host_user = db.scalar(select(User).where(User.id == host_id).options(selectinload(User.profile)))
        host_name = host_user.profile.full_name if host_user and host_user.profile else "A peer"

        for uid in to_add:
            db.add(
                SessionParticipant(
                    session_id=s.id,
                    user_id=uid,
                    role=SessionParticipantRole.PARTICIPANT,
                )
            )
            db.add(
                Notification(
                    user_id=uid,
                    type=NotificationType.SESSION_INVITATION,
                    title="Session room invitation",
                    body=f"{host_name} invited you to join \"{s.title}\".",
                    entity_type="session",
                    entity_id=s.id,
                )
            )

        db.commit()

    return SessionInviteBatchOut(
        added_count=len(to_add),
        already_joined_count=already_joined,
        session=get_session_detail(db, host_id, s.id),
    )


def _derive_room_name(session_id: UUID) -> str:
    """Create a deterministic yet unguessable room identifier for a PeerLoop session."""
    settings = get_settings()
    secret = (settings.ROOM_SECRET or settings.SUPABASE_JWT_SECRET or settings.SUPABASE_URL or "peerloop-room").encode("utf-8")
    digest = hmac.new(secret, str(session_id).encode("utf-8"), hashlib.sha256).hexdigest()[:16]
    return f"PeerLoop-{digest}"


def _create_or_fetch_daily_room(room_name: str, api_key: str, display_name: str, is_host: bool) -> tuple[str, str]:
    """Ensure a private Daily.co room exists and issue a short-lived meeting token."""
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    exp_ts = int(datetime.now(timezone.utc).timestamp()) + 4 * 3600

    with httpx.Client(timeout=10.0) as client:
        res = client.get(f"https://api.daily.co/v1/rooms/{room_name}", headers=headers)
        if res.status_code == 404:
            create_res = client.post(
                "https://api.daily.co/v1/rooms",
                headers=headers,
                json={
                    "name": room_name,
                    "privacy": "private",
                    "properties": {"exp": exp_ts, "enable_screenshare": True, "enable_chat": True},
                },
            )
            create_res.raise_for_status()
            room_url = create_res.json()["url"]
        else:
            res.raise_for_status()
            room_url = res.json()["url"]

        tok_res = client.post(
            "https://api.daily.co/v1/meeting-tokens",
            headers=headers,
            json={
                "properties": {
                    "room_name": room_name,
                    "user_name": display_name,
                    "is_owner": is_host,
                    "exp": exp_ts,
                }
            },
        )
        tok_res.raise_for_status()
        token = tok_res.json()["token"]
        return room_url, token


def get_session_room_access(db: Session, current_user_id: UUID, session_id: UUID) -> SessionRoomOut:
    """Authorize a confirmed participant and return embedded room credentials."""
    s = _load_session_bundle(db, session_id)
    if s is None:
        raise AppError("Session not found.", status.HTTP_404_NOT_FOUND, "SESSION_NOT_FOUND")

    is_host = s.host_id == current_user_id
    is_participant = is_host or any(p.user_id == current_user_id for p in s.participants)
    if not is_participant:
        raise AppError(
            "Only confirmed participants can enter this session room.",
            status.HTTP_403_FORBIDDEN,
            "NOT_PARTICIPANT",
        )
    if s.status == SessionStatus.CANCELLED:
        raise AppError(
            "This session has been cancelled and its room is closed.",
            status.HTTP_409_CONFLICT,
            "SESSION_CANCELLED",
        )

    user_ids = {s.host_id} | {p.user_id for p in s.participants}
    users_map = _load_users_map(db, user_ids)
    me = users_map.get(current_user_id)
    display_name = (me.profile.full_name if me and me.profile else "") or "PeerLoop Student"

    participants_out = [
        SessionParticipantOut(
            user_id=p.user_id,
            full_name=_mini(users_map.get(p.user_id), p.user_id).full_name,
            avatar_url=_mini(users_map.get(p.user_id), p.user_id).avatar_url,
            college=_mini(users_map.get(p.user_id), p.user_id).college,
            role=p.role,
            joined_at=p.created_at,
        )
        for p in sorted(s.participants, key=lambda x: (0 if x.role == SessionParticipantRole.HOST else 1, x.created_at))
    ]

    settings = get_settings()
    room_name = _derive_room_name(s.id)

    ice_servers: list[dict] = [
        {"urls": "stun:stun.l.google.com:19302"},
        {"urls": "stun:stun1.l.google.com:19302"},
    ]
    if settings.TURN_URL.strip():
        turn_entry: dict = {"urls": settings.TURN_URL.strip()}
        if settings.TURN_USERNAME.strip():
            turn_entry["username"] = settings.TURN_USERNAME.strip()
        if settings.TURN_CREDENTIAL.strip():
            turn_entry["credential"] = settings.TURN_CREDENTIAL.strip()
        ice_servers.append(turn_entry)

    # Upgrade path: if DAILY_API_KEY is configured, issue private Daily.co token room
    if settings.DAILY_API_KEY.strip():
        try:
            room_url, token = _create_or_fetch_daily_room(
                room_name, settings.DAILY_API_KEY.strip(), display_name, is_host
            )
            return SessionRoomOut(
                session_id=s.id,
                title=s.title,
                topic=s.topic,
                provider="daily",
                room_name=room_name,
                room_url=room_url,
                domain="daily.co",
                token=token,
                ice_servers=ice_servers,
                display_name=display_name,
                scheduled_at=_ensure_utc(s.scheduled_at),
                duration_minutes=s.duration_minutes,
                is_host=is_host,
                external_meeting_link=s.meeting_link,
                status=s.status,
                participants=participants_out,
            )
        except Exception as exc:
            logger.warning("Daily.co room setup failed (%s); falling back to native WebRTC.", exc.__class__.__name__)

    return SessionRoomOut(
        session_id=s.id,
        title=s.title,
        topic=s.topic,
        provider="webrtc",
        room_name=room_name,
        room_url=None,
        domain=None,
        token=None,
        ice_servers=ice_servers,
        display_name=display_name,
        scheduled_at=_ensure_utc(s.scheduled_at),
        duration_minutes=s.duration_minutes,
        is_host=is_host,
        external_meeting_link=s.meeting_link,
        status=s.status,
        participants=participants_out,
    )
