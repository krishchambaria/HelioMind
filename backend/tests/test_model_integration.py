"""Integration checks against the REAL trained artifacts (skipped when the .pkl files are not present)."""
import re
import warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import pytest
import xgboost
from fastapi.testclient import TestClient

from app.auth.dependencies import AuthUser, get_current_user
from app.calculations.energy import settle_month
from app.config import get_settings
from app.main import app
from app.ml import loader
from app.services import prediction, prediction_history

BASE = get_settings().model_path
FILES = (loader.MODEL_FILE, loader.CONDITIONS_FILE, loader.FEATURES_FILE)
pytestmark = pytest.mark.skipif(not all((BASE / f).is_file() for f in FILES), reason="model artifacts not present")

VALID = {"year": 2026, "month": 6, "consumption_kwh": 400, "existing_credits": 25, "tariff_per_kwh": 8}


@pytest.fixture(scope="module")
def arts():
    with warnings.catch_warnings():
        warnings.simplefilter("error")  # a scikit-learn/xgboost version-mismatch warning must fail the test
        return {f: joblib.load(BASE / f) for f in FILES}


def reference_frame(arts, year):
    """Independent re-construction of the model input: one row per month from monthly_conditions.pkl."""
    feats, cond = arts[loader.FEATURES_FILE], arts[loader.CONDITIONS_FILE]
    rows = []
    for m in range(1, 13):
        profile = cond[cond["month"] == m].iloc[0]
        rows.append([year if f == "year" else m if f == "month" else profile[f] for f in feats])
    return pd.DataFrame(rows, columns=feats)


def reference_ensemble_predict(model, X, features):
    """Reconstruct the fitted stack without calling the incompatible XGBRegressor wrapper."""
    named = model.named_estimators_
    xgb_values = named["xgb"].get_booster().predict(
        xgboost.DMatrix(X, feature_names=features)
    )
    extra_values = named["extra"].predict(X)
    gb_values = named["gb"].predict(X)
    meta_features = np.column_stack([xgb_values, extra_values, gb_values])
    return model.final_estimator_.predict(meta_features)


# ---- artifacts ----------------------------------------------------------------------------------
def test_all_three_artifacts_load_without_warnings(arts):
    assert type(arts[loader.MODEL_FILE]).__name__ == "StackingRegressor"
    assert isinstance(arts[loader.CONDITIONS_FILE], pd.DataFrame) and isinstance(arts[loader.FEATURES_FILE], list)


def test_model_is_the_trained_stacking_ensemble(arts):
    model = arts[loader.MODEL_FILE]
    assert [type(e).__name__ for _, e in model.estimators] == ["XGBRegressor", "ExtraTreesRegressor", "GradientBoostingRegressor"]
    assert type(model.final_estimator_).__name__ == "Ridge"
    assert hasattr(model, "estimators_")  # fitted


def test_feature_names_and_order_match_the_trained_model(arts):
    feats, model = arts[loader.FEATURES_FILE], arts[loader.MODEL_FILE]
    assert feats == list(model.feature_names_in_) and model.n_features_in_ == len(feats) == 13
    assert feats[:2] == ["year", "month"]
    cond = arts[loader.CONDITIONS_FILE]
    assert sorted(cond["month"]) == list(range(1, 13)) and not cond.isna().any().any()
    assert set(feats) - {"year", "month"} <= set(cond.columns)


def test_feature_order_is_enforced(arts):
    model, feats = arts[loader.MODEL_FILE], arts[loader.FEATURES_FILE]
    with pytest.raises(ValueError):
        model.predict(reference_frame(arts, 2026)[feats[::-1]])


# ---- predictions --------------------------------------------------------------------------------
@pytest.mark.parametrize("year", [2018, 2022, 2026, 2035])
def test_predict_year_matches_independent_model_call(arts, year):
    features = arts[loader.FEATURES_FILE]
    expected = np.maximum(
        reference_ensemble_predict(
            arts[loader.MODEL_FILE], reference_frame(arts, year), features
        ),
        0,
    ).round(2)
    assert prediction.predict_year(year) == pytest.approx(list(expected))


