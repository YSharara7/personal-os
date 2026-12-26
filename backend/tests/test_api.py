import re
import uuid
from datetime import date, timedelta

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from fastapi.testclient import TestClient

from app.core.db import ROOT, Base, make_engine
from app.main import create_app

TASKS = "/api/v1/tasks"


def open_app() -> TestClient:
    """Each call is a fresh launch against the same data folder."""
    return TestClient(create_app("secret"), headers={"Authorization": "Bearer secret"})


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("PERSONALOS_DATA_DIR", str(tmp_path))
    return open_app()


@pytest.mark.parametrize("header", ["", "Bearer wrong", "Bearer é".encode(), "Basic secret"])
def test_requests_without_the_right_token_are_rejected(client, header):
    assert client.get(TASKS, headers={"Authorization": header}).status_code == 401


def test_every_api_route_needs_the_token(client):
    paths = client.app.openapi()["paths"]
    assert paths
    for path, methods in paths.items():
        for method in methods:
            url = re.sub(r"{\w+_id}", str(uuid.uuid4()), path).replace("{done_on}", "2026-01-01")
            response = client.request(method, url, headers={"Authorization": ""})
            assert response.status_code == 401, (method, path)


def test_task_survives_a_restart(client):
    created = client.post(TASKS, json={"title": "  Buy milk  "}).json()
    assert created["title"] == "Buy milk"
    assert created["created_at"].endswith("Z")
    assert open_app().get(TASKS).json() == [created]


def test_complete_reopen_rename_delete(client):
    url = f"{TASKS}/{client.post(TASKS, json={'title': 'A'}).json()['id']}"
    done = client.patch(url, json={"completed": True}).json()["completed_at"]
    assert done
    # Completing twice keeps the original time.
    assert client.patch(url, json={"completed": True}).json()["completed_at"] == done
    renamed = client.patch(url, json={"title": "B"}).json()
    assert (renamed["title"], renamed["completed_at"]) == ("B", done)
    assert client.patch(url, json={"completed": False}).json()["completed_at"] is None
    assert client.delete(url).status_code == 204
    assert client.patch(url, json={"title": "C"}).status_code == 404


def test_open_tasks_come_first_and_lists_are_paged(client):
    ids = [client.post(TASKS, json={"title": t}).json()["id"] for t in "abc"]
    client.patch(f"{TASKS}/{ids[2]}", json={"completed": True})
    assert [t["title"] for t in client.get(TASKS).json()] == ["b", "a", "c"]
    assert [t["title"] for t in client.get(TASKS, params={"limit": 1, "offset": 1}).json()] == ["a"]
    assert client.get(TASKS, params={"limit": 501}).status_code == 422


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"title": "   "},
        {"title": "x" * 501},
        {"title": "a", "nope": 1},
        {"title": "a", "due_on": "tomorrow"},
        {"title": "a", "priority": 0},
        {"title": "a", "priority": 4},
    ],
)
def test_bad_input_is_rejected(client, body):
    assert client.post(TASKS, json=body).status_code == 422
    assert client.get(TASKS).json() == []


def test_views_split_tasks_by_due_date(client):
    today = date.today()
    for title, days in [("late", -1), ("now", 0), ("soon", 1), ("done late", -1), ("someday", None)]:
        due = None if days is None else str(today + timedelta(days=days))
        task = client.post(TASKS, json={"title": title, "due_on": due}).json()
        if title == "done late":
            client.patch(f"{TASKS}/{task['id']}", json={"completed": True})

    def titles(**params):
        return [t["title"] for t in client.get(TASKS, params=params).json()]

    assert titles(view="overdue") == ["late"]
    assert titles(view="today") == ["now"]
    assert titles(view="upcoming") == ["soon"]
    assert titles(view="completed") == ["done late"]
    assert titles() == ["late", "now", "soon", "someday", "done late"]
    assert client.get(f"{TASKS}/counts").json() == {"all": 4, "today": 1, "upcoming": 1, "overdue": 1}
    assert client.get(TASKS, params={"view": "nope"}).status_code == 422


