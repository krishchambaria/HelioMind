"""Dashboard aggregates computed from stored records only (never generated or sampled).

Sources (always filtered by user_id):
  * credits  -> credit_transactions ledger (same source as /credits)
  * energy   -> latest saved monthly prediction per month in prediction_history; each row stores the
                ML generation, the user's entered usage and the settle_month() result.
  * savings  -> savings_history (one ledger-checked record per user per month), the same source as the
                Savings and Analytics pages. Saved what-if predictions never count towards savings.
When a user has no stored records every figure is null / the list is empty.
"""
from calendar import month_abbr
from datetime import datetime, timezone

from app.calculations.energy import CREDITS_PER_KWH
from app.database.supabase_client import get_supabase
from app.services import energy_credits
from app.services import savings as savings_svc
from app.services.prediction_history import KIND

MAX_PREDICTION_ROWS = 500
ACTIVITY_LIMIT = 10


def _num(v) -> float | None:
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def fetch_predictions(user_id: str) -> list[dict]:
    res = (
        get_supabase()
        .table("prediction_history")
        .select("id,created_at,inputs")
        .eq("user_id", user_id)
        .order("created_at", desc=True)
        .limit(MAX_PREDICTION_ROWS)
        .execute()
    )
    return res.data or []


def fetch_savings(user_id: str) -> list[dict]:
    """Calculated savings records (oldest first), identical to what the Savings page lists."""
    return savings_svc._records(savings_svc.fetch_all(user_id))


def monthly_records(rows: list[dict]) -> list[dict]:
    """Latest saved settlement per (year, month), oldest period first."""
    latest: dict[tuple[int, int], dict] = {}
    for row in rows:  # newest first -> first seen wins
        payload = row.get("inputs") or {}
        if payload.get("kind") != KIND:
            continue
        inp, out = payload.get("inputs") or {}, payload.get("results") or {}
        year, month = inp.get("year"), inp.get("month")
        # The target billing period is the entered year/month, never created_at. Consumption is the saved input.
        gen, sav = _num(out.get("generation_kwh")), _num(out.get("savings_inr"))
        cons = _num(inp.get("consumption_kwh"))
        if cons is None:
            cons = _num(out.get("consumption_kwh"))
        if not (isinstance(year, int) and isinstance(month, int) and 1 <= month <= 12) or None in (gen, cons):
            continue
        key = (year, month)
        if key in latest:
            continue
        covered = (_num(out.get("credits_used")) or 0.0) / CREDITS_PER_KWH
        latest[key] = {
            "year": year, "month": month, "generated_kwh": gen, "consumed_kwh": cons,
            "balance_kwh": _num(out.get("balance_kwh")) if out.get("balance_kwh") is not None else gen - cons,
            "saved_kwh": min(gen, cons) + covered, "covered_by_credits_kwh": covered,
            "grid_kwh": _num(out.get("grid_energy_kwh")) or 0.0, "savings_inr": sav,
            "credits_used": _num(out.get("credits_used")),  # as saved; None = not recorded
            "tariff": _num(inp.get("tariff_per_kwh")),
        }
    return [latest[k] for k in sorted(latest)]


def _label(rec: dict) -> str:
    return f"{month_abbr[rec['month']]} {rec['year']}"


def _r(v: float | None) -> float | None:
    return None if v is None else round(v, 2)


