"""Savings service.

All maths comes from app.calculations.energy.settle_month (the single source of truth also used by Energy Credits):
  savings = (direct solar use + credits used) x tariff.
Credits earned in a surplus month are valued only in the month they are used, so nothing is counted twice.
Records are calculated estimates (basis = "calculated"), never verified bill savings.

Every query is filtered by user_id (the backend uses the service-role client, which bypasses RLS). Writes go through
the record_savings() SQL function (atomic, idempotent, checked against the credit ledger under the same user lock).
"""
import logging
from calendar import month_abbr
from datetime import date, datetime, timezone

from app.calculations.energy import CREDITS_PER_KWH, settle_month
from app.database.supabase_client import get_supabase
from app.services import energy_credits, prediction

logger = logging.getLogger("heliomind")

TABLE = "savings_history"
PAGE = 1000
MAX_ROWS = 10_000
LEDGER_TOLERANCE = 0.01
MONTHLY_LIMIT = 36


class SavingsError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


def _r(v) -> float:
    return round(float(v or 0), 2)


def _label(period: date) -> str:
    return f"{month_abbr[period.month]} {period.year}"


def _iso(value) -> str:
    return str(value or "")[:10]


# ---- persistence ---------------------------------------------------------------------------------
def fetch_all(user_id: str) -> list[dict]:
    """The user's savings rows that belong to a billing month (legacy rows without a period are ignored)."""
    rows: list[dict] = []
    while len(rows) < MAX_ROWS:
        res = (
            get_supabase()
            .table(TABLE)
            .select("*")
            .eq("user_id", user_id)
            .gte("billing_period", "1900-01-01")
            .order("billing_period")
            .order("id")
            .range(len(rows), len(rows) + PAGE - 1)
            .execute()
        )
        batch = res.data or []
        rows.extend(batch)
        if len(batch) < PAGE:
            break
    return rows


def find_record(user_id: str, period: date) -> dict | None:
    res = (
        get_supabase()
        .table(TABLE)
        .select("*")
        .eq("user_id", user_id)
        .eq("billing_period", period.isoformat())
        .limit(1)
        .execute()
    )
    return (res.data or [None])[0]


def record_savings(user_id: str, period: date, v: dict) -> dict:
    """Calls the atomic SQL function. Returns {duplicate, record}."""
    try:
        res = (
            get_supabase()
            .rpc(
                "record_savings",
                {
                    "p_user_id": user_id,
                    "p_billing_period": period.isoformat(),
                    "p_generation_kwh": v["generation_kwh"],
                    "p_consumption_kwh": v["consumption_kwh"],
                    "p_direct_solar_kwh": v["direct_solar_kwh"],
                    "p_credits_used": v["credits_used"],
                    "p_credits_earned": v["credits_earned"],
                    "p_grid_energy_kwh": v["grid_energy_kwh"],
                    "p_tariff_per_kwh": v["tariff_per_kwh"],
                    "p_direct_savings_inr": v["direct_savings_inr"],
                    "p_credit_savings_inr": v["credit_savings_inr"],
                    "p_amount_saved": v["amount_saved"],
                    "p_energy_saved_kwh": v["energy_saved_kwh"],
                },
            )
            .execute()
        )
    except Exception as exc:
        code = str(getattr(exc, "code", "") or "")
        if code == "55000":
            raise SavingsError(409, "Credit ledger changed for this month; please retry") from exc
        if code == "22023":
            raise SavingsError(422, "Invalid savings values") from exc
        raise
    return res.data


# ---- pure shaping --------------------------------------------------------------------------------
def to_record(row: dict) -> dict:
    period = date.fromisoformat(_iso(row["billing_period"]))
    tariff, grid, cons = float(row.get("tariff_per_kwh") or 0), float(row.get("grid_energy_kwh") or 0), float(row.get("consumption_kwh") or 0)
    return {
        "id": row["id"],
        "billing_period": period,
        "label": _label(period),
        "calculated_at": row.get("recorded_at"),
        "generation_kwh": _r(row.get("generation_kwh")),
        "consumption_kwh": _r(cons),
        "credits_used": _r(row.get("credits_used")),
        "credits_earned": _r(row.get("credits_earned")),
        "tariff_per_kwh": round(tariff, 4),
        "direct_solar_kwh": _r(row.get("direct_solar_kwh")),
        "grid_energy_kwh": _r(grid),
        "grid_energy_avoided_kwh": _r(row.get("energy_saved_kwh")),
        "direct_savings_inr": _r(row.get("direct_savings_inr")),
        "credit_savings_inr": _r(row.get("credit_savings_inr")),
        "savings_inr": _r(row.get("amount_saved")),
        "grid_cost_inr": _r(grid * tariff),
        "cost_without_solar_inr": _r(cons * tariff),
        "basis": "calculated",
    }


def _records(rows: list[dict]) -> list[dict]:
    return sorted((to_record(r) for r in rows), key=lambda r: (r["billing_period"], r["id"]))


