import uuid
from datetime import date
from typing import Annotated, Literal, get_args

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Weekday = Annotated[int, Field(ge=0, le=6)]
Days = Annotated[list[Weekday], Field(min_length=1), AfterValidator(lambda days: sorted(set(days)))]

Color = Literal["blue", "green", "orange", "purple", "red", "teal", "pink"]
COLORS = get_args(Color)


class HabitCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name
    days: Days = [0, 1, 2, 3, 4, 5, 6]


class HabitUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name | None = None
    days: Days | None = None
    color: Color | None = None
    on_home: bool | None = None


class HabitOut(BaseModel):
    id: uuid.UUID
    name: str
    days: list[int]
    color: Color
    on_home: bool
    streak: int
    longest_streak: int
    # Only the recent days, which is what the interface shows.
    done_on: list[date]
