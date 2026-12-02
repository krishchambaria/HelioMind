"""ThingSpeak ingestion into public.sensor_readings.

Channel mapping (exact):
  field1 = solar voltage  (V)   -> voltage     (V)   x1
  field2 = current        (mA)  -> current     (A)   /1000
  field3 = power          (mW)  -> power       (W)   /1000
  field4 = energy         (Wh)  -> energy_kwh  (kWh) /1000
  field5, field6 unused.

Stored rows are already in the units the API/frontend expect (V, A, W, kWh). Missing, non-numeric,
non-finite or negative values are stored as null (reported as a sensor error); feeds with no usable value
are skipped. recorded_at is ThingSpeak's created_at, so staleness is judged on the device's last update.

Sync is pull-on-request (there is no background task): an authenticated /monitoring/* call from the account in
THINGSPEAK_OWNER_USER_ID triggers at most one ThingSpeak request per thingspeak_min_sync_seconds.

Logging (logger "heliomind", see app.core.log_config): every skip, request, response and failure is logged so that
Render shows why nothing is displayed. The read key is never logged: URLs are logged without their query string and
httpx exception text (which embeds the URL) is never used in messages.
"""
import logging
import math
import threading
import time
import uuid
from datetime import datetime, timezone

import httpx

from app.config import get_settings
from app.database.supabase_client import get_supabase

logger = logging.getLogger("heliomind")

DEFAULT_BASE_URL = "https://api.thingspeak.com"

# api field -> (thingspeak field, multiplier to canonical unit)
FIELD_MAP = {
    "voltage": ("field1", 1.0),
    "current": ("field2", 1e-3),
    "power": ("field3", 1e-3),
    "energy_kwh": ("field4", 1e-3),
}
MAX_RESULTS = 8000
INSERT_CHUNK = 500
LOG_REPEAT_SECONDS = 300.0  # how often an identical warning may repeat while the page keeps polling

_lock = threading.Lock()
_last_attempt = 0.0
_last_error: str | None = None
_warned: dict[str, float] = {}
_labels_logged: str | None = None


class ThingSpeakError(Exception):
    pass


# --- configuration --------------------------------------------------------------------------------------------------
def _clean(value) -> str:
    """Values pasted into a hosting dashboard often carry whitespace/newlines or wrapping quotes; neither is part of
    the value, and either one makes the owner-id comparison fail silently."""
    text = str(value or "").strip()
    if len(text) >= 2 and text[0] == text[-1] and text[0] in "\"'":
        text = text[1:-1].strip()
    return text


def channel_id() -> str:
    return _clean(get_settings().thingspeak_channel_id)


def read_key() -> str:
    return _clean(get_settings().thingspeak_read_key)


def owner_user_id() -> str:
    return _clean(get_settings().thingspeak_owner_user_id).lower()


def base_url() -> str:
    return _clean(get_settings().thingspeak_base_url).rstrip("/") or DEFAULT_BASE_URL


def is_owner(user_id: str) -> bool:
    owner = owner_user_id()
    return bool(owner) and str(user_id or "").strip().lower() == owner


def is_configured() -> bool:
    return bool(channel_id() and owner_user_id())


def missing_config() -> list[str]:
    """Required variables that are empty. Only reported when some THINGSPEAK_* value is set, i.e. when the
    operator clearly intends to use ThingSpeak; a deployment that does not use it stays quiet."""
    if not (channel_id() or owner_user_id() or read_key()):
        return []
    return [name for name, value in (("THINGSPEAK_CHANNEL_ID", channel_id()), ("THINGSPEAK_OWNER_USER_ID", owner_user_id())) if not value]


