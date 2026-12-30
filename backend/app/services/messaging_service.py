from uuid import UUID

from fastapi import status
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppError
from app.models.collaboration import Connection
from app.models.enums import NotificationType
from app.models.messaging import Conversation, ConversationParticipant, Message, Notification
from app.models.mixins import utcnow
from app.models.user import User
from app.schemas.messaging import (
    ConversationOut,
    ConversationPeerOut,
    MessageCreateIn,
    MessageOut,
)


def _canonical_pair(a: UUID, b: UUID) -> tuple[UUID, UUID]:
    return (a, b) if str(a) < str(b) else (b, a)


def _load_users_map(db: Session, user_ids: set[UUID]) -> dict[UUID, User]:
    if not user_ids:
        return {}
    rows = db.scalars(
        select(User).where(User.id.in_(user_ids)).options(selectinload(User.profile))
    ).all()
    return {u.id: u for u in rows}


def _peer_out(user: User | None, fallback_id: UUID) -> ConversationPeerOut:
    if user is None or user.profile is None:
        return ConversationPeerOut(user_id=fallback_id, full_name="Student")
    return ConversationPeerOut(
        user_id=user.id,
        full_name=user.profile.full_name or "Student",
        avatar_url=user.profile.avatar_url,
        college=user.profile.college,
    )


def _require_participant(db: Session, conversation_id: UUID, user_id: UUID) -> Conversation:
    conv = db.get(Conversation, conversation_id)
    if conv is None:
        raise AppError("Conversation not found.", status.HTTP_404_NOT_FOUND, "CONVERSATION_NOT_FOUND")
    if user_id not in {conv.user_a_id, conv.user_b_id}:
        raise AppError(
            "You are not authorized to access this conversation.",
            status.HTTP_403_FORBIDDEN,
            "FORBIDDEN",
        )
    return conv


def get_or_create_conversation(db: Session, current_user_id: UUID, peer_id: UUID) -> ConversationOut:
    if current_user_id == peer_id:
        raise AppError("Cannot start a conversation with yourself.", status.HTTP_400_BAD_REQUEST, "SELF_CHAT")

    user_a, user_b = _canonical_pair(current_user_id, peer_id)
    conn = db.scalar(
        select(Connection).where(Connection.user_a_id == user_a, Connection.user_b_id == user_b)
    )
    if conn is None:
        raise AppError(
            "You can only message students who are accepted connections.",
            status.HTTP_403_FORBIDDEN,
            "NOT_CONNECTED",
        )

    conv = db.scalar(
        select(Conversation).where(Conversation.user_a_id == user_a, Conversation.user_b_id == user_b)
    )
    if conv is None:
        conv = Conversation(user_a_id=user_a, user_b_id=user_b)
        db.add(conv)
        db.flush()
        db.add(ConversationParticipant(conversation_id=conv.id, user_id=user_a))
        db.add(ConversationParticipant(conversation_id=conv.id, user_id=user_b))
        db.commit()
        db.refresh(conv)

    users_map = _load_users_map(db, {peer_id})
    last_msg = db.scalar(
        select(Message)
        .where(Message.conversation_id == conv.id)
        .order_by(Message.created_at.desc())
        .limit(1)
    )
    unread = db.scalar(
        select(func.count(Message.id)).where(
            Message.conversation_id == conv.id,
            Message.sender_id != current_user_id,
            Message.read_at.is_(None),
        )
    ) or 0

    return ConversationOut(
        id=conv.id,
        peer=_peer_out(users_map.get(peer_id), peer_id),
        last_message_preview=last_msg.body[:120] if last_msg else None,
        last_message_at=conv.last_message_at,
        unread_count=int(unread),
        created_at=conv.created_at,
    )


