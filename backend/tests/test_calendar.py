import json
import threading
import time
from datetime import datetime
from io import BytesIO
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit
from urllib.request import urlopen

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.modules.calendar import service

CALENDAR = "/api/v1/calendar"
CLIENT = {"client_id": "123-abc.apps.googleusercontent.com", "client_secret": "not-a-real-secret"}


class FakeVault(dict):
    def get_password(self, service_name, username):
        return self.get((service_name, username))

    def set_password(self, service_name, username, password):
        self[service_name, username] = password

    def delete_password(self, service_name, username):
        del self[service_name, username]


class FakeGoogle:
    def __init__(self):
        self.pages = [[]]
        self.error = None
        self.scope = service.SCOPE
        self.forms = []

    def request(self, url, form=None, token=None):
        if self.error:
            raise self.error
        if form is not None:
            self.forms.append((url, form))
            return {"access_token": "access", "refresh_token": "refresh", "scope": self.scope}
        assert token == "access"
        page = int(parse_qs(urlsplit(url).query).get("pageToken", ["0"])[0])
        more = {"nextPageToken": str(page + 1)} if page + 1 < len(self.pages) else {}
        return {"items": self.pages[page], **more}


@pytest.fixture
def google(monkeypatch):
    fake = FakeGoogle()
    monkeypatch.setattr(service, "request", fake.request)
    monkeypatch.setattr(service, "vault", FakeVault())
    return fake


@pytest.fixture
def client(tmp_path, monkeypatch, google):
    monkeypatch.setenv("PERSONALOS_DATA_DIR", str(tmp_path))
    return TestClient(create_app("secret"), headers={"Authorization": "Bearer secret"})


def answer_with(monkeypatch, **fields):
    """The browser, which goes back to the address it was given."""
    opened = []

    def open_browser(url):
        query = {key: value[0] for key, value in parse_qs(urlsplit(url).query).items()}
        opened.append(query)
        reply = "&".join(f"{key}={value}" for key, value in ({"state": query["state"]} | fields).items())

        def follow():
            try:
                urlopen(f"{query['redirect_uri']}/?{reply}").read()
            except HTTPError as e:
                assert e.code == 404

        threading.Thread(target=follow, daemon=True).start()

    monkeypatch.setattr(service.webbrowser, "open", open_browser)
    return opened


def connect(client, body=CLIENT):
    assert client.post(f"{CALENDAR}/connect", json=body).status_code == 202
    for _ in range(100):
        status = client.get(CALENDAR).json()
        if not status["connecting"]:
            return status
        time.sleep(0.05)
    raise AssertionError("still connecting")


def timed(id, start, end, **fields):
    return {"id": id, "summary": id, "start": {"dateTime": start}, "end": {"dateTime": end}, **fields}


def events(client, first="2027-01-01", last="2027-01-31"):
    return client.get(f"{CALENDAR}/events", params={"due_from": first, "due_to": last}).json()


def local(text):
    return datetime.fromisoformat(text).astimezone().isoformat(timespec="seconds")


def test_connect_copies_events_and_disconnect_forgets_everything(client, google, monkeypatch):
    google.pages = [[timed("Dentist", local("2027-01-05T15:00"), local("2027-01-05T16:00"))]]
    opened = answer_with(monkeypatch, code="the-code")
    assert client.get(CALENDAR).json()["connected"] is False
    status = connect(client)
    assert (status["connected"], status["error"]) == (True, None)
    assert status["synced_at"]
    assert [event["title"] for event in events(client)] == ["Dentist"]

    # Only reading is asked for, and the code can only be used by this app.
    assert opened[0]["scope"].endswith("calendar.events.readonly")
    assert opened[0]["code_challenge_method"] == "S256"
    assert google.forms[0][1]["code_verifier"] not in json.dumps(opened)
    assert "secret" not in client.get(CALENDAR).text

    assert client.delete(f"{CALENDAR}/connection").status_code == 204
    assert client.get(CALENDAR).json() == {"connected": False, "connecting": False, "synced_at": None, "error": None, "sign_in_ended": False}
    assert (events(client), service.vault) == ([], {})
    assert google.forms[-1] == (service.REVOKE_URL, {"token": "refresh"})


