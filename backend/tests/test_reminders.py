import subprocess
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.main import create_app
from app.modules.reminders import service

NOW = datetime(2027, 1, 5, 12)


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("PERSONALOS_DATA_DIR", str(tmp_path))
    return TestClient(create_app("secret"), headers={"Authorization": "Bearer secret"})


def add(client, path, **fields):
    response = client.post(f"/api/v1{path}", json=fields)
    assert response.status_code == 201
    return response.json()


def found(client):
    with Session(client.app.state.engine) as db:
        return [(f"{at:%m-%d %H:%M}", title, text) for at, title, text in service.wanted(db, NOW)]


def test_tasks_with_a_time(client):
    add(client, "/tasks", title="Gym", due_on="2027-01-05", due_time="18:00")
    add(client, "/tasks", title="Earlier", due_on="2027-01-05", due_time="11:00")
    add(client, "/tasks", title="Any time", due_on="2027-01-06")
    done = add(client, "/tasks", title="Done", due_on="2027-01-06", due_time="10:00")
    client.patch(f"/api/v1/tasks/{done['id']}", json={"completed": True})
    assert found(client) == [("01-05 18:00", "Gym", "Due now")]


def test_exams_and_assignments_of_classes(client):
    course = add(client, "/projects", name="Circuits", kind="class")
    client.patch(f"/api/v1/projects/{course['id']}", json={"deadline": "2027-01-20"})
    add(client, f"/projects/{course['id']}/milestones", title="Midterm", due_on="2027-01-15")
    add(client, "/tasks", title="Lab", due_on="2027-01-06", project_id=course["id"])
    robot = add(client, "/projects", name="Robot", kind="project")
    add(client, f"/projects/{robot['id']}/milestones", title="Drives", due_on="2027-01-15")
    assert found(client) == [
        ("01-06 09:00", "Lab", "Circuits, due today"),
        ("01-08 09:00", "Midterm", "Circuits, in 7 days"),
        ("01-14 09:00", "Midterm", "Circuits, tomorrow"),
        ("01-15 09:00", "Midterm", "Circuits, today"),
    ]
    client.patch(f"/api/v1/projects/{course['id']}", json={"status": "done"})
    assert found(client) == []


def test_any_title_is_valid_xml():
    assert "<text>A &lt;b&gt; &amp; c</text>" in service.toast_xml("A <b> &\x00 c", "x")


def test_only_the_installed_app_reminds(client, monkeypatch):
    monkeypatch.setattr(service.sys, "frozen", True, raising=False)
    assert service.app_id() is None  # another data folder is a trial
    monkeypatch.delenv("PERSONALOS_DATA_DIR")
    assert service.app_id() == service.sys.executable


def test_windows_is_only_told_about_changes_and_again_after_a_failure(client, monkeypatch):
    calls = []

    def schedule(app_id, reminders, now):
        calls.append(len(reminders))
        if len(calls) == 1:
            raise subprocess.TimeoutExpired("powershell", 60)

    monkeypatch.setattr(service, "app_id", lambda: "trial")
    monkeypatch.setattr(service, "schedule", schedule)
    for _ in range(3):
        service.update(client.app)
    assert calls == [0, 0]
    add(client, "/tasks", title="Gym", due_on=str(datetime.now().date() + timedelta(days=2)), due_time="18:00")
    service.update(client.app)
    assert calls == [0, 0, 1]
