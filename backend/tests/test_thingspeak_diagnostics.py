"""ThingSpeak integration: configuration handling, request format and diagnostics.

Regression tests for "Live Monitoring shows nothing and Render logs show nothing": every skip / request / response /
failure path must now leave a log line, the read key must never appear in logs, and incomplete configuration must be
visible instead of silently disabling the integration. No network or database is used.
"""
import logging
from datetime import datetime, timedelta, timezone

import httpx
import pytest

from app.config import Settings
from app.core import log_config
from app.services import monitoring_sources, thingspeak

OWNER = "11111111-aaaa-bbbb-cccc-222222222222"
KEY = "SECRETKEY123"
REQ = httpx.Request("GET", "https://api.thingspeak.com/channels/3595319/feeds.json")
CHANNEL = {"id": 3595319, "name": "HelioMind", "field1": "Voltage", "field2": "Current", "field3": "Power", "field4": "Energy"}


def iso(dt):
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def feed(entry, dt, f1="12.5", f2="250", f3="3125", f4="1500", **extra):
    return {"entry_id": entry, "created_at": iso(dt), "field1": f1, "field2": f2, "field3": f3, "field4": f4, **extra}


def body(feeds):
    return {"channel": CHANNEL, "feeds": feeds}


class FakeTable:
    def __init__(self, store):
        self.store = store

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


class Env:
    """Configurable Settings, fake Supabase table and fake ThingSpeak network for one test."""

    def __init__(self, monkeypatch):
        self.mp = monkeypatch
        self.store, self.calls = [], []
        self.configure()
        monkeypatch.setattr(thingspeak, "get_supabase", lambda: type("C", (), {"table": lambda _s, _n: FakeTable(self.store)})())
        monkeypatch.setattr(thingspeak, "_last_attempt", 0.0)
        monkeypatch.setattr(thingspeak, "_last_error", None)
        monkeypatch.setattr(thingspeak, "_warned", {})
        monkeypatch.setattr(thingspeak, "_labels_logged", None)
        self.respond(payload=body([]))

    def configure(self, **overrides):
        values = {"thingspeak_channel_id": "3595319", "thingspeak_owner_user_id": OWNER, "thingspeak_read_key": KEY, **overrides}
        settings = Settings(**values)
        self.mp.setattr(thingspeak, "get_settings", lambda: settings)
        self.mp.setattr(monitoring_sources, "get_settings", lambda: settings)

    def respond(self, status=200, payload=None, text=None, exc=None):
        def fake_get(url, params=None, timeout=None, **_k):
            self.calls.append({"url": url, "params": dict(params or {})})
            if exc is not None:
                raise exc
            if text is not None:
                return httpx.Response(status, text=text, request=REQ)
            return httpx.Response(status, json=payload, request=REQ)

        self.mp.setattr(thingspeak.httpx, "get", fake_get)

    def sync_again(self, user=OWNER):
        self.mp.setattr(thingspeak, "_last_attempt", 0.0)  # bypass the 15 s throttle
        thingspeak.sync(user)


@pytest.fixture
def env(monkeypatch, caplog):
    caplog.set_level(logging.DEBUG, logger="heliomind")
    return Env(monkeypatch)


def messages(caplog, level=None):
    return [r.getMessage() for r in caplog.records if level is None or r.levelno == level]


# --- configuration ----------------------------------------------------------------------------------------------------
def test_values_pasted_with_whitespace_or_quotes_still_match(env):
    env.configure(thingspeak_owner_user_id=f'  "{OWNER.upper()}"\n', thingspeak_channel_id=" 3595319 ", thingspeak_read_key=f" {KEY}\n")
    assert thingspeak.owner_user_id() == OWNER
    assert thingspeak.channel_id() == "3595319"
    assert thingspeak.read_key() == KEY
    assert thingspeak.is_configured()
    assert thingspeak.is_owner(OWNER) and thingspeak.is_owner(OWNER.upper())
    assert not thingspeak.is_owner("someone-else") and not thingspeak.is_owner("")


@pytest.mark.parametrize(
    "overrides, expected",
    [
        ({}, []),
        ({"thingspeak_owner_user_id": ""}, ["THINGSPEAK_OWNER_USER_ID"]),
        ({"thingspeak_channel_id": ""}, ["THINGSPEAK_CHANNEL_ID"]),
        ({"thingspeak_channel_id": "", "thingspeak_owner_user_id": "", "thingspeak_read_key": ""}, []),  # not using ThingSpeak
    ],
)
def test_missing_config_is_only_reported_when_thingspeak_is_intended(env, overrides, expected):
    env.configure(**overrides)
    assert thingspeak.missing_config() == expected


