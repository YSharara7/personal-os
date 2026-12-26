"""replace the health tables with sleeps"""

import sqlalchemy as sa
from alembic import op

revision = "0014"
down_revision = "0013"
branch_labels = None
depends_on = None


def upgrade() -> None:
    for table in ("workout_exercises", "workouts", "weight_goals", "weights"):
        op.drop_table(table)
    op.create_table(
        "sleeps",
        sa.Column("started_at", sa.DateTime(), nullable=False),
        sa.Column("ended_at", sa.DateTime(), nullable=False),
        sa.Column("is_main", sa.Boolean(), nullable=False),
        sa.Column("minutes_asleep", sa.Integer(), nullable=False),
        sa.Column("minutes_deep", sa.Integer(), nullable=True),
        sa.Column("minutes_rem", sa.Integer(), nullable=True),
        sa.Column("minutes_light", sa.Integer(), nullable=True),
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_sleeps_ended_at", "sleeps", ["ended_at"])


def downgrade() -> None:
    raise NotImplementedError("The health tables are gone. Restore a backup instead")
