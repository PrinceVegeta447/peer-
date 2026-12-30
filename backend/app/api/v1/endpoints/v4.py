from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.security import AuthenticatedUser
from app.db.session import get_db
from app.schemas.common import ApiResponse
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
from app.services.profile_service import ensure_user_and_profile
from app.services.v4_service import (
    create_interview_scorecard,
    execute_code_remote,
    get_teaching_certificate,
    list_my_scorecards,
    list_session_scorecards,
    list_session_snapshots,
    save_session_snapshot,
)

router = APIRouter(tags=["Workspace v4"])


# --- Cloud-Saved Session Snapshots ---


@router.get("/sessions/{session_id}/snapshots", response_model=ApiResponse[list[SnapshotOut]])
def read_session_snapshots(
    session_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[list[SnapshotOut]]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=list_session_snapshots(db, session_id, current_user.user_id))


@router.put("/sessions/{session_id}/snapshots/{kind}", response_model=ApiResponse[SnapshotOut])
def upsert_session_snapshot(
    session_id: UUID,
    kind: SnapshotKind,
    payload: SnapshotSaveIn,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[SnapshotOut]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(
        data=save_session_snapshot(db, session_id, kind, current_user.user_id, payload),
        message="Snapshot saved.",
    )


# --- Sandboxed Code Execution ---


@router.post("/code/run", response_model=ApiResponse[CodeRunOut])
async def run_code(
    payload: CodeRunIn,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[CodeRunOut]:
    _ = current_user
    return ApiResponse(data=await execute_code_remote(payload))


# --- Mock Interview Scorecards ---


@router.post(
    "/interviews/scorecards",
    response_model=ApiResponse[ScorecardOut],
    status_code=status.HTTP_201_CREATED,
)
def add_scorecard(
    payload: ScorecardCreateIn,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[ScorecardOut]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(
        data=create_interview_scorecard(db, current_user.user_id, payload),
        message="Mock interview scorecard saved.",
    )


@router.get(
    "/interviews/sessions/{session_id}/scorecards",
    response_model=ApiResponse[list[ScorecardOut]],
)
def read_session_scorecards(
    session_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[list[ScorecardOut]]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=list_session_scorecards(db, session_id, current_user.user_id))


@router.get("/interviews/me", response_model=ApiResponse[list[ScorecardOut]])
def read_my_scorecards(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[list[ScorecardOut]]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=list_my_scorecards(db, current_user.user_id))


# --- Public Verifiable Teaching Certificate & Reliability ---


@router.get("/profiles/{user_id}/certificate", response_model=ApiResponse[TeachingCertificateOut])
def read_teaching_certificate(
    user_id: UUID,
    db: Session = Depends(get_db),
) -> ApiResponse[TeachingCertificateOut]:
    return ApiResponse(data=get_teaching_certificate(db, user_id))
