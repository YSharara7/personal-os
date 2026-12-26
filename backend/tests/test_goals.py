import pytest
from fastapi.testclient import TestClient

from app.main import create_app

GOALS = "/api/v1/goals"


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("PERSONALOS_DATA_DIR", str(tmp_path))
    return TestClient(create_app("secret"), headers={"Authorization": "Bearer secret"})


def add(client, **fields):
    response = client.post(GOALS, json=fields)
    assert response.status_code == 201
    return response.json()


def test_open_goals_come_first_then_the_nearest_date(client):
    add(client, title="Someday")
    add(client, title="May", due_on="2027-05-31")
    add(client, title="February", due_on="2027-02-28")
    done = add(client, title="Done", due_on="2027-01-01")
    assert client.patch(f"{GOALS}/{done['id']}", json={"completed": True}).json()["completed_at"]
    assert [goal["title"] for goal in client.get(GOALS).json()] == ["February", "May", "Someday", "Done"]


def test_change_and_delete(client):
    goal = add(client, title="  Learn piano ", due_on="2027-05-31")
    assert goal["title"] == "Learn piano"
    url = f"{GOALS}/{goal['id']}"
    client.patch(url, json={"completed": True})
    renamed = client.patch(url, json={"title": "Learn guitar"}).json()
    assert (renamed["title"], renamed["due_on"], bool(renamed["completed_at"])) == ("Learn guitar", "2027-05-31", True)
    changed = client.patch(url, json={"due_on": None, "completed": False}).json()
    assert (changed["due_on"], changed["completed_at"]) == (None, None)
    assert client.delete(url).status_code == 204
    assert client.get(GOALS).json() == []
    assert client.patch(url, json={"title": "Gone"}).status_code == 404


def test_refuses_a_goal_without_a_title(client):
    assert client.post(GOALS, json={"title": "  "}).status_code == 422
