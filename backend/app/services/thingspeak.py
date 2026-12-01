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
"""
import logging
import math
import threading
import time
from datetime import datetime, timezone

import httpx

from app.config import get_settings
from app.database.supabase_client import get_supabase

logger = logging.getLogger("heliomind")

# api field -> (thingspeak field, multiplier to canonical unit)
FIELD_MAP = {
    "voltage": ("field1", 1.0),
    "current": ("field2", 1e-3),
    "power": ("field3", 1e-3),
    "energy_kwh": ("field4", 1e-3),
}
MAX_RESULTS = 8000
INSERT_CHUNK = 500

_lock = threading.Lock()
_last_attempt = 0.0
_last_error: str | None = None


class ThingSpeakError(Exception):
    pass


def is_configured() -> bool:
    s = get_settings()
    return bool(s.thingspeak_channel_id and s.thingspeak_owner_user_id)


def last_error() -> str | None:
    return _last_error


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


def fetch_feeds(results: int, start: datetime | None = None) -> list[dict]:
    s = get_settings()
    params: dict = {"results": max(1, min(results, MAX_RESULTS))}
    if s.thingspeak_read_key:
        params["api_key"] = s.thingspeak_read_key
    if start is not None:
        params["start"] = start.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    url = f"{s.thingspeak_base_url.rstrip('/')}/channels/{s.thingspeak_channel_id}/feeds.json"
    try:
        response = httpx.get(url, params=params, timeout=s.thingspeak_timeout_seconds)
        response.raise_for_status()
        payload = response.json()
    except httpx.HTTPStatusError as exc:  # never include the URL: it carries the read key
        raise ThingSpeakError(f"ThingSpeak returned HTTP {exc.response.status_code}") from None
    except (httpx.HTTPError, ValueError) as exc:
        raise ThingSpeakError(f"ThingSpeak request failed ({type(exc).__name__})") from None
    feeds = payload.get("feeds") if isinstance(payload, dict) else None
    return feeds if isinstance(feeds, list) else []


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
    if not is_configured() or user_id != s.thingspeak_owner_user_id:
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
            rows = []
            for feed in feeds:
                row = parse_feed(feed)
                if row and (last is None or _timestamp(row["recorded_at"]) > last):
                    rows.append({"user_id": user_id, **row})
            rows.sort(key=lambda r: r["recorded_at"])
            for i in range(0, len(rows), INSERT_CHUNK):
                get_supabase().table("sensor_readings").insert(rows[i : i + INSERT_CHUNK]).execute()
            _last_error = None
        except ThingSpeakError as exc:
            _last_error = str(exc)
            logger.warning("ThingSpeak sync failed: %s", exc)
        except Exception as exc:  # Supabase unavailable or not configured
            _last_error = "Readings could not be stored"
            logger.exception("ThingSpeak store error", exc_info=exc)
