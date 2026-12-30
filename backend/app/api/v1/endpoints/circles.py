from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.security import AuthenticatedUser
from app.db.session import get_db
from app.schemas.common import ApiResponse
from app.schemas.v3 import (
    CircleCreateIn,
    CircleDetailOut,
    CirclePostCreateIn,
    CirclePostOut,
    CircleSummaryOut,
)
from app.services.circle_service import (
    create_circle,
    create_circle_post,
    delete_circle,
    delete_circle_post,
    get_circle_detail,
    join_circle,
    leave_circle,
    list_circles,
)
from app.services.profile_service import ensure_user_and_profile

router = APIRouter(prefix="/circles", tags=["Study Circles"])


@router.get("", response_model=ApiResponse[list[CircleSummaryOut]])
def read_circles(
    q: str | None = Query(default=None, max_length=100),
    scope: str = Query(default="all", pattern="^(all|mine)$"),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[list[CircleSummaryOut]]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=list_circles(db, current_user.user_id, q=q, scope=scope))


@router.post("", response_model=ApiResponse[CircleDetailOut], status_code=status.HTTP_201_CREATED)
def create_study_circle(
    payload: CircleCreateIn,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[CircleDetailOut]:
    ensure_user_and_profile(db, current_user)
    circle = create_circle(db, current_user.user_id, payload)
    return ApiResponse(data=circle, message="Study circle created.")


@router.get("/{circle_id}", response_model=ApiResponse[CircleDetailOut])
def read_circle_detail(
    circle_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[CircleDetailOut]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=get_circle_detail(db, circle_id, current_user.user_id))


@router.post("/{circle_id}/join", response_model=ApiResponse[CircleDetailOut])
def join_study_circle(
    circle_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[CircleDetailOut]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=join_circle(db, circle_id, current_user.user_id), message="Joined study circle.")


@router.post("/{circle_id}/leave", response_model=ApiResponse[dict])
def leave_study_circle(
    circle_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[dict]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=leave_circle(db, circle_id, current_user.user_id), message="Left study circle.")


@router.post(
    "/{circle_id}/posts",
    response_model=ApiResponse[CirclePostOut],
    status_code=status.HTTP_201_CREATED,
)
def add_circle_post(
    circle_id: UUID,
    payload: CirclePostCreateIn,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[CirclePostOut]:
    ensure_user_and_profile(db, current_user)
    post = create_circle_post(db, circle_id, current_user.user_id, payload)
    return ApiResponse(data=post, message="Post published.")


@router.delete("/{circle_id}/posts/{post_id}", response_model=ApiResponse[dict])
def remove_circle_post(
    circle_id: UUID,
    post_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[dict]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=delete_circle_post(db, circle_id, post_id, current_user.user_id))


@router.delete("/{circle_id}", response_model=ApiResponse[dict])
def remove_circle(
    circle_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[dict]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=delete_circle(db, circle_id, current_user.user_id), message="Study circle deleted.")
