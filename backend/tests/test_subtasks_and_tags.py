import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.main import create_app

TASKS = "/api/v1/tasks"
TAGS = "/api/v1/tags"


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("PERSONALOS_DATA_DIR", str(tmp_path))
    return TestClient(create_app("secret"), headers={"Authorization": "Bearer secret"})


def add(client, title, **fields):
    response = client.post(TASKS, json={"title": title, **fields})
    assert response.status_code == 201
    return response.json()


def test_subtasks_live_inside_their_task(client):
    task = add(client, "Move house")
    url = f"{TASKS}/{task['id']}"
    first, second = [client.post(f"{url}/subtasks", json={"title": t}).json() for t in ("Pack", "Clean")]
    client.patch(f"{TASKS}/{first['id']}", json={"completed": True, "title": "Pack boxes"})
    [listed] = client.get(TASKS).json()
    assert [(s["title"], s["completed_at"] is not None) for s in listed["subtasks"]] == [
        ("Pack boxes", True),
        ("Clean", False),
    ]
    # Subtasks are not tasks of their own in any view or count.
    assert client.get(TASKS, params={"view": "completed"}).json() == []
    assert client.get(f"{TASKS}/counts").json()["all"] == 1
    assert client.delete(f"{TASKS}/{second['id']}").status_code == 204
    assert len(client.get(TASKS).json()[0]["subtasks"]) == 1
    assert client.delete(url).status_code == 204
    with client.app.state.engine.connect() as connection:
        assert connection.scalar(text("SELECT count(*) FROM tasks")) == 0


def test_subtask_limits(client):
    task = add(client, "A")
    subtask = client.post(f"{TASKS}/{task['id']}/subtasks", json={"title": "B"}).json()
    url = f"{TASKS}/{subtask['id']}"
    assert client.post(f"{url}/subtasks", json={"title": "C"}).status_code == 400
    assert client.patch(url, json={"due_on": "2026-01-01"}).status_code == 400
    assert client.patch(url, json={"tags": ["x"]}).status_code == 400
    assert client.post(f"{TASKS}/{task['id']}/subtasks", json={"title": " "}).status_code == 422
    assert client.post(f"{TASKS}/{uuid.uuid4()}/subtasks", json={"title": "C"}).status_code == 404


def test_tags_ignore_case_filter_tasks_and_vanish_when_unused(client):
    essay = add(client, "Essay", tags=[" School ", "urgent", "SCHOOL"])
    assert essay["tags"] == ["School", "urgent"]
    maths = add(client, "Maths", tags=["school"])
    assert maths["tags"] == ["School"]
    add(client, "No tags")
    client.patch(f"{TASKS}/{maths['id']}", json={"completed": True})
    assert client.get(TAGS).json() == [{"name": "School", "open_tasks": 1}, {"name": "urgent", "open_tasks": 1}]
    assert [t["title"] for t in client.get(TASKS, params={"tag": "school"}).json()] == ["Essay", "Maths"]

    url = f"{TASKS}/{essay['id']}"
    assert client.patch(url, json={"title": "Long essay"}).json()["tags"] == ["School", "urgent"]
    assert client.patch(url, json={"tags": []}).json()["tags"] == []
    assert [t["name"] for t in client.get(TAGS).json()] == ["School"]
    client.delete(f"{TASKS}/{maths['id']}")
    assert client.get(TAGS).json() == []


@pytest.mark.parametrize("tags", [[""], ["a,b"], ["x" * 51], ["t"] * 21, "school"])
def test_bad_tags_are_rejected(client, tags):
    assert client.post(TASKS, json={"title": "A", "tags": tags}).status_code == 422
