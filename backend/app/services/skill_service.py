from uuid import UUID

from fastapi import status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.db.default_skills import ensure_default_skills, slugify_skill
from app.models.enums import SkillType
from app.models.user import Skill, UserSkill
from app.schemas.profile import ProfileOut, SkillOut, SkillSuggestIn, UserSkillsUpdateIn
from app.services.profile_service import get_profile_out, refresh_profile_completion_and_xp


def list_skills(
    db: Session,
    *,
    user_id: UUID | None = None,
    q: str | None = None,
    category: str | None = None,
) -> list[SkillOut]:
    """List approved skills plus the current user's custom suggested skills."""
    ensure_default_skills(db)

    stmt = select(Skill)
    if user_id is not None:
        stmt = stmt.where(or_(Skill.is_approved.is_(True), Skill.created_by_user_id == user_id))
    else:
        stmt = stmt.where(Skill.is_approved.is_(True))

    if category and category.strip():
        stmt = stmt.where(Skill.category.ilike(category.strip()))

    if q and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(Skill.name.ilike(pattern))

    stmt = stmt.order_by(Skill.category.asc(), Skill.name.asc())
    rows = db.scalars(stmt).all()
    return [SkillOut.model_validate(row) for row in rows]


def suggest_skill(db: Session, user_id: UUID, payload: SkillSuggestIn) -> SkillOut:
    """Create a custom skill suggestion or return the existing skill if slug matches."""
    slug = slugify_skill(payload.name)
    if not slug:
        raise AppError("Skill name must contain letters or numbers.", status.HTTP_400_BAD_REQUEST, "INVALID_SKILL_NAME")

    existing = db.scalar(select(Skill).where(Skill.slug == slug))
    if existing is not None:
        return SkillOut.model_validate(existing)

    skill = Skill(
        name=payload.name,
        slug=slug,
        category=payload.category,
        is_approved=True,
        created_by_user_id=user_id,
    )
    db.add(skill)
    db.commit()
    db.refresh(skill)
    return SkillOut.model_validate(skill)


def replace_user_skills(db: Session, user_id: UUID, payload: UserSkillsUpdateIn) -> ProfileOut:
    """Atomically replace the authenticated user's teach and learn skill selections."""
    requested_ids = {s.skill_id for s in payload.teach} | {s.skill_id for s in payload.learn}
    if requested_ids:
        existing_ids = set(db.scalars(select(Skill.id).where(Skill.id.in_(requested_ids))).all())
        missing = requested_ids - existing_ids
        if missing:
            raise AppError(
                "One or more selected skills do not exist.",
                status.HTTP_400_BAD_REQUEST,
                "UNKNOWN_SKILL_ID",
            )

    current_rows = db.scalars(select(UserSkill).where(UserSkill.user_id == user_id)).all()
    for row in current_rows:
        db.delete(row)
    db.flush()

    seen: set[tuple[UUID, SkillType]] = set()
    for item in payload.teach:
        key = (item.skill_id, SkillType.TEACH)
        if key in seen:
            continue
        seen.add(key)
        db.add(
            UserSkill(
                user_id=user_id,
                skill_id=item.skill_id,
                skill_type=SkillType.TEACH,
                proficiency_level=item.proficiency_level,
            )
        )

    for item in payload.learn:
        key = (item.skill_id, SkillType.LEARN)
        if key in seen:
            continue
        seen.add(key)
        db.add(
            UserSkill(
                user_id=user_id,
                skill_id=item.skill_id,
                skill_type=SkillType.LEARN,
                proficiency_level=item.proficiency_level,
            )
        )

    db.flush()
    refresh_profile_completion_and_xp(db, user_id)
    db.commit()
    return get_profile_out(db, user_id)
