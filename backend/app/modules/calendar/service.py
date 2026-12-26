"""The connection to Google. Copies events from Google Calendar, keeps a calendar of its own there with what
PersonalOS has, and copies sleep from Google Health when the user wants that.

The permissions asked for can read all events, but only change calendars that PersonalOS made.
"""

import base64
import hashlib
import json
import secrets
import threading
import time
import uuid
import webbrowser
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from http.client import HTTPException
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.error import HTTPError
from urllib.parse import parse_qsl, urlencode, urlsplit
from urllib.request import Request, urlopen

from fastapi import FastAPI
from keyring.backends.Windows import WinVaultKeyring
from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.core.db import data_dir, utcnow
from app.modules.calendar import outgoing
from app.modules.calendar.models import CalendarEvent
from app.modules.sleep import google as sleep_source
from app.modules.sleep.models import Sleep

SCOPE = "https://www.googleapis.com/auth/calendar.events.readonly"
SEND_SCOPE = "https://www.googleapis.com/auth/calendar.app.created"
SIGN_IN_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
REVOKE_URL = "https://oauth2.googleapis.com/revoke"
EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events"
CREDENTIAL = "PersonalOS Google Calendar"
SIGN_IN_SECONDS = 300
DAYS_BACK = 90
DAYS_AHEAD = 400

vault = WinVaultKeyring()
# Keeps a sync from bringing events back while the user disconnects.
lock = threading.Lock()


class CalendarError(Exception):
    """The message is shown to the user."""


class NotFound(CalendarError):
    pass


class SignInEnded(CalendarError):
    """Google ends it after 7 days while the user's Google project is in testing."""


@dataclass
class State:
    """Lasts as long as the app is open."""

    synced_at: datetime | None = None
    error: str | None = None
    sign_in_ended: bool = False
    # Apart from `error`, because the calendar works without sleep.
    sleep_error: str | None = None
    # The sign-in being waited for. A newer one replaces it.
    attempt: object | None = None


def stored() -> dict | None:
    """None when not connected. Otherwise the client's id and secret, the refresh token, whether PersonalOS may
    send (can_send) and read sleep (can_read_sleep), and the id of the calendar it made (calendar_id)."""
    text = vault.get_password(CREDENTIAL, str(data_dir()))
    return json.loads(text) if text else None


def request(
    url: str,
    form: dict[str, str] | None = None,
    token: str | None = None,
    body: dict | None = None,
    method: str | None = None,
) -> dict:
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    data = urlencode(form).encode() if form is not None else None
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    try:
        with urlopen(Request(url, data, headers, method=method), timeout=10) as response:
            return json.loads(response.read() or b"{}")
    except HTTPError as e:
        answer = e.read().decode(errors="replace")
        if e.code in (404, 410):
            raise NotFound("Google can't find that calendar or event") from None
        if "invalid_grant" in answer:
            raise SignInEnded("The Google sign-in has ended") from None
        raise CalendarError(explain(e.code, answer)) from None
    except (OSError, HTTPException, ValueError):
        raise CalendarError("Could not reach Google. PersonalOS tries again every 15 minutes") from None


def explain(code: int, body: str) -> str:
    if "invalid_client" in body or "unauthorized_client" in body:
        return "Google doesn't recognize this client ID and secret"
    if "ACCOUNT_NOT_LINKED" in body:
        return "Set up your profile in the Google Health app on your phone first, then try again"
    if "accessNotConfigured" in body or "SERVICE_DISABLED" in body:
        name = "Google Health API" if "health.googleapis.com" in body else "Google Calendar API"
        return f"Turn on the {name} in your Google project, then try again"
    return f"Google refused the request ({code})"


