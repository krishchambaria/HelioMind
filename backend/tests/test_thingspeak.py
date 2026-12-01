from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.auth.dependencies import AuthUser, get_current_user
from app.config import Settings
from app.main import app
from app.services import monitoring_sources, thingspeak

OWNER = "owner-1"


def feed(entry, ts, f1="12.5", f2="250", f3="3125", f4="1500"):
    return {"entry_id": entry, "created_at": ts, "field1": f1, "field2": f2, "field3": f3, "field4": f4}


def test_unit_conversion_and_mapping():
    row = thingspeak.parse_feed(feed(7, "2026-11-24T10:00:00Z"))
    assert row["data"] == {"voltage": 12.5, "current": 0.25, "power": 3.125, "energy_kwh": 1.5, "thingspeak_entry_id": 7}
    assert row["recorded_at"].startswith("2026-11-24T10:00:00")


@pytest.mark.parametrize("bad", [None, "", "nan", "inf", "abc", "-3"])
def test_missing_or_invalid_values_become_null(bad):
    row = thingspeak.parse_feed(feed(1, "2026-11-24T10:00:00Z", f2=bad))
    assert row["data"]["current"] is None and row["data"]["voltage"] == 12.5


def test_unusable_feeds_are_skipped():
    assert thingspeak.parse_feed(feed(1, "2026-11-24T10:00:00Z", None, None, None, None)) is None
    assert thingspeak.parse_feed(feed(1, "not-a-date")) is None
    assert thingspeak.parse_feed(None) is None


class FakeTable:
    def __init__(self, store):
        self.store, self._latest = store, False

    def select(self, *_a, **_k):
        return self

    def eq(self, *_a):
        return self

    def order(self, *_a, **_k):
        return self

    def limit(self, *_a):
        return self

    def insert(self, rows):
        self.store.extend(rows)
        return self

    def execute(self):
        rows = sorted(self.store, key=lambda r: r["recorded_at"], reverse=True)
        return type("R", (), {"data": [{"recorded_at": rows[0]["recorded_at"]}] if rows else []})()


@pytest.fixture
def env(monkeypatch):
    store, calls = [], []
    settings = Settings(thingspeak_channel_id="123", thingspeak_owner_user_id=OWNER, thingspeak_read_key="SECRET")
    monkeypatch.setattr(thingspeak, "get_settings", lambda: settings)
    monkeypatch.setattr(monitoring_sources, "get_settings", lambda: settings)
    monkeypatch.setattr(thingspeak, "get_supabase", lambda: type("C", (), {"table": lambda self, n: FakeTable(store)})())
    monkeypatch.setattr(thingspeak, "_last_attempt", 0.0)
    monkeypatch.setattr(thingspeak, "_last_error", None)
    return store, calls, monkeypatch


def test_sync_stores_new_entries_once(env):
    store, _, mp = env
    feeds = [feed(1, "2026-11-24T10:00:00Z"), feed(2, "2026-11-24T10:00:20Z", f4=None)]
    mp.setattr(thingspeak, "fetch_feeds", lambda results, start=None: feeds)
    thingspeak.sync(OWNER)
    assert len(store) == 2 and store[1]["data"]["energy_kwh"] is None
    mp.setattr(thingspeak, "_last_attempt", 0.0)  # bypass throttle: same feeds again must not duplicate
    thingspeak.sync(OWNER)
    assert len(store) == 2


def test_sync_is_throttled_and_owner_only(env):
    store, _, mp = env
    n = []
    mp.setattr(thingspeak, "fetch_feeds", lambda results, start=None: n.append(1) or [])
    thingspeak.sync("someone-else")
    assert not n
    thingspeak.sync(OWNER)
    thingspeak.sync(OWNER)
    assert len(n) == 1


def test_upstream_failure_is_recorded_without_leaking_key(env):
    _, _, mp = env

    def boom(results, start=None):
        raise thingspeak.ThingSpeakError("ThingSpeak returned HTTP 503")

    mp.setattr(thingspeak, "fetch_feeds", boom)
    thingspeak.sync(OWNER)
    assert thingspeak.last_error() == "ThingSpeak returned HTTP 503"
    assert "SECRET" not in thingspeak.last_error()


def test_api_serves_stored_readings_and_flags_stale(env):
    store, _, mp = env
    old = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    mp.setattr(thingspeak, "fetch_feeds", lambda results, start=None: [feed(1, old.replace("+00:00", "Z"))])
    mp.setattr(monitoring_sources.SupabaseReadingSource, "latest",
               lambda self, uid, count=2: [monitoring_sources.Reading(timestamp=old, voltage=12.5, current=0.25, power=3.1, energy_kwh=1.5)])
    app.dependency_overrides[get_current_user] = lambda: AuthUser(id=OWNER, email="a@b.c")
    try:
        body = TestClient(app).get("/api/v1/monitoring/status").json()
    finally:
        app.dependency_overrides.clear()
    assert body["connection"] == "disconnected" and body["monitoring_active"] is False
    assert len(store) == 1