def test_an_answer_from_another_page_is_ignored(client, monkeypatch):
    answer_with(monkeypatch, state="wrong", code="stolen")
    client.post(f"{CALENDAR}/connect", json=CLIENT)
    time.sleep(0.5)
    assert client.get(CALENDAR).json()["connecting"] is True
    client.delete(f"{CALENDAR}/connection")
    time.sleep(1.5)
    assert client.get(CALENDAR).json()["connected"] is False


def test_refused_sign_in(client, google, monkeypatch):
    answer_with(monkeypatch, error="access_denied")
    assert connect(client)["error"] == "Google sign-in was cancelled"
    google.scope = "openid"
    answer_with(monkeypatch, code="the-code")
    status = connect(client)
    assert (status["connected"], "allow it" in status["error"]) == (False, True)


def test_days_and_times(client, google, monkeypatch):
    google.pages = [
        [
            {"id": "trip", "summary": "Trip", "start": {"date": "2027-01-29"}, "end": {"date": "2027-02-02"}},
            timed("party", local("2027-01-09T20:00"), local("2027-01-10T00:00"), htmlLink="javascript:alert(1)"),
        ],
        [
            timed("no", local("2027-01-05T09:00"), local("2027-01-05T10:00"), attendees=[{"self": True, "responseStatus": "declined"}]),
            {**timed("x", local("2027-01-05T09:00"), local("2027-01-05T10:00")), "summary": ""},
        ],
    ]
    answer_with(monkeypatch, code="the-code")
    connect(client)
    found = [(e["title"], e["starts_on"], e["ends_on"], e["starts_at"], e["link"]) for e in events(client)]
    assert found == [
        ("(No title)", "2027-01-05", "2027-01-05", "09:00:00", None),
        ("party", "2027-01-09", "2027-01-09", "20:00:00", None),
        ("Trip", "2027-01-29", "2027-02-01", None, None),
    ]
    assert [e["title"] for e in events(client, "2027-02-01", "2027-02-28")] == ["Trip"]


def test_a_failed_sync_keeps_the_last_copy(client, google, monkeypatch):
    google.pages = [[timed("Dentist", local("2027-01-05T15:00"), local("2027-01-05T16:00"))]]
    answer_with(monkeypatch, code="the-code")
    connect(client)
    before = events(client)
    google.error = service.CalendarError("Could not reach Google")
    assert client.post(f"{CALENDAR}/sync").json()["error"] == "Could not reach Google"
    assert events(client) == before
    google.error = None
    assert client.post(f"{CALENDAR}/sync").json()["error"] is None
    assert events(client) == before


def test_sign_in_again_without_the_client(client, google, monkeypatch):
    google.pages = [[timed("Dentist", local("2027-01-05T15:00"), local("2027-01-05T16:00"))]]
    assert client.post(f"{CALENDAR}/connect").status_code == 400
    answer_with(monkeypatch, code="the-code")
    connect(client)
    google.error = service.SignInEnded("The Google sign-in has ended")
    status = client.post(f"{CALENDAR}/sync").json()
    assert (status["connected"], status["sign_in_ended"], len(events(client))) == (True, True, 1)
    google.error = None
    status = connect(client, None)
    assert (status["connected"], status["sign_in_ended"], status["error"]) == (True, False, None)


def test_google_ending_the_sign_in_is_recognized(monkeypatch):
    def refuse(*args, **kwargs):
        raise HTTPError("https://example.com", 400, "Bad Request", None, BytesIO(b'{"error": "invalid_grant"}'))

    monkeypatch.setattr(service, "urlopen", refuse)
    with pytest.raises(service.SignInEnded):
        service.request(service.TOKEN_URL, {})


def test_refuses_something_that_is_not_a_client_id(client):
    assert client.post(f"{CALENDAR}/connect", json=CLIENT | {"client_id": "me@example.com"}).status_code == 422


@pytest.mark.parametrize(
    ("body", "expected"),
    [('"reason": "accessNotConfigured"', "Turn on"), ("private text", "refused")],
)
def test_errors_are_explained_without_googles_text(body, expected):
    assert expected in service.explain(400, body)
    assert body not in service.explain(400, body)
