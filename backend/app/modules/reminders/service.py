"""Hands reminders to Windows, which shows them on time, also when PersonalOS is closed."""

import json
import logging
import os
import subprocess
import sys
from datetime import date, datetime, timedelta
from xml.sax.saxutils import escape

from fastapi import FastAPI
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.projects.models import Project
from app.modules.projects.routes import list_deadlines
from app.modules.settings.models import load_settings
from app.modules.tasks.models import Task

# Reminders without a time of their own come this many days before, at the time in the settings.
EXAM_DAYS = (7, 1, 0)
ASSIGNMENT_DAYS = (1, 0)
# How far ahead Windows gets them. Every start and every change moves this along.
DAYS_AHEAD = 60
# One that is about to be shown is left alone, because Windows needs a moment to take the new ones.
MARGIN = timedelta(seconds=15)

# Windows PowerShell can call the notification API, so no extra package is needed. The input is ASCII, and never code.
SCRIPT = """
$ErrorActionPreference = 'Stop'
$null = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
$null = [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom, ContentType = WindowsRuntime]
$given = [Console]::In.ReadToEnd() | ConvertFrom-Json
$notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($given.app_id)
$from = [DateTimeOffset]::Parse($given.from)
foreach ($old in @($notifier.GetScheduledToastNotifications())) {
    if ($old -and $old.DeliveryTime -ge $from) { $notifier.RemoveFromSchedule($old) }
}
foreach ($new in $given.toasts) {
    $xml = New-Object Windows.Data.Xml.Dom.XmlDocument
    $xml.LoadXml($new.xml)
    $at = [DateTimeOffset]::Parse($new.at)
    $notifier.AddToSchedule((New-Object Windows.UI.Notifications.ScheduledToastNotification $xml, $at))
}
"""

Reminder = tuple[datetime, str, str]


def app_id() -> str | None:
    """How Windows knows the installed app: by its Start menu shortcut. None in development and in tests, which must not
    put reminders on the user's screen."""
    installed = getattr(sys, "frozen", False) and "PERSONALOS_DATA_DIR" not in os.environ
    return sys.executable if installed else None


def day_text(days: int) -> str:
    return "today" if days == 0 else "tomorrow" if days == 1 else f"in {days} days"


def wanted(db: Session, now: datetime) -> list[Reminder]:
    """When, title and text of what is ahead, in local time: tasks at their time, and the exams and assignments of
    classes on the mornings before."""
    settings = load_settings(db)
    if not settings.reminders_on:
        return []
    last = now.date() + timedelta(days=DAYS_AHEAD)
    found: list[Reminder] = []

    def mornings(due_on: date, days_before: tuple[int, ...], title: str, text: str) -> None:
        for days in days_before:
            found.append((datetime.combine(due_on - timedelta(days=days), settings.remind_at), title, text + day_text(days)))

    classes = {id: name for id, name in db.execute(select(Project.id, Project.name).where(Project.kind == "class", Project.status != "done"))}
    for deadline in list_deadlines(now.date(), last, db):
        # The last day of a class has the id of the class itself. It is not an exam.
        if deadline.project_id in classes and deadline.id != deadline.project_id and not deadline.completed:
            mornings(deadline.due_on, EXAM_DAYS, deadline.title, f"{deadline.project_name}, ")
    for task in db.scalars(select(Task).where(Task.completed_at.is_(None), Task.due_on.between(now.date(), last))):
        course = classes.get(task.project_id)
        if task.due_time:
            found.append((datetime.combine(task.due_on, task.due_time), task.title, f"{course}, due now" if course else "Due now"))
        if course:
            mornings(task.due_on, ASSIGNMENT_DAYS, task.title, f"{course}, due ")
    return sorted(reminder for reminder in found if reminder[0] > now + MARGIN)


def toast_xml(title: str, text: str) -> str:
    # XML has no way to write control characters.
    lines = ("".join(c for c in line if c.isprintable()) for line in (title, text))
    texts = "".join(f"<text>{escape(line)}</text>" for line in lines)
    return f'<toast><visual><binding template="ToastGeneric">{texts}</binding></visual></toast>'


def schedule(app_id: str, reminders: list[Reminder], now: datetime) -> None:
    """Replaces what Windows still has to show."""
    given = {
        "app_id": app_id,
        "from": (now + MARGIN).astimezone().isoformat(),
        "toasts": [{"at": at.astimezone().isoformat(), "xml": toast_xml(title, text)} for at, title, text in reminders],
    }
    subprocess.run(
        ["powershell", "-NoProfile", "-NonInteractive", "-Command", SCRIPT],
        input=json.dumps(given),
        text=True,
        check=True,
        timeout=60,
        capture_output=True,
        creationflags=subprocess.CREATE_NO_WINDOW,
    )


def update(app: FastAPI) -> None:
    """Does nothing when Windows already has the right ones."""
    id = app_id()
    if id is None:
        return
    now = datetime.now()
    with Session(app.state.engine) as db:
        reminders = wanted(db, now)
    if reminders == app.state.reminders:
        return
    try:
        schedule(id, reminders, now)
    except (OSError, subprocess.SubprocessError) as e:
        # Without the message, which could contain a title. The next round tries again.
        logging.getLogger(__name__).error("Windows did not take the reminders: %s", type(e).__name__)
        return
    app.state.reminders = reminders
