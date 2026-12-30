from uuid import UUID

from fastapi import status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppError
from app.models.collaboration import LearningSession
from app.models.enums import NotificationType, SessionStatus
from app.models.messaging import Notification
from app.models.user import Profile, Skill
from app.models.v3 import SkillEndorsement
from app.schemas.v3 import (
    EndorsementCreateIn,
    EndorsementOut,
    SkillEndorsementCountOut,
)


def create_endorsement(
    db: Session, endorser_id: UUID, payload: EndorsementCreateIn
) -> EndorsementOut:
    """Create a verified peer skill endorsement tied to a completed shared session."""
    if endorser_id == payload.endorsed_user_id:
        raise AppError(
            "You cannot endorse your own skills.",
            status.HTTP_400_BAD_REQUEST,
            "SELF_ENDORSEMENT",
        )

    session_obj = db.scalar(
        select(LearningSession)
        .where(LearningSession.id == payload.session_id)
        .options(selectinload(LearningSession.participants))
    )
    if session_obj is None:
        raise AppError("Session not found.", status.HTTP_404_NOT_FOUND, "SESSION_NOT_FOUND")
    if session_obj.status != SessionStatus.COMPLETED:
        raise AppError(
            "Skills can only be endorsed after a session is completed.",
            status.HTTP_409_CONFLICT,
            "SESSION_NOT_COMPLETED",
        )

    member_ids = {session_obj.host_id} | {p.user_id for p in session_obj.participants}
    if endorser_id not in member_ids or payload.endorsed_user_id not in member_ids:
        raise AppError(
            "Both students must have participated in this session to endorse a skill.",
            status.HTTP_403_FORBIDDEN,
            "NOT_SESSION_PARTICIPANTS",
        )

    skill = db.get(Skill, payload.skill_id)
    if skill is None:
        raise AppError("Skill not found.", status.HTTP_404_NOT_FOUND, "SKILL_NOT_FOUND")

    existing = db.scalar(
        select(SkillEndorsement).where(
            SkillEndorsement.endorser_id == endorser_id,
            SkillEndorsement.endorsed_user_id == payload.endorsed_user_id,
            SkillEndorsement.skill_id == payload.skill_id,
            SkillEndorsement.session_id == payload.session_id,
        )
    )
    if existing is not None:
        raise AppError(
            "You already endorsed this skill for this session.",
            status.HTTP_409_CONFLICT,
            "DUPLICATE_ENDORSEMENT",
        )

    endorsement = SkillEndorsement(
        endorser_id=endorser_id,
        endorsed_user_id=payload.endorsed_user_id,
        skill_id=payload.skill_id,
        session_id=payload.session_id,
    )
    db.add(endorsement)

    endorser_profile = db.scalar(select(Profile).where(Profile.user_id == endorser_id))
    endorser_name = endorser_profile.full_name if endorser_profile else "A peer"
    db.add(
        Notification(
            user_id=payload.endorsed_user_id,
            type=NotificationType.REVIEW_RECEIVED,
            title=f"Skill endorsed: {skill.name}",
            body=f"{endorser_name} endorsed your {skill.name} skill after '{session_obj.title}'.",
            entity_type="session",
            entity_id=session_obj.id,
        )
    )

    db.commit()
    db.refresh(endorsement)

    return EndorsementOut(
        id=endorsement.id,
        endorser_id=endorsement.endorser_id,
        endorsed_user_id=endorsement.endorsed_user_id,
        skill_id=endorsement.skill_id,
        skill_name=skill.name,
        session_id=endorsement.session_id,
        created_at=endorsement.created_at,
    )


def get_user_endorsements(
    db: Session, target_user_id: UUID, viewer_id: UUID | None = None
) -> list[SkillEndorsementCountOut]:
    """Return aggregated endorsement counts per skill for a student profile or portfolio."""
    rows = db.execute(
        select(
            Skill.id,
            Skill.name,
            func.count(SkillEndorsement.id).label("cnt"),
        )
        .join(SkillEndorsement, SkillEndorsement.skill_id == Skill.id)
        .where(SkillEndorsement.endorsed_user_id == target_user_id)
        .group_by(Skill.id, Skill.name)
        .order_by(func.count(SkillEndorsement.id).desc(), Skill.name.asc())
    ).all()

    viewer_endorsed_skills: set[UUID] = set()
    if viewer_id is not None:
        viewer_endorsed_skills = set(
            db.scalars(
                select(SkillEndorsement.skill_id).where(
                    SkillEndorsement.endorsed_user_id == target_user_id,
                    SkillEndorsement.endorser_id == viewer_id,
                )
            ).all()
        )

    return [
        SkillEndorsementCountOut(
            skill_id=skill_id,
            skill_name=skill_name,
            endorsement_count=int(cnt),
            endorsed_by_me=skill_id in viewer_endorsed_skills,
        )
        for skill_id, skill_name, cnt in rows
    ]
