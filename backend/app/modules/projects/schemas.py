import uuid
from datetime import date, datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, StringConstraints

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Icon = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=16)]
Summary = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
Status = Literal["planning", "active", "paused", "done"]


class ProjectCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name
    icon: Icon = "📁"


class ProjectUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name | None = None
    icon: Icon | None = None
    summary: Summary | None = None
    status: Status | None = None
    deadline: date | None = None
    notes: list[dict[str, Any]] | None = None


class MilestoneCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Name
    due_on: date | None = None


class MilestoneUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Name | None = None
    due_on: date | None = None
    completed: bool | None = None


class MilestoneOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    due_on: date | None
    completed_at: datetime | None


class ProjectOut(BaseModel):
    """What the list of projects needs; the notes are only in ProjectDetail."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    icon: str
    summary: str
    status: Status
    deadline: date | None
    open_tasks: int = 0
    done_tasks: int = 0


class ProjectDetail(ProjectOut):
    notes: list[dict[str, Any]]
    milestones: list[MilestoneOut]
