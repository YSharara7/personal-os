from datetime import date, time

from sqlalchemy.orm import Mapped

from app.core.db import Base


class CalendarEvent(Base):
    """A copy of an event in Google Calendar, which owns it. Every sync replaces them all."""

    __tablename__ = "calendar_events"

    title: Mapped[str]
    location: Mapped[str]
    link: Mapped[str | None]
    # In the laptop's local time. The last day counts. Events that last whole days have no times.
    starts_on: Mapped[date]
    ends_on: Mapped[date]
    starts_at: Mapped[time | None]
    ends_at: Mapped[time | None]