def sign_in(client: dict, sleep: bool, still_wanted) -> dict | None:
    """Opens the browser and waits for the answer. Returns what to store, or None if no longer wanted."""
    verifier, state = secrets.token_urlsafe(64), secrets.token_urlsafe(32)
    answer: dict[str, str] = {}

    class Handler(BaseHTTPRequestHandler):
        timeout = 5  # a browser may open a connection and send nothing

        def do_GET(self):
            query = dict(parse_qsl(urlsplit(self.path).query))
            if not secrets.compare_digest(query.get("state", "").encode(), state.encode()):
                self.send_error(404)
                return
            answer.update(query)
            page = b"<!doctype html><title>PersonalOS</title><p style='font:1.2rem system-ui;margin:3rem'>You can close this tab and go back to PersonalOS."
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(page)))
            self.end_headers()
            self.wfile.write(page)

        def log_message(self, format, *args):
            """Nothing, because the address contains the sign-in code."""

    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        server.timeout = 1
        redirect = f"http://127.0.0.1:{server.server_port}"
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
        fields = {
            "client_id": client["client_id"],
            "redirect_uri": redirect,
            "response_type": "code",
            "scope": " ".join([SCOPE, SEND_SCOPE, *([sleep_source.SCOPE] if sleep else [])]),
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            # Together these make Google send a refresh token every time.
            "access_type": "offline",
            "prompt": "consent",
        }
        webbrowser.open(f"{SIGN_IN_URL}?{urlencode(fields)}")
        deadline = time.monotonic() + SIGN_IN_SECONDS
        while not answer:
            if not still_wanted():
                return None
            if time.monotonic() > deadline:
                raise CalendarError("The Google sign-in took too long. Try again")
            server.handle_request()

    if "code" not in answer:
        raise CalendarError("Google sign-in was cancelled")
    form = {
        "client_id": client["client_id"],
        "client_secret": client["client_secret"],
        "code": answer["code"],
        "code_verifier": verifier,
        "grant_type": "authorization_code",
        "redirect_uri": redirect,
    }
    tokens = request(TOKEN_URL, form)
    allowed = tokens.get("scope", "").split()
    if SCOPE not in allowed or "refresh_token" not in tokens:
        raise CalendarError("PersonalOS wasn't allowed to see your events. Connect again and allow it")
    return {
        "client_id": client["client_id"],
        "client_secret": client["client_secret"],
        "refresh_token": tokens["refresh_token"],
        "can_send": SEND_SCOPE in allowed,
        "can_read_sleep": sleep_source.SCOPE in allowed,
    }


def store(credentials: dict) -> None:
    vault.set_password(CREDENTIAL, str(data_dir()), json.dumps(credentials))


def connect(app: FastAPI, client: dict, sleep: bool = False) -> None:
    """Runs in its own thread, because the user may take minutes. Sleep is asked for again once it was allowed."""
    sleep = sleep or bool((stored() or {}).get("can_read_sleep"))
    state: State = app.state.calendar
    attempt = state.attempt = object()
    state.error = state.sleep_error = None

    def run():
        try:
            credentials = sign_in(client, sleep, lambda: state.attempt is attempt)
            with lock:
                if credentials is None or state.attempt is not attempt:
                    return
                # The calendar made earlier is used again.
                store({**credentials, "calendar_id": (stored() or {}).get("calendar_id")})
            sync(app)
            if sleep and not credentials["can_read_sleep"]:
                state.sleep_error = "PersonalOS wasn't allowed to see your sleep. Connect again and tick that box"
        except CalendarError as e:
            if state.attempt is attempt:
                state.error = str(e)
        finally:
            if state.attempt is attempt:
                state.attempt = None

    threading.Thread(target=run, daemon=True).start()


def disconnect(app: FastAPI) -> None:
    app.state.calendar.attempt = None
    with lock:
        credentials = stored()
        if credentials:
            vault.delete_password(CREDENTIAL, str(data_dir()))
        with Session(app.state.engine) as db:
            db.execute(delete(CalendarEvent))
            db.execute(delete(Sleep))
            db.commit()
        app.state.calendar = State()
    if credentials is None:
        return
    if credentials.get("calendar_id"):
        try:
            token = access_token(credentials)
            request(outgoing.calendar_url(credentials["calendar_id"]), token=token, method="DELETE")
        except NotFound:
            pass  # the user already deleted it
        except CalendarError:
            app.state.calendar.error = "Disconnected, but the PersonalOS calendar is still in Google. You can delete it there"
    try:
        request(REVOKE_URL, {"token": credentials["refresh_token"]})
    except CalendarError:
        pass  # PersonalOS has forgotten the sign-in, which is what counts


