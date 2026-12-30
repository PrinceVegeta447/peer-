from uuid import UUID

from fastapi import status
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppError
from app.models.collaboration import Connection, ConnectionRequest
from app.models.enums import NotificationType, RequestStatus
from app.models.messaging import Notification
from app.models.mixins import utcnow
from app.models.user import User, UserSkill
from app.schemas.matching import (
    ConnectionOut,
    ConnectionRequestActionIn,
    ConnectionRequestCreateIn,
    ConnectionRequestOut,
    ConnectionRequestsListOut,
    PeerSummaryOut,
)
from app.services.profile_service import _map_skills


def _canonical_pair(a: UUID, b: UUID) -> tuple[UUID, UUID]:
    return (a, b) if str(a) < str(b) else (b, a)


def _load_users_map(db: Session, user_ids: set[UUID]) -> dict[UUID, User]:
    if not user_ids:
        return {}
    rows = db.scalars(
        select(User)
        .where(User.id.in_(user_ids))
        .options(
            selectinload(User.profile),
            selectinload(User.user_skills).selectinload(UserSkill.skill),
        )
    ).all()
    return {u.id: u for u in rows}


def _to_peer_summary(user: User) -> PeerSummaryOut:
    p = user.profile
    assert p is not None
    teach, learn = _map_skills(user)
    return PeerSummaryOut(
        user_id=user.id,
        full_name=p.full_name or "Student",
        avatar_url=p.avatar_url,
        college=p.college,
        course_branch=p.course_branch,
        location=p.location,
        avg_rating=p.avg_rating,
        total_xp=p.total_xp,
        teach_skills=teach,
        learn_skills=learn,
    )


def send_connection_request(
    db: Session, sender_id: UUID, payload: ConnectionRequestCreateIn
) -> ConnectionRequestOut:
    recipient_id = payload.recipient_id
    if sender_id == recipient_id:
        raise AppError("You cannot send a connection request to yourself.", status.HTTP_400_BAD_REQUEST, "SELF_REQUEST")

    users_map = _load_users_map(db, {sender_id, recipient_id})
    sender = users_map.get(sender_id)
    recipient = users_map.get(recipient_id)
    if recipient is None or recipient.profile is None or not recipient.is_active:
        raise AppError("Recipient student not found.", status.HTTP_404_NOT_FOUND, "USER_NOT_FOUND")
    if sender is None or sender.profile is None:
        raise AppError("Sender profile not found.", status.HTTP_404_NOT_FOUND, "PROFILE_NOT_FOUND")

    user_a, user_b = _canonical_pair(sender_id, recipient_id)
    existing_conn = db.scalar(
        select(Connection).where(Connection.user_a_id == user_a, Connection.user_b_id == user_b)
    )
    if existing_conn is not None:
        raise AppError("You are already connected with this student.", status.HTTP_409_CONFLICT, "ALREADY_CONNECTED")

    existing_req = db.scalar(
        select(ConnectionRequest).where(
            ConnectionRequest.status == RequestStatus.PENDING,
            or_(
                and_(ConnectionRequest.sender_id == sender_id, ConnectionRequest.recipient_id == recipient_id),
                and_(ConnectionRequest.sender_id == recipient_id, ConnectionRequest.recipient_id == sender_id),
            ),
        )
    )
    if existing_req is not None:
        raise AppError(
            "A pending connection request already exists between you and this student.",
            status.HTTP_409_CONFLICT,
            "DUPLICATE_REQUEST",
        )

    req = ConnectionRequest(
        sender_id=sender_id,
        recipient_id=recipient_id,
        message=payload.message.strip() if payload.message else None,
        status=RequestStatus.PENDING,
    )
    db.add(req)
    db.flush()

    db.add(
        Notification(
            user_id=recipient_id,
            type=NotificationType.CONNECTION_REQUEST,
            title="New connection request",
            body=f"{sender.profile.full_name or 'A student'} wants to connect with you on PeerLoop.",
            entity_type="connection_request",
            entity_id=req.id,
        )
    )

    db.commit()
    db.refresh(req)
    return ConnectionRequestOut(
        id=req.id,
        sender_id=req.sender_id,
        recipient_id=req.recipient_id,
        message=req.message,
        status=req.status,
        created_at=req.created_at,
        responded_at=req.responded_at,
        peer=_to_peer_summary(recipient),
    )


