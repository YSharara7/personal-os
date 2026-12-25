import shutil
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from app.core.db import utcnow
from app.main import create_app
from app.modules.backups import service

BACKUPS = "/api/v1/backups"
TASKS = "/api/v1/tasks"
PASSWORD = "correct horse battery"


class FakeVault:
    """Stands in for Windows Credential Manager, which tests must not change."""

    def __init__(self):
        self.saved = {}

    def get_password(self, service_name, username):
        return self.saved.get((service_name, username))

    def set_password(self, service_name, username, password):
        self.saved[service_name, username] = password


def open_app() -> TestClient:
    return TestClient(create_app("secret"), headers={"Authorization": "Bearer secret"})


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("PERSONALOS_DATA_DIR", str(tmp_path / "laptop"))
    monkeypatch.setattr(service, "vault", FakeVault())
    return open_app()


def add_task(client, title):
    assert client.post(TASKS, json={"title": title}).status_code == 201


def titles(client):
    return {t["title"] for t in client.get(TASKS).json()}


def restore(client, name, password=PASSWORD):
    return client.post(f"{BACKUPS}/{name}/restore", json={"password": password})


def test_backup_is_encrypted_and_restores_on_a_new_laptop(client, tmp_path, monkeypatch):
    add_task(client, "Very private task")
    status = client.put(f"{BACKUPS}/password", json={"password": PASSWORD}).json()
    assert status["password_set"] and status["error"] is None
    [backup] = status["backups"]
    file = tmp_path / "laptop" / "backups" / backup["name"]
    assert b"private" not in file.read_bytes()
    assert b"SQLite" not in file.read_bytes()

    # A new laptop has the file and the password, but not the stored key.
    monkeypatch.setenv("PERSONALOS_DATA_DIR", str(tmp_path / "new"))
    monkeypatch.setattr(service, "vault", FakeVault())
    new = open_app()
    add_task(new, "Made before restoring")
    shutil.copytree(file.parent, tmp_path / "new" / "backups")
    assert restore(new, backup["name"], "wrong password").status_code == 400
    assert titles(new) == {"Made before restoring"}
    assert restore(new, backup["name"]).status_code == 204
    assert titles(new) == {"Very private task"}
    add_task(new, "Still writable")
    assert titles(open_app()) == {"Very private task", "Still writable"}
    # What was there before is kept.
    [kept] = (tmp_path / "new").glob("before-restore-*.db")
    assert b"Made before restoring" in kept.read_bytes()


def test_damaged_backup_leaves_the_data_alone(client):
    add_task(client, "Keep me")
    name = client.put(f"{BACKUPS}/password", json={"password": PASSWORD}).json()["backups"][0]["name"]
    file = service.backup_folder() / name
    blob = bytearray(file.read_bytes())
    blob[-1] ^= 1
    for bad in (bytes(blob), b"nonsense", b""):
        file.write_bytes(bad)
        assert restore(client, name).status_code == 400
    assert titles(client) == {"Keep me"}
    assert restore(client, "personalos-20200101T000000Z.backup").status_code == 400


def test_automatic_backup_runs_once_a_day_after_setup(client, monkeypatch):
    service.back_up_if_due(client.app)
    assert service.list_backups() == []
    service.set_password(PASSWORD)
    service.back_up_if_due(client.app)
    service.back_up_if_due(client.app)
    [(_, first)] = service.list_backups()
    yesterday = utcnow() - timedelta(days=1)
    first.rename(first.with_name(f"personalos-{yesterday.strftime(service.STAMP)}.backup"))
    service.back_up_if_due(client.app)
    assert len(service.list_backups()) == 2


def test_failed_backup_is_reported_then_clears(client):
    service.set_password(PASSWORD)
    folder = service.backup_folder()
    folder.write_text("a file where the folder should be")
    service.back_up_if_due(client.app)
    assert client.get(BACKUPS).json()["error"] == "Could not write to the backup folder"
    folder.unlink()
    assert client.post(BACKUPS).json()["error"] is None


def test_old_backups_are_pruned_and_other_files_kept(client):
    folder = service.backup_folder()
    folder.mkdir()
    for days in range(1, 41):
        stamp = (utcnow() - timedelta(days=days)).strftime(service.STAMP)
        (folder / f"personalos-{stamp}.backup").write_bytes(b"old")
    (folder / "personalos-notes.backup").write_text("mine")
    service.set_password(PASSWORD)
    service.create_backup(client.app.state.engine)
    assert len(service.list_backups()) == service.KEEP_DAYS
    assert (folder / "personalos-notes.backup").exists()


def test_password_rules(client):
    assert client.post(BACKUPS).status_code == 400
    assert client.put(f"{BACKUPS}/password", json={"password": "short"}).status_code == 422
    assert client.get(BACKUPS).json()["password_set"] is False


def test_the_app_backs_up_when_it_starts(client):
    service.set_password(PASSWORD)
    with open_app():
        pass
    assert len(service.list_backups()) == 1
