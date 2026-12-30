from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.security import AuthenticatedUser
from app.db.session import get_db
from app.schemas.common import ApiResponse
from app.schemas.profile import ProfileOut, SkillOut, SkillSuggestIn, UserSkillsUpdateIn
from app.services.profile_service import ensure_user_and_profile
from app.services.skill_service import list_skills, replace_user_skills, suggest_skill

router = APIRouter(prefix="/skills", tags=["Skills"])


@router.get("", response_model=ApiResponse[list[SkillOut]])
def get_skills(
    q: str | None = Query(default=None, max_length=80),
    category: str | None = Query(default=None, max_length=60),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[list[SkillOut]]:
    skills = list_skills(db, user_id=current_user.user_id, q=q, category=category)
    return ApiResponse(data=skills)


@router.post("/suggest", response_model=ApiResponse[SkillOut], status_code=status.HTTP_201_CREATED)
def post_suggest_skill(
    payload: SkillSuggestIn,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[SkillOut]:
    ensure_user_and_profile(db, current_user)
    created = suggest_skill(db, current_user.user_id, payload)
    return ApiResponse(data=created, message="Skill added to catalog.")


@router.put("/me", response_model=ApiResponse[ProfileOut])
def put_my_skills(
    payload: UserSkillsUpdateIn,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[ProfileOut]:
    ensure_user_and_profile(db, current_user)
    updated = replace_user_skills(db, current_user.user_id, payload)
    return ApiResponse(data=updated, message="Skills updated successfully.")
