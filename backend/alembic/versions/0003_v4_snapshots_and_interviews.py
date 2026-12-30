"""Add PeerLoop v4 tables: session_snapshots and mock_interview_scorecards

Revision ID: 0003_v4_snapshots_and_interviews
Revises: 0002_v3_endorsements_and_circles
Create Date: 2026-12-30 15:20:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0003_v4_snapshots_and_interviews"
down_revision: Union[str, None] = "0002_v3_endorsements_and_circles"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "session_snapshots",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("session_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(length=24), nullable=False),
        sa.Column("payload_json", sa.Text(), nullable=False),
        sa.Column("updated_by_id", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "kind IN ('notes', 'whiteboard', 'code', 'kanban')",
            name="ck_session_snapshot_kind",
        ),
        sa.ForeignKeyConstraint(["session_id"], ["sessions.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["updated_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("session_id", "kind", name="uq_session_snapshot_kind"),
    )
    op.create_index("ix_session_snapshots_session_id", "session_snapshots", ["session_id"])

    op.create_table(
        "mock_interview_scorecards",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("session_id", sa.Uuid(), nullable=False),
        sa.Column("interviewer_id", sa.Uuid(), nullable=False),
        sa.Column("candidate_id", sa.Uuid(), nullable=False),
        sa.Column("role_track", sa.String(length=40), nullable=False),
        sa.Column("problem_title", sa.String(length=160), nullable=False),
        sa.Column("communication", sa.Integer(), nullable=False),
        sa.Column("problem_solving", sa.Integer(), nullable=False),
        sa.Column("code_quality", sa.Integer(), nullable=False),
        sa.Column("technical_depth", sa.Integer(), nullable=False),
        sa.Column("strengths", sa.Text(), nullable=True),
        sa.Column("improvements", sa.Text(), nullable=True),
        sa.Column("recommendation", sa.String(length=30), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("interviewer_id <> candidate_id", name="ck_interview_not_self"),
        sa.CheckConstraint(
            "communication BETWEEN 1 AND 5 AND problem_solving BETWEEN 1 AND 5 "
            "AND code_quality BETWEEN 1 AND 5 AND technical_depth BETWEEN 1 AND 5",
            name="ck_interview_ratings_range",
        ),
        sa.CheckConstraint(
            "recommendation IN ('strong_hire', 'hire', 'leaning_hire', 'needs_practice')",
            name="ck_interview_recommendation",
        ),
        sa.ForeignKeyConstraint(["candidate_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["interviewer_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["session_id"], ["sessions.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_mock_interview_scorecards_session_id", "mock_interview_scorecards", ["session_id"])
    op.create_index("ix_mock_interview_scorecards_interviewer_id", "mock_interview_scorecards", ["interviewer_id"])
    op.create_index("ix_mock_interview_scorecards_candidate_id", "mock_interview_scorecards", ["candidate_id"])


def downgrade() -> None:
    op.drop_index("ix_mock_interview_scorecards_candidate_id", table_name="mock_interview_scorecards")
    op.drop_index("ix_mock_interview_scorecards_interviewer_id", table_name="mock_interview_scorecards")
    op.drop_index("ix_mock_interview_scorecards_session_id", table_name="mock_interview_scorecards")
    op.drop_table("mock_interview_scorecards")

    op.drop_index("ix_session_snapshots_session_id", table_name="session_snapshots")
    op.drop_table("session_snapshots")
