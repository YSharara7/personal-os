from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.main import create_app
from app.modules.habits.models import streaks

HABITS = "/api/v1/habits"
EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]
THURSDAY = date(2026, 12, 24)


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("PERSONALOS_DATA_DIR", str(tmp_path))
    return TestClient(create_app("secret"), headers={"Authorization": "Bearer secret"})


@pytest.mark.parametrize(
    ("days_ago", "planned", "expected"),
    [
        ([], EVERY_DAY, 0),
        ([0], EVERY_DAY, 1),
        ([1, 2], EVERY_DAY, 2),  # today is not over yet
        ([0, 1, 3], EVERY_DAY, 2),
        ([2, 3], EVERY_DAY, 0),
        ([1, 3, 6], [0, 2, 4], 3),  # Wednesday, Monday and Friday: the days between are not planned
        ([1, 6], [0, 2, 4], 1),  # Monday was missed
        ([0, 1], [0, 2, 4], 2),  # an extra day counts
    ],
)
def test_streak(days_ago, planned, expected):
    done = {THURSDAY - timedelta(days=n) for n in days_ago}
    assert streaks(done, planned, THURSDAY)[0] == expected


def test_longest_streak():
    done = {THURSDAY - timedelta(days=n) for n in (0, 1, 10, 11, 12, 13)}
    assert streaks(done, EVERY_DAY, THURSDAY) == (2, 4)


def test_habits_are_ticked_and_unticked(client):
    habit = client.post(HABITS, json={"name": " Read "}).json()
    assert (habit["name"], habit["days"], habit["streak"], habit["done_on"]) == ("Read", EVERY_DAY, 0, [])
    today = date.today()
    logs = f"{HABITS}/{habit['id']}/logs"
    for day in (today, today, today - timedelta(days=1), today - timedelta(days=200)):
        assert client.put(f"{logs}/{day}").status_code == 200
    [listed] = client.get(HABITS).json()
    assert (listed["streak"], listed["done_on"]) == (2, [str(today - timedelta(days=1)), str(today)])
    assert client.delete(f"{logs}/{today}").json()["streak"] == 1
    assert client.delete(f"{logs}/{today}").status_code == 200
    assert client.put(f"{logs}/{today + timedelta(days=1)}").status_code == 400


def test_change_and_delete(client):
    url = f"{HABITS}/{client.post(HABITS, json={'name': 'Gym'}).json()['id']}"
    changed = client.patch(url, json={"days": [4, 0, 2, 0], "color": "teal"}).json()
    assert (changed["name"], changed["days"], changed["color"]) == ("Gym", [0, 2, 4], "teal")
    assert client.post(HABITS, json={"name": "Other"}).json()["color"] == "green"
    client.delete(f"{HABITS}/{client.get(HABITS).json()[1]['id']}")
    for bad in ({"color": "#fff"}, {"days": []}, {"days": [7]}, {"name": " "}):
        assert client.patch(url, json=bad).status_code == 422
    client.put(f"{url}/logs/{date.today()}")
    assert client.delete(url).status_code == 204
    assert client.get(HABITS).json() == []
    with client.app.state.engine.connect() as connection:
        assert connection.scalar(text("SELECT count(*) FROM habit_logs")) == 0


def test_the_home_page_shows_six_habits_at_most(client):
    habits = [client.post(HABITS, json={"name": str(n)}).json() for n in range(7)]
    assert [habit["on_home"] for habit in habits] == [True] * 6 + [False]
    first, last = (f"{HABITS}/{habit['id']}" for habit in (habits[0], habits[6]))
    assert client.patch(last, json={"on_home": True}).status_code == 400
    assert client.patch(first, json={"on_home": True}).status_code == 200
    assert client.patch(first, json={"on_home": False}).json()["on_home"] is False
    assert client.patch(last, json={"on_home": True}).json()["on_home"] is True