def list_conversations(db: Session, current_user_id: UUID) -> list[ConversationOut]:
    convs = db.scalars(
        select(Conversation)
        .where(or_(Conversation.user_a_id == current_user_id, Conversation.user_b_id == current_user_id))
        .order_by(Conversation.last_message_at.desc().nullslast(), Conversation.created_at.desc())
    ).all()
    if not convs:
        return []

    conv_ids = [c.id for c in convs]
    peer_ids = {c.user_b_id if c.user_a_id == current_user_id else c.user_a_id for c in convs}
    users_map = _load_users_map(db, peer_ids)

    # Bulk-load unread counts per conversation
    unread_rows = db.execute(
        select(Message.conversation_id, func.count(Message.id))
        .where(
            Message.conversation_id.in_(conv_ids),
            Message.sender_id != current_user_id,
            Message.read_at.is_(None),
        )
        .group_by(Message.conversation_id)
    ).all()
    unread_map = {cid: int(cnt) for cid, cnt in unread_rows}

    # Bulk-load latest message per conversation
    all_msgs = db.scalars(
        select(Message)
        .where(Message.conversation_id.in_(conv_ids))
        .order_by(Message.created_at.desc())
    ).all()
    last_msg_map: dict[UUID, Message] = {}
    for m in all_msgs:
        if m.conversation_id not in last_msg_map:
            last_msg_map[m.conversation_id] = m

    results: list[ConversationOut] = []
    for c in convs:
        peer_id = c.user_b_id if c.user_a_id == current_user_id else c.user_a_id
        last_m = last_msg_map.get(c.id)
        results.append(
            ConversationOut(
                id=c.id,
                peer=_peer_out(users_map.get(peer_id), peer_id),
                last_message_preview=last_m.body[:120] if last_m else None,
                last_message_at=c.last_message_at,
                unread_count=unread_map.get(c.id, 0),
                created_at=c.created_at,
            )
        )
    return results


def list_messages(db: Session, current_user_id: UUID, conversation_id: UUID) -> list[MessageOut]:
    _require_participant(db, conversation_id, current_user_id)

    messages = db.scalars(
        select(Message)
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc())
    ).all()

    now = utcnow()
    marked_any = False
    for msg in messages:
        if msg.sender_id != current_user_id and msg.read_at is None:
            msg.read_at = now
            marked_any = True

    if marked_any:
        part = db.scalar(
            select(ConversationParticipant).where(
                and_(
                    ConversationParticipant.conversation_id == conversation_id,
                    ConversationParticipant.user_id == current_user_id,
                )
            )
        )
        if part is not None:
            part.last_read_at = now
        db.commit()

    return [
        MessageOut(
            id=m.id,
            conversation_id=m.conversation_id,
            sender_id=m.sender_id,
            body=m.body,
            read_at=m.read_at,
            created_at=m.created_at,
        )
        for m in messages
    ]


def send_message(
    db: Session, current_user_id: UUID, conversation_id: UUID, payload: MessageCreateIn
) -> MessageOut:
    conv = _require_participant(db, conversation_id, current_user_id)
    recipient_id = conv.user_b_id if conv.user_a_id == current_user_id else conv.user_a_id

    now = utcnow()
    msg = Message(
        conversation_id=conv.id,
        sender_id=current_user_id,
        body=payload.body,
        created_at=now,
        updated_at=now,
    )
    db.add(msg)
    conv.last_message_at = now

    sender = db.scalar(select(User).where(User.id == current_user_id).options(selectinload(User.profile)))
    sender_name = sender.profile.full_name if sender and sender.profile else "A peer"
    preview = payload.body[:100] + ("…" if len(payload.body) > 100 else "")
    db.add(
        Notification(
            user_id=recipient_id,
            type=NotificationType.NEW_MESSAGE,
            title=f"New message from {sender_name}",
            body=preview,
            entity_type="conversation",
            entity_id=conv.id,
        )
    )

    db.commit()
    db.refresh(msg)
    return MessageOut(
        id=msg.id,
        conversation_id=msg.conversation_id,
        sender_id=msg.sender_id,
        body=msg.body,
        read_at=msg.read_at,
        created_at=msg.created_at,
    )
