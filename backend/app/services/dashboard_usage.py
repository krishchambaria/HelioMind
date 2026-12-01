"""Dashboard usage data: credits used, money saved, energy consumption, current month and full history.

Everything is computed from records that already exist; nothing is generated or sampled. Every read is
filtered by user_id (the backend uses the service-role client, which bypasses RLS):
  * credits used / money saved (totals, current month, monthly graphs)
                          -> the saved predictions in prediction_history (results.credits_used / results.savings_inr),
                             the same values Historical Records shows. One prediction counts per TARGET month (the
                             latest saved for that month), so re-running a month never counts it twice. A user with no
                             predictions has 0 for both totals; a month whose prediction did not store the value is
                             "not recorded" (None) and is never treated as zero. Money saved is a CALCULATED estimate.
  * credits earned        -> credit_transactions ledger (attributed by billing_period)
  * energy CONSUMED       -> savings_history.consumption_kwh (user entered). A month that has no savings record falls
                             back to the usage entered in its latest saved monthly prediction (prediction_history).
                             One source per month, so nothing is counted twice.
  * energy GENERATED      -> the ML-predicted generation stored with the same records. Reported separately and never
                             mixed into consumption.
sensor_readings.energy_kwh is NOT used: ThingSpeak feeds it from the solar panel, so it measures generation, and the
backend has no measured consumption source.

Date boundaries: a month is a calendar month (UTC). Credits and savings belong to their billing_period (credit rows
without one fall back to created_at). Periods after the current month are projections, not history, so they are
excluded from every total and from the history series and are listed in `excluded_future_periods`.
"""
import calendar
from calendar import month_abbr
from collections import Counter, defaultdict
from datetime import date, datetime, timezone

from app.calculations.energy import CREDITS_PER_KWH
from app.database.supabase_client import get_supabase
from app.services import dashboard as dashboard_svc
from app.services import energy_credits
from app.services import savings as savings_svc

PAGE = 1000
MAX_PREDICTION_ROWS = 10_000

NOTES = [
    "Consumption is entered by the user; no measured consumption source exists.",
    "Generation is ML-predicted and is reported separately from consumption.",
    "Money saved is a calculated estimate, not verified electricity-bill savings.",
    "Credits used and money saved are summed from saved predictions, one per target month; months are calendar months (UTC).",
]
CREDIT_FORMULA = "credit_savings_inr = (credits_used / credits_per_kwh) x tariff_per_kwh of that billing month"

Key = tuple[int, int]  # (year, month)


# ---- small helpers -------------------------------------------------------------------------------
def _r(v) -> float | None:
    return None if v is None else round(float(v), 2)


def _fmt(k: Key) -> str:
    return f"{k[0]}-{k[1]:02d}"


def _label(k: Key) -> str:
    return f"{month_abbr[k[1]]} {k[0]}"


def _next(k: Key) -> Key:
    return (k[0], k[1] + 1) if k[1] < 12 else (k[0] + 1, 1)


def _span(first: Key, last: Key) -> list[Key]:
    keys, k = [], first
    while k <= last:
        keys.append(k)
        k = _next(k)
    return keys


def _utc(now: datetime | None) -> datetime:
    now = now or datetime.now(timezone.utc)
    return now.replace(tzinfo=timezone.utc) if now.tzinfo is None else now.astimezone(timezone.utc)


def _ledger_key(row: dict) -> Key:
    period = row.get("billing_period")
    if period:
        d = date.fromisoformat(str(period)[:10])
    else:
        d = energy_credits._parse_dt(row["created_at"]).astimezone(timezone.utc)
    return (d.year, d.month)


# ---- persistence ---------------------------------------------------------------------------------
def fetch_prediction_rows(user_id: str) -> tuple[list[dict], bool]:
    """All of the user's saved predictions, newest first, plus whether the safety cap cut the list short.

    dashboard.fetch_predictions only reads the newest 500 rows; history needs the full range to find the earliest month.
    """
    rows: list[dict] = []
    while len(rows) < MAX_PREDICTION_ROWS:
        res = (
            get_supabase()
            .table("prediction_history")
            .select("id,created_at,inputs")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .order("id", desc=True)
            .range(len(rows), len(rows) + PAGE - 1)
            .execute()
        )
        batch = res.data or []
        rows.extend(batch)
        if len(batch) < PAGE:
            return _unique(rows), False
    return _unique(rows), True


def _unique(rows: list[dict]) -> list[dict]:
    """Drops a row that was returned twice (a save that landed between two pages shifts the offsets), keeping order."""
    seen: set = set()
    out = []
    for row in rows:
        rid = row.get("id")
        if rid is not None:
            if rid in seen:
                continue
            seen.add(rid)
        out.append(row)
    return out


