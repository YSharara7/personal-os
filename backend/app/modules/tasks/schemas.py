import uuid
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, StringConstraints

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
Priority = Literal[1, 2, 3]  # low, medium, high
View = Literal["today", "upcoming", "overdue", "completed"]


class TaskCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title
    due_on: date | None = None
    priority: Priority | None = None


class TaskUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title | None = None
    completed: bool | None = None
    due_on: date | None = None
    priority: Priority | None = None


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    completed_at: datetime | None
    due_on: date | None
    priority: Priority | None
    created_at: datetime
    updated_at: datetime


class TaskCounts(BaseModel):
    all: int
    today: int
    upcoming: int
    overdue: int
