import uuid

import pytest
from fastapi.testclient import TestClient

from app.main import create_app

PROJECTS = "/api/v1/projects"
MILESTONES = "/api/v1/milestones"
TASKS = "/api/v1/tasks"


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("PERSONALOS_DATA_DIR", str(tmp_path))
    return TestClient(create_app("secret"), headers={"Authorization": "Bearer secret"})


def add(client, path, **body):
    response = client.post(path, json=body)
    assert response.status_code == 201, response.text
    return response.json()


def test_project_page_is_saved(client):
    project = add(client, PROJECTS, name=" Drone ", icon="🚁")
    assert (project["name"], project["status"], project["notes"]) == ("Drone", "planning", [])
    url = f"{PROJECTS}/{project['id']}"
    notes = [{"type": "paragraph", "content": [{"type": "text", "text": "Use a 6-axis IMU"}]}]
    client.patch(url, json={"notes": notes, "status": "active", "deadline": "2027-05-01", "summary": "Fly it by hand"})
    saved = client.patch(url, json={"name": "Hand drone"}).json()
    assert saved == client.get(url).json()
    assert (saved["name"], saved["notes"], saved["status"], saved["deadline"]) == (
        "Hand drone",
        notes,
        "active",
        "2027-05-01",
    )
    assert client.patch(url, json={"deadline": None, "name": None}).json()["deadline"] is None
    assert client.get(url).json()["name"] == "Hand drone"
    [listed] = client.get(PROJECTS).json()
    assert "notes" not in listed


@pytest.mark.parametrize("body", [{"name": " "}, {"status": "flying"}, {"icon": ""}, {"notes": "text"}, {"nope": 1}])
def test_bad_project_changes_are_rejected(client, body):
    url = f"{PROJECTS}/{add(client, PROJECTS, name='Drone')['id']}"
    assert client.patch(url, json=body).status_code == 422


def test_tasks_belong_to_projects_and_their_milestones(client):
    drone, boat = [add(client, PROJECTS, name=n) for n in ("Drone", "Boat")]
    hover = add(client, f"{PROJECTS}/{drone['id']}/milestones", title="First hover", due_on="2027-02-01")
    task = add(client, TASKS, title="Solder motors", project_id=drone["id"], milestone_id=hover["id"])
    add(client, TASKS, title="Buy milk")
    done = add(client, TASKS, title="Pick a frame", project_id=drone["id"])
    client.patch(f"{TASKS}/{done['id']}", json={"completed": True})
    # Subtasks don't count towards progress.
    add(client, f"{TASKS}/{task['id']}/subtasks", title="Heat the iron")

    listed = client.get(TASKS, params={"project_id": drone["id"]}).json()
    assert [t["title"] for t in listed] == ["Solder motors", "Pick a frame"]
    assert len(client.get(TASKS).json()) == 3
    detail = client.get(f"{PROJECTS}/{drone['id']}").json()
    assert (detail["open_tasks"], detail["done_tasks"]) == (1, 1)

    url = f"{TASKS}/{task['id']}"
    for wrong in ({"project_id": str(uuid.uuid4())}, {"project_id": boat["id"], "milestone_id": hover["id"]}):
        assert client.patch(url, json=wrong).status_code == 400
        assert client.post(TASKS, json={"title": "x", **wrong}).status_code == 400
    assert client.post(TASKS, json={"title": "x", "milestone_id": hover["id"]}).status_code == 400
    kept = client.patch(url, json={"title": "Solder all motors"}).json()
    assert (kept["project_id"], kept["milestone_id"]) == (drone["id"], hover["id"])
    moved = client.patch(url, json={"project_id": boat["id"]}).json()
    assert (moved["project_id"], moved["milestone_id"]) == (boat["id"], None)


def test_milestones_and_deleting_keep_the_tasks(client):
    project = add(client, PROJECTS, name="Drone")
    url = f"{PROJECTS}/{project['id']}"
    first, second = [add(client, f"{url}/milestones", title=t) for t in ("Frame", "Hover")]
    changed = client.patch(f"{MILESTONES}/{first['id']}", json={"completed": True, "title": "Build frame"}).json()
    assert changed["completed_at"] and changed["title"] == "Build frame"
    assert [m["title"] for m in client.get(url).json()["milestones"]] == ["Build frame", "Hover"]
    add(client, TASKS, title="Print arms", project_id=project["id"], milestone_id=first["id"])

    assert client.delete(f"{MILESTONES}/{first['id']}").status_code == 204
    [task] = client.get(TASKS).json()
    assert (task["project_id"], task["milestone_id"]) == (project["id"], None)
    client.patch(f"{TASKS}/{task['id']}", json={"milestone_id": second["id"]})
    assert client.delete(url).status_code == 204
    [task] = client.get(TASKS).json()
    assert (task["title"], task["project_id"], task["milestone_id"]) == ("Print arms", None, None)
    assert client.get(url).status_code == 404
    assert client.patch(f"{MILESTONES}/{second['id']}", json={"title": "x"}).status_code == 404
