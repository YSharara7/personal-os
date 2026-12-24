import uuid

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from fastapi.testclient import TestClient

from app.core.db import Base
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
            url = path.replace("{task_id}", str(uuid.uuid4()))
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


@pytest.mark.parametrize("body", [{}, {"title": "   "}, {"title": "x" * 501}, {"title": "a", "nope": 1}])
def test_bad_input_is_rejected(client, body):
    assert client.post(TASKS, json=body).status_code == 422
    assert client.get(TASKS).json() == []


def test_migrations_match_the_models(client):
    with client.app.state.engine.connect() as connection:
        assert compare_metadata(MigrationContext.configure(connection), Base.metadata) == []
