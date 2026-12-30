from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.security import AuthenticatedUser
from app.db.session import get_db
from app.schemas.common import ApiResponse
from app.schemas.matching import (
    ConnectionOut,
    ConnectionRequestActionIn,
    ConnectionRequestCreateIn,
    ConnectionRequestOut,
    ConnectionRequestsListOut,
)
from app.services.connection_service import (
    act_on_connection_request,
    list_connection_requests,
    list_connections,
    remove_connection,
    send_connection_request,
)
from app.services.profile_service import ensure_user_and_profile

router = APIRouter(prefix="/connections", tags=["Connections"])


@router.post("/request", response_model=ApiResponse[ConnectionRequestOut], status_code=status.HTTP_201_CREATED)
def create_request(
    payload: ConnectionRequestCreateIn,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[ConnectionRequestOut]:
    ensure_user_and_profile(db, current_user)
    created = send_connection_request(db, current_user.user_id, payload)
    return ApiResponse(data=created, message="Connection request sent.")


@router.get("/requests", response_model=ApiResponse[ConnectionRequestsListOut])
def get_requests(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[ConnectionRequestsListOut]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=list_connection_requests(db, current_user.user_id))


@router.patch("/requests/{request_id}", response_model=ApiResponse[ConnectionRequestOut])
def update_request(
    request_id: UUID,
    payload: ConnectionRequestActionIn,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[ConnectionRequestOut]:
    ensure_user_and_profile(db, current_user)
    updated = act_on_connection_request(db, current_user.user_id, request_id, payload)
    return ApiResponse(data=updated, message=f"Request {payload.action}ed.")


@router.get("", response_model=ApiResponse[list[ConnectionOut]])
def get_connections(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[list[ConnectionOut]]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=list_connections(db, current_user.user_id))


@router.delete("/{connection_id}", response_model=ApiResponse[dict])
def delete_connection(
    connection_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[dict]:
    remove_connection(db, current_user.user_id, connection_id)
    return ApiResponse(data={"deleted": True}, message="Connection removed.")
