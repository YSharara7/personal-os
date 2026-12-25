from datetime import date

from sqlalchemy import JSON, Column, Date, ForeignKey, Table
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base

# One row per day a habit was done. The key allows only one a day.
habit_logs = Table(
    "habit_logs",
    Base.metadata,
    Column("habit_id", ForeignKey("habits.id", ondelete="CASCADE"), primary_key=True),
    Column("done_on", Date, primary_key=True),
)


class Habit(Base):
    __tablename__ = "habits"

    name: Mapped[str]
    # Weekdays it is planned for, from 0 (Monday) to 6 (Sunday).
    days: Mapped[list[int]] = mapped_column(JSON)
    color: Mapped[str]
    on_home: Mapped[bool]


def streaks(done: set[date], days: list[int], today: date) -> tuple[int, int]:
    """The current and the longest run of days done. Days it isn't planned for, and today until it is over, don't end one."""
    current = longest = 0
    for ordinal in range(min(done, default=today).toordinal(), today.toordinal() + 1):
        day = date.fromordinal(ordinal)
        if day in done:
            current += 1
            longest = max(longest, current)
        elif day.weekday() in days and day != today:
            current = 0
    return current, longest
