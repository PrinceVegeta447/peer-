from uuid import UUID

from fastapi import status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.models.messaging import Notification
from app.models.mixins import utcnow
from app.schemas.messaging import NotificationListOut, NotificationOut


def list_notifications(db: Session, user_id: UUID, limit: int = 50) -> NotificationListOut:
    rows = db.scalars(
        select(Notification)
        .where(Notification.user_id == user_id)
        .order_by(Notification.created_at.desc())
        .limit(limit)
    ).all()

    unread = db.scalar(
        select(func.count(Notification.id)).where(
            Notification.user_id == user_id,
            Notification.is_read.is_(False),
        )
    ) or 0

    return NotificationListOut(
        items=[
            NotificationOut(
                id=n.id,
                type=n.type,
                title=n.title,
                body=n.body,
                entity_type=n.entity_type,
                entity_id=n.entity_id,
                is_read=n.is_read,
                read_at=n.read_at,
                created_at=n.created_at,
            )
            for n in rows
        ],
        unread_count=int(unread),
    )


def mark_notification_read(db: Session, user_id: UUID, notification_id: UUID) -> NotificationOut:
    notif = db.get(Notification, notification_id)
    if notif is None:
        raise AppError("Notification not found.", status.HTTP_404_NOT_FOUND, "NOTIFICATION_NOT_FOUND")
    if notif.user_id != user_id:
        raise AppError("Not authorized to modify this notification.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")

    if not notif.is_read:
        notif.is_read = True
        notif.read_at = utcnow()
        db.commit()
        db.refresh(notif)

    return NotificationOut(
        id=notif.id,
        type=notif.type,
        title=notif.title,
        body=notif.body,
        entity_type=notif.entity_type,
        entity_id=notif.entity_id,
        is_read=notif.is_read,
        read_at=notif.read_at,
        created_at=notif.created_at,
    )


def mark_all_notifications_read(db: Session, user_id: UUID) -> int:
    rows = db.scalars(
        select(Notification).where(Notification.user_id == user_id, Notification.is_read.is_(False))
    ).all()
    now = utcnow()
    for n in rows:
        n.is_read = True
        n.read_at = now
    if rows:
        db.commit()
    return len(rows)
