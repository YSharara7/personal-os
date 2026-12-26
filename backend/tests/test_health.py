from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from app.main import create_app

API = "/api/v1"
TODAY = date.today()


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("PERSONALOS_DATA_DIR", str(tmp_path))
    return TestClient(create_app("secret"), headers={"Authorization": "Bearer secret"})


def day(ago):
    return str(TODAY - timedelta(days=ago))


def weigh(client, ago, pounds):
    return client.put(f"{API}/weights/{day(ago)}", json={"pounds": pounds})


def test_one_weight_a_day_oldest_first(client):
    weigh(client, 0, 150)
    weigh(client, 7, 153.24)
    weigh(client, 0, 151.5)  # corrects the first one
    assert client.get(f"{API}/weights").json() == [
        {"measured_on": day(7), "pounds": 153.2},
        {"measured_on": day(0), "pounds": 151.5},
    ]
    assert client.delete(f"{API}/weights/{day(7)}").status_code == 204
    assert [weight["pounds"] for weight in client.get(f"{API}/weights").json()] == [151.5]


def test_refuses_impossible_weights_and_days_to_come(client):
    assert weigh(client, 0, 0).status_code == 422
    assert weigh(client, -1, 150).status_code == 422
    assert client.get(f"{API}/weights").json() == []


def test_there_is_one_weight_goal(client):
    url = f"{API}/weight-goal"
    assert client.get(url).json() is None
    client.put(url, json={"pounds": 140})
    client.put(url, json={"pounds": 145, "reach_by": "2027-05-31"})
    assert client.get(url).json() == {"pounds": 145, "reach_by": "2027-05-31"}
    assert client.delete(url).status_code == 204
    assert client.get(url).json() is None


def test_workouts_keep_their_exercises_in_order(client):
    squats = {"name": "Squats", "sets": 3, "reps": 10, "pounds": 135}
    push_ups = {"name": "Push-ups", "sets": 3, "reps": 15, "pounds": None}
    older = client.post(f"{API}/workouts", json={"name": "Run", "done_on": day(2), "minutes": 30})
    assert older.status_code == 201
    added = client.post(f"{API}/workouts", json={"name": "Legs", "done_on": day(0), "exercises": [squats, push_ups]})
    url = f"{API}/workouts/{added.json()['id']}"
    listed = client.get(f"{API}/workouts").json()
    assert [workout["name"] for workout in listed] == ["Legs", "Run"]
    assert listed[0]["exercises"] == [squats, push_ups]

    changed = {"name": "Full body", "done_on": day(1), "minutes": 45, "exercises": [push_ups, squats]}
    assert client.put(url, json=changed).json() == {"id": added.json()["id"], **changed}
    assert client.get(f"{API}/workouts?limit=1").json()[0]["exercises"] == [push_ups, squats]
    assert client.delete(url).status_code == 204
    assert client.put(url, json=changed).status_code == 404
    assert [workout["name"] for workout in client.get(f"{API}/workouts").json()] == ["Run"]


def test_refuses_a_workout_to_come(client):
    assert client.post(f"{API}/workouts", json={"name": "Run", "done_on": day(-1)}).status_code == 422