def summarize(rows: list[dict], year: int | None = None, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    recs = _records(rows)
    scope = [r for r in recs if year is None or r["billing_period"].year == year]
    current = date(now.year, now.month, 1)
    this_month = next((r for r in recs if r["billing_period"] == current), None)
    through = [r for r in recs if year is None or r["billing_period"].year <= year]

    def total(key: str, items: list[dict] = scope) -> float | None:
        return _r(sum(r[key] for r in items)) if items else None

    return {
        "basis": "calculated",
        "verified_bill_savings": None,
        "scope_year": year,
        "record_count": len(scope),
        "available_years": sorted({r["billing_period"].year for r in recs}, reverse=True),
        "latest_period": scope[-1]["label"] if scope else None,
        "total_savings": total("savings_inr"),
        "cumulative_savings": total("savings_inr", through),
        "direct_solar_savings": total("direct_savings_inr"),
        "credit_savings": total("credit_savings_inr"),
        "credits_used": total("credits_used"),
        "grid_energy_avoided_kwh": total("grid_energy_avoided_kwh"),
        "remaining_grid_kwh": total("grid_energy_kwh"),
        "estimated_grid_cost": total("grid_cost_inr"),
        "cost_without_solar": total("cost_without_solar_inr"),
        "current_month_label": _label(current),
        "this_month_savings": this_month["savings_inr"] if this_month else None,
    }


def monthly(rows: list[dict], year: int | None = None) -> dict:
    running, points = 0.0, []
    for r in _records(rows):
        running += r["savings_inr"]
        if year is not None and r["billing_period"].year != year:
            continue
        p = r["billing_period"]
        points.append({
            "month": f"{p.year}-{p.month:02d}", "label": r["label"],
            "generation_kwh": r["generation_kwh"], "consumption_kwh": r["consumption_kwh"],
            "direct_savings_inr": r["direct_savings_inr"], "credit_savings_inr": r["credit_savings_inr"],
            "savings_inr": r["savings_inr"], "grid_energy_kwh": r["grid_energy_kwh"],
            "grid_cost_inr": r["grid_cost_inr"], "cost_without_solar_inr": r["cost_without_solar_inr"],
            "cumulative_savings_inr": _r(running),
        })
    return {"months": points[-MONTHLY_LIMIT:]}


def history(rows: list[dict], year: int | None, month: int | None, limit: int, offset: int) -> dict:
    items = [
        r for r in reversed(_records(rows))
        if (year is None or r["billing_period"].year == year)
        and (month is None or r["billing_period"].month == month)
    ]
    return {"items": items[offset: offset + limit], "total": len(items), "limit": limit, "offset": offset}


# ---- use cases -----------------------------------------------------------------------------------
def get_summary(user_id: str, year: int | None) -> dict:
    return summarize(fetch_all(user_id), year)


def get_monthly(user_id: str, year: int | None) -> dict:
    return monthly(fetch_all(user_id), year)


def get_history(user_id: str, year: int | None, month: int | None, limit: int, offset: int) -> dict:
    return history(fetch_all(user_id), year, month, limit, offset)


def calculate(user_id: str, *, year: int, month: int, consumption_kwh: float, tariff_per_kwh: float) -> dict:
    period = date(year, month, 1)
    label = _label(period)

    existing = find_record(user_id, period)
    if existing:
        return _result(year, month, True, existing, f"{label} was already calculated; no new record was created")

    try:
        generation = prediction.predict_year(year)[month - 1]
    except prediction.ModelUnavailableError as exc:
        raise SavingsError(503, "The prediction model is currently unavailable") from exc

    # Credits available at the START of this month, from the credit ledger (the single credit source).
    ledger = energy_credits.fetch_ledger(user_id)
    iso = period.isoformat()
    opening = energy_credits.balance_of([r for r in ledger if not r.get("billing_period") or _iso(r["billing_period"]) < iso])
    settled = next((r for r in ledger if _iso(r.get("billing_period")) == iso), None)

    s = settle_month(generation, consumption_kwh, opening, tariff_per_kwh)

    expected = ("used", s.credits_used) if s.credits_used > 0 else ("earned", s.credits_earned) if s.credits_earned > 0 else None
    if expected is None:
        consistent = settled is None
    else:
        consistent = (
            settled is not None
            and settled["type"] == expected[0]
            and abs(float(settled["points"]) - expected[1]) <= LEDGER_TOLERANCE
        )
    if not consistent:
        if expected and settled is None:
            raise SavingsError(409, f"Process {label} in Energy Credits first so credits stay consistent")
        raise SavingsError(409, f"{label} was settled in Energy Credits with different inputs; use the same usage and process months in order")

    covered_kwh = s.credits_used / CREDITS_PER_KWH
    credit_savings = round(covered_kwh * tariff_per_kwh, 2)
    values = {
        "generation_kwh": s.generation_kwh,
        "consumption_kwh": s.consumption_kwh,
        "direct_solar_kwh": round(min(s.generation_kwh, s.consumption_kwh), 2),
        "credits_used": s.credits_used,
        "credits_earned": s.credits_earned,
        "grid_energy_kwh": s.grid_energy_kwh,
        "tariff_per_kwh": tariff_per_kwh,
        "direct_savings_inr": round(s.savings_inr - credit_savings, 2),
        "credit_savings_inr": credit_savings,
        "amount_saved": s.savings_inr,
        "energy_saved_kwh": round(min(s.generation_kwh, s.consumption_kwh) + covered_kwh, 2),
    }
    res = record_savings(user_id, period, values)
    if res["duplicate"]:  # lost a race with an identical request
        return _result(year, month, True, res["record"], f"{label} was already calculated; no new record was created")
    return _result(year, month, False, res["record"], f"Calculated estimated savings for {label}")


def _result(year: int, month: int, duplicate: bool, row: dict, message: str) -> dict:
    return {"year": year, "month": month, "duplicate": duplicate, "record": to_record(row), "message": message}
