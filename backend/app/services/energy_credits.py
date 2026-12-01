"""Energy-credit ledger service.

All credit maths comes from app.calculations.energy.settle_month (1 credit == CREDITS_PER_KWH kWh).
The balance is always derived from the user's ledger rows - never from client input - and every
query is filtered by user_id because the backend uses the service-role client (which bypasses RLS).
Writes go through the record_credit_transaction() SQL function (atomic, idempotent, no overspend).
"""
import logging
from calendar import month_abbr
from datetime import date, datetime, timezone

from app.calculations.energy import CREDITS_PER_KWH, settle_month
from app.database.supabase_client import get_supabase
from app.services import prediction

logger = logging.getLogger("heliomind")

TABLE = "credit_transactions"
PAGE = 1000
MAX_LEDGER_ROWS = 20_000
MAX_RETRIES = 3
BALANCE_SERIES_LIMIT = 200


class CreditError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


class BalanceChanged(Exception):
    """The ledger changed between reading the balance and writing the transaction."""


def _r(v: float) -> float:
    return round(float(v), 2)


def _parse_dt(value) -> datetime:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _signed(row: dict) -> float:
    pts = float(row["points"])
    return pts if row["type"] == "earned" else -pts


# ---- persistence ---------------------------------------------------------------------------------
def fetch_ledger(user_id: str) -> list[dict]:
    """All of the user's ledger rows, oldest first."""
    rows: list[dict] = []
    while len(rows) < MAX_LEDGER_ROWS:
        res = (
            get_supabase()
            .table(TABLE)
            .select("*")
            .eq("user_id", user_id)
            .order("created_at")
            .order("id")
            .range(len(rows), len(rows) + PAGE - 1)
            .execute()
        )
        batch = res.data or []
        rows.extend(batch)
        if len(batch) < PAGE:
            break
    return rows


def find_by_period(user_id: str, period: date) -> dict | None:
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


def list_rows(user_id: str, limit: int, offset: int, tx_type: str | None) -> tuple[list[dict], int]:
    q = get_supabase().table(TABLE).select("*", count="exact").eq("user_id", user_id)
    if tx_type:
        q = q.eq("type", tx_type)
    res = q.order("created_at", desc=True).order("id", desc=True).range(offset, offset + limit - 1).execute()
    return res.data or [], int(res.count or 0)


def record_transaction(
    user_id: str,
    *,
    tx_type: str,
    credits: float,
    energy_kwh: float,
    period: date,
    prediction_id: int | None,
    description: str,
    expected_balance: float,
) -> dict:
    """Calls the atomic SQL function. Returns {duplicate, transaction, balance}."""
    try:
        res = (
            get_supabase()
            .rpc(
                "record_credit_transaction",
                {
                    "p_user_id": user_id,
                    "p_type": tx_type,
                    "p_points": credits,
                    "p_energy_kwh": energy_kwh,
                    "p_billing_period": period.isoformat(),
                    "p_prediction_id": prediction_id,
                    "p_description": description,
                    "p_expected_balance": expected_balance,
                },
            )
            .execute()
        )
    except Exception as exc:
        code = str(getattr(exc, "code", "") or "")
        if code == "40001":
            raise BalanceChanged() from exc
        if code == "23514":
            raise CreditError(409, "Insufficient credit balance") from exc
        if code == "23503":
            raise CreditError(422, "Prediction not found") from exc
        raise
    return res.data


# ---- pure shaping --------------------------------------------------------------------------------
def balance_of(rows: list[dict]) -> float:
    return max(0.0, _r(sum(_signed(r) for r in rows)))


def to_transaction(row: dict) -> dict:
    return {
        "id": row["id"],
        "user_id": str(row["user_id"]),
        "date": row["created_at"],
        "type": row["type"],
        "energy_kwh": _r(row.get("energy_kwh") or 0),
        "credits": _r(row["points"]),
        "billing_period": row.get("billing_period"),
        "prediction_id": row.get("prediction_id"),
        "description": row.get("description"),
    }


