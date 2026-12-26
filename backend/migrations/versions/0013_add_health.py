"""add weights, weight goal and workouts"""

import sqlalchemy as sa
from alembic import op

revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None


def base_columns() -> list[sa.Column]:
    return [
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "weights",
        sa.Column("measured_on", sa.Date(), nullable=False, unique=True),
        sa.Column("pounds", sa.Double(), nullable=False),
        *base_columns(),
    )
    op.create_table(
        "weight_goals",
        sa.Column("pounds", sa.Double(), nullable=False),
        sa.Column("reach_by", sa.Date(), nullable=True),
        *base_columns(),
    )
    op.create_table(
        "workouts",
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("done_on", sa.Date(), nullable=False),
        sa.Column("minutes", sa.Integer(), nullable=True),
        *base_columns(),
    )
    op.create_index("ix_workouts_done_on", "workouts", ["done_on"])
    op.create_table(
        "workout_exercises",
        sa.Column("workout_id", sa.Uuid(), sa.ForeignKey("workouts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("sets", sa.Integer(), nullable=False),
        sa.Column("reps", sa.Integer(), nullable=False),
        sa.Column("pounds", sa.Double(), nullable=True),
        *base_columns(),
    )
    op.create_index("ix_workout_exercises_workout_id", "workout_exercises", ["workout_id"])


def downgrade() -> None:
    op.drop_table("workout_exercises")
    op.drop_table("workouts")
    op.drop_table("weight_goals")
    op.drop_table("weights")