def test_partial_configuration_is_not_silent(env, caplog, monkeypatch):
    env.configure(thingspeak_owner_user_id="")  # the Render variable that was never set
    monkeypatch.setattr(monitoring_sources.SupabaseReadingSource, "latest", lambda self, uid, count=2: [])
    source = monitoring_sources.get_reading_source()
    assert isinstance(source, monitoring_sources.IncompleteThingSpeakSource)
    status = source.status(OWNER)
    assert status.connection == "no_data" and status.monitoring_active is False
    assert any("not fully configured" in m for m in status.messages)
    errors = messages(caplog, logging.ERROR)
    assert len(errors) == 1 and "THINGSPEAK_OWNER_USER_ID" in errors[0]
    monitoring_sources.get_reading_source()  # polled again: must not repeat the error line
    assert len(messages(caplog, logging.ERROR)) == 1
    assert env.calls == []


def test_deployment_without_thingspeak_stays_quiet(env, caplog):
    env.configure(thingspeak_channel_id="", thingspeak_owner_user_id="", thingspeak_read_key="")
    assert type(monitoring_sources.get_reading_source()) is monitoring_sources.SupabaseReadingSource
    assert messages(caplog, logging.ERROR) == [] and messages(caplog, logging.WARNING) == []


def test_complete_configuration_uses_thingspeak_source(env):
    assert isinstance(monitoring_sources.get_reading_source(), monitoring_sources.ThingSpeakReadingSource)


# --- startup status ---------------------------------------------------------------------------------------------------
def test_startup_log_when_enabled_shows_state_without_secrets(env, caplog):
    thingspeak.log_startup_status()
    text = " ".join(messages(caplog))
    assert "integration enabled" in text and "3595319" in text and "read_key=set" in text
    assert KEY not in text and OWNER not in text  # owner id is shortened


def test_startup_log_when_required_variable_missing_is_an_error(env, caplog):
    env.configure(thingspeak_owner_user_id="")
    thingspeak.log_startup_status()
    errors = messages(caplog, logging.ERROR)
    assert errors and "DISABLED" in errors[0] and "THINGSPEAK_OWNER_USER_ID" in errors[0]


def test_startup_log_flags_values_that_can_never_work(env, caplog):
    env.configure(thingspeak_owner_user_id="not-a-uuid", thingspeak_base_url="https://api.thingspeak.com/channels/3595319/feeds.json")
    thingspeak.log_startup_status()
    text = " ".join(messages(caplog, logging.WARNING))
    assert "not a UUID" in text and "host only" in text


def test_startup_log_when_thingspeak_unused(env, caplog):
    env.configure(thingspeak_channel_id="", thingspeak_owner_user_id="", thingspeak_read_key="")
    thingspeak.log_startup_status()
    assert any("not configured" in m for m in messages(caplog, logging.INFO))
    assert messages(caplog, logging.ERROR) == []


# --- request format ---------------------------------------------------------------------------------------------------
def test_backfill_then_incremental_requests(env):
    env.respond(payload=body([feed(1, datetime.now(timezone.utc) - timedelta(seconds=30))]))
    thingspeak.sync(OWNER)
    first = env.calls[0]
    assert first["url"] == "https://api.thingspeak.com/channels/3595319/feeds.json"
    assert first["params"] == {"results": 500, "api_key": KEY}

    env.sync_again()
    second = env.calls[1]
    assert second["params"]["results"] == 8000 and second["params"]["api_key"] == KEY
    assert len(second["params"]["start"]) == len("2026-11-24 10:00:00")  # UTC "YYYY-MM-DD HH:MM:SS"
    assert len(env.store) == 1  # same entry returned again is not duplicated


def test_public_channel_sends_no_api_key_and_base_url_is_configurable(env):
    env.configure(thingspeak_read_key="", thingspeak_base_url="https://ts.example/")
    thingspeak.sync(OWNER)
    assert env.calls[0]["url"] == "https://ts.example/channels/3595319/feeds.json"
    assert "api_key" not in env.calls[0]["params"]


def test_field_mapping_and_units_end_to_end(env):
    env.respond(payload=body([feed(9, datetime.now(timezone.utc), "18.2", "412", "7498", "2750")]))
    thingspeak.sync(OWNER)
    assert env.store[0]["user_id"] == OWNER
    assert env.store[0]["data"] == {"voltage": 18.2, "current": 0.412, "power": 7.498, "energy_kwh": 2.75, "thingspeak_entry_id": 9}


# --- logging of every outcome -----------------------------------------------------------------------------------------
def test_request_and_response_are_logged_and_the_key_never_is(env, caplog):
    now = datetime.now(timezone.utc)
    env.respond(payload=body([feed(1, now - timedelta(seconds=20)), feed(2, now)]))
    thingspeak.sync(OWNER)
    text = "\n".join(messages(caplog))
    assert "request started" in text
    assert "response OK" in text and "2 feed(s) received" in text
    assert "2 new reading(s) stored" in text
    assert KEY not in text and "api_key" not in text and "?" not in text.split("request started")[1].split("\n")[0]
    assert env.calls[0]["params"]["api_key"] == KEY  # it was sent, just never logged


