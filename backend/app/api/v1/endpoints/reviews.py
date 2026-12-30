from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.security import AuthenticatedUser
from app.db.session import get_db
from app.schemas.common import ApiResponse
from app.schemas.gamification import ReviewCreateIn, ReviewOut, UserReviewsOut
from app.services.gamification_service import get_user_reviews, submit_review
from app.services.profile_service import ensure_user_and_profile

router = APIRouter(prefix="/reviews", tags=["Reviews"])


@router.post("", response_model=ApiResponse[ReviewOut], status_code=status.HTTP_201_CREATED)
def post_review(
    payload: ReviewCreateIn,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[ReviewOut]:
    ensure_user_and_profile(db, current_user)
    created = submit_review(db, current_user.user_id, payload)
    return ApiResponse(data=created, message="Review submitted!")


@router.get("/{user_id}", response_model=ApiResponse[UserReviewsOut])
def read_user_reviews(
    user_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[UserReviewsOut]:
    _ = current_user
    return ApiResponse(data=get_user_reviews(db, user_id))
