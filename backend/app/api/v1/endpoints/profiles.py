from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.security import AuthenticatedUser
from app.db.session import get_db
from app.schemas.common import ApiResponse
from app.schemas.profile import ProfileOut, ProfileUpdateIn, PublicPortfolioOut, PublicProfileOut
from app.services.profile_service import (
    ensure_user_and_profile,
    get_profile_out,
    get_public_portfolio_out,
    get_public_profile_out,
    update_profile_me,
)

router = APIRouter(prefix="/profiles", tags=["Profiles"])


@router.get("/me", response_model=ApiResponse[ProfileOut])
def read_my_profile(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[ProfileOut]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=get_profile_out(db, current_user.user_id))


@router.patch("/me", response_model=ApiResponse[ProfileOut])
def patch_my_profile(
    payload: ProfileUpdateIn,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[ProfileOut]:
    ensure_user_and_profile(db, current_user)
    updated = update_profile_me(db, current_user.user_id, payload)
    return ApiResponse(data=updated, message="Profile updated successfully.")


@router.get("/{user_id}/portfolio", response_model=ApiResponse[PublicPortfolioOut])
def read_public_portfolio(
    user_id: UUID,
    db: Session = Depends(get_db),
) -> ApiResponse[PublicPortfolioOut]:
    """Unauthenticated read-only student portfolio for sharing resumes and social cards."""
    return ApiResponse(data=get_public_portfolio_out(db, user_id))


@router.get("/{user_id}", response_model=ApiResponse[PublicProfileOut])
def read_public_profile(
    user_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[PublicProfileOut]:
    _ = current_user
    return ApiResponse(data=get_public_profile_out(db, user_id))
