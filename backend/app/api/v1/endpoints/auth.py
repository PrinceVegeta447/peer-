from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.core.dependencies import get_current_user
from app.core.security import AuthenticatedUser
from app.db.session import get_db_optional
from app.schemas.auth import AuthUserResponse
from app.schemas.common import ApiResponse
from app.services.profile_service import ensure_user_and_profile
from sqlalchemy.orm import Session

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.get("/me", response_model=ApiResponse[AuthUserResponse])
def read_current_user(
    current_user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
    db: Session | None = Depends(get_db_optional),
) -> ApiResponse[AuthUserResponse]:
    """
    Return the currently authenticated user derived from the verified Supabase JWT.

    When PostgreSQL is configured, this also idempotently initializes the `users` and
    starter `profiles` records and returns real onboarding state.
    """
    if db is not None and settings.is_database_configured:
        user, profile = ensure_user_and_profile(db, current_user)
        return ApiResponse(
            data=AuthUserResponse(
                id=user.id,
                email=user.email,
                full_name=profile.full_name or current_user.full_name,
                role=current_user.role,
                email_verified=current_user.email_verified,
                onboarding_completed=profile.onboarding_completed,
                profile_exists=True,
            )
        )

    return ApiResponse(
        data=AuthUserResponse(
            id=current_user.user_id,
            email=current_user.email,
            full_name=current_user.full_name,
            role=current_user.role,
            email_verified=current_user.email_verified,
            onboarding_completed=False,
            profile_exists=False,
        )
    )
