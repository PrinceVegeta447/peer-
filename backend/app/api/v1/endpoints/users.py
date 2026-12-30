from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.security import AuthenticatedUser
from app.db.session import get_db
from app.models.enums import LearningMode, TimeSlot
from app.schemas.common import ApiResponse
from app.schemas.matching import MatchMode, PaginatedMatchesOut
from app.services.matching_service import get_matches_for_user
from app.services.profile_service import ensure_user_and_profile

router = APIRouter(prefix="/users", tags=["Discovery"])


def _run_discovery(
    db: Session,
    current_user: AuthenticatedUser,
    *,
    q: str | None,
    skill: str | None,
    college: str | None,
    language: str | None,
    location: str | None,
    availability: TimeSlot | None,
    learning_mode: LearningMode | None,
    sort: Literal["compatibility", "rating", "recent"],
    mode: MatchMode,
    page: int,
    page_size: int,
) -> ApiResponse[PaginatedMatchesOut]:
    ensure_user_and_profile(db, current_user)
    result = get_matches_for_user(
        db,
        current_user.user_id,
        mode=mode,
        q=q,
        skill=skill,
        college=college,
        language=language,
        location=location,
        availability=availability,
        learning_mode=learning_mode,
        exclude_connected=False,
        sort=sort,
        page=page,
        page_size=page_size,
    )
    return ApiResponse(data=result)


@router.get("", response_model=ApiResponse[PaginatedMatchesOut])
def discover_users(
    q: str | None = Query(default=None, max_length=120),
    skill: str | None = Query(default=None, max_length=80),
    college: str | None = Query(default=None, max_length=180),
    language: str | None = Query(default=None, max_length=60),
    location: str | None = Query(default=None, max_length=120),
    availability: TimeSlot | None = Query(default=None),
    learning_mode: LearningMode | None = Query(default=None),
    sort: Literal["compatibility", "rating", "recent"] = Query(default="compatibility"),
    mode: MatchMode = Query(default="skill_exchange"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[PaginatedMatchesOut]:
    return _run_discovery(
        db,
        current_user,
        q=q,
        skill=skill,
        college=college,
        language=language,
        location=location,
        availability=availability,
        learning_mode=learning_mode,
        sort=sort,
        mode=mode,
        page=page,
        page_size=page_size,
    )


@router.get("/search", response_model=ApiResponse[PaginatedMatchesOut])
def search_users(
    q: str | None = Query(default=None, max_length=120),
    skill: str | None = Query(default=None, max_length=80),
    college: str | None = Query(default=None, max_length=180),
    language: str | None = Query(default=None, max_length=60),
    location: str | None = Query(default=None, max_length=120),
    availability: TimeSlot | None = Query(default=None),
    learning_mode: LearningMode | None = Query(default=None),
    sort: Literal["compatibility", "rating", "recent"] = Query(default="compatibility"),
    mode: MatchMode = Query(default="skill_exchange"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[PaginatedMatchesOut]:
    return _run_discovery(
        db,
        current_user,
        q=q,
        skill=skill,
        college=college,
        language=language,
        location=location,
        availability=availability,
        learning_mode=learning_mode,
        sort=sort,
        mode=mode,
        page=page,
        page_size=page_size,
    )