def config_warnings() -> list[str]:
    """Values that are set but cannot work."""
    out = []
    owner, channel, url = owner_user_id(), channel_id(), base_url()
    if owner:
        try:
            uuid.UUID(owner)
        except ValueError:
            out.append("THINGSPEAK_OWNER_USER_ID is not a UUID; use the 'User UID' of the account that owns the "
                       "hardware (Supabase > Authentication > Users). No account can ever match it.")
    if channel and not channel.isdigit():
        out.append("THINGSPEAK_CHANNEL_ID should be the numeric channel id (e.g. 3595319).")
    if not url.lower().startswith(("http://", "https://")) or "/channels" in url.lower() or "feeds" in url.lower():
        out.append("THINGSPEAK_BASE_URL should be the host only, e.g. https://api.thingspeak.com (no /channels/... path).")
    return out


def last_error() -> str | None:
    return _last_error


# --- logging helpers ------------------------------------------------------------------------------------------------
def _short(value: str) -> str:
    value = str(value or "")
    return f"{value[:8]}..." if len(value) > 8 else value


def _log_throttled(key: str, level: int, message: str, *args, every: float = LOG_REPEAT_SECONDS) -> None:
    """Log at most once per `every` seconds per key; the frontend polls several endpoints every few seconds."""
    now = time.monotonic()
    previous = _warned.get(key)
    if previous is not None and now - previous < every:
        return
    _warned[key] = now
    logger.log(level, message, *args)


def warn_misconfigured(missing: list[str]) -> None:
    _log_throttled(
        "misconfigured", logging.ERROR,
        "ThingSpeak is only partly configured, so NO readings are being pulled. Missing: %s. "
        "Set it in the backend environment (Render) and redeploy.", ", ".join(missing),
    )


def log_startup_status() -> None:
    """One line at boot saying whether ThingSpeak is active, without any secret."""
    missing = missing_config()
    if missing:
        logger.error("ThingSpeak integration DISABLED: missing %s. Set it in the backend environment (Render) "
                     "and redeploy.", ", ".join(missing))
    elif is_configured():
        s = get_settings()
        logger.info("ThingSpeak integration enabled: base_url=%s channel_id=%s read_key=%s owner_user_id=%s "
                    "min_sync=%ss timeout=%ss", base_url(), channel_id(),
                    "set" if read_key() else "not set (public channel)", _short(owner_user_id()),
                    s.thingspeak_min_sync_seconds, s.thingspeak_timeout_seconds)
    else:
        logger.info("ThingSpeak integration not configured (no THINGSPEAK_* variables); Live Monitoring serves "
                    "only rows already present in sensor_readings.")
        return
    for problem in config_warnings():
        logger.warning("ThingSpeak configuration problem: %s", problem)


# --- parsing --------------------------------------------------------------------------------------------------------
def _number(value, multiplier: float) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(number) or number < 0:
        return None
    return round(number * multiplier, 6)


def _timestamp(value) -> datetime | None:
    try:
        ts = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except (TypeError, ValueError):
        return None
    return ts if ts.tzinfo else ts.replace(tzinfo=timezone.utc)


def parse_feed(feed: dict) -> dict | None:
    """Convert one ThingSpeak feed to a sensor_readings row (without user_id); None if unusable."""
    if not isinstance(feed, dict):
        return None
    recorded_at = _timestamp(feed.get("created_at"))
    if recorded_at is None:
        return None
    data = {name: _number(feed.get(field), mult) for name, (field, mult) in FIELD_MAP.items()}
    if all(v is None for v in data.values()):
        return None
    if feed.get("entry_id") is not None:
        data["thingspeak_entry_id"] = feed["entry_id"]
    return {"recorded_at": recorded_at.astimezone(timezone.utc).isoformat(), "data": data}


def _fields_with_values(feed) -> list[str]:
    if not isinstance(feed, dict):
        return []
    return sorted(k for k, v in feed.items() if k.startswith("field") and v not in (None, ""))