def summarize(rows: list[dict], now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    earned = [r for r in rows if r["type"] == "earned"]
    used = [r for r in rows if r["type"] == "used"]

    def this_month(rs: list[dict]) -> float:
        total = 0.0
        for r in rs:
            d = _parse_dt(r["created_at"])
            if (d.year, d.month) == (now.year, now.month):
                total += float(r["points"])
        return total

    total_earned = sum(float(r["points"]) for r in earned)
    total_used = sum(float(r["points"]) for r in used)
    return {
        "credits_per_kwh": CREDITS_PER_KWH,
        "total_earned": _r(total_earned),
        "total_used": _r(total_used),
        "balance": balance_of(rows),
        "earned_this_month": _r(this_month(earned)),
        "used_this_month": _r(this_month(used)),
        "surplus_kwh_converted": _r(sum(float(r.get("energy_kwh") or 0) for r in earned)),
        "deficit_kwh_covered": _r(sum(float(r.get("energy_kwh") or 0) for r in used)),
        "transaction_count": len(rows),
    }


def monthly_history(rows: list[dict], months: int, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    keys: list[tuple[int, int]] = []
    y, m = now.year, now.month
    for _ in range(months):
        keys.append((y, m))
        y, m = (y, m - 1) if m > 1 else (y - 1, 12)
    keys.reverse()
    buckets = {k: {"earned": 0.0, "used": 0.0} for k in keys}

    series, running = [], 0.0
    for r in rows:  # rows are oldest first
        d = _parse_dt(r["created_at"])
        pts = float(r["points"])
        if (d.year, d.month) in buckets:
            buckets[(d.year, d.month)][r["type"]] += pts
        running += _signed(r)
        series.append({"date": d, "balance": _r(running), "type": r["type"], "credits": _r(pts)})

    points = [
        {
            "month": f"{y}-{m:02d}",
            "label": f"{month_abbr[m]} {y}",
            "earned": _r(b["earned"]),
            "used": _r(b["used"]),
            "net": _r(b["earned"] - b["used"]),
        }
        for (y, m), b in buckets.items()
    ]
    return {"months": points, "balance_series": series[-BALANCE_SERIES_LIMIT:]}


# ---- use cases -----------------------------------------------------------------------------------
def get_summary(user_id: str) -> dict:
    return summarize(fetch_ledger(user_id))


def get_transactions(user_id: str, limit: int, offset: int, tx_type: str | None) -> dict:
    rows, total = list_rows(user_id, limit, offset, tx_type)
    return {"items": [to_transaction(r) for r in rows], "total": total, "limit": limit, "offset": offset}


def get_monthly_history(user_id: str, months: int) -> dict:
    return monthly_history(fetch_ledger(user_id), months)


def process_month(
    user_id: str,
    *,
    year: int,
    month: int,
    consumption_kwh: float,
    tariff_per_kwh: float,
    prediction_id: int | None,
) -> dict:
    period = date(year, month, 1)
    label = f"{month_abbr[month]} {year}"

    existing = find_by_period(user_id, period)
    if existing:
        return _duplicate(year, month, existing, balance_of(fetch_ledger(user_id)), label)

    try:
        generation = prediction.predict_year(year)[month - 1]
    except prediction.ModelUnavailableError as exc:
        raise CreditError(503, "The prediction model is currently unavailable") from exc

    for _ in range(MAX_RETRIES):
        opening = balance_of(fetch_ledger(user_id))
        s = settle_month(generation, consumption_kwh, opening, tariff_per_kwh)
        settlement = {
            "generation_kwh": s.generation_kwh,
            "consumption_kwh": s.consumption_kwh,
            "balance_kwh": s.balance_kwh,
            "balance_status": s.balance_status,
            "opening_balance": opening,
            "credits_earned": s.credits_earned,
            "credits_used": s.credits_used,
            "credits_remaining": s.credits_remaining,
            "grid_energy_kwh": s.grid_energy_kwh,
        }

        if s.credits_earned > 0:
            tx_type, credits, energy = "earned", s.credits_earned, s.balance_kwh
            desc = (
                f"Surplus {energy:.2f} kWh in {label} converted to {credits:.2f} credits "
                f"(1 credit = {CREDITS_PER_KWH:g} kWh)"
            )
        elif s.credits_used > 0:
            energy = _r(s.credits_used / CREDITS_PER_KWH)
            tx_type, credits = "used", s.credits_used
            desc = f"{credits:.2f} credits covered {energy:.2f} kWh deficit in {label}"
            if s.grid_energy_kwh > 0:
                desc += f"; {s.grid_energy_kwh:.2f} kWh drawn from grid"
        else:
            msg = f"No credits earned or used for {label}"
            if s.balance_status == "deficit":
                msg += f"; no credits available, {s.grid_energy_kwh:.2f} kWh drawn from grid"
            return {
                "year": year, "month": month, "duplicate": False, "recorded": False,
                "balance": opening, "settlement": settlement, "transaction": None, "message": msg,
            }

        try:
            res = record_transaction(
                user_id, tx_type=tx_type, credits=credits, energy_kwh=energy, period=period,
                prediction_id=prediction_id, description=desc, expected_balance=opening,
            )
        except BalanceChanged:
            continue

        if res["duplicate"]:  # lost a race with an identical request
            return _duplicate(year, month, res["transaction"], float(res["balance"]), label)
        return {
            "year": year, "month": month, "duplicate": False, "recorded": True,
            "balance": _r(res["balance"]), "settlement": settlement,
            "transaction": to_transaction(res["transaction"]), "message": desc,
        }

    raise CreditError(409, "Credit balance changed while processing; please retry")


def _duplicate(year: int, month: int, row: dict, balance: float, label: str) -> dict:
    return {
        "year": year, "month": month, "duplicate": True, "recorded": True, "balance": balance,
        "settlement": None, "transaction": to_transaction(row),
        "message": f"{label} was already processed; no new transaction was created",
    }