# ---- pure shaping --------------------------------------------------------------------------------
def _month(k: Key, cur: Key, rec: dict | None, pred: dict | None, ledger: dict) -> dict:
    """One calendar month. With no stored record behind it every value stays None (never zero)."""
    sources = []
    if rec:
        sources.append("savings_record")
    elif pred:
        sources.append("saved_prediction")
    has_tx = k in ledger["months"]
    if has_tx:
        sources.append("credit_ledger")

    if not ledger["nonempty"]:
        earned = used = None
    elif has_tx:
        earned, used = ledger["earned"][k], ledger["used"][k]
    elif rec:
        earned = used = 0.0  # the month is settled and the ledger holds no movement for it
    else:
        earned = used = None

    return {
        "month": _fmt(k), "label": _label(k), "year": k[0],
        "period_start": date(k[0], k[1], 1), "period_end": date(k[0], k[1], calendar.monthrange(*k)[1]),
        "is_current_month": k == cur, "is_future_period": k > cur, "sources": sources,
        "usage_source": "savings_record" if rec else "saved_prediction" if pred else None,
        "has_prediction": pred is not None,
        "consumption_kwh": _r(rec["consumption_kwh"] if rec else pred["consumed_kwh"] if pred else None),
        "generation_kwh": _r(rec["generation_kwh"] if rec else pred["generated_kwh"] if pred else None),
        "credits_used": _r(used), "credits_earned": _r(earned),
        # Values saved with the prediction for this target month (what Historical Records shows). None = not recorded.
        "prediction_credits_used": _r(pred["credits_used"]) if pred else None,
        "prediction_savings_inr": _r(pred["savings_inr"]) if pred else None,
        "savings_inr": rec["savings_inr"] if rec else None,
        "direct_savings_inr": rec["direct_savings_inr"] if rec else None,
        "credit_savings_inr": rec["credit_savings_inr"] if rec else None,
        "grid_energy_kwh": rec["grid_energy_kwh"] if rec else None,
        "tariff_per_kwh": rec["tariff_per_kwh"] if rec else None,
    }


def assemble(
    savings_rows: list[dict], ledger_rows: list[dict], prediction_rows: list[dict], now: datetime
) -> tuple[list[dict], list[str]]:
    """Continuous month series from the earliest stored month to the current month, plus future periods found."""
    cur = (now.year, now.month)

    recs: dict[Key, dict] = {}
    for r in savings_svc._records(savings_rows):  # oldest first; one row per period in the database
        recs[(r["billing_period"].year, r["billing_period"].month)] = r
    preds = {(p["year"], p["month"]): p for p in dashboard_svc.monthly_records(prediction_rows)}

    earned, used, tx_months = defaultdict(float), defaultdict(float), set()
    for row in ledger_rows:
        k = _ledger_key(row)
        tx_months.add(k)
        (earned if row["type"] == "earned" else used)[k] += float(row["points"])
    # Future billing periods of savings records and credit transactions are projections and stay excluded.
    ledger = {"nonempty": bool(ledger_rows), "months": {k for k in tx_months if k <= cur}, "earned": earned, "used": used}
    recs_now = {k: v for k, v in recs.items() if k <= cur}

    # A saved prediction belongs to its TARGET month (inputs year/month), even when that month is still ahead:
    # a December prediction made in November is shown under December, not dropped and not moved to November.
    future_targets = sorted(k for k in preds if k > cur)
    known = set(recs) | set(preds) | tx_months
    future = sorted(_fmt(k) for k in known if k > cur and k not in preds)
    past = sorted(k for k in known if k <= cur)
    months = [_month(k, cur, recs_now.get(k), preds.get(k), ledger) for k in (_span(past[0], cur) if past else [])]
    months += [_month(k, cur, None, preds[k], ledger) for k in future_targets]
    return months, future


def build_totals(months: list[dict]) -> dict:
    months = [m for m in months if not m.get("is_future_period")]  # a future target month is a projection

    def vals(field: str) -> list[float]:
        return [m[field] for m in months if m[field] is not None]

    def total(field: str) -> float | None:
        v = vals(field)
        return _r(sum(v)) if v else None

    def from_predictions(field: str) -> tuple[float | None, int]:
        """Sum of a value saved with the user's predictions, one prediction per target month.

        No prediction at all -> 0 (nothing was used or saved). Predictions exist but none stored the value -> None
        (genuinely unavailable, never assumed zero). A month whose prediction lacks the value adds nothing."""
        counted = [m for m in months if m.get("has_prediction")]
        v = [m[field] for m in counted if m[field] is not None]
        if not counted:
            return 0.0, 0
        return (_r(sum(v)) if v else None), len(v)

    credits_used, credits_months = from_predictions("prediction_credits_used")
    saved, saved_months = from_predictions("prediction_savings_inr")
    return {
        "total_credits_used": credits_used,
        "credits_used_months": credits_months,
        "total_credits_earned": total("credits_earned"),
        "total_money_saved_inr": saved,
        "direct_savings_inr": total("direct_savings_inr"),
        "credit_savings_inr": total("credit_savings_inr"),
        "savings_months": saved_months,
        "total_consumption_kwh": total("consumption_kwh"),
        "consumption_months": len(vals("consumption_kwh")),
        "consumption_months_by_source": dict(Counter(m["usage_source"] for m in months if m["consumption_kwh"] is not None)),
        "total_generation_kwh": total("generation_kwh"),
    }


