"""add repeating tasks"""

import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("tasks", sa.Column("repeat", sa.String(), nullable=True))
    op.add_column("tasks", sa.Column("repeat_anchor", sa.Date(), nullable=True))
    # Plain SQL for the same reason as in 0003.
    op.execute("ALTER TABLE tasks ADD COLUMN repeated_from_id CHAR(32) REFERENCES tasks (id) ON DELETE SET NULL")


def downgrade() -> None:
    with op.batch_alter_table("tasks") as batch:
        batch.drop_column("repeated_from_id")
        batch.drop_column("repeat_anchor")
        batch.drop_column("repeat")
