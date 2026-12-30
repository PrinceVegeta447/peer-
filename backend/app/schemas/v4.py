from datetime import datetime
from typing import List, Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator


# --- Cloud-Saved Session Snapshots ---

SnapshotKind = Literal["notes", "whiteboard", "code", "kanban"]


class SnapshotSaveIn(BaseModel):
    payload_json: str = Field(..., max_length=500_000)


class SnapshotOut(BaseModel):
    session_id: UUID
    kind: SnapshotKind
    payload_json: str
    updated_by_id: UUID | None = None
    updated_at: datetime


# --- Real Code Execution Runner ---

RunnableLanguage = Literal["python", "javascript", "typescript", "cpp", "java"]


class CodeRunIn(BaseModel):
    language: RunnableLanguage
    code: str = Field(..., min_length=1, max_length=30_000)
    stdin: str = Field(default="", max_length=10_000)


class CodeRunOut(BaseModel):
    language: str
    stdout: str
    stderr: str
    exit_code: int | None = None
    timed_out: bool = False
    runtime_ms: int | None = None


# --- Mock Interview Scorecards ---

RecommendationType = Literal["strong_hire", "hire", "leaning_hire", "needs_practice"]


class ScorecardCreateIn(BaseModel):
    session_id: UUID
    candidate_id: UUID
    role_track: str = Field(default="DSA", min_length=2, max_length=40)
    problem_title: str = Field(..., min_length=2, max_length=160)
    communication: int = Field(..., ge=1, le=5)
    problem_solving: int = Field(..., ge=1, le=5)
    code_quality: int = Field(..., ge=1, le=5)
    technical_depth: int = Field(..., ge=1, le=5)
    strengths: str | None = Field(default=None, max_length=1500)
    improvements: str | None = Field(default=None, max_length=1500)
    recommendation: RecommendationType = "leaning_hire"

    @field_validator("role_track", "problem_title")
    @classmethod
    def clean_label(cls, v: str) -> str:
        cleaned = " ".join(v.strip().split())
        if len(cleaned) < 2:
            raise ValueError("Must be at least 2 characters.")
        return cleaned


class ScorecardOut(BaseModel):
    id: UUID
    session_id: UUID
    interviewer_id: UUID
    interviewer_name: str
    candidate_id: UUID
    candidate_name: str
    role_track: str
    problem_title: str
    communication: int
    problem_solving: int
    code_quality: int
    technical_depth: int
    overall_score: float
    strengths: str | None = None
    improvements: str | None = None
    recommendation: str
    created_at: datetime


# --- Reliability Score & Verified Teaching Certificate ---


class TeachingCertificateOut(BaseModel):
    user_id: UUID
    full_name: str
    college: str | None = None
    certificate_id: str
    tier: Literal["peer_learner", "verified_mentor", "top_mentor"]
    eligible: bool
    sessions_completed: int
    sessions_hosted_completed: int
    cancelled_as_host: int
    reliability_pct: int | None = None
    total_teaching_hours: float
    total_learning_hours: float
    avg_rating: float
    review_count: int
    top_skills: List[str]
    issued_at: datetime
