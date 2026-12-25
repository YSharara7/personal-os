"""add classes, which are projects of another kind"""

import sqlalchemy as sa
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("projects", sa.Column("kind", sa.String(), nullable=False, server_default="project"))
    op.add_column("projects", sa.Column("meeting_days", sa.JSON(), nullable=False, server_default="[]"))
    op.add_column("projects", sa.Column("starts_at", sa.Time(), nullable=True))
    op.add_column("projects", sa.Column("ends_at", sa.Time(), nullable=True))
    op.add_column("projects", sa.Column("location", sa.String(), nullable=False, server_default=""))


def downgrade() -> None:
    for column in ("location", "ends_at", "starts_at", "meeting_days", "kind"):
        op.drop_column("projects", column)
