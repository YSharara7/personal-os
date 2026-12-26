import uuid
from datetime import date
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints


def not_in_future(day: date) -> date:
    # The server runs on the user's laptop, so its local date is the user's date.
    if day > date.today():
        raise ValueError("That day has not come yet")
    return day


Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
PastDay = Annotated[date, AfterValidator(not_in_future)]
BodyPounds = Annotated[float, Field(ge=40, le=1500), AfterValidator(lambda pounds: round(pounds, 1))]


class WeightIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pounds: BodyPounds


class WeightOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    measured_on: date
    pounds: float


class WeightGoalIn(WeightIn):
    reach_by: date | None = None


class WeightGoalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    pounds: float
    reach_by: date | None


class Exercise(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True)

    name: Name
    sets: int = Field(ge=1, le=100)
    reps: int = Field(ge=1, le=1000)
    pounds: float | None = Field(default=None, gt=0, le=2000)


class WorkoutIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name
    done_on: PastDay
    minutes: int | None = Field(default=None, ge=1, le=1440)
    exercises: list[Exercise] = Field(default=[], max_length=50)


class WorkoutOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    done_on: date
    minutes: int | None
    exercises: list[Exercise]
