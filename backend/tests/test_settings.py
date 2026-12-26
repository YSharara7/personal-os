import json
from datetime import datetime, timedelta

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.db import ROOT, make_engine, migrate
from app.main import create_app
from app.modules.reminders import service as reminders

SETTINGS = "/api/v1/settings"


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("PERSONALOS_DATA_DIR", str(tmp_path))
    return TestClient(create_app("secret"), headers={"Authorization": "Bearer secret"})


def test_only_the_given_settings_change(client):
    before = client.get(SETTINGS).json()
    assert (before["theme"], before["name"], before["remind_at"], before["sleep_goal_minutes"]) == ("system", "", "09:00:00", 480)
    assert before["windows_name"]
    client.patch(SETTINGS, json={"theme": "dark"})
    client.patch(SETTINGS, json={"name": "  Sam "})
    assert client.get(SETTINGS).json() == {**before, "theme": "dark", "name": "Sam"}


@pytest.mark.parametrize("change", [{"theme": "pink"}, {"theme": None}, {"sleep_goal_minutes": 60}, {"unknown": 1}])
def test_refuses_wrong_settings(client, change):
    assert client.patch(SETTINGS, json=change).status_code == 422


def test_reminders_follow_the_settings(client):
    now = datetime.now()
    day = now.date() + timedelta(days=5)
    course = client.post("/api/v1/projects", json={"name": "Circuits", "kind": "class"}).json()
    client.post("/api/v1/tasks", json={"title": "Lab", "due_on": str(day), "project_id": course["id"]})

    def times():
        with Session(client.app.state.engine) as db:
            return [at.strftime("%H:%M") for at, _, _ in reminders.wanted(db, now)]

    assert times() == ["09:00", "09:00"]
    client.app.state.calendar_changed.clear()
    client.patch(SETTINGS, json={"remind_at": "07:30"})
    assert times() == ["07:30", "07:30"]
    assert client.app.state.calendar_changed.is_set()  # Windows gets the new times now, not 15 minutes later
    client.patch(SETTINGS, json={"reminders_on": False})
    assert times() == []


def test_backups_became_settings_on_a_saved_home_page(tmp_path):
    engine = make_engine(tmp_path / "old.db")
    config = Config()
    config.set_main_option("script_location", str(ROOT / "migrations"))
    config.attributes["engine"] = engine
    command.upgrade(config, "0015")
    with engine.begin() as db:
        db.execute(text("""INSERT INTO home_layouts VALUES ('[["backups"], ["tasks"], []]', 'a', '2027-01-01', '2027-01-01')"""))
    migrate(engine)
    with engine.connect() as db:
        assert json.loads(db.scalar(text("SELECT columns FROM home_layouts"))) == [["settings"], ["tasks"], []]
