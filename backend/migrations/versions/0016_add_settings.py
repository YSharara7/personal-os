"""add settings, which take the place of backups on the home page"""

import sqlalchemy as sa
from alembic import op

revision = "0016"
down_revision = "0015"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "settings",
        sa.Column("theme", sa.String(), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("show_quote", sa.Boolean(), nullable=False),
        sa.Column("reminders_on", sa.Boolean(), nullable=False),
        sa.Column("remind_at", sa.Time(), nullable=False),
        sa.Column("sleep_goal_minutes", sa.Integer(), nullable=False),
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
    )
    op.execute("""UPDATE home_layouts SET columns = replace(columns, '"backups"', '"settings"')""")


def downgrade() -> None:
    op.execute("""UPDATE home_layouts SET columns = replace(columns, '"settings"', '"backups"')""")
    op.drop_table("settings")