def test_channel_field_labels_are_logged_once(env, caplog):
    env.respond(payload=body([feed(1, datetime.now(timezone.utc))]))
    thingspeak.sync(OWNER)
    env.sync_again()
    labelled = [m for m in messages(caplog) if "field labels" in m]
    assert len(labelled) == 1 and "field1=Voltage" in labelled[0] and "field4->energy_kwh" in labelled[0]


def test_http_error_logs_status_and_hint_without_the_key(env, caplog):
    env.respond(status=400, text="-1")
    thingspeak.sync(OWNER)
    warnings = messages(caplog, logging.WARNING)
    assert len(warnings) == 1 and "HTTP 400" in warnings[0] and "THINGSPEAK_READ_KEY" in warnings[0]
    assert KEY not in caplog.text and "api_key" not in caplog.text
    assert thingspeak.last_error() == "ThingSpeak returned HTTP 400"
    assert env.store == []


def test_timeout_and_network_errors_are_logged(env, caplog):
    env.respond(exc=httpx.TimeoutException("slow"))
    thingspeak.sync(OWNER)
    assert thingspeak.last_error() == "ThingSpeak request timed out"
    assert any("no answer within" in m for m in messages(caplog, logging.WARNING))
    env.respond(exc=httpx.ConnectError("dns"))
    env.sync_again()
    assert thingspeak.last_error() == "ThingSpeak request failed (ConnectError)"
    assert KEY not in caplog.text


@pytest.mark.parametrize(
    "kwargs, expected",
    [
        ({"text": "<html>maintenance</html>"}, "ThingSpeak returned an invalid response"),
        ({"payload": {"status": "nope"}}, "ThingSpeak returned an unexpected response"),
    ],
)
def test_malformed_responses_are_errors_not_empty_success(env, caplog, kwargs, expected):
    env.respond(**kwargs)
    thingspeak.sync(OWNER)
    assert thingspeak.last_error() == expected
    assert messages(caplog, logging.WARNING)
    assert env.store == []


def test_unusable_feeds_warn_with_the_fields_that_were_present(env, caplog):
    env.respond(payload=body([feed(1, datetime.now(timezone.utc), None, None, None, None, field5="12.5")]))
    thingspeak.sync(OWNER)
    text = " ".join(messages(caplog, logging.WARNING))
    assert "unusable" in text and "field5" in text
    assert env.store == []


def test_empty_channel_on_first_sync_warns(env, caplog):
    env.respond(payload=body([]))
    thingspeak.sync(OWNER)
    assert any("returned no entries" in m for m in messages(caplog, logging.WARNING))


def test_stale_channel_warns_once(env, caplog):
    old = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
    env.store.append({"user_id": OWNER, "recorded_at": old, "data": {"voltage": 12.0}})
    env.respond(payload=body([]))
    thingspeak.sync(OWNER)
    env.sync_again()
    assert len([m for m in messages(caplog, logging.WARNING) if "no new entries" in m]) == 1


def test_non_owner_is_skipped_without_a_request_and_logged_once(env, caplog):
    thingspeak.sync("someone-else")
    env.sync_again("someone-else")
    assert env.calls == []
    skipped = [m for m in messages(caplog) if "not THINGSPEAK_OWNER_USER_ID" in m]
    assert len(skipped) == 1 and "someone-" in skipped[0]


def test_store_failure_is_logged_and_recorded(env, caplog, monkeypatch):
    env.respond(payload=body([feed(1, datetime.now(timezone.utc))]))

    def broken():
        raise RuntimeError("Supabase credentials are not configured")

    monkeypatch.setattr(thingspeak, "get_supabase", broken)
    thingspeak.sync(OWNER)
    assert thingspeak.last_error() == "Readings could not be stored"
    assert messages(caplog, logging.ERROR)


# --- logging setup ----------------------------------------------------------------------------------------------------
def test_configure_logging_scopes_level_and_keeps_httpx_quiet():
    names = ("heliomind", "httpx", "httpcore")
    saved = {n: logging.getLogger(n).level for n in names}
    try:
        log_config.configure_logging("debug")
        log_config.configure_logging("debug")  # idempotent
        assert logging.getLogger("heliomind").level == logging.DEBUG
        assert sum(getattr(h, "_heliomind_handler", False) for h in logging.getLogger("heliomind").handlers) <= 1
        assert logging.getLogger("httpx").level == logging.WARNING  # httpx logs URLs, which contain the read key
        assert logging.getLogger("httpcore").level == logging.WARNING
        log_config.configure_logging("not-a-level")
        assert logging.getLogger("heliomind").level == logging.INFO
    finally:
        for n, level in saved.items():
            logging.getLogger(n).setLevel(level)
