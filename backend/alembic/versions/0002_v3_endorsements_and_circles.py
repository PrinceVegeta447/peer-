"""Add PeerLoop v3 tables: skill_endorsements and study_circles

Revision ID: 0002_v3_endorsements_and_circles
Revises: 0001_initial_schema
Create Date: 2026-12-30 14:40:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0002_v3_endorsements_and_circles"
down_revision: Union[str, None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "skill_endorsements",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("endorser_id", sa.Uuid(), nullable=False),
        sa.Column("endorsed_user_id", sa.Uuid(), nullable=False),
        sa.Column("skill_id", sa.Uuid(), nullable=False),
        sa.Column("session_id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("endorser_id <> endorsed_user_id", name="ck_skill_endorsement_not_self"),
        sa.ForeignKeyConstraint(["endorsed_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["endorser_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["session_id"], ["sessions.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["skill_id"], ["skills.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "endorser_id",
            "endorsed_user_id",
            "skill_id",
            "session_id",
            name="uq_skill_endorsements_unique",
        ),
    )
    op.create_index("ix_skill_endorsements_endorser_id", "skill_endorsements", ["endorser_id"])
    op.create_index("ix_skill_endorsements_endorsed_user_id", "skill_endorsements", ["endorsed_user_id"])
    op.create_index("ix_skill_endorsements_skill_id", "skill_endorsements", ["skill_id"])
    op.create_index("ix_skill_endorsements_session_id", "skill_endorsements", ["session_id"])

    op.create_table(
        "study_circles",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("slug", sa.String(length=140), nullable=False),
        sa.Column("topic", sa.String(length=80), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("creator_id", sa.Uuid(), nullable=False),
        sa.Column("is_public", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("member_count", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["creator_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("slug"),
    )
    op.create_index("ix_study_circles_slug", "study_circles", ["slug"])
    op.create_index("ix_study_circles_topic", "study_circles", ["topic"])
    op.create_index("ix_study_circles_creator_id", "study_circles", ["creator_id"])

    op.create_table(
        "study_circle_members",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("circle_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False, server_default="member"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("role IN ('owner', 'member')", name="ck_study_circle_member_role"),
        sa.ForeignKeyConstraint(["circle_id"], ["study_circles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("circle_id", "user_id", name="uq_study_circle_member_unique"),
    )
    op.create_index("ix_study_circle_members_circle_id", "study_circle_members", ["circle_id"])
    op.create_index("ix_study_circle_members_user_id", "study_circle_members", ["user_id"])

    op.create_table(
        "study_circle_posts",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("circle_id", sa.Uuid(), nullable=False),
        sa.Column("author_id", sa.Uuid(), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("session_id", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["circle_id"], ["study_circles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["session_id"], ["sessions.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_study_circle_posts_circle_id", "study_circle_posts", ["circle_id"])
    op.create_index("ix_study_circle_posts_author_id", "study_circle_posts", ["author_id"])
    op.create_index("ix_study_circle_posts_session_id", "study_circle_posts", ["session_id"])


def downgrade() -> None:
    op.drop_index("ix_study_circle_posts_session_id", table_name="study_circle_posts")
    op.drop_index("ix_study_circle_posts_author_id", table_name="study_circle_posts")
    op.drop_index("ix_study_circle_posts_circle_id", table_name="study_circle_posts")
    op.drop_table("study_circle_posts")

    op.drop_index("ix_study_circle_members_user_id", table_name="study_circle_members")
    op.drop_index("ix_study_circle_members_circle_id", table_name="study_circle_members")
    op.drop_table("study_circle_members")

    op.drop_index("ix_study_circles_creator_id", table_name="study_circles")
    op.drop_index("ix_study_circles_topic", table_name="study_circles")
    op.drop_index("ix_study_circles_slug", table_name="study_circles")
    op.drop_table("study_circles")

    op.drop_index("ix_skill_endorsements_session_id", table_name="skill_endorsements")
    op.drop_index("ix_skill_endorsements_skill_id", table_name="skill_endorsements")
    op.drop_index("ix_skill_endorsements_endorsed_user_id", table_name="skill_endorsements")
    op.drop_index("ix_skill_endorsements_endorser_id", table_name="skill_endorsements")
    op.drop_table("skill_endorsements")