def build_credit_valuation(months: list[dict], totals: dict) -> dict:
    """Reports how credits are valued. The only money formula in the backend is tariff-based (settle_month)."""
    ledger_vals = [m["credits_used"] for m in months if not m.get("is_future_period") and m["credits_used"] is not None]
    ledger_used = _r(sum(ledger_vals)) if ledger_vals else None  # the credit ledger, not the prediction totals
    valued = [m["credits_used"] for m in months if "savings_record" in m["sources"] and m["credits_used"] is not None]
    valued_total = _r(sum(valued)) if valued else (0.0 if ledger_used is not None else None)
    return {
        "fixed_rate_per_credit": None,
        "credits_per_kwh": CREDITS_PER_KWH,
        "formula": CREDIT_FORMULA,
        "tariff_source": "entered by the user for each billing month and stored in savings_history.tariff_per_kwh",
        "credits_used_in_ledger": ledger_used,
        "credits_used_valued": valued_total,
        "credits_used_unvalued": _r(max(0.0, ledger_used - valued_total)) if ledger_used is not None else None,
        "credit_savings_inr": totals["credit_savings_inr"],
    }


def build_range(months: list[dict], now: datetime) -> dict:
    with_data = [m for m in months if m["sources"]]
    out = {"through": now.date(), "earliest_period": None, "earliest_date": None, "latest_period": None,
           "months_spanned": 0, "months_with_data": 0}
    if months:
        out |= {"earliest_period": months[0]["month"], "earliest_date": months[0]["period_start"],
                "latest_period": with_data[-1]["month"], "months_spanned": len(months),
                "months_with_data": len(with_data)}
    return out


def build_current_month(months: list[dict], now: datetime) -> dict:
    cur = (now.year, now.month)
    item = next((m for m in months if m["month"] == _fmt(cur)), None) or {}
    last_day = calendar.monthrange(*cur)[1]
    has_data = item.get("consumption_kwh") is not None
    return {
        "month": _fmt(cur), "label": _label(cur),
        "period_start": date(cur[0], cur[1], 1), "period_end": date(cur[0], cur[1], last_day),
        "days_elapsed": now.day, "days_in_month": last_day, "has_data": has_data,
        "message": None if has_data else f"No usage has been recorded for {_label(cur)} yet.",
        **{k: item.get(k) for k in ("usage_source", "consumption_kwh", "generation_kwh", "credits_earned",
                                    "grid_energy_kwh")},
        # Credits used and savings come from the saved prediction that targets the current month (None = not recorded).
        "credits_used": item.get("prediction_credits_used"),
        "savings_inr": item.get("prediction_savings_inr"),
    }


def _empty_message(months: list[dict], future: list[str]) -> str | None:
    if any(m["sources"] for m in months):
        return None
    if future:
        return "Records exist only for future billing periods; there is no history up to today yet."
    return "No energy usage, savings or credit records exist for this account yet."


def _warnings(truncated: bool) -> list[str]:
    if not truncated:
        return []
    return [f"Only the newest {MAX_PREDICTION_ROWS} saved predictions were read; usage that exists only in older "
            "predictions may be missing."]


# ---- use cases -----------------------------------------------------------------------------------
def _load(user_id: str, now: datetime) -> tuple[list[dict], list[str], bool]:
    pred_rows, truncated = fetch_prediction_rows(user_id)
    months, future = assemble(savings_svc.fetch_all(user_id), energy_credits.fetch_ledger(user_id), pred_rows, now)
    return months, future, truncated


def get_usage(user_id: str, now: datetime | None = None) -> dict:
    now = _utc(now)
    months, future, truncated = _load(user_id, now)
    totals = build_totals(months)
    return {
        "as_of": now.date(), "has_data": any(m["sources"] for m in months),
        "message": _empty_message(months, future),
        "data_range": build_range(months, now), "totals": totals,
        "current_month": build_current_month(months, now),
        "credit_valuation": build_credit_valuation(months, totals),
        "excluded_future_periods": {"count": len(future), "periods": future},
        "warnings": _warnings(truncated), "notes": NOTES,
    }


def get_history(user_id: str, start: date | None, end: date | None, now: datetime | None = None) -> dict:
    now = _utc(now)
    months, future, truncated = _load(user_id, now)
    lo, hi = (_fmt((start.year, start.month)) if start else None), (_fmt((end.year, end.month)) if end else None)
    scoped = [m for m in months if (lo is None or m["month"] >= lo) and (hi is None or m["month"] <= hi)]
    has_data = any(m["sources"] for m in scoped)
    message = _empty_message(months, future)
    if message is None and not has_data:
        message = "No records exist in the requested date range."
    return {
        "as_of": now.date(), "has_data": has_data, "message": message,
        "start": scoped[0]["month"] if scoped else None, "end": scoped[-1]["month"] if scoped else None,
        "data_range": build_range(months, now), "months": scoped,
        "excluded_future_periods": {"count": len(future), "periods": future},
        "warnings": _warnings(truncated),
    }
