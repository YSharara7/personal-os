from sqlalchemy import JSON
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class HomeLayout(Base):
    """One row, once the user has moved a card on the home page."""

    __tablename__ = "home_layouts"

    # The names of the cards in the left, middle and right column, from top to bottom.
    columns: Mapped[list[list[str]]] = mapped_column(JSON)
