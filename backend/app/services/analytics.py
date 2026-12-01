"""Analytics & reports.

Read-only aggregation of data that is already stored; nothing is recalculated or invented:
  * generation / usage / grid / savings -> savings_history records (generation is ML-PREDICTED, usage is user-entered,
    savings are CALCULATED estimates; one record per user per month, so nothing is counted twice)
  * credits earned / used / balance     -> credit_transactions ledger (the single credit source)
Missing sources yield None ("No Data Available"), never zero-filled values. Always filtered by user_id.
"""
from calendar import month_abbr
from collections import defaultdict
from datetime import date, datetime, timezone

from app.services import energy_credits
from app.services import savings as savings_svc

NOTES = [
    "Solar generation is ML-predicted, not measured by sensors.",
    "Savings are calculated estimates, not verified electricity-bill savings.",
    "Credits come from the energy-credit ledger.",
]


def _r(v: float) -> float:
    return round(float(v), 2)


def _key(d: date) -> str:
    return f"{d.year}-{d.month:02d}"


def _label(key: str) -> str:
    return f"{month_abbr[int(key[5:7])]} {key[:4]}"


def _ledger_key(row: dict) -> str:
    return str(row.get("billing_period") or row["created_at"])[:7]


def _sum(items: list[dict], field: str) -> float | None:
    vals = [i[field] for i in items if i.get(field) is not None]
    return _r(sum(vals)) if vals else None


def build_monthly(savings_rows: list[dict], ledger: list[dict]) -> list[dict]:
    recs = {_key(r["billing_period"]): r for r in map(savings_svc.to_record, savings_rows)}
    earned, used = defaultdict(float), defaultdict(float)
    for r in ledger:
        (earned if r["type"] == "earned" else used)[_ledger_key(r)] += float(r["points"])
    has_ledger = bool(ledger)
    ledger_months = sorted(set(earned) | set(used))

    points = []
    for k in sorted(set(recs) | set(ledger_months)):
        rec = recs.get(k)
        p = {
            "month": k, "label": _label(k), "year": int(k[:4]), "has_savings_record": rec is not None,
            "generation_kwh": None, "consumption_kwh": None, "balance_kwh": None, "surplus_kwh": None,
            "deficit_kwh": None, "grid_energy_kwh": None, "savings_inr": None, "direct_savings_inr": None,
            "credit_savings_inr": None,
            "credits_earned": _r(earned[k]) if has_ledger else None,
            "credits_used": _r(used[k]) if has_ledger else None,
            "credits_balance": _r(max(0.0, sum(earned[m] - used[m] for m in ledger_months if m <= k))) if has_ledger else None,
        }
        if rec:
            bal = rec["generation_kwh"] - rec["consumption_kwh"]
            p.update(
                generation_kwh=rec["generation_kwh"], consumption_kwh=rec["consumption_kwh"], balance_kwh=_r(bal),
                surplus_kwh=_r(max(bal, 0)), deficit_kwh=_r(max(-bal, 0)), grid_energy_kwh=rec["grid_energy_kwh"],
                savings_inr=rec["savings_inr"], direct_savings_inr=rec["direct_savings_inr"],
                credit_savings_inr=rec["credit_savings_inr"],
            )
        points.append(p)
    return points


def in_range(points: list[dict], start: date | None, end: date | None) -> list[dict]:
    lo, hi = (_key(start) if start else None), (_key(end) if end else None)
    return [p for p in points if (lo is None or p["month"] >= lo) and (hi is None or p["month"] <= hi)]


def totals(points: list[dict]) -> dict:
    recs = [p for p in points if p["has_savings_record"]]
    gen, cons, grid = _sum(recs, "generation_kwh"), _sum(recs, "consumption_kwh"), _sum(recs, "grid_energy_kwh")
    covered = _r((cons - grid) / cons * 100) if cons and grid is not None else None
    return {
        "months_count": len(recs),
        "generation_kwh": gen, "consumption_kwh": cons,
        "net_balance_kwh": _r(gen - cons) if gen is not None and cons is not None else None,
        "surplus_kwh": _sum(recs, "surplus_kwh"), "deficit_kwh": _sum(recs, "deficit_kwh"), "grid_energy_kwh": grid,
        "savings_inr": _sum(recs, "savings_inr"), "direct_savings_inr": _sum(recs, "direct_savings_inr"),
        "credit_savings_inr": _sum(recs, "credit_savings_inr"),
        "credits_earned": _sum(points, "credits_earned"), "credits_used": _sum(points, "credits_used"),
        "energy_covered_pct": covered,
    }


def summary(points: list[dict], ledger: list[dict]) -> dict:
    recs = [p for p in points if p["has_savings_record"]]
    return totals(points) | {
        "generation_source": "ml_predicted", "measured_generation_kwh": None, "savings_basis": "calculated",
        "credits_remaining": energy_credits.balance_of(ledger) if ledger else None,
        "first_period": recs[0]["label"] if recs else None, "last_period": recs[-1]["label"] if recs else None,
    }


def yearly(points: list[dict]) -> list[dict]:
    by_year: dict[int, list[dict]] = defaultdict(list)
    for p in points:
        by_year[p["year"]].append(p)
    return [
        totals(pts) | {"year": y, "credits_closing_balance": pts[-1]["credits_balance"]}
        for y, pts in sorted(by_year.items())
    ]


def _load(user_id: str) -> tuple[list[dict], list[dict]]:
    ledger = energy_credits.fetch_ledger(user_id)
    return build_monthly(savings_svc.fetch_all(user_id), ledger), ledger


def get_summary(user_id: str, start, end) -> dict:
    points, ledger = _load(user_id)
    return summary(in_range(points, start, end), ledger)


def get_monthly(user_id: str, start, end) -> dict:
    return {"months": in_range(_load(user_id)[0], start, end)}


def get_yearly(user_id: str, start, end) -> dict:
    return {"years": yearly(in_range(_load(user_id)[0], start, end))}


def get_report(user_id: str, period: str, start, end) -> dict:
    points, ledger = _load(user_id)
    scoped = in_range(points, start, end)
    return {
        "period": period, "generated_at": datetime.now(timezone.utc),
        "start": _key(start) if start else None, "end": _key(end) if end else None,
        "monthly": scoped if period == "monthly" else None,
        "yearly": yearly(scoped) if period == "yearly" else None,
        "totals": summary(scoped, ledger), "notes": NOTES,
    }