def list_connection_requests(db: Session, current_user_id: UUID) -> ConnectionRequestsListOut:
    incoming_rows = db.scalars(
        select(ConnectionRequest)
        .where(
            ConnectionRequest.recipient_id == current_user_id,
            ConnectionRequest.status == RequestStatus.PENDING,
        )
        .order_by(ConnectionRequest.created_at.desc())
    ).all()

    outgoing_rows = db.scalars(
        select(ConnectionRequest)
        .where(
            ConnectionRequest.sender_id == current_user_id,
            ConnectionRequest.status == RequestStatus.PENDING,
        )
        .order_by(ConnectionRequest.created_at.desc())
    ).all()

    peer_ids = {r.sender_id for r in incoming_rows} | {r.recipient_id for r in outgoing_rows}
    users_map = _load_users_map(db, peer_ids)

    incoming = [
        ConnectionRequestOut(
            id=r.id,
            sender_id=r.sender_id,
            recipient_id=r.recipient_id,
            message=r.message,
            status=r.status,
            created_at=r.created_at,
            responded_at=r.responded_at,
            peer=_to_peer_summary(users_map[r.sender_id]),
        )
        for r in incoming_rows
        if r.sender_id in users_map and users_map[r.sender_id].profile is not None
    ]

    outgoing = [
        ConnectionRequestOut(
            id=r.id,
            sender_id=r.sender_id,
            recipient_id=r.recipient_id,
            message=r.message,
            status=r.status,
            created_at=r.created_at,
            responded_at=r.responded_at,
            peer=_to_peer_summary(users_map[r.recipient_id]),
        )
        for r in outgoing_rows
        if r.recipient_id in users_map and users_map[r.recipient_id].profile is not None
    ]

    return ConnectionRequestsListOut(incoming=incoming, outgoing=outgoing)


def act_on_connection_request(
    db: Session,
    current_user_id: UUID,
    request_id: UUID,
    payload: ConnectionRequestActionIn,
) -> ConnectionRequestOut:
    req = db.get(ConnectionRequest, request_id)
    if req is None:
        raise AppError("Connection request not found.", status.HTTP_404_NOT_FOUND, "REQUEST_NOT_FOUND")
    if req.status != RequestStatus.PENDING:
        raise AppError("This connection request has already been handled.", status.HTTP_409_CONFLICT, "REQUEST_NOT_PENDING")

    users_map = _load_users_map(db, {req.sender_id, req.recipient_id})
    now = utcnow()

    if payload.action in {"accept", "reject"}:
        if req.recipient_id != current_user_id:
            raise AppError(
                "Only the recipient can accept or reject this request.",
                status.HTTP_403_FORBIDDEN,
                "FORBIDDEN",
            )
        req.status = RequestStatus.ACCEPTED if payload.action == "accept" else RequestStatus.REJECTED
        req.responded_at = now

        if payload.action == "accept":
            user_a, user_b = _canonical_pair(req.sender_id, req.recipient_id)
            existing_conn = db.scalar(
                select(Connection).where(Connection.user_a_id == user_a, Connection.user_b_id == user_b)
            )
            if existing_conn is None:
                db.add(Connection(user_a_id=user_a, user_b_id=user_b))
            recipient_name = (
                users_map[req.recipient_id].profile.full_name
                if req.recipient_id in users_map and users_map[req.recipient_id].profile
                else "A student"
            )
            db.add(
                Notification(
                    user_id=req.sender_id,
                    type=NotificationType.CONNECTION_ACCEPTED,
                    title="Connection accepted",
                    body=f"{recipient_name or 'A student'} accepted your connection request!",
                    entity_type="connection_request",
                    entity_id=req.id,
                )
            )
    else:
        if req.sender_id != current_user_id:
            raise AppError(
                "Only the sender can cancel this outgoing request.",
                status.HTTP_403_FORBIDDEN,
                "FORBIDDEN",
            )
        req.status = RequestStatus.CANCELLED
        req.responded_at = now

    db.commit()
    if payload.action == "accept":
        from app.services.gamification_service import evaluate_and_unlock_achievements
        evaluate_and_unlock_achievements(db, req.sender_id)
        evaluate_and_unlock_achievements(db, req.recipient_id)
        db.commit()
    db.refresh(req)

    peer_id = req.sender_id if current_user_id == req.recipient_id else req.recipient_id
    return ConnectionRequestOut(
        id=req.id,
        sender_id=req.sender_id,
        recipient_id=req.recipient_id,
        message=req.message,
        status=req.status,
        created_at=req.created_at,
        responded_at=req.responded_at,
        peer=_to_peer_summary(users_map[peer_id]),
    )


def list_connections(db: Session, current_user_id: UUID) -> list[ConnectionOut]:
    rows = db.scalars(
        select(Connection)
        .where(or_(Connection.user_a_id == current_user_id, Connection.user_b_id == current_user_id))
        .order_by(Connection.created_at.desc())
    ).all()

    peer_ids = {r.user_b_id if r.user_a_id == current_user_id else r.user_a_id for r in rows}
    users_map = _load_users_map(db, peer_ids)

    items: list[ConnectionOut] = []
    for r in rows:
        peer_id = r.user_b_id if r.user_a_id == current_user_id else r.user_a_id
        peer = users_map.get(peer_id)
        if peer and peer.profile:
            items.append(ConnectionOut(id=r.id, connected_at=r.created_at, peer=_to_peer_summary(peer)))
    return items


def remove_connection(db: Session, current_user_id: UUID, connection_id: UUID) -> None:
    conn = db.get(Connection, connection_id)
    if conn is None:
        raise AppError("Connection not found.", status.HTTP_404_NOT_FOUND, "CONNECTION_NOT_FOUND")
    if current_user_id not in {conn.user_a_id, conn.user_b_id}:
        raise AppError("You are not authorized to remove this connection.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")

    db.delete(conn)
    db.commit()
