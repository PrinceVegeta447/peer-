import hashlib
import time
from datetime import datetime, timezone
from uuid import UUID

import httpx
from fastapi import status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.models.collaboration import LearningSession
from app.models.enums import NotificationType, SessionStatus, SkillType
from app.models.messaging import Notification
from app.models.user import Profile, User, UserSkill
from app.models.v4 import MockInterviewScorecard, SessionSnapshot
from app.schemas.v4 import (
    CodeRunIn,
    CodeRunOut,
    ScorecardCreateIn,
    ScorecardOut,
    SnapshotKind,
    SnapshotOut,
    SnapshotSaveIn,
    TeachingCertificateOut,
)

# Piston language mapping (matches official emkc/piston runtimes)
PISTON_LANG_MAP: dict[str, tuple[str, str, str]] = {
    "python": ("python", "3.10.0", "main.py"),
    "javascript": ("javascript", "18.15.0", "main.js"),
    "typescript": ("typescript", "5.0.3", "main.ts"),
    "cpp": ("c++", "10.2.0", "main.cpp"),
    "java": ("java", "15.0.2", "Main.java"),
}


def _assert_session_participant(db: Session, session_id: UUID, user_id: UUID) -> LearningSession:
    sess = db.scalar(
        select(LearningSession)
        .where(LearningSession.id == session_id)
        .options(selectinload(LearningSession.participants))
    )
    if sess is None:
        raise AppError("Session not found.", status.HTTP_404_NOT_FOUND, "SESSION_NOT_FOUND")
    member_ids = {sess.host_id} | {p.user_id for p in sess.participants}
    if user_id not in member_ids:
        raise AppError(
            "Only confirmed session participants can access this workspace data.",
            status.HTTP_403_FORBIDDEN,
            "NOT_SESSION_PARTICIPANT",
        )
    return sess


# --- Cloud-Saved Session Snapshots ---


def list_session_snapshots(db: Session, session_id: UUID, user_id: UUID) -> list[SnapshotOut]:
    _assert_session_participant(db, session_id, user_id)
    rows = db.scalars(
        select(SessionSnapshot).where(SessionSnapshot.session_id == session_id)
    ).all()
    return [
        SnapshotOut(
            session_id=r.session_id,
            kind=r.kind,  # type: ignore[arg-type]
            payload_json=r.payload_json,
            updated_by_id=r.updated_by_id,
            updated_at=r.updated_at,
        )
        for r in rows
    ]


def save_session_snapshot(
    db: Session, session_id: UUID, kind: SnapshotKind, user_id: UUID, payload: SnapshotSaveIn
) -> SnapshotOut:
    _assert_session_participant(db, session_id, user_id)
    existing = db.scalar(
        select(SessionSnapshot).where(
            SessionSnapshot.session_id == session_id,
            SessionSnapshot.kind == kind,
        )
    )
    if existing is None:
        existing = SessionSnapshot(
            session_id=session_id,
            kind=kind,
            payload_json=payload.payload_json,
            updated_by_id=user_id,
        )
        db.add(existing)
    else:
        existing.payload_json = payload.payload_json
        existing.updated_by_id = user_id

    db.commit()
    db.refresh(existing)
    return SnapshotOut(
        session_id=existing.session_id,
        kind=existing.kind,  # type: ignore[arg-type]
        payload_json=existing.payload_json,
        updated_by_id=existing.updated_by_id,
        updated_at=existing.updated_at,
    )


# --- Real Code Execution Proxy (Sandboxed Piston-compatible Runner) ---


