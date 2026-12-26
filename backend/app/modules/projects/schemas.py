import uuid
from datetime import date, datetime, time
from typing import Annotated, Any, Literal

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Icon = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=16)]
Summary = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
# Only web links: the interface makes them clickable.
Link = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000, pattern=r"^(https?://\S+)?$")]
Quantity = Annotated[int, Field(ge=1, le=100_000)]
Cents = Annotated[int, Field(ge=0, le=100_000_000)]
PartStatus = Literal["needed", "ordered", "here"]
LogText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=20_000)]
Status = Literal["planning", "active", "paused", "done"]

Kind = Literal["project", "class"]
Weekday = Annotated[int, Field(ge=0, le=6)]
MeetingDays = Annotated[list[Weekday], AfterValidator(lambda days: sorted(set(days)))]
Location = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]


class ProjectCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name
    icon: Icon = "📁"
    kind: Kind = "project"


class ProjectUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name | None = None
    icon: Icon | None = None
    summary: Summary | None = None
    status: Status | None = None
    deadline: date | None = None
    meeting_days: MeetingDays | None = None
    starts_at: time | None = None
    ends_at: time | None = None
    location: Location | None = None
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


class DeadlineOut(BaseModel):
    """A dated milestone, or the last date of a project or class itself."""

    id: uuid.UUID
    project_id: uuid.UUID
    project_name: str
    kind: Kind
    title: str
    due_on: date
    completed: bool


class PartCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name


class PartUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name | None = None
    quantity: Quantity | None = None
    unit_price_cents: Cents | None = None
    link: Link | None = None
    status: PartStatus | None = None


class PartOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    quantity: int
    unit_price_cents: int | None
    currency: str
    link: str
    status: PartStatus


class LogEntryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: LogText
    happened_on: date


class LogEntryUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: LogText | None = None
    happened_on: date | None = None


class LogEntryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    text: str
    happened_on: date
    # Photo ids; GET /photos/{id} returns the image.
    photos: list[Annotated[uuid.UUID, BeforeValidator(lambda photo: getattr(photo, "id", photo))]]


class ProjectOut(BaseModel):
    """What the list of projects needs; the notes are only in ProjectDetail."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    icon: str
    summary: str
    kind: Kind
    status: Status
    deadline: date | None
    meeting_days: list[int]
    starts_at: time | None
    ends_at: time | None
    location: str
    open_tasks: int = 0
    done_tasks: int = 0
    next_milestone: MilestoneOut | None


class ProjectDetail(ProjectOut):
    notes: list[dict[str, Any]]
    milestones: list[MilestoneOut]
    parts: list[PartOut]
    log_entries: list[LogEntryOut]
