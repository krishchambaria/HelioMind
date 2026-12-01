"""Read side of the tracker. Real data comes from public.solar_tracker_readings (per user);
a future device writes rows into that table."""
from datetime import datetime, timezone
from typing import Protocol

from app.config import get_settings
from app.database.supabase_client import get_supabase
from app.schemas.tracker import HistoryItem, Orientation, TrackerPosition, TrackerStatus

MODES = ("automatic", "manual")
STATES = ("idle", "tracking", "moving", "error")


class TrackerSource(Protocol):
    name: str

    def status(self, user_id: str) -> TrackerStatus: ...

    def position(self, user_id: str) -> TrackerPosition: ...

    def history(
        self, user_id: str, start: datetime | None, end: datetime | None, limit: int, offset: int
    ) -> tuple[list[HistoryItem], int]: ...


def _num(v) -> float | None:
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _aware(ts: datetime) -> datetime:
    return ts if ts.tzinfo else ts.replace(tzinfo=timezone.utc)


def _parse_dt(v) -> datetime | None:
    try:
        return _aware(datetime.fromisoformat(str(v).replace("Z", "+00:00")))
    except (TypeError, ValueError):
        return None


def _movement(a: HistoryItem, b: HistoryItem | None) -> float | None:
    if b is None or None in (a.azimuth, a.elevation, b.azimuth, b.elevation):
        return None
    daz = abs(a.azimuth - b.azimuth)
    return round(min(daz, 360 - daz) + abs(a.elevation - b.elevation), 2)


def _with_movement(items: list[HistoryItem]) -> list[HistoryItem]:
    for i, item in enumerate(items):
        item.movement_deg = _movement(item, items[i + 1] if i + 1 < len(items) else None)
    return items


class SupabaseTrackerSource:
    name = "hardware"
    COLUMNS = "recorded_at,azimuth,elevation,data"

    @staticmethod
    def _item(row: dict) -> HistoryItem:
        data = row.get("data") or {}
        mode, state = data.get("mode"), data.get("state")
        return HistoryItem(
            timestamp=row["recorded_at"], azimuth=_num(row.get("azimuth")), elevation=_num(row.get("elevation")),
            mode=mode if mode in MODES else None, state=state if state in STATES else None,
        )

    def _query(self, user_id: str, count: str | None = None):
        table = get_supabase().table("solar_tracker_readings")
        q = table.select(self.COLUMNS, count=count) if count else table.select(self.COLUMNS)
        return q.eq("user_id", user_id)

    def _latest_row(self, user_id: str) -> dict | None:
        res = self._query(user_id).order("recorded_at", desc=True).limit(1).execute()
        return (res.data or [None])[0]

    def status(self, user_id):
        row = self._latest_row(user_id)
        if row is None:
            return TrackerStatus(
                connection="no_data", source="hardware", control_available=False,
                messages=["No tracker readings have been received yet.", "Hardware control is not configured."],
            )
        item, data = self._item(row), row.get("data") or {}
        stale_after = get_settings().tracker_stale_seconds
        age = (datetime.now(timezone.utc) - _aware(item.timestamp)).total_seconds()
        messages = ["Hardware control is not configured."]
        if age > stale_after:
            connection = "disconnected"
            messages.insert(0, f"No tracker reading received in the last {stale_after} seconds.")
        elif item.state == "error":
            connection = "device_error"
            messages.insert(0, "The tracker reported a fault.")
        else:
            connection = "connected"
        eff = _num(data.get("efficiency_percent"))
        return TrackerStatus(
            connection=connection, source="hardware", mode=item.mode, state=item.state,
            last_update=item.timestamp, last_movement=_parse_dt(data.get("last_movement")),
            efficiency_percent=eff if eff is not None and 0 <= eff <= 100 else None,
            control_available=False, messages=messages,
        )

    def position(self, user_id):
        row = self._latest_row(user_id)
        if row is None:
            return TrackerPosition(source="none")
        item = self._item(row)
        return TrackerPosition(
            source="hardware",
            actual=Orientation(azimuth=item.azimuth, elevation=item.elevation, timestamp=item.timestamp),
        )

    def history(self, user_id, start, end, limit, offset):
        q = self._query(user_id, count="exact")
        if start:
            q = q.gte("recorded_at", start.isoformat())
        if end:
            q = q.lte("recorded_at", end.isoformat())
        # fetch one extra (older) row so the last item's movement can be computed
        res = q.order("recorded_at", desc=True).range(offset, offset + limit).execute()
        items = _with_movement([self._item(r) for r in res.data or []])
        return items[:limit], res.count or 0


def get_tracker_source() -> TrackerSource:
    return SupabaseTrackerSource()
