from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.modules.tasks.repeat import next_date

TASKS = "/api/v1/tasks"


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("PERSONALOS_DATA_DIR", str(tmp_path))
    return TestClient(create_app("secret"), headers={"Authorization": "Bearer secret"})


@pytest.mark.parametrize(
    ("repeat", "anchor", "due_on", "today", "expected"),
    [
        ("daily", "2026-12-24", "2026-12-24", "2026-12-24", "2026-12-25"),
        # Late: the missed days are skipped, but today still counts.
        ("daily", "2026-12-01", "2026-12-01", "2026-12-24", "2026-12-24"),
        # Early: the next one still comes after the one that was done.
        ("weekly", "2026-12-28", "2026-12-28", "2026-12-24", "2027-01-04"),
        ("weekly", "2026-12-07", "2026-12-07", "2026-12-24", "2026-12-28"),
        ("weekdays", "2026-12-25", "2026-12-25", "2026-12-25", "2026-12-28"),
        ("monthly", "2026-01-31", "2026-01-31", "2026-01-31", "2026-02-28"),
        ("monthly", "2026-01-31", "2026-02-28", "2026-02-28", "2026-03-31"),
        ("monthly", "2026-12-15", "2026-12-15", "2026-12-15", "2027-01-15"),
        ("yearly", "2024-02-29", "2027-02-28", "2027-02-28", "2028-02-29"),
    ],
)
def test_next_date(repeat, anchor, due_on, today, expected):
    dates = [date.fromisoformat(d) for d in (anchor, due_on, today)]
    assert next_date(repeat, *dates) == date.fromisoformat(expected)


def add(client, **fields):
    response = client.post(TASKS, json={"title": "Trash", "due_on": str(date.today()), "repeat": "weekly", **fields})
    assert response.status_code == 201
    return response.json()


def open_tasks(client):
    return [t for t in client.get(TASKS).json() if t["completed_at"] is None]


def test_completing_adds_the_next_one(client):
    task = add(client, due_time="20:00", priority=2, tags=["home"])
    step = client.post(f"{TASKS}/{task['id']}/subtasks", json={"title": "Recycling"}).json()
    client.patch(f"{TASKS}/{step['id']}", json={"completed": True})
    url = f"{TASKS}/{task['id']}"
    done = client.patch(url, json={"completed": True, "title": "Trash out"}).json()
    client.patch(url, json={"completed": True})
    [following] = open_tasks(client)
    assert done["repeat"] is None
    assert following["due_on"] == str(date.today() + timedelta(days=7))
    assert [following[k] for k in ("title", "due_time", "priority", "tags", "repeat")] == [
        "Trash out",
        "20:00:00",
        2,
        ["home"],
        "weekly",
    ]
    assert [(s["title"], s["completed_at"]) for s in following["subtasks"]] == [("Recycling", None)]


def test_unticking_takes_the_next_one_back(client):
    url = f"{TASKS}/{add(client)['id']}"
    client.patch(url, json={"completed": True})
    client.patch(url, json={"completed": False})
    [task] = open_tasks(client)
    assert (task["repeat"], task["due_on"]) == ("weekly", str(date.today()))
    client.patch(url, json={"completed": True})
    assert open_tasks(client)[0]["due_on"] == str(date.today() + timedelta(days=7))


def test_unticking_keeps_a_next_one_that_was_changed(client, monkeypatch):
    url = f"{TASKS}/{add(client)['id']}"
    client.patch(url, json={"completed": True})
    monkeypatch.setattr("app.modules.tasks.routes.timedelta", lambda seconds: timedelta(0))
    client.patch(f"{TASKS}/{open_tasks(client)[0]['id']}", json={"title": "Changed"})
    client.patch(url, json={"completed": False})
    assert {t["title"] for t in open_tasks(client)} == {"Trash", "Changed"}


def test_repeating_needs_a_date(client):
    assert client.post(TASKS, json={"title": "a", "repeat": "daily"}).status_code == 400
    assert client.post(TASKS, json={"title": "a", "due_on": "2026-01-01", "repeat": "hourly"}).status_code == 422
    url = f"{TASKS}/{add(client)['id']}"
    assert client.patch(url, json={"due_on": None}).json()["repeat"] is None


def test_moving_the_date_moves_the_rhythm(client):
    url = f"{TASKS}/{add(client)['id']}"
    moved = date.today() + timedelta(days=2)
    client.patch(url, json={"due_on": str(moved)})
    client.patch(url, json={"completed": True})
    assert open_tasks(client)[0]["due_on"] == str(moved + timedelta(days=7))
