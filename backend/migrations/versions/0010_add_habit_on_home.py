"""choose which habits show on the home page"""

import sqlalchemy as sa
from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("habits", sa.Column("on_home", sa.Boolean(), nullable=False, server_default="0"))
    op.execute("UPDATE habits SET on_home = 1 WHERE id IN (SELECT id FROM habits ORDER BY created_at, id LIMIT 6)")


def downgrade() -> None:
    op.drop_column("habits", "on_home")
