from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.security import AuthenticatedUser
from app.db.session import get_db
from app.schemas.common import ApiResponse
from app.schemas.v3 import (
    EndorsementCreateIn,
    EndorsementOut,
    SkillEndorsementCountOut,
)
from app.services.endorsement_service import create_endorsement, get_user_endorsements
from app.services.profile_service import ensure_user_and_profile

router = APIRouter(prefix="/endorsements", tags=["Endorsements"])


@router.post("", response_model=ApiResponse[EndorsementOut], status_code=status.HTTP_201_CREATED)
def endorse_peer_skill(
    payload: EndorsementCreateIn,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[EndorsementOut]:
    ensure_user_and_profile(db, current_user)
    data = create_endorsement(db, current_user.user_id, payload)
    return ApiResponse(data=data, message="Skill endorsed successfully.")


@router.get("/users/{user_id}", response_model=ApiResponse[list[SkillEndorsementCountOut]])
def read_user_endorsements(
    user_id: UUID,
    db: Session = Depends(get_db),
) -> ApiResponse[list[SkillEndorsementCountOut]]:
    """Public read-only skill endorsement counts for profiles & portfolios."""
    return ApiResponse(data=get_user_endorsements(db, user_id))
