from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.modules.home.models import HomeLayout

router = APIRouter(prefix="/home-layout", tags=["home"])
Db = Annotated[Session, Depends(get_session)]
Card = Literal["tasks", "calendar", "projects", "classes", "habits", "sleep", "settings"]


class Layout(BaseModel):
    model_config = ConfigDict(extra="forbid")

    columns: Annotated[list[list[Card]], Field(min_length=3, max_length=3)]

    @field_validator("columns")
    @classmethod
    def each_card_once(cls, columns: list[list[Card]]) -> list[list[Card]]:
        cards = [card for column in columns for card in column]
        if len(cards) != len(set(cards)):
            raise ValueError("a card can only be in one place")
        return columns


class LayoutOut(BaseModel):
    # Null until the user moves a card.
    columns: list[list[str]] | None


@router.get("", response_model=LayoutOut)
def read_layout(db: Db):
    layout = db.scalars(select(HomeLayout)).first()
    return {"columns": layout and layout.columns}


@router.put("", response_model=LayoutOut)
def save_layout(body: Layout, db: Db):
    layout = db.scalars(select(HomeLayout)).first()
    if layout is None:
        layout = HomeLayout()
        db.add(layout)
    layout.columns = body.columns
    db.commit()
    return layout
