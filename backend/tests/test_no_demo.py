import pytest
from fastapi.testclient import TestClient

from app.auth.dependencies import AuthUser, get_current_user
from app.config import Settings
from app.main import app
from app.services import monitoring_sources, tracker_control, tracker_sources


@pytest.fixture
def client():
    app.dependency_overrides[get_current_user] = lambda: AuthUser(id="u1", email="a@b.c")
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_no_demo_settings_or_sources():
    assert not any("demo" in f for f in Settings.model_fields)
    for mod in (monitoring_sources, tracker_sources, tracker_control):
        assert not any("demo" in n.lower() for n in dir(mod))


def test_monitoring_without_hardware_reports_no_data(client, monkeypatch):
    monkeypatch.setattr(monitoring_sources.SupabaseReadingSource, "latest", lambda self, uid, count=2: [])
    body = client.get("/api/v1/monitoring/status").json()
    assert body["connection"] == "no_data" and body["monitoring_active"] is False
    assert "simulated" not in body
    cur = client.get("/api/v1/monitoring/current").json()
    assert cur["source"] == "none" and cur["reading"] is None


def test_tracker_without_hardware_reports_no_data(client, monkeypatch):
    monkeypatch.setattr(tracker_sources.SupabaseTrackerSource, "_latest_row", lambda self, uid: None)
    status = client.get("/api/v1/tracker/status").json()
    assert status["connection"] == "no_data" and status["control_available"] is False
    pos = client.get("/api/v1/tracker/position").json()
    assert pos["source"] == "none" and pos["actual"] is None


def test_tracker_commands_never_simulated(client):
    r = client.post("/api/v1/tracker/mode", json={"mode": "manual"})
    assert r.status_code == 503