def to_event(item: dict) -> CalendarEvent | None:
    """None for an event the user declined."""
    if any(person.get("self") and person.get("responseStatus") == "declined" for person in item.get("attendees", [])):
        return None
    start, end = item["start"], item["end"]
    if "date" in start:
        starts_on = date.fromisoformat(start["date"])
        # Google's end is the day after the last one.
        ends_on = max(starts_on, date.fromisoformat(end["date"]) - timedelta(days=1))
        starts_at = ends_at = None
    else:
        first, last = (datetime.fromisoformat(point["dateTime"]).astimezone() for point in (start, end))
        starts_on, starts_at, ends_at = first.date(), first.time(), last.time()
        # An event that ends at midnight is not on the next day.
        ends_on = max(starts_on, (last - timedelta(microseconds=1)).date())
    link = item.get("htmlLink", "")
    return CalendarEvent(
        # The same event keeps its id when the copies are replaced.
        id=uuid.uuid5(uuid.NAMESPACE_URL, f"google-calendar:{item['id']}"),
        title=item.get("summary") or "(No title)",
        location=item.get("location", ""),
        link=link if link.startswith("https://") else None,
        starts_on=starts_on,
        ends_on=ends_on,
        starts_at=starts_at,
        ends_at=ends_at,
    )


def access_token(credentials: dict) -> str:
    form = {key: credentials[key] for key in ("client_id", "client_secret", "refresh_token")}
    return request(TOKEN_URL, {**form, "grant_type": "refresh_token"})["access_token"]


def fetch(token: str) -> list[CalendarEvent]:
    now = utcnow()
    query = {
        "singleEvents": "true",  # repeating events come as one event per date
        "maxResults": "2500",
        "timeMin": (now - timedelta(days=DAYS_BACK)).isoformat(),
        "timeMax": (now + timedelta(days=DAYS_AHEAD)).isoformat(),
    }
    events = []
    while True:
        page = request(f"{EVENTS_URL}?{urlencode(query)}", token=token)
        try:
            events += [event for item in page.get("items", []) if (event := to_event(item))]
        except (KeyError, ValueError):
            raise CalendarError("Google sent an event that PersonalOS can't read") from None
        if "nextPageToken" not in page:
            return events
        query["pageToken"] = page["nextPageToken"]


def send(app: FastAPI, credentials: dict, token: str) -> None:
    with Session(app.state.engine) as db:
        wanted = outgoing.wanted_events(db, outgoing.local_zone())
    if credentials.get("calendar_id"):
        try:
            outgoing.update_calendar(request, token, credentials["calendar_id"], wanted)
            return
        except NotFound:
            pass  # the user deleted the calendar, or signed in with another account
    credentials["calendar_id"] = outgoing.create_calendar(request, token)
    store(credentials)
    outgoing.update_calendar(request, token, credentials["calendar_id"], wanted)


def sync_sleep(app: FastAPI, token: str) -> None:
    state: State = app.state.calendar
    try:
        sleep_source.copy_sleep(app.state.engine, request, token)
        state.sleep_error = None
    except CalendarError as e:
        state.sleep_error = str(e)
    except (KeyError, TypeError, ValueError):
        state.sleep_error = "Google sent sleep data that PersonalOS can't read"


def sync(app: FastAPI) -> None:
    """Does nothing when not connected. A failure is reported in the status, and the last copy stays."""
    with lock:
        state: State = app.state.calendar
        credentials = stored()
        if credentials is None:
            return
        try:
            token = access_token(credentials)
            if credentials.get("can_read_sleep"):
                sync_sleep(app, token)
            events = fetch(token)
            with Session(app.state.engine) as db:
                db.execute(delete(CalendarEvent))
                db.add_all(events)
                db.commit()
            if credentials.get("can_send"):
                send(app, credentials, token)
        except CalendarError as e:
            state.error, state.sign_in_ended = str(e), isinstance(e, SignInEnded)
            return
        state.synced_at, state.error, state.sign_in_ended = utcnow(), None, False
