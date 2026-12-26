import pytest
from fastapi.testclient import TestClient

from app.main import create_app

LAYOUT = "/api/v1/home-layout"


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("PERSONALOS_DATA_DIR", str(tmp_path))
    return TestClient(create_app("secret"), headers={"Authorization": "Bearer secret"})


def test_the_layout_is_kept(client):
    assert client.get(LAYOUT).json() == {"columns": None}
    for columns in ([["tasks"], [], ["sleep", "habits"]], [["sleep"], ["tasks"], []]):
        assert client.put(LAYOUT, json={"columns": columns}).json() == {"columns": columns}
        assert client.get(LAYOUT).json() == {"columns": columns}


@pytest.mark.parametrize("columns", [[["tasks"], []], [["tasks"], ["tasks"], []], [["unknown"], [], []]])
def test_refuses_a_broken_layout(client, columns):
    assert client.put(LAYOUT, json={"columns": columns}).status_code == 422
