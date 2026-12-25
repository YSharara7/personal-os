import uuid
from datetime import date, datetime, time

from sqlalchemy import JSON, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base, UtcDateTime


class Milestone(Base):
    __tablename__ = "milestones"

    project_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"))
    title: Mapped[str]
    due_on: Mapped[date | None]
    completed_at: Mapped[datetime | None] = mapped_column(UtcDateTime)


class Part(Base):
    __tablename__ = "parts"

    project_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"))
    name: Mapped[str]
    quantity: Mapped[int] = mapped_column(default=1)
    unit_price_cents: Mapped[int | None]
    currency: Mapped[str] = mapped_column(default="USD")
    link: Mapped[str] = mapped_column(default="")
    status: Mapped[str] = mapped_column(default="needed")


class Photo(Base):
    """Stored in the database, so that a backup is always complete."""

    __tablename__ = "photos"

    log_entry_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("log_entries.id", ondelete="CASCADE"))
    # Deferred: listing photos must not load every image.
    data: Mapped[bytes] = mapped_column(deferred=True)


class LogEntry(Base):
    __tablename__ = "log_entries"

    project_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"))
    happened_on: Mapped[date]
    text: Mapped[str]

    photos: Mapped[list[Photo]] = relationship(
        order_by=(Photo.created_at, Photo.id), cascade="all, delete", passive_deletes=True
    )


class Project(Base):
    __tablename__ = "projects"

    # "project", or "class" for a course. Both have a page, tasks, milestones and notes.
    kind: Mapped[str]
    name: Mapped[str]
    icon: Mapped[str]
    summary: Mapped[str]
    status: Mapped[str]
    deadline: Mapped[date | None]
    # When and where a class meets. Weekdays go from 0 (Monday) to 6 (Sunday).
    meeting_days: Mapped[list[int]] = mapped_column(JSON, default=list)
    starts_at: Mapped[time | None]
    ends_at: Mapped[time | None]
    location: Mapped[str] = mapped_column(default="")
    # The page's text, as the interface's editor (BlockNote) stores it: a list of blocks.
    notes: Mapped[list] = mapped_column(JSON)

    milestones: Mapped[list[Milestone]] = relationship(
        order_by=(Milestone.created_at, Milestone.id), cascade="all, delete", passive_deletes=True
    )
    parts: Mapped[list[Part]] = relationship(
        order_by=(Part.created_at, Part.id), cascade="all, delete", passive_deletes=True
    )
    log_entries: Mapped[list[LogEntry]] = relationship(
        order_by=(LogEntry.happened_on.desc(), LogEntry.created_at.desc()), cascade="all, delete", passive_deletes=True
    )

    @property
    def next_milestone(self) -> Milestone | None:
        """The open milestone due first. Those without a date come last."""
        still_open = [milestone for milestone in self.milestones if milestone.completed_at is None]
        return min(still_open, key=lambda milestone: milestone.due_on or date.max, default=None)
