"""Copies events from Google Calendar. Read-only: the permission asked for can't change anything."""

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
from app.modules.calendar.models import CalendarEvent

SCOPE = "https://www.googleapis.com/auth/calendar.events.readonly"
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


class SignInEnded(CalendarError):
    """Google ends it after 7 days while the user's Google project is in testing."""


@dataclass
class State:
    """Lasts as long as the app is open."""

    synced_at: datetime | None = None
    error: str | None = None
    sign_in_ended: bool = False
    # The sign-in being waited for. A newer one replaces it.
    attempt: object | None = None


def stored() -> dict[str, str] | None:
    """The client's id and secret and the refresh token, or None when not connected."""
    text = vault.get_password(CREDENTIAL, str(data_dir()))
    return json.loads(text) if text else None


def request(url: str, form: dict[str, str] | None = None, token: str | None = None) -> dict:
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    data = urlencode(form).encode() if form is not None else None
    try:
        with urlopen(Request(url, data, headers), timeout=10) as response:
            return json.loads(response.read() or b"{}")
    except HTTPError as e:
        body = e.read().decode(errors="replace")
        if "invalid_grant" in body:
            raise SignInEnded("The Google sign-in has ended") from None
        raise CalendarError(explain(e.code, body)) from None
    except (OSError, HTTPException, ValueError):
        raise CalendarError("Could not reach Google. PersonalOS tries again every 15 minutes") from None


def explain(code: int, body: str) -> str:
    if "invalid_client" in body or "unauthorized_client" in body:
        return "Google doesn't recognize this client ID and secret"
    if "accessNotConfigured" in body or "SERVICE_DISABLED" in body:
        return "Turn on the Google Calendar API in your Google project, then try again"
    return f"Google refused the request ({code})"


def sign_in(client: dict[str, str], still_wanted) -> str | None:
    """Opens the browser and waits for the answer. Returns the refresh token, or None if no longer wanted."""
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
            "scope": SCOPE,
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
    if SCOPE not in tokens.get("scope", "").split() or "refresh_token" not in tokens:
        raise CalendarError("PersonalOS wasn't allowed to see your events. Connect again and allow it")
    return tokens["refresh_token"]


def connect(app: FastAPI, client: dict[str, str]) -> None:
    """Runs in its own thread, because the user may take minutes."""
    state: State = app.state.calendar
    attempt = state.attempt = object()
    state.error = None

    def run():
        try:
            refresh_token = sign_in(client, lambda: state.attempt is attempt)
            with lock:
                if refresh_token is None or state.attempt is not attempt:
                    return
                vault.set_password(CREDENTIAL, str(data_dir()), json.dumps({**client, "refresh_token": refresh_token}))
            sync(app)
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
            db.commit()
        app.state.calendar = State()
    if credentials:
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


def fetch(credentials: dict[str, str]) -> list[CalendarEvent]:
    token = request(TOKEN_URL, {**credentials, "grant_type": "refresh_token"})["access_token"]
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


def sync(app: FastAPI) -> None:
    """Does nothing when not connected. A failure is reported in the status, and the last copy stays."""
    with lock:
        state: State = app.state.calendar
        credentials = stored()
        if credentials is None:
            return
        try:
            events = fetch(credentials)
        except CalendarError as e:
            state.error, state.sign_in_ended = str(e), isinstance(e, SignInEnded)
            return
        with Session(app.state.engine) as db:
            db.execute(delete(CalendarEvent))
            db.add_all(events)
            db.commit()
        state.synced_at, state.error, state.sign_in_ended = utcnow(), None, False
