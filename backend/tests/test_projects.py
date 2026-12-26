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


def test_parts_list(client):
    project = add(client, PROJECTS, name="Drone")
    part = add(client, f"{PROJECTS}/{project['id']}/parts", name="Motor")
    assert (part["quantity"], part["unit_price_cents"], part["currency"], part["status"]) == (1, None, "USD", "needed")
    url = f"/api/v1/parts/{part['id']}"
    change = {"quantity": 4, "unit_price_cents": 1999, "link": "https://example.com/motor", "status": "ordered"}
    client.patch(url, json=change)
    [listed] = client.get(f"{PROJECTS}/{project['id']}").json()["parts"]
    assert listed == {**part, **change}
    assert client.patch(url, json={"unit_price_cents": None, "link": ""}).json()["unit_price_cents"] is None
    assert client.delete(url).status_code == 204
    assert client.get(f"{PROJECTS}/{project['id']}").json()["parts"] == []


@pytest.mark.parametrize(
    "body", [{"quantity": 0}, {"unit_price_cents": -1}, {"link": "javascript:alert(1)"}, {"status": "lost"}, {"name": ""}]
)
def test_bad_parts_are_rejected(client, body):
    project = add(client, PROJECTS, name="Drone")
    part = add(client, f"{PROJECTS}/{project['id']}/parts", name="Motor")
    assert client.patch(f"/api/v1/parts/{part['id']}", json=body).status_code == 422


def test_build_log_with_photos(client):
    project = add(client, PROJECTS, name="Drone")
    url = f"{PROJECTS}/{project['id']}"
    newer = add(client, f"{url}/log-entries", text="It hovers!\nFor 3 seconds.", happened_on="2027-02-02")
    older = add(client, f"{url}/log-entries", text="Frame done", happened_on="2027-01-01")
    assert [e["id"] for e in client.get(url).json()["log_entries"]] == [newer["id"], older["id"]]

    photos = f"/api/v1/log-entries/{newer['id']}/photos"
    jpeg = b"\xff\xd8\xff" + b"pixels" * 100
    as_jpeg = {"Content-Type": "image/jpeg"}
    first, second = [client.post(photos, content=jpeg, headers=as_jpeg).json()["photos"][-1] for _ in range(2)]
    image = client.get(f"/api/v1/photos/{first}")
    assert (image.content, image.headers["content-type"]) == (jpeg, "image/jpeg")
    assert client.post(photos, content=b"<svg onload=alert(1)>", headers=as_jpeg).status_code == 400
    assert client.post(photos, content=jpeg + bytes(5_000_000), headers=as_jpeg).status_code == 413
    assert client.delete(f"/api/v1/photos/{second}").status_code == 204
    assert client.get(url).json()["log_entries"][0]["photos"] == [first]

    entry_url = f"/api/v1/log-entries/{newer['id']}"
    assert client.patch(entry_url, json={"happened_on": "2026-12-31"}).json()["text"] == newer["text"]
    assert client.get(url).json()["log_entries"][0]["id"] == older["id"]
    assert client.delete(url).status_code == 204
    assert client.get(f"/api/v1/photos/{first}").status_code == 404
    assert client.patch(entry_url, json={"text": "x"}).status_code == 404


def test_next_milestone_is_the_open_one_due_first(client):
    url = f"/api/v1/projects/{client.post('/api/v1/projects', json={'name': 'Drone'}).json()['id']}"

    def following():
        [listed] = client.get("/api/v1/projects").json()
        assert listed["next_milestone"] == client.get(url).json()["next_milestone"]
        return listed["next_milestone"] and listed["next_milestone"]["title"]

    assert following() is None
    ids = {}
    for title, due_on in (("Someday", None), ("Later", "2027-02-01"), ("Sooner", "2027-01-01")):
        ids[title] = client.post(f"{url}/milestones", json={"title": title, "due_on": due_on}).json()["id"]
    assert following() == "Sooner"
    client.patch(f"/api/v1/milestones/{ids['Sooner']}", json={"completed": True})
    assert following() == "Later"
    client.patch(f"/api/v1/milestones/{ids['Later']}", json={"completed": True})
    assert following() == "Someday"


def test_classes_have_a_schedule(client):
    assert add(client, PROJECTS, name="Drone")["kind"] == "project"
    course = add(client, PROJECTS, name="Controls", kind="class")
    assert (course["kind"], course["status"], course["meeting_days"], course["location"]) == ("class", "active", [], "")
    url = f"{PROJECTS}/{course['id']}"
    schedule = {"meeting_days": [2, 0, 2], "starts_at": "10:00", "ends_at": "10:50", "location": " Room 101 "}
    assert client.patch(url, json=schedule).status_code == 200
    listed = client.get(PROJECTS).json()[0]
    assert (listed["meeting_days"], listed["starts_at"], listed["ends_at"], listed["location"]) == (
        [0, 2],
        "10:00:00",
        "10:50:00",
        "Room 101",
    )
    cleared = client.patch(url, json={"starts_at": None, "meeting_days": []}).json()
    assert (cleared["starts_at"], cleared["ends_at"], cleared["meeting_days"]) == (None, "10:50:00", [])
    for bad in ({"meeting_days": [7]}, {"starts_at": "25:00"}, {"kind": "class"}):
        assert client.patch(url, json=bad).status_code == 422


def test_deadlines_between_two_dates(client):
    course = add(client, PROJECTS, name="Controls", kind="class")
    project = add(client, PROJECTS, name="Drone")
    client.patch(f"{PROJECTS}/{project['id']}", json={"deadline": "2027-01-10"})
    for title, due_on in (("Final", "2027-01-31"), ("Midterm", "2027-01-10"), ("Quiz", "2027-01-01"), ("Someday", None)):
        add(client, f"{PROJECTS}/{course['id']}/milestones", title=title, due_on=due_on)

    def found():
        rows = client.get(f"{PROJECTS}/deadlines", params={"due_from": "2027-01-02", "due_to": "2027-01-31"}).json()
        return [(row["title"], row["project_name"], row["kind"], row["due_on"], row["completed"]) for row in rows]

    drone = ("Deadline", "Drone", "project", "2027-01-10", False)
    midterm = ("Midterm", "Controls", "class", "2027-01-10", False)
    assert found() == [drone, midterm, ("Final", "Controls", "class", "2027-01-31", False)]
    client.patch(f"{PROJECTS}/{course['id']}", json={"status": "done"})
    assert found() == [drone]