def test_higher_priority_comes_first_on_the_same_day(client):
    for title, priority in [("high", 3), ("low", 1), ("none", None), ("medium", 2)]:
        client.post(TASKS, json={"title": title, "due_on": "2026-01-01", "priority": priority})
    assert [t["title"] for t in client.get(TASKS).json()] == ["high", "medium", "low", "none"]


def test_due_date_and_priority_change_only_when_sent(client):
    body = {"title": "A", "due_on": "2026-01-01", "priority": 2}
    url = f"{TASKS}/{client.post(TASKS, json=body).json()['id']}"
    kept = client.patch(url, json={"title": "B"}).json()
    assert (kept["due_on"], kept["priority"]) == ("2026-01-01", 2)
    cleared = client.patch(url, json={"due_on": None, "priority": None}).json()
    assert (cleared["title"], cleared["due_on"], cleared["priority"]) == ("B", None, None)


def test_due_time_needs_a_date_and_orders_the_day(client):
    for title, due_time in [("any time", None), ("evening", "18:00"), ("morning", "09:00")]:
        client.post(TASKS, json={"title": title, "due_on": "2026-01-01", "due_time": due_time})
    tasks = client.get(TASKS).json()
    assert [(t["title"], t["due_time"]) for t in tasks] == [
        ("morning", "09:00:00"),
        ("evening", "18:00:00"),
        ("any time", None),
    ]
    url = f"{TASKS}/{tasks[0]['id']}"
    assert client.patch(url, json={"due_on": None, "due_time": "10:00"}).status_code == 400
    assert client.get(TASKS).json()[0]["due_time"] == "09:00:00"
    assert client.patch(url, json={"due_on": None}).json()["due_time"] is None
    assert client.post(TASKS, json={"title": "a", "due_time": "09:00"}).status_code == 400
    assert client.post(TASKS, json={"title": "a", "due_on": "2026-01-01", "due_time": "09:00Z"}).status_code == 422


def test_upgrading_keeps_existing_tasks(tmp_path, monkeypatch):
    monkeypatch.setenv("PERSONALOS_DATA_DIR", str(tmp_path))
    engine = make_engine()
    config = Config()
    config.set_main_option("script_location", str(ROOT / "migrations"))
    config.attributes["engine"] = engine
    command.upgrade(config, "0001")
    with engine.begin() as connection:
        connection.exec_driver_sql(
            "INSERT INTO tasks (id, title, created_at, updated_at) VALUES (?, 'Old', ?, ?)",
            (uuid.uuid4().hex, "2026-01-01 00:00:00.000000", "2026-01-01 00:00:00.000000"),
        )
    [task] = open_app().get(TASKS).json()
    assert (task["title"], task["due_on"], task["priority"]) == ("Old", None, None)


def test_migrations_match_the_models(client):
    with client.app.state.engine.connect() as connection:
        differences = compare_metadata(MigrationContext.configure(connection), Base.metadata)
        # SQLAlchemy can't read the ON DELETE of a key added with ALTER TABLE, so check those by hand.
        assert [d for d in differences if "fk" not in d[0] or d[1].table.name != "tasks"] == []
        keys = connection.exec_driver_sql("PRAGMA foreign_key_list(tasks)").mappings()
        assert {(key["from"], key["table"], key["to"], key["on_delete"]) for key in keys} == {
            ("parent_id", "tasks", "id", "CASCADE"),
            ("repeated_from_id", "tasks", "id", "SET NULL"),
            ("project_id", "projects", "id", "SET NULL"),
            ("milestone_id", "milestones", "id", "SET NULL"),
        }


def test_tasks_due_between_two_dates(client):
    for day in ("2027-01-01", "2027-01-02", "2027-01-04", "2027-01-05", None):
        client.post(TASKS, json={"title": str(day), "due_on": day})
    found = client.get(TASKS, params={"due_from": "2027-01-02", "due_to": "2027-01-04"}).json()
    assert [task["title"] for task in found] == ["2027-01-02", "2027-01-04"]


def test_greeting_uses_the_windows_account(client, monkeypatch):
    monkeypatch.setattr("getpass.getuser", lambda: "Ada")
    assert client.get("/api/v1/settings").json()["windows_name"] == "Ada"
