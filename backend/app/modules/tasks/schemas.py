import uuid
from datetime import date, datetime, time
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
def without_zone(value: time) -> time:
    if value.tzinfo is not None:
        raise ValueError("must be a local time without a time zone")
    return value


LocalTime = Annotated[time, AfterValidator(without_zone)]
# No commas, because the interface separates new tags with them.
TagName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50, pattern=r"^[^,]*$")]
TagNames = Annotated[list[TagName], Field(max_length=20)]
Priority = Literal[1, 2, 3]  # low, medium, high
Repeat = Literal["daily", "weekdays", "weekly", "monthly", "yearly"]
View = Literal["today", "upcoming", "overdue", "completed"]


class TaskCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title
    due_on: date | None = None
    due_time: LocalTime | None = None
    priority: Priority | None = None
    repeat: Repeat | None = None
    project_id: uuid.UUID | None = None
    milestone_id: uuid.UUID | None = None
    tags: TagNames = []


class SubtaskCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title


class TaskUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title | None = None
    completed: bool | None = None
    due_on: date | None = None
    due_time: LocalTime | None = None
    priority: Priority | None = None
    repeat: Repeat | None = None
    project_id: uuid.UUID | None = None
    milestone_id: uuid.UUID | None = None
    tags: TagNames | None = None


class SubtaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    completed_at: datetime | None


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    completed_at: datetime | None
    due_on: date | None
    due_time: time | None
    priority: Priority | None
    repeat: Repeat | None
    project_id: uuid.UUID | None
    milestone_id: uuid.UUID | None
    tags: list[Annotated[str, BeforeValidator(lambda tag: getattr(tag, "name", tag))]]
    subtasks: list[SubtaskOut]
    created_at: datetime
    updated_at: datetime


class TaskCounts(BaseModel):
    all: int
    today: int
    upcoming: int
    overdue: int


class TagOut(BaseModel):
    name: str
    open_tasks: int
