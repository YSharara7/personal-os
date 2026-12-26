from datetime import datetime

from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UtcDateTime


class Sleep(Base):
    """A copy of one sleep in Google Health, which owns it."""

    __tablename__ = "sleeps"

    started_at: Mapped[datetime] = mapped_column(UtcDateTime)
    ended_at: Mapped[datetime] = mapped_column(UtcDateTime, index=True)
    # The longest sleep of a day, not a nap.
    is_main: Mapped[bool]
    minutes_asleep: Mapped[int]
    # Null when the watch could not tell the stages apart.
    minutes_deep: Mapped[int | None]
    minutes_rem: Mapped[int | None]
    minutes_light: Mapped[int | None]
