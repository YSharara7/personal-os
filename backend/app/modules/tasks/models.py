import uuid
from datetime import date, datetime, time

from sqlalchemy import Column, ForeignKey, String, Table
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base, UtcDateTime

task_tags = Table(
    "task_tags",
    Base.metadata,
    Column("task_id", ForeignKey("tasks.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)


class Tag(Base):
    __tablename__ = "tags"

    # NOCASE: "School" and "school" are the same tag.
    name: Mapped[str] = mapped_column(String(collation="NOCASE"), unique=True)


class Task(Base):
    __tablename__ = "tasks"

    title: Mapped[str]
    completed_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    due_on: Mapped[date | None]
    due_time: Mapped[time | None]
    priority: Mapped[int | None]
    repeat: Mapped[str | None]
    # The due date the repeating counts from.
    repeat_anchor: Mapped[date | None]
    # The completed task this one follows, so that unticking it can take this one back.
    repeated_from_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("tasks.id", ondelete="SET NULL"))
    project_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("projects.id", ondelete="SET NULL"))
    # Always one of the project's own milestones, checked by the API.
    milestone_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("milestones.id", ondelete="SET NULL"))
    # Set on subtasks only. A subtask only has a title and completed_at of its own.
    parent_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("tasks.id", ondelete="CASCADE"))

    subtasks: Mapped[list["Task"]] = relationship(
        foreign_keys=[parent_id],
        order_by="(Task.created_at, Task.id)", cascade="all, delete", passive_deletes=True
    )
    tags: Mapped[list[Tag]] = relationship(secondary=task_tags, order_by=Tag.name)
