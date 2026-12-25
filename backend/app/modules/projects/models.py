import uuid
from datetime import date, datetime

from sqlalchemy import JSON, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base, UtcDateTime


class Milestone(Base):
    __tablename__ = "milestones"

    project_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"))
    title: Mapped[str]
    due_on: Mapped[date | None]
    completed_at: Mapped[datetime | None] = mapped_column(UtcDateTime)


class Project(Base):
    __tablename__ = "projects"

    name: Mapped[str]
    icon: Mapped[str]
    summary: Mapped[str]
    status: Mapped[str]
    deadline: Mapped[date | None]
    # The page's text, as the interface's editor (BlockNote) stores it: a list of blocks.
    notes: Mapped[list] = mapped_column(JSON)

    milestones: Mapped[list[Milestone]] = relationship(
        order_by=(Milestone.created_at, Milestone.id), cascade="all, delete", passive_deletes=True
    )