def test_stacking_output_is_ridge_over_base_estimators(arts):
    model, X = arts[loader.MODEL_FILE], reference_frame(arts, 2026)
    features = arts[loader.FEATURES_FILE]
    expected = reference_ensemble_predict(model, X, features)
    actual = prediction._ensemble_predict(model, X, features)
    assert np.allclose(actual, expected)


def test_each_month_uses_its_own_environmental_profile(arts):
    model, cond = arts[loader.MODEL_FILE], arts[loader.CONDITIONS_FILE]
    X = reference_frame(arts, 2026)
    for m in range(1, 13):
        profile = cond[cond["month"] == m].iloc[0]
        for f in arts[loader.FEATURES_FILE][2:]:
            assert X.loc[m - 1, f] == profile[f]
    assert len(set(prediction.predict_year(2026))) > 6  # months differ, i.e. profiles are applied per month


def test_generation_is_finite_non_negative_kwh_within_physical_limit(arts):
    kw = float(arts[loader.CONDITIONS_FILE]["panel_capacity_kw"].iloc[0])
    for year in (2020, 2026, 2040):
        for kwh in prediction.predict_year(year):
            assert 0 <= kwh <= kw * 24 * 31  # cannot exceed continuous full-power output for a month


def test_prediction_is_deterministic():
    assert prediction.predict_year(2026) == prediction.predict_year(2026)


# ---- endpoint with the real model ---------------------------------------------------------------
class FakeSupabase:
    """Minimal in-memory prediction_history table supporting the calls made by prediction_history.py."""

    def __init__(self):
        self.rows: list[dict] = []

    def table(self, _):
        return _Query(self)


class _Query:
    def __init__(self, db):
        self.db, self.filters, self.desc, self.n, self.new, self.start = db, {}, False, None, None, 0

    def select(self, *a, **k): return self
    def eq(self, key, value): self.filters[key] = value; return self
    def order(self, col, desc=False): self.desc = desc; return self
    def limit(self, n): self.n = n; return self
    def range(self, a, b): self.start, self.n = a, b - a + 1; return self
    def insert(self, row): self.new = row; return self

    def execute(self):
        if self.new is not None:
            row = {"id": len(self.db.rows) + 1, "created_at": f"2026-11-01T00:00:{len(self.db.rows):02d}+00:00", **self.new}
            self.db.rows.append(row)
            return type("R", (), {"data": [row]})()
        def value(r, k):  # supports PostgREST's inputs->>kind JSON filter
            col, _, key = k.partition("->>")
            return (r.get(col) or {}).get(key) if key else r.get(col)

        rows = [r for r in self.db.rows if all(value(r, k) == v for k, v in self.filters.items())]
        rows = rows[::-1] if self.desc else rows
        page = rows[self.start :][: self.n] if self.n else rows[self.start :]
        return type("R", (), {"data": page, "count": len(rows)})()


@pytest.fixture
def api(monkeypatch):
    db, current = FakeSupabase(), {"id": "u1"}
    monkeypatch.setattr(prediction_history, "get_supabase", lambda: db)
    app.dependency_overrides[get_current_user] = lambda: AuthUser(id=current["id"], email="a@b.c")
    yield TestClient(app), db, current
    app.dependency_overrides.clear()


@pytest.mark.parametrize("month", range(1, 13))
def test_endpoint_returns_the_trained_models_value_for_every_month(api, month):
    client = api[0]
    body = client.post("/api/v1/predictions/monthly", json={**VALID, "month": month}).json()
    assert body["generation_kwh"] == prediction.predict_year(2026)[month - 1]
    assert body["model"]["implementation"] == "StackingRegressor"
    e = settle_month(body["generation_kwh"], 400, 25, 8)
    assert (body["balance_kwh"], body["credits_remaining"], body["grid_energy_kwh"], body["savings_inr"]) == (
        e.balance_kwh, e.credits_remaining, e.grid_energy_kwh, e.savings_inr)


