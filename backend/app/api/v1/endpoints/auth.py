from fastapi import APIRouter, Depends

from app.core.dependencies import get_current_user
from app.core.security import AuthenticatedUser
from app.schemas.auth import AuthUserResponse
from app.schemas.common import ApiResponse

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.get("/me", response_model=ApiResponse[AuthUserResponse])
def read_current_user(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[AuthUserResponse]:
    """
    Return the currently authenticated user derived from the verified Supabase JWT.

    Note: `profile_exists` and `onboarding_completed` will be populated directly from
    PostgreSQL once the Phase 2 profile tables and migrations are active.
    """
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
