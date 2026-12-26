from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.modules.calendar import service
from app.modules.calendar.models import CalendarEvent
from app.modules.calendar.schemas import CalendarStatus, EventOut, GoogleClient

router = APIRouter(prefix="/calendar", tags=["calendar"])


@router.get("", response_model=CalendarStatus)
def get_status(request: Request):
    state: service.State = request.app.state.calendar
    credentials = service.stored()
    return CalendarStatus(
        connected=credentials is not None,
        can_send=bool(credentials and credentials.get("can_send")),
        can_read_sleep=bool(credentials and credentials.get("can_read_sleep")),
        connecting=state.attempt is not None,
        synced_at=state.synced_at,
        error=state.error,
        sleep_error=state.sleep_error,
        sign_in_ended=state.sign_in_ended,
    )


@router.post("/connect", response_model=CalendarStatus, status_code=202)
def connect(request: Request, body: GoogleClient | None = None, sleep: bool = False):
    """Opens Google's sign-in page in the browser. The status tells when it is done.

    Without a client it signs in again with the stored one. `sleep` also asks to see the user's sleep."""
    client = body.model_dump() if body else service.stored()
    if client is None:
        raise HTTPException(400, "Connect Google Calendar first")
    service.connect(request.app, client, sleep)
    return get_status(request)


@router.post("/sync", response_model=CalendarStatus)
def sync(request: Request):
    service.sync(request.app)
    return get_status(request)


@router.delete("/connection", status_code=204)
def disconnect(request: Request):
    """Also ends a sign-in that is being waited for, and deletes the copied events here and the calendar in Google."""
    service.disconnect(request.app)


@router.get("/events", response_model=list[EventOut])
def list_events(due_from: date, due_to: date, db: Annotated[Session, Depends(get_session)]):
    """Events on any day in the range. Those that last whole days come first."""
    query = select(CalendarEvent).where(CalendarEvent.starts_on <= due_to, CalendarEvent.ends_on >= due_from)
    return db.scalars(query.order_by(CalendarEvent.starts_on, CalendarEvent.starts_at, CalendarEvent.title)).all()
