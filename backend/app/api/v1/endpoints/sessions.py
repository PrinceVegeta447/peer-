from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.security import AuthenticatedUser
from app.db.session import get_db
from app.models.enums import SessionStatus
from app.schemas.common import ApiResponse
from app.schemas.session import (
    SessionCreateIn,
    SessionInviteBatchIn,
    SessionInviteBatchOut,
    SessionJoinRequestIn,
    SessionOut,
    SessionRequestActionIn,
    SessionRoomOut,
    SessionUpdateIn,
)
from app.services.profile_service import ensure_user_and_profile
from app.services.session_service import (
    cancel_session,
    complete_session,
    create_session,
    get_session_detail,
    get_session_room_access,
    invite_members_to_session,
    list_sessions,
    request_to_join_session,
    respond_to_session_request,
    update_session,
)

router = APIRouter(prefix="/sessions", tags=["Sessions"])


@router.post("", response_model=ApiResponse[SessionOut], status_code=status.HTTP_201_CREATED)
def post_session(
    payload: SessionCreateIn,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[SessionOut]:
    ensure_user_and_profile(db, current_user)
    created = create_session(db, current_user.user_id, payload)
    return ApiResponse(data=created, message="Learning session scheduled.")


@router.get("", response_model=ApiResponse[list[SessionOut]])
def get_sessions(
    scope: str = Query(default="upcoming", pattern="^(upcoming|past|mine|discover)$"),
    session_status: SessionStatus | None = Query(default=None, alias="status"),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[list[SessionOut]]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(
        data=list_sessions(db, current_user.user_id, scope=scope, session_status=session_status)
    )


@router.get("/{session_id}", response_model=ApiResponse[SessionOut])
def get_session(
    session_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[SessionOut]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=get_session_detail(db, current_user.user_id, session_id))


@router.get("/{session_id}/room", response_model=ApiResponse[SessionRoomOut])
def get_session_room(
    session_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[SessionRoomOut]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=get_session_room_access(db, current_user.user_id, session_id))


@router.patch("/{session_id}", response_model=ApiResponse[SessionOut])
def patch_session(
    session_id: UUID,
    payload: SessionUpdateIn,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[SessionOut]:
    updated = update_session(db, current_user.user_id, session_id, payload)
    return ApiResponse(data=updated, message="Session updated.")


@router.post("/{session_id}/invite", response_model=ApiResponse[SessionInviteBatchOut])
def invite_session_members(
    session_id: UUID,
    payload: SessionInviteBatchIn,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[SessionInviteBatchOut]:
    ensure_user_and_profile(db, current_user)
    result = invite_members_to_session(db, current_user.user_id, session_id, payload)
    return ApiResponse(
        data=result,
        message=f"Invited {result.added_count} member(s) to the session room.",
    )


@router.post("/{session_id}/join", response_model=ApiResponse[SessionOut])
def join_session(
    session_id: UUID,
    payload: SessionJoinRequestIn = SessionJoinRequestIn(),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[SessionOut]:
    ensure_user_and_profile(db, current_user)
    updated = request_to_join_session(db, current_user.user_id, session_id, payload)
    return ApiResponse(data=updated, message="Join request sent.")


@router.patch("/{session_id}/requests/{request_id}", response_model=ApiResponse[SessionOut])
def handle_session_request(
    session_id: UUID,
    request_id: UUID,
    payload: SessionRequestActionIn,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[SessionOut]:
    updated = respond_to_session_request(db, current_user.user_id, session_id, request_id, payload)
    return ApiResponse(data=updated, message=f"Request {payload.action}ed.")


@router.post("/{session_id}/complete", response_model=ApiResponse[SessionOut])
def post_complete_session(
    session_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[SessionOut]:
    updated = complete_session(db, current_user.user_id, session_id)
    return ApiResponse(data=updated, message="Session marked completed. XP awarded!")


@router.post("/{session_id}/cancel", response_model=ApiResponse[SessionOut])
def post_cancel_session(
    session_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[SessionOut]:
    updated = cancel_session(db, current_user.user_id, session_id)
    return ApiResponse(data=updated, message="Session cancelled.")
