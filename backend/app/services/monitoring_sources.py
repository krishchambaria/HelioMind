"""Reading sources for monitoring.

A ReadingSource is the single seam between the API and wherever readings come from.
ThingSpeakReadingSource (used when THINGSPEAK_* is configured) mirrors the channel into `sensor_readings`;
another device / gateway can still write that table directly. Routes and the frontend do not change.
"""
from datetime import datetime, timezone
from typing import Protocol

from app.config import get_settings
from app.services import thingspeak
from app.database.supabase_client import get_supabase
from app.schemas.monitoring import Reading, SensorStatus, StatusResponse

FIELDS = ("voltage", "current", "power", "energy_kwh")


class ReadingSource(Protocol):
    name: str  # "hardware"

    def latest(self, user_id: str, count: int = 2) -> list[Reading]: ...

    def history(
        self, user_id: str, start: datetime | None, end: datetime | None, limit: int, offset: int
    ) -> tuple[list[Reading], int]: ...

    def status(self, user_id: str) -> StatusResponse: ...


def _num(value) -> float | None:
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _aware(ts: datetime) -> datetime:
    return ts if ts.tzinfo else ts.replace(tzinfo=timezone.utc)


class SupabaseReadingSource:
    """Real sensor records from public.sensor_readings, always filtered by user_id."""

    name = "hardware"

    @staticmethod
    def _to_reading(row: dict) -> Reading:
        data = row.get("data") or {}
        return Reading(timestamp=row["recorded_at"], **{k: _num(data.get(k)) for k in FIELDS})

    def _query(self, user_id: str, count: str | None = None):
        table = get_supabase().table("sensor_readings")
        query = table.select("recorded_at,data", count=count) if count else table.select("recorded_at,data")
        return query.eq("user_id", user_id)

    def latest(self, user_id: str, count: int = 2) -> list[Reading]:
        res = self._query(user_id).order("recorded_at", desc=True).limit(count).execute()
        return [self._to_reading(r) for r in res.data or []]

    def history(self, user_id, start, end, limit, offset):
        query = self._query(user_id, count="exact")
        if start:
            query = query.gte("recorded_at", start.isoformat())
        if end:
            query = query.lte("recorded_at", end.isoformat())
        res = query.order("recorded_at", desc=True).range(offset, offset + limit - 1).execute()
        return [self._to_reading(r) for r in res.data or []], res.count or 0

    def status(self, user_id: str) -> StatusResponse:
        rows = self.latest(user_id, 1)
        if not rows:
            return StatusResponse(
                connection="no_data", source="hardware", monitoring_active=False,
                sensors=[SensorStatus(name=f, available=None) for f in FIELDS],
                messages=["No sensor readings have been received yet."],
            )
        latest = rows[0]
        stale_after = get_settings().monitoring_stale_seconds
        age = (datetime.now(timezone.utc) - _aware(latest.timestamp)).total_seconds()
        sensors = [SensorStatus(name=f, available=getattr(latest, f) is not None) for f in FIELDS]
        missing = [s.name for s in sensors if not s.available]

        if age > stale_after:
            connection, active = "disconnected", False
            messages = [f"No reading received in the last {stale_after} seconds."]
        elif missing:
            connection, active = "sensor_error", True
            messages = [f"No value reported for: {', '.join(missing)}."]
        else:
            connection, active, messages = "connected", True, []
        return StatusResponse(
            connection=connection, source="hardware", last_update=latest.timestamp,
            monitoring_active=active, sensors=sensors, messages=messages,
        )


class ThingSpeakReadingSource(SupabaseReadingSource):
    """SupabaseReadingSource that first pulls new ThingSpeak entries into sensor_readings.

    Reads always come from the stored rows, so history, staleness and sensor checks behave identically.
    Only the channel owner (THINGSPEAK_OWNER_USER_ID) is synced; other users see their own stored rows.
    """

    @staticmethod
    def _has_channel(user_id: str) -> bool:
        from app.services.solar_channel import get_credentials
        return bool(get_credentials(user_id))

    def latest(self, user_id, count=2):
        if not self._has_channel(user_id):
            return []
        thingspeak.sync(user_id)
        return super().latest(user_id, count)

    def history(self, user_id, start, end, limit, offset):
        if not self._has_channel(user_id):
            return [], 0
        thingspeak.sync(user_id)
        return super().history(user_id, start, end, limit, offset)

    def status(self, user_id):
        if not self._has_channel(user_id):
            return StatusResponse(
                connection="no_data", source="hardware", monitoring_active=False,
                sensors=[SensorStatus(name=f, available=None) for f in FIELDS],
                messages=["Connect your ThingSpeak channel to view your solar panel readings."],
            )
        result = super().status(user_id)
        error = thingspeak.last_error()
        if error:
            result.messages = [*result.messages, f"{error}. Showing the last stored readings."]
        return result


class IncompleteThingSpeakSource(SupabaseReadingSource):
    """Used when some THINGSPEAK_* variables are set but a required one is missing. Nothing can be pulled, so only
    stored rows are served, and the status says so instead of silently looking like an idle device."""

    def status(self, user_id):
        result = super().status(user_id)
        result.messages = [*result.messages, "ThingSpeak is not fully configured on the server; no new readings are being pulled."]
        return result


def get_reading_source() -> ReadingSource:
    # ThingSpeak credentials are stored per authenticated account.
    return ThingSpeakReadingSource()
