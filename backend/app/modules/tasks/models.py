from datetime import datetime

from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UtcDateTime


class Task(Base):
    __tablename__ = "tasks"

    title: Mapped[str]
    completed_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