async def execute_code_remote(payload: CodeRunIn) -> CodeRunOut:
    settings = get_settings()
    runner_url = (settings.CODE_RUNNER_URL or "").strip()
    if not runner_url:
        raise AppError(
            "Code execution runner is not configured on the server.",
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "CODE_RUNNER_NOT_CONFIGURED",
        )

    lang_name, version, filename = PISTON_LANG_MAP[payload.language]
    body = {
        "language": lang_name,
        "version": version,
        "files": [{"name": filename, "content": payload.code}],
        "stdin": payload.stdin,
        "compile_timeout": 8000,
        "run_timeout": 5000,
    }

    started = time.monotonic()
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(runner_url, json=body)
    except httpx.TimeoutException as exc:
        raise AppError(
            "Code execution timed out. Check for infinite loops and try again.",
            status.HTTP_504_GATEWAY_TIMEOUT,
            "CODE_RUN_TIMEOUT",
        ) from exc
    except httpx.HTTPError as exc:
        raise AppError(
            "Code execution sandbox is temporarily unavailable. Try again shortly.",
            status.HTTP_502_BAD_GATEWAY,
            "CODE_RUNNER_UNAVAILABLE",
        ) from exc

    elapsed_ms = int((time.monotonic() - started) * 1000)
    if resp.status_code == 429:
        raise AppError(
            "Execution sandbox is busy right now. Wait a couple of seconds and run again.",
            status.HTTP_429_TOO_MANY_REQUESTS,
            "CODE_RUNNER_RATE_LIMITED",
        )
    if resp.status_code >= 400:
        raise AppError(
            f"Sandbox returned status {resp.status_code}. Please try again.",
            status.HTTP_502_BAD_GATEWAY,
            "CODE_RUNNER_ERROR",
        )

    data = resp.json()
    compile_res = data.get("compile") or {}
    run_res = data.get("run") or {}
    stdout = str(run_res.get("stdout") or "")
    compile_err = str(compile_res.get("stderr") or compile_res.get("output") or "")
    run_err = str(run_res.get("stderr") or "")
    stderr = (compile_err + "\n" + run_err).strip() if compile_res.get("code") not in (None, 0) else run_err

    # Cap output size defensively
    return CodeRunOut(
        language=payload.language,
        stdout=stdout[:20_000],
        stderr=stderr[:20_000],
        exit_code=run_res.get("code") if run_res.get("code") is not None else compile_res.get("code"),
        timed_out=run_res.get("signal") == "SIGKILL",
        runtime_ms=elapsed_ms,
    )


# --- Mock Interview Scorecards ---


def _to_scorecard_out(db: Session, rows: list[MockInterviewScorecard]) -> list[ScorecardOut]:
    if not rows:
        return []
    user_ids = {r.interviewer_id for r in rows} | {r.candidate_id for r in rows}
    profiles = {
        p.user_id: p.full_name
        for p in db.scalars(select(Profile).where(Profile.user_id.in_(user_ids))).all()
    }
    return [
        ScorecardOut(
            id=r.id,
            session_id=r.session_id,
            interviewer_id=r.interviewer_id,
            interviewer_name=profiles.get(r.interviewer_id) or "Peer",
            candidate_id=r.candidate_id,
            candidate_name=profiles.get(r.candidate_id) or "Peer",
            role_track=r.role_track,
            problem_title=r.problem_title,
            communication=r.communication,
            problem_solving=r.problem_solving,
            code_quality=r.code_quality,
            technical_depth=r.technical_depth,
            overall_score=round(
                (r.communication + r.problem_solving + r.code_quality + r.technical_depth) / 4, 2
            ),
            strengths=r.strengths,
            improvements=r.improvements,
            recommendation=r.recommendation,
            created_at=r.created_at,
        )
        for r in rows
    ]


def create_interview_scorecard(
    db: Session, interviewer_id: UUID, payload: ScorecardCreateIn
) -> ScorecardOut:
    if interviewer_id == payload.candidate_id:
        raise AppError(
            "You cannot submit a mock interview scorecard for yourself.",
            status.HTTP_400_BAD_REQUEST,
            "SELF_SCORECARD",
        )
    sess = _assert_session_participant(db, payload.session_id, interviewer_id)
    member_ids = {sess.host_id} | {p.user_id for p in sess.participants}
    if payload.candidate_id not in member_ids:
        raise AppError(
            "Candidate must be a participant in this session.",
            status.HTTP_400_BAD_REQUEST,
            "CANDIDATE_NOT_PARTICIPANT",
        )

    card = MockInterviewScorecard(
        session_id=payload.session_id,
        interviewer_id=interviewer_id,
        candidate_id=payload.candidate_id,
        role_track=payload.role_track,
        problem_title=payload.problem_title,
        communication=payload.communication,
        problem_solving=payload.problem_solving,
        code_quality=payload.code_quality,
        technical_depth=payload.technical_depth,
        strengths=payload.strengths.strip() if payload.strengths else None,
        improvements=payload.improvements.strip() if payload.improvements else None,
        recommendation=payload.recommendation,
    )
    db.add(card)

    interviewer_profile = db.scalar(select(Profile).where(Profile.user_id == interviewer_id))
    interviewer_name = interviewer_profile.full_name if interviewer_profile else "Your interviewer"
    db.add(
        Notification(
            user_id=payload.candidate_id,
            type=NotificationType.REVIEW_RECEIVED,
            title=f"Mock interview scorecard: {payload.problem_title}",
            body=f"{interviewer_name} submitted feedback for your {payload.role_track} mock interview.",
            entity_type="session",
            entity_id=payload.session_id,
        )
    )
    db.commit()
    db.refresh(card)
    return _to_scorecard_out(db, [card])[0]


