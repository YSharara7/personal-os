import uuid
from datetime import date, datetime, time
from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints


class GoogleClient(BaseModel):
    """What Google gives out for a client of the type Desktop app."""

    model_config = ConfigDict(extra="forbid")

    client_id: Annotated[
        str, StringConstraints(strip_whitespace=True, max_length=200, pattern=r"^[\w-]+\.apps\.googleusercontent\.com$")
    ]
    client_secret: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class CalendarStatus(BaseModel):
    connected: bool
    # Whether PersonalOS may also send to Google.
    can_send: bool
    can_read_sleep: bool
    # Waiting for the user to sign in with the browser.
    connecting: bool
    synced_at: datetime | None
    error: str | None
    # Apart from `error`, because the calendar works without sleep.
    sleep_error: str | None
    # Connected, but the user has to sign in again.
    sign_in_ended: bool


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    location: str
    link: str | None
    starts_on: date
    ends_on: date
    starts_at: time | None
    ends_at: time | None
