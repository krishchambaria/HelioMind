"""Persistence of predictions in the existing public.prediction_history table (always filtered by user_id)."""
import logging

from app.database.supabase_client import get_supabase

logger = logging.getLogger("heliomind")

KIND = "monthly_prediction"

from app.database.errors import (  # noqa: E402,F401  (re-exported: failure codes used by the route and tests)
    DATABASE_ERROR, DATABASE_UNREACHABLE, INVALID_RECORD, NOT_CONFIGURED, PERMISSION_DENIED, SCHEMA_MISMATCH,
    TABLE_MISSING, UNEXPECTED_ERROR, DatabaseError, classify,
)

PredictionStoreError = DatabaseError


def _latest(user_id: str) -> dict | None:
    res = (
        get_supabase()
        .table("prediction_history")
        .select("id,inputs")
        .eq("user_id", user_id)
        .order("created_at", desc=True)
        .order("id", desc=True)
        .limit(1)
        .execute()
    )
    return (res.data or [None])[0]


def save_prediction(user_id: str, inputs: dict, results: dict) -> dict:
    """Stores a prediction. An identical repeat of the user's latest record (double submit / retry) is not stored again."""
    payload = {"kind": KIND, "inputs": inputs, "results": results}
    latest = _latest(user_id)
    if latest and latest.get("inputs") == payload:
        return {"id": latest["id"]}
    row = {"user_id": user_id, "inputs": payload, "predicted_output": results["generation_kwh"]}
    res = get_supabase().table("prediction_history").insert(row).execute()
    return (res.data or [{}])[0]


def get_latest_prediction(user_id: str) -> dict | None:
    """The user's most recent saved monthly prediction (inputs and outputs), or None if they have none.

    Always filtered by user_id and ordered by the real creation time (id breaks ties). None means the query
    succeeded and the user has no prediction. Every failure raises PredictionStoreError with a specific code;
    a stored record that cannot be read back completely is INVALID_RECORD, never an empty state.
    """
    try:
        res = (
            get_supabase()
            .table("prediction_history")
            .select("id,created_at,inputs")
            .eq("user_id", user_id)
            .eq("inputs->>kind", KIND)
            .order("created_at", desc=True)
            .order("id", desc=True)
            .limit(1)
            .execute()
        )
    except Exception as exc:
        err = classify(exc)
        logger.error("Latest prediction query failed [%s] %s", err.code, err.log_detail)
        raise err from exc
    rows = res.data or []
    if not rows:
        return None
    row = rows[0]
    payload = row.get("inputs") or {}
    inp, out = payload.get("inputs") or {}, payload.get("results") or {}
    try:
        if payload.get("kind") != KIND:
            raise KeyError("kind")
        return {
            "id": row["id"],
            "created_at": row["created_at"],
            "year": inp["year"],
            "month": inp["month"],
            "consumption_kwh": inp.get("consumption_kwh", out.get("consumption_kwh")),
            "existing_credits": inp.get("existing_credits"),
            "tariff_per_kwh": inp.get("tariff_per_kwh"),
            "generation_kwh": out["generation_kwh"],
            "balance_kwh": out.get("balance_kwh"),
            "balance_status": out.get("balance_status"),
            "credits_used": out.get("credits_used"),
            "credits_remaining": out.get("credits_remaining"),
            "grid_energy_kwh": out.get("grid_energy_kwh"),
            "savings_inr": out.get("savings_inr"),
        }
    except KeyError as exc:
        logger.error("Latest prediction record %s is missing %s", row.get("id"), exc)
        raise PredictionStoreError(INVALID_RECORD, f"record {row.get('id')} missing {exc}") from exc


def _num(v) -> float | None:
    """A stored number, or None when it was not recorded (never zero-filled)."""
    if isinstance(v, bool) or v is None:
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f if f == f and f not in (float("inf"), float("-inf")) else None


def _history_item(row: dict) -> dict | None:
    """One saved prediction as a history row, or None if it cannot be placed on a target month.

    year/month are the prediction's TARGET billing period (the inputs the user entered); created_at is only the
    moment the prediction was made. Optional outputs that were not stored stay None.
    """
    payload = row.get("inputs") or {}
    if payload.get("kind") != KIND:
        return None
    inp, out = payload.get("inputs") or {}, payload.get("results") or {}
    year, month = inp.get("year"), inp.get("month")
    if not (isinstance(year, int) and isinstance(month, int) and 1 <= month <= 12):
        return None
    generation = _num(out.get("generation_kwh"))
    if generation is None:
        return None
    consumption = _num(inp.get("consumption_kwh"))
    if consumption is None:
        consumption = _num(out.get("consumption_kwh"))
    return {
        "id": row["id"],
        "created_at": row["created_at"],
        "year": year,
        "month": month,
        "tariff_per_kwh": _num(inp.get("tariff_per_kwh")),
        "generation_kwh": generation,
        "consumption_kwh": consumption,
        "balance_kwh": _num(out.get("balance_kwh")),
        "credits_used": _num(out.get("credits_used")),
        "credits_remaining": _num(out.get("credits_remaining")),
        "savings_inr": _num(out.get("savings_inr")),
    }


def list_predictions_page(user_id: str, limit: int, offset: int = 0) -> dict:
    """A page of the user's saved monthly predictions, newest first, with the user's total.

    Always filtered by user_id. Every saved prediction is returned (one row per save, never one per month);
    ordering is the real creation time with id as the tie-breaker. `total` is the number of saved monthly predictions.
    """
    res = (
        get_supabase()
        .table("prediction_history")
        .select("id,created_at,inputs", count="exact")
        .eq("user_id", user_id)
        .eq("inputs->>kind", KIND)
        .order("created_at", desc=True)
        .order("id", desc=True)
        .range(offset, offset + limit - 1)
        .execute()
    )
    rows = res.data or []
    items = [item for item in map(_history_item, rows) if item is not None]
    count = getattr(res, "count", None)
    total = count if isinstance(count, int) else offset + len(rows)
    return {"items": items, "total": total, "limit": limit, "offset": offset}


def list_predictions(user_id: str, limit: int, offset: int = 0) -> list[dict]:
    return list_predictions_page(user_id, limit, offset)["items"]
