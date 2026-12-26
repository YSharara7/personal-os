"""What PersonalOS sends to its own calendar in Google: dated tasks, classes and deadlines."""

import ctypes
import hashlib
import json
from collections.abc import Callable
from datetime import UTC, date, datetime, time, timedelta
from urllib.parse import quote, urlencode

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.projects.models import Project
from app.modules.projects.routes import list_deadlines
from app.modules.tasks.models import Task

CALENDARS_URL = "https://www.googleapis.com/calendar/v3/calendars"
TASK_LENGTH = timedelta(minutes=30)
CLASS_LENGTH = timedelta(hours=1)
WEEKDAYS = ("MO", "TU", "WE", "TH", "FR", "SA", "SU")


def local_zone() -> str:
    """The laptop's time zone as Google names it, such as America/New_York. Python only knows Windows' own names."""
    name, error = ctypes.create_unicode_buffer(128), ctypes.c_int(0)
    ctypes.windll.icu.ucal_getDefaultTimeZone(name, len(name), ctypes.byref(error))
    if error.value > 0 or not name.value:
        raise OSError("Windows did not give a time zone")
    return name.value


def when(day: date, start: time | None, end: time | None, length: timedelta, zone: str) -> dict:
    if start is None:
        return {"start": {"date": day.isoformat()}, "end": {"date": (day + timedelta(days=1)).isoformat()}}
    first = datetime.combine(day, start)
    last = datetime.combine(day, end) if end and end > start else first + length
    return {key: {"dateTime": at.isoformat(), "timeZone": zone} for key, at in (("start", first), ("end", last))}


def done(title: str, completed: bool) -> str:
    return f"✓ {title}" if completed else title


def class_event(course: Project, zone: str) -> dict | None:
    """One repeating event, from the week the class was added until its last day."""
    if not course.meeting_days:
        return None
    first = course.created_at.astimezone().date()
    while first.weekday() not in course.meeting_days:
        first += timedelta(days=1)
    rule = "RRULE:FREQ=WEEKLY;BYDAY=" + ",".join(WEEKDAYS[day] for day in course.meeting_days)
    if course.deadline:
        if course.deadline < first:
            return None
        # Google wants the end as a day for events without a time, and in UTC for the others.
        end = datetime.combine(course.deadline, time(23, 59, 59)).astimezone(UTC)
        rule += f";UNTIL={end:%Y%m%dT%H%M%SZ}" if course.starts_at else f";UNTIL={course.deadline:%Y%m%d}"
    times = when(first, course.starts_at, course.ends_at, CLASS_LENGTH, zone)
    return {"summary": course.name, "location": course.location, "recurrence": [rule], **times}


def wanted_events(db: Session, zone: str) -> dict[str, dict]:
    """Every event the calendar should have, by a key that stays the same when the event changes."""
    events = {}
    for task in db.scalars(select(Task).where(Task.due_on.is_not(None), Task.parent_id.is_(None))):
        events[f"task:{task.id}"] = {
            "summary": done(task.title, task.completed_at is not None),
            **when(task.due_on, task.due_time, None, TASK_LENGTH, zone),
        }
    for deadline in list_deadlines(date.min, date.max, db):
        events[f"deadline:{deadline.id}"] = {
            "summary": done(f"{deadline.title} · {deadline.project_name}", deadline.completed),
            **when(deadline.due_on, None, None, TASK_LENGTH, zone),
        }
    for course in db.scalars(select(Project).where(Project.kind == "class", Project.status == "active")):
        if event := class_event(course, zone):
            events[f"class:{course.id}"] = event
    for key, event in events.items():
        # Tells whether the event changed since it was sent, so that only changes are sent.
        version = hashlib.sha256(json.dumps(event, sort_keys=True).encode()).hexdigest()[:16]
        event["extendedProperties"] = {"private": {"key": key, "version": version}}
    return events


def create_calendar(request: Callable[..., dict], token: str) -> str:
    return request(CALENDARS_URL, token=token, body={"summary": "PersonalOS"})["id"]


def calendar_url(calendar_id: str) -> str:
    return f"{CALENDARS_URL}/{quote(calendar_id, safe='')}"


def update_calendar(request: Callable[..., dict], token: str, calendar_id: str, wanted: dict[str, dict]) -> None:
    """Compares with what Google has, so an interrupted run is finished by the next one."""
    url = f"{calendar_url(calendar_id)}/events"
    query = {"maxResults": "2500"}
    present: dict[str, dict] = {}
    extra = []
    while True:
        page = request(f"{url}?{urlencode(query)}", token=token)
        for item in page.get("items", []):
            key = item.get("extendedProperties", {}).get("private", {}).get("key")
            if key is None:
                continue  # the user added it there, so it stays
            if key in wanted and key not in present:
                present[key] = item
            else:
                extra.append(item["id"])
        if "nextPageToken" not in page:
            break
        query["pageToken"] = page["nextPageToken"]
    for event_id in extra:
        request(f"{url}/{event_id}", token=token, method="DELETE")
    for key, event in wanted.items():
        if key not in present:
            request(url, token=token, body=event)
        elif present[key]["extendedProperties"]["private"].get("version") != event["extendedProperties"]["private"]["version"]:
            request(f"{url}/{present[key]['id']}", token=token, body=event, method="PUT")
