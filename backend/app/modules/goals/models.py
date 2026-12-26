from datetime import date, datetime

from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UtcDateTime


class Goal(Base):
    __tablename__ = "goals"

    title: Mapped[str]
    due_on: Mapped[date | None]
    completed_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
