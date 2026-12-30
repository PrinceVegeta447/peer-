from fastapi import Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import Settings, get_settings
from app.core.exceptions import AppError
from app.core.security import AuthenticatedUser, build_authenticated_user, decode_supabase_jwt

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    settings: Settings = Depends(get_settings),
) -> AuthenticatedUser:
    """FastAPI dependency returning the verified Supabase user identity."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise AppError(
            message="Authentication required. Provide a valid Bearer token.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="MISSING_TOKEN",
        )

    claims = decode_supabase_jwt(credentials.credentials, settings=settings)
    return build_authenticated_user(claims)