def build_summary(records: list[dict], ledger_summary: dict, savings_records: list[dict] | None = None) -> dict:
    cur = records[-1] if records else None
    prev = records[-2] if len(records) > 1 else None

    def snap(rec):
        if rec is None:
            return None
        return {k: _r(rec[k]) for k in ("generated_kwh", "consumed_kwh", "saved_kwh", "balance_kwh", "savings_inr")} | {
            "total_savings": _r(rec["savings_inr"])
        }

    out = {
        "period": _label(cur) if cur else None,
        "generated_kwh": _r(cur["generated_kwh"]) if cur else None,
        "consumed_kwh": _r(cur["consumed_kwh"]) if cur else None,
        "saved_kwh": _r(cur["saved_kwh"]) if cur else None,
        "balance_kwh": _r(cur["balance_kwh"]) if cur else None,
        "total_savings": _r(sum(r["savings_inr"] for r in savings_records)) if savings_records else None,
        "credits_earned": ledger_summary["total_earned"],
        "credits_used": ledger_summary["total_used"],
        "credits_available": ledger_summary["balance"],
        "previous_month": None,
    }
    if prev:
        p = snap(prev)
        out["previous_month"] = {
            "generated_kwh": p["generated_kwh"], "consumed_kwh": p["consumed_kwh"],
            "saved_kwh": p["saved_kwh"], "balance_kwh": p["balance_kwh"],
        }
    return out


def build_monthly(records: list[dict]) -> dict:
    return {
        "items": [
            {"month": _label(r), "generated_kwh": _r(r["generated_kwh"]), "consumed_kwh": _r(r["consumed_kwh"])}
            for r in records[-12:]
        ]
    }


def build_balance(records: list[dict]) -> dict:
    return {"items": [{"month": _label(r), "balance_kwh": _r(r["balance_kwh"])} for r in records[-12:]]}


def build_credits(ledger_summary: dict) -> dict:
    has = ledger_summary["transaction_count"] > 0
    return {
        "earned": ledger_summary["total_earned"],
        "used": ledger_summary["total_used"],
        "available": ledger_summary["balance"],
        "status": "Active" if ledger_summary["balance"] > 0 else ("Depleted" if has else None),
    }


def build_savings(savings_records: list[dict]) -> dict:
    """Totals over savings_history records; the latest billing month is the 'current' one."""
    if not savings_records:
        return {"tariff": None, "total": None, "current_month": None,
                "covered_by_credits_kwh": None, "remaining_grid_kwh": None}
    cur = savings_records[-1]
    return {
        "tariff": cur["tariff_per_kwh"],
        "total": _r(sum(r["savings_inr"] for r in savings_records)),
        "current_month": _r(cur["savings_inr"]),
        "covered_by_credits_kwh": _r(cur["credits_used"]),
        "remaining_grid_kwh": _r(cur["grid_energy_kwh"]),
    }


def build_activity(ledger_rows: list[dict], limit: int = ACTIVITY_LIMIT) -> dict:
    items = []
    for r in ledger_rows:
        earned = r["type"] == "earned"
        items.append({
            "id": f"credit-{r['id']}",
            "type": "credit_earned" if earned else "credit_used",
            "description": r.get("description") or ("Credits earned" if earned else "Credits used"),
            "timestamp": r["created_at"],
            "value": round(float(r["points"]), 2),
            "unit": "pts",
        })
    items.sort(key=lambda i: str(i["timestamp"]), reverse=True)
    return {"items": items[:limit]}


# ---- orchestration (one DB read per source) -------------------------------------------------------
def _load(user_id: str) -> tuple[list[dict], list[dict]]:
    return monthly_records(fetch_predictions(user_id)), energy_credits.fetch_ledger(user_id)


def summary(user_id: str) -> dict:
    records, ledger = _load(user_id)
    return build_summary(records, energy_credits.summarize(ledger), fetch_savings(user_id))


def monthly(user_id: str) -> dict:
    return build_monthly(monthly_records(fetch_predictions(user_id)))


def balance(user_id: str) -> dict:
    return build_balance(monthly_records(fetch_predictions(user_id)))


def credits(user_id: str) -> dict:
    return build_credits(energy_credits.summarize(energy_credits.fetch_ledger(user_id)))


def savings(user_id: str) -> dict:
    return build_savings(fetch_savings(user_id))


def activity(user_id: str) -> dict:
    return build_activity(energy_credits.fetch_ledger(user_id))
