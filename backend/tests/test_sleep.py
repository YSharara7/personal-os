from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlsplit

import pytest
from test_calendar import CALENDAR, answer_with, client, connect, google  # noqa: F401  (client and google are fixtures)

from app.modules.calendar import service
from app.modules.sleep import energy
from app.modules.sleep import google as health

SLEEP = "/api/v1/sleep"


def point(days_ago=0, hours=8.0, asleep=440, main=True, name=None, stages=True):
    """A night in Google's format. It ends a moment ago, so that it is always today's."""
    end = datetime.now(UTC) - timedelta(days=days_ago, seconds=1)
    start = end - timedelta(hours=hours)
    summary = {"minutesAsleep": str(asleep)}
    if stages:
        summary["stagesSummary"] = [
            {"type": "DEEP", "minutes": "80", "count": "3"},
            {"type": "REM", "minutes": "100", "count": "4"},
            {"type": "LIGHT", "minutes": str(asleep - 180), "count": "9"},
        ]
    return {
        "dataPointName": name or f"users/1/dataTypes/sleep/dataPoints/{days_ago}{main}",
        "sleep": {
            "interval": {"startTime": start.isoformat().replace("+00:00", "Z"), "endTime": end.isoformat().replace("+00:00", "Z")},
            "type": "STAGES" if stages else "CLASSIC",
            "metadata": {"mainSleep": True} if main else {"nap": True},
            "summary": summary,
        },
    }


@pytest.fixture
def fitbit(google, monkeypatch):  # noqa: F811
    """Google Health next to the pretend Google Calendar. `pages` is what it has, or an error to raise."""
    pages: list = [[]]
    google.scope += f" {health.SCOPE}"
    calendar_request = google.request

    def request(url, form=None, token=None, body=None, method=None):
        if not url.startswith(health.SLEEP_URL):
            return calendar_request(url, form, token, body, method)
        if isinstance(pages[0], Exception):
            raise pages[0]
        query = parse_qs(urlsplit(url).query)
        assert query["filter"][0].startswith("sleep.interval.end_time >= ")
        number = int(query.get("pageToken", ["0"])[0])
        return {"dataPoints": pages[number], "nextPageToken": str(number + 1) if number + 1 < len(pages) else ""}

    monkeypatch.setattr(service, "request", request)
    return pages


def connect_sleep(client, monkeypatch):  # noqa: F811
    opened = answer_with(monkeypatch, code="the-code")
    connect(client)
    client.post(f"{CALENDAR}/connect?sleep=true")
    while client.get(CALENDAR).json()["connecting"]:
        pass
    return opened


def test_sleep_is_only_asked_for_when_wanted_and_then_every_time(client, fitbit, monkeypatch):  # noqa: F811
    fitbit[0] = [point()]
    opened = connect_sleep(client, monkeypatch)
    connect(client, None)  # signs in again a week later
    assert [health.SCOPE in sign_in["scope"].split() for sign_in in opened] == [False, True, True]
    assert client.get(SLEEP).json()["connected"] is True


def test_shows_last_night_the_week_and_energy(client, fitbit, monkeypatch):  # noqa: F811
    fitbit[:] = [[point(), point(main=False, hours=9, asleep=500)], [point(1, asleep=380), point(9, asleep=100)]]
    connect_sleep(client, monkeypatch)
    found = client.get(SLEEP).json()
    night = found["night"]
    assert (night["minutes_asleep"], night["minutes_awake"]) == (440, 40)
    assert (night["minutes_deep"], night["minutes_rem"], night["minutes_light"]) == (80, 100, 260)
    assert found["week_average"] == 410
    assert max(at["level"] for at in found["energy"]["points"]) == found["energy"]["score"]

    # The same nights again: replaced, not doubled. A night Google removed goes away.
    fitbit[:] = [[point(asleep=440)]]
    client.post(f"{CALENDAR}/sync")
    assert client.get(SLEEP).json()["week_average"] == 440

    client.delete(f"{CALENDAR}/connection")
    gone = client.get(SLEEP).json()
    assert (gone["connected"], gone["night"], gone["week_average"], gone["energy"]) == (False, None, None, None)


def test_no_night_today_is_not_shown_as_no_sleep(client, fitbit, monkeypatch):  # noqa: F811
    waiting = point()
    del waiting["sleep"]["summary"]
    fitbit[0] = [waiting, point(1, asleep=400, stages=False)]
    connect_sleep(client, monkeypatch)
    found = client.get(SLEEP).json()
    assert (found["night"], found["energy"], found["week_average"]) == (None, None, 400)


@pytest.mark.parametrize("answer", [service.CalendarError("Turn it on"), [{"unknown": 1}]])
def test_a_sleep_problem_does_not_stop_the_calendar(client, fitbit, monkeypatch, answer):  # noqa: F811
    fitbit[0] = answer
    connect_sleep(client, monkeypatch)
    calendar = client.get(CALENDAR).json()
    assert (calendar["error"], bool(calendar["synced_at"])) == (None, True)
    assert client.get(SLEEP).json()["error"]


def test_problems_with_google_health_are_explained():
    assert "Google Health API" in service.explain(403, '"SERVICE_DISABLED" "service": "health.googleapis.com"')
    assert "Google Calendar API" in service.explain(403, '"SERVICE_DISABLED" "calendar-json.googleapis.com"')
    assert "Google Health app" in service.explain(400, '"reason": "ACCOUNT_NOT_LINKED"')


def night(woke="2027-01-05T07:00", hours=8.5, asleep=480):
    end = datetime.fromisoformat(woke)
    return energy.Night(end - timedelta(hours=hours), end, asleep)


def test_energy_score():
    assert energy.score([night()], 480) == 100
    short = night(hours=5.5, asleep=300)
    assert energy.score([night(), night(), short], 480) < energy.score([night()], 480)
    assert energy.score([night(asleep=420, hours=7.5)], 420) == 100 > energy.score([night(asleep=420, hours=7.5)], 480)
    # A bad week still counts after one good night, and a broken night is worse than an unbroken one.
    assert energy.score([short, short, night()], 480) < 100
    assert energy.score([night(hours=11)], 480) < 100
    assert energy.score([night(hours=3, asleep=60)], 480) == 0 + round(20 * energy.between(60 / 180, 0.7, 0.9))


def test_energy_is_low_after_waking_up_and_at_night():
    points = energy.day([night()], 480)
    at = {moment.strftime("%H:%M"): level for moment, level in points}
    assert at["07:00"] < 50 < at["09:00"] < at["12:00"]
    assert at["23:00"] < 70 < at["17:00"]
    # Someone who sleeps from 3 to 11 has the same day, four hours later.
    later = energy.day([night("2027-01-05T11:00")], 480)
    assert [level for _, level in later] == [level for _, level in points]