# --- ThingSpeak HTTP ------------------------------------------------------------------------------------------------
def _status_hint(status: int) -> str:
    if status in (400, 401, 403):
        return "usually a private channel with a missing or wrong THINGSPEAK_READ_KEY"
    if status == 404:
        return "channel not found: check THINGSPEAK_CHANNEL_ID and THINGSPEAK_BASE_URL"
    if status == 429:
        return "rate limited by ThingSpeak"
    if status >= 500:
        return "ThingSpeak server error"
    return "unexpected status"


def _log_channel_labels(channel) -> None:
    """Log the channel's field names once (and on change) so the field1-field4 mapping can be checked against it."""
    global _labels_logged
    if not isinstance(channel, dict):
        return
    labels = ", ".join(f"{k}={channel[k]}" for k in sorted(channel) if k.startswith("field") and channel[k])
    if labels and labels != _labels_logged:
        _labels_logged = labels
        logger.info("ThingSpeak channel %s field labels: %s | expected mapping: %s", channel.get("id", "?"), labels,
                    ", ".join(f"{field}->{name}" for name, (field, _) in FIELD_MAP.items()))


def fetch_feeds(results: int, start: datetime | None = None) -> list[dict]:
    s = get_settings()
    channel, key = channel_id(), read_key()
    if not channel:
        logger.error("ThingSpeak request not sent: THINGSPEAK_CHANNEL_ID is not set")
        raise ThingSpeakError("ThingSpeak channel is not configured")
    params: dict = {"results": max(1, min(results, MAX_RESULTS))}
    if key:
        params["api_key"] = key
    if start is not None:
        params["start"] = start.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    url = f"{base_url()}/channels/{channel}/feeds.json"

    logger.info("ThingSpeak request started: GET %s results=%s start=%s auth=%s", url, params["results"],
                params.get("start", "-"), "read_key" if key else "none (public channel)")
    began = time.monotonic()

    def elapsed_ms() -> float:
        return (time.monotonic() - began) * 1000

    try:
        response = httpx.get(url, params=params, timeout=s.thingspeak_timeout_seconds)
        response.raise_for_status()
    except httpx.HTTPStatusError as exc:  # never include the URL: it carries the read key
        status = exc.response.status_code
        raw = (getattr(exc.response, "text", "") or "").strip()
        body = raw.replace(key, "***") if key else raw
        logger.warning("ThingSpeak request failed: HTTP %s after %.0f ms (%s) body=%r", status, elapsed_ms(),
                       _status_hint(status), body[:160])
        raise ThingSpeakError(f"ThingSpeak returned HTTP {status}") from None
    except httpx.TimeoutException:
        logger.warning("ThingSpeak request failed: no answer within %ss", s.thingspeak_timeout_seconds)
        raise ThingSpeakError("ThingSpeak request timed out") from None
    except httpx.HTTPError as exc:
        logger.warning("ThingSpeak request failed: %s (network error or invalid THINGSPEAK_BASE_URL)", type(exc).__name__)
        raise ThingSpeakError(f"ThingSpeak request failed ({type(exc).__name__})") from None
    try:
        payload = response.json()
    except ValueError:
        logger.warning("ThingSpeak response was HTTP %s but not valid JSON", response.status_code)
        raise ThingSpeakError("ThingSpeak returned an invalid response") from None

    feeds = payload.get("feeds") if isinstance(payload, dict) else None
    if not isinstance(feeds, list):
        keys = sorted(payload) if isinstance(payload, dict) else type(payload).__name__
        logger.warning("ThingSpeak response was HTTP %s but has no 'feeds' list (got: %s)", response.status_code, keys)
        raise ThingSpeakError("ThingSpeak returned an unexpected response")
    _log_channel_labels(payload.get("channel"))
    logger.info("ThingSpeak response OK: HTTP %s in %.0f ms, %d feed(s) received", response.status_code, elapsed_ms(), len(feeds))
    return feeds


