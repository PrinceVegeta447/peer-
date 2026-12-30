from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.security import AuthenticatedUser
from app.db.session import get_db
from app.schemas.common import ApiResponse
from app.schemas.messaging import NotificationListOut, NotificationOut
from app.services.notification_service import (
    list_notifications,
    mark_all_notifications_read,
    mark_notification_read,
)
from app.services.profile_service import ensure_user_and_profile

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("", response_model=ApiResponse[NotificationListOut])
def get_notifications(
    limit: int = Query(default=50, ge=1, le=100),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[NotificationListOut]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=list_notifications(db, current_user.user_id, limit=limit))


@router.patch("/{notification_id}/read", response_model=ApiResponse[NotificationOut])
def patch_notification_read(
    notification_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[NotificationOut]:
    updated = mark_notification_read(db, current_user.user_id, notification_id)
    return ApiResponse(data=updated)


@router.post("/read-all", response_model=ApiResponse[dict])
def post_read_all(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[dict]:
    count = mark_all_notifications_read(db, current_user.user_id)
    return ApiResponse(data={"updated_count": count})
