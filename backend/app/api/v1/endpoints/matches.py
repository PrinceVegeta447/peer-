from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.security import AuthenticatedUser
from app.db.session import get_db
from app.models.enums import LearningMode, TimeSlot
from app.schemas.common import ApiResponse
from app.schemas.matching import MatchMode, MatchStudentOut, PaginatedMatchesOut
from app.services.matching_service import get_match_detail, get_matches_for_user
from app.services.profile_service import ensure_user_and_profile

router = APIRouter(prefix="/matches", tags=["Matching"])


@router.get("", response_model=ApiResponse[PaginatedMatchesOut])
def list_matches(
    mode: MatchMode = Query(default="skill_exchange"),
    skill: str | None = Query(default=None, max_length=80),
    language: str | None = Query(default=None, max_length=60),
    location: str | None = Query(default=None, max_length=120),
    college: str | None = Query(default=None, max_length=180),
    availability: TimeSlot | None = Query(default=None),
    learning_mode: LearningMode | None = Query(default=None),
    exclude_connected: bool = Query(default=True),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[PaginatedMatchesOut]:
    ensure_user_and_profile(db, current_user)
    result = get_matches_for_user(
        db,
        current_user.user_id,
        mode=mode,
        skill=skill,
        language=language,
        location=location,
        college=college,
        availability=availability,
        learning_mode=learning_mode,
        exclude_connected=exclude_connected,
        sort="compatibility",
        page=page,
        page_size=page_size,
    )
    return ApiResponse(data=result)


@router.get("/{user_id}", response_model=ApiResponse[MatchStudentOut])
def read_match_detail(
    user_id: UUID,
    mode: MatchMode = Query(default="skill_exchange"),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[MatchStudentOut]:
    ensure_user_and_profile(db, current_user)
    result = get_match_detail(db, current_user.user_id, user_id, mode=mode)
    return ApiResponse(data=result)