def _latest_stored(user_id: str) -> datetime | None:
    res = (
        get_supabase().table("sensor_readings").select("recorded_at")
        .eq("user_id", user_id).order("recorded_at", desc=True).limit(1).execute()
    )
    return _timestamp(res.data[0]["recorded_at"]) if res.data else None


def sync(user_id: str) -> None:
    """Pull new ThingSpeak entries into sensor_readings for the channel owner.

    Throttled to one upstream call per thingspeak_min_sync_seconds. Failures are recorded (see last_error)
    and never raised, so the API keeps serving the readings already stored.
    """
    global _last_attempt, _last_error
    s = get_settings()
    if not is_configured():
        missing = missing_config()
        if missing:
            warn_misconfigured(missing)
        return
    if not is_owner(user_id):
        _log_throttled(
            f"not-owner:{user_id}", logging.INFO,
            "ThingSpeak sync skipped: signed-in user %s is not THINGSPEAK_OWNER_USER_ID (%s). Only that account "
            "receives the channel's readings.", _short(user_id), _short(owner_user_id()),
        )
        return
    with _lock:
        now = time.monotonic()
        if _last_attempt and now - _last_attempt < s.thingspeak_min_sync_seconds:
            return
        _last_attempt = now
        try:
            last = _latest_stored(user_id)
            if last is None:
                feeds = fetch_feeds(s.thingspeak_backfill_results)
            else:
                feeds = fetch_feeds(MAX_RESULTS, start=last)
            rows, unusable, already_stored = [], 0, 0
            for feed in feeds:
                row = parse_feed(feed)
                if row is None:
                    unusable += 1
                elif last is not None and _timestamp(row["recorded_at"]) <= last:
                    already_stored += 1
                else:
                    rows.append({"user_id": user_id, **row})
            rows.sort(key=lambda r: r["recorded_at"])
            for i in range(0, len(rows), INSERT_CHUNK):
                get_supabase().table("sensor_readings").insert(rows[i : i + INSERT_CHUNK]).execute()
            _last_error = None
            _report_sync(feeds, rows, unusable, already_stored, last)
        except ThingSpeakError as exc:  # already logged with status/reason where it was raised
            _last_error = str(exc)
        except Exception as exc:  # Supabase unavailable or not configured
            _last_error = "Readings could not be stored"
            logger.exception("ThingSpeak readings could not be stored in sensor_readings", exc_info=exc)


def _report_sync(feeds: list, rows: list, unusable: int, already_stored: int, last: datetime | None) -> None:
    # INFO only when something was stored; an idle poll would otherwise add a line every few seconds.
    level = logging.INFO if rows else logging.DEBUG
    logger.log(level, "ThingSpeak sync: %d feed(s) received, %d new reading(s) stored, %d already stored, %d unusable",
               len(feeds), len(rows), already_stored, unusable)

    if feeds and unusable == len(feeds):
        logger.warning(
            "ThingSpeak sync: all %d feed(s) were unusable. None had a numeric value in field1-field4 (newest entry "
            "has values in: %s). Check the ESP's field numbers against FIELD_MAP in services/thingspeak.py.",
            len(feeds), ", ".join(_fields_with_values(feeds[-1])) or "no fields",
        )
    elif not feeds and last is None:
        _log_throttled(
            "empty-channel", logging.WARNING,
            "ThingSpeak channel %s returned no entries at all: the ESP is not delivering data to this channel, or "
            "THINGSPEAK_CHANNEL_ID / THINGSPEAK_READ_KEY point at the wrong channel.", channel_id(),
        )
    elif not rows and last is not None:
        age = (datetime.now(timezone.utc) - last).total_seconds()
        stale_after = get_settings().monitoring_stale_seconds
        if age > stale_after:
            _log_throttled(
                "no-new-entries", logging.WARNING,
                "ThingSpeak has no new entries: newest stored reading is %.0f s old (limit %s s). The ESP has "
                "probably stopped posting to ThingSpeak.", age, stale_after,
            )
