"""Monthly solar-generation prediction using the existing trained Stacking Ensemble.

Inputs to the model are year, month and the predefined monthly environmental/system profile
from monthly_conditions.pkl. No live weather, sensor or hardware data is used.
"""
import json
import logging
import math

import numpy as np
import pandas as pd

from app.config import get_settings
from app.ml.loader import load_artifacts

logger = logging.getLogger("heliomind")

METRICS_FILE = "model_metrics.json"  # optional; only real evaluation results may be placed here


class ModelUnavailableError(Exception):
    """Model artifacts are missing, unreadable or incompatible."""


def _artifacts() -> dict:
    try:
        arts = load_artifacts()
    except Exception as exc:  # missing file, unpickling error, missing dependency, version mismatch
        logger.exception("ML artifacts could not be loaded", exc_info=exc)
        raise ModelUnavailableError(str(exc)) from exc
    cond = arts["monthly_conditions"]
    features = arts["features"]
    if not isinstance(cond, pd.DataFrame) or "month" not in cond.columns:
        raise ModelUnavailableError("monthly_conditions.pkl has an unexpected format")
    missing = [f for f in features if f not in ("year", "month") and f not in cond.columns]
    if missing:
        raise ModelUnavailableError(f"monthly_conditions.pkl is missing features: {', '.join(missing)}")
    return arts


def _ensemble_predict(model, X: pd.DataFrame, features: list[str]) -> np.ndarray:
    """Manual StackingRegressor prediction over the already-fitted base estimators.

    Calls each fitted base estimator directly (XGBoost through its Booster, which avoids the
    XGBRegressor/scikit-learn wrapper incompatibility) and feeds the stacked predictions to the
    fitted final estimator. The pickled model is used as-is; nothing is retrained or modified.
    """
    import xgboost  # imported lazily so a missing dependency surfaces as ModelUnavailableError

    if getattr(model, "passthrough", False):
        raise ModelUnavailableError("Stacking models with passthrough=True are not supported")
    named = model.named_estimators_
    xgb_pred = named["xgb"].get_booster().predict(xgboost.DMatrix(X, feature_names=features))
    extra_pred = named["extra"].predict(X)
    gb_pred = named["gb"].predict(X)
    base_predictions = np.column_stack([xgb_pred, extra_pred, gb_pred])
    return model.final_estimator_.predict(base_predictions)


def predict_year(year: int) -> list[float]:
    """Predicted generation (kWh) for months 1..12 of `year`, in one batch call."""
    arts = _artifacts()
    features: list[str] = list(arts["features"])
    cond = arts["monthly_conditions"].set_index("month")
    rows = []
    for month in range(1, 13):
        if month not in cond.index:
            raise ModelUnavailableError(f"No environmental profile for month {month}")
        profile = cond.loc[month]
        rows.append({f: (year if f == "year" else month if f == "month" else float(profile[f])) for f in features})
    try:
        preds = _ensemble_predict(arts["model"], pd.DataFrame(rows)[features], features)
    except Exception as exc:
        logger.exception("Model prediction failed", exc_info=exc)
        raise ModelUnavailableError("The model could not produce a prediction") from exc
    values = [max(0.0, float(p)) for p in preds]
    if len(values) != 12 or not all(math.isfinite(v) for v in values):
        raise ModelUnavailableError("The model returned invalid output")
    return [round(v, 2) for v in values]


def model_info() -> dict:
    arts = _artifacts()
    model = arts["model"]
    base = [type(e).__name__ for _, e in getattr(model, "estimators", [])]
    final = getattr(model, "final_estimator", None)
    return {
        "name": "Stacking Ensemble",
        "implementation": type(model).__name__,
        "base_estimators": base,
        "final_estimator": type(final).__name__ if final is not None else None,
        "features": list(arts["features"]),
        "metrics": _load_metrics(),
    }


def _load_metrics() -> dict | None:
    path = get_settings().model_path / METRICS_FILE
    if not path.is_file():
        return None
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        out = {k: float(raw[k]) for k in ("mae", "rmse", "r2") if raw.get(k) is not None}
    except (OSError, ValueError, TypeError):
        logger.warning("Ignoring unreadable %s", METRICS_FILE)
        return None
    return out or None