def test_different_years_go_through_the_model(api):
    client = api[0]
    a = client.post("/api/v1/predictions/monthly", json={**VALID, "year": 2018}).json()["generation_kwh"]
    b = client.post("/api/v1/predictions/monthly", json={**VALID, "year": 2026}).json()["generation_kwh"]
    assert a == prediction.predict_year(2018)[5] and b == prediction.predict_year(2026)[5]


def test_record_is_saved_with_inputs_and_results_and_not_duplicated(api):
    client, db, _ = api
    first = client.post("/api/v1/predictions/monthly", json=VALID).json()
    again = client.post("/api/v1/predictions/monthly", json=VALID).json()  # double submit / retry
    assert first["saved"] and again["saved"] and first["history_id"] == again["history_id"] and len(db.rows) == 1
    stored = db.rows[0]["inputs"]
    assert stored["kind"] == "monthly_prediction" and stored["inputs"]["tariff_per_kwh"] == 8
    assert stored["results"]["generation_kwh"] == first["generation_kwh"] and db.rows[0]["predicted_output"] == first["generation_kwh"]
    client.post("/api/v1/predictions/monthly", json={**VALID, "consumption_kwh": 410})
    assert len(db.rows) == 2


def test_history_is_isolated_per_user_and_shows_model_outputs(api):
    client, db, current = api
    gen = client.post("/api/v1/predictions/monthly", json=VALID).json()["generation_kwh"]
    items = client.get("/api/v1/predictions/history").json()["items"]
    assert len(items) == 1 and items[0]["generation_kwh"] == gen
    current["id"] = "u2"
    assert client.get("/api/v1/predictions/history").json()["items"] == []
    client.post("/api/v1/predictions/monthly", json=VALID)  # same inputs, other user: stored separately
    assert len(db.rows) == 2 and {r["user_id"] for r in db.rows} == {"u1", "u2"}


@pytest.mark.parametrize("patch", [{"month": 0}, {"month": 13}, {"year": 1999}, {"year": 2101}, {"consumption_kwh": -1},
                                   {"existing_credits": -1}, {"tariff_per_kwh": 0}, {"year": "abc"}, {"month": 6.5},
                                   {"consumption_kwh": "nan"}, {"tariff_per_kwh": "inf"}])
def test_invalid_inputs_are_rejected_before_the_model_or_db(api, patch):
    client, db, _ = api
    assert client.post("/api/v1/predictions/monthly", json={**VALID, **patch}).status_code == 422
    assert db.rows == []


# ---- frontend <-> backend contract (static, executed) --------------------------------------------
FRONTEND = Path(__file__).resolve().parents[2] / "frontend" / "src"


@pytest.mark.skipif(not FRONTEND.is_dir(), reason="frontend sources not present")
def test_frontend_reads_only_fields_the_endpoint_returns(api):
    client = api[0]
    body = client.post("/api/v1/predictions/monthly", json=VALID).json()
    used = set()
    for f in (FRONTEND / "ml-prediction").glob("*.jsx"):
        used |= set(re.findall(r"\bresult\??\.(\w+)", f.read_text(encoding="utf-8")))
    used.discard("")
    assert used and used <= set(body), f"fields read by the UI but not returned: {used - set(body)}"
    hist = client.get("/api/v1/predictions/history").json()["items"][0]
    cols = set()
    text = (FRONTEND / "ml-prediction" / "PredictionHistory.jsx").read_text(encoding="utf-8")
    cols |= set(re.findall(r"\b(?:r|row|item|h)\.(\w+)", text))
    assert cols <= set(hist) | {"map", "key"}, cols - set(hist)


@pytest.mark.skipif(not FRONTEND.is_dir(), reason="frontend sources not present")
def test_frontend_service_paths_exist_on_the_backend():
    paths = re.findall(r"['`](/predictions/[\w\-/]+)", (FRONTEND / "services" / "predictionService.js").read_text(encoding="utf-8"))
    routes = set(app.openapi()["paths"])
    assert paths and all(f"/api/v1{p}" in routes for p in paths)
