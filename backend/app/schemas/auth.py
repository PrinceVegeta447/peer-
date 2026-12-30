from uuid import UUID

from pydantic import BaseModel


class AuthUserResponse(BaseModel):
    """Authenticated user identity derived strictly from the verified Supabase JWT."""

    id: UUID
    email: str | None = None
    full_name: str | None = None
    role: str
    email_verified: bool
    onboarding_completed: bool = False
    profile_exists: bool = False
