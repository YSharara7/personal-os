from datetime import date, datetime

from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UtcDateTime


class Task(Base):
    __tablename__ = "tasks"

    title: Mapped[str]
    completed_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    due_on: Mapped[date | None]
    priority: Mapped[int | None]