def list_session_scorecards(db: Session, session_id: UUID, user_id: UUID) -> list[ScorecardOut]:
    _assert_session_participant(db, session_id, user_id)
    rows = db.scalars(
        select(MockInterviewScorecard)
        .where(MockInterviewScorecard.session_id == session_id)
        .order_by(MockInterviewScorecard.created_at.desc())
    ).all()
    return _to_scorecard_out(db, rows)


def list_my_scorecards(db: Session, user_id: UUID) -> list[ScorecardOut]:
    rows = db.scalars(
        select(MockInterviewScorecard)
        .where(
            or_(
                MockInterviewScorecard.candidate_id == user_id,
                MockInterviewScorecard.interviewer_id == user_id,
            )
        )
        .order_by(MockInterviewScorecard.created_at.desc())
        .limit(50)
    ).all()
    return _to_scorecard_out(db, rows)


# --- Reliability Score & Verified Teaching Certificate ---


def get_teaching_certificate(db: Session, target_user_id: UUID) -> TeachingCertificateOut:
    user = db.scalar(
        select(User)
        .where(User.id == target_user_id)
        .options(
            selectinload(User.profile),
            selectinload(User.user_skills).selectinload(UserSkill.skill),
        )
    )
    if user is None or user.profile is None or not user.is_active:
        raise AppError("Student not found.", status.HTTP_404_NOT_FOUND, "PROFILE_NOT_FOUND")

    p = user.profile
    hosted_completed = db.scalar(
        select(func.count(LearningSession.id)).where(
            LearningSession.host_id == target_user_id,
            LearningSession.status == SessionStatus.COMPLETED,
        )
    ) or 0
    hosted_minutes = db.scalar(
        select(func.coalesce(func.sum(LearningSession.duration_minutes), 0)).where(
            LearningSession.host_id == target_user_id,
            LearningSession.status == SessionStatus.COMPLETED,
        )
    ) or 0
    cancelled_as_host = db.scalar(
        select(func.count(LearningSession.id)).where(
            LearningSession.host_id == target_user_id,
            LearningSession.status == SessionStatus.CANCELLED,
        )
    ) or 0

    outcome_total = int(hosted_completed) + int(cancelled_as_host)
    reliability_pct = (
        round((int(hosted_completed) / outcome_total) * 100) if outcome_total > 0 else None
    )

    if hosted_completed >= 10 and p.avg_rating >= 4.2:
        tier = "top_mentor"
    elif hosted_completed >= 3 or (hosted_completed >= 1 and p.avg_rating >= 4.0):
        tier = "verified_mentor"
    else:
        tier = "peer_learner"

    digest = hashlib.sha256(f"peerloop:{target_user_id}".encode("utf-8")).hexdigest()[:10].upper()
    top_skills = [
        us.skill.name for us in sorted(user.user_skills, key=lambda x: x.skill.name.lower())
        if us.skill_type == SkillType.TEACH
    ][:6]

    return TeachingCertificateOut(
        user_id=user.id,
        full_name=p.full_name or "PeerLoop Student",
        college=p.college,
        certificate_id=f"PL-{digest}",
        tier=tier,  # type: ignore[arg-type]
        eligible=p.sessions_completed >= 1 or int(hosted_completed) >= 1,
        sessions_completed=p.sessions_completed,
        sessions_hosted_completed=int(hosted_completed),
        cancelled_as_host=int(cancelled_as_host),
        reliability_pct=reliability_pct,
        total_teaching_hours=round(float(hosted_minutes) / 60, 1),
        total_learning_hours=round(p.total_learning_minutes / 60, 1),
        avg_rating=p.avg_rating,
        review_count=p.review_count,
        top_skills=top_skills,
        issued_at=datetime.now(timezone.utc),
    )
