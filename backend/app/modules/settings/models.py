from datetime import time

from sqlalchemy import select
from sqlalchemy.orm import Mapped, Session

from app.core.db import Base


class Settings(Base):
    """One row, once the user has changed a setting."""

    __tablename__ = "settings"

    # "system" follows Windows. The others are "light" and "dark".
    theme: Mapped[str]
    # For the greeting. Empty means the name of the Windows account.
    name: Mapped[str]
    show_quote: Mapped[bool]
    reminders_on: Mapped[bool]
    # When the reminders without a time of their own come, for exams and assignments.
    remind_at: Mapped[time]
    sleep_goal_minutes: Mapped[int]


def load_settings(db: Session) -> Settings:
    """The user's settings, or the ones the app starts with."""
    return db.scalars(select(Settings)).first() or Settings(
        theme="system", name="", show_quote=True, reminders_on=True, remind_at=time(9), sleep_goal_minutes=8 * 60
    )
