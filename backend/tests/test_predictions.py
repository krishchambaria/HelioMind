import pytest
from fastapi.testclient import TestClient

from app.auth.dependencies import AuthUser, get_current_user
from app.calculations.energy import settle_month
from app.config import get_settings
from app.main import app
from app.ml import loader
from app.services import prediction, prediction_history

ARTIFACTS = get_settings().model_path
HAS_MODEL = all((ARTIFACTS / f).is_file() for f in (loader.MODEL_FILE, loader.CONDITIONS_FILE, loader.FEATURES_FILE))
needs_model = pytest.mark.skipif(not HAS_MODEL, reason="model artifacts not present")

VALID = {"year": 2026, "month": 6, "consumption_kwh": 400, "existing_credits": 25, "tariff_per_kwh": 8}


@pytest.fixture
def client(monkeypatch):
    store: list[dict] = []

    def fake_save(user_id, inputs, results):
        store.append({"id": len(store) + 1, "inputs": inputs, "results": results})
        return {"id": len(store)}

    monkeypatch.setattr(prediction_history, "save_prediction", fake_save)
    app.dependency_overrides[get_current_user] = lambda: AuthUser(id="u1", email="a@b.c")
    yield TestClient(app), store
    app.dependency_overrides.clear()


# ---- energy-management calculations -------------------------------------------------------------
def test_surplus_banks_credits():
    s = settle_month(500, 400, 10, 8)
    assert (s.balance_status, s.balance_kwh) == ("surplus", 100)
    assert (s.credits_earned, s.credits_used, s.credits_remaining) == (100, 0, 110)
    assert s.grid_energy_kwh == 0
    assert s.savings_inr == 400 * 8


def test_deficit_uses_credits_then_grid():
    s = settle_month(300, 400, 40, 8)
    assert s.balance_status == "deficit"
    assert (s.credits_used, s.credits_remaining, s.grid_energy_kwh) == (40, 0, 60)
    assert s.savings_inr == (300 + 40) * 8


def test_deficit_fully_covered_by_credits():
    s = settle_month(300, 400, 500, 10)
    assert (s.credits_used, s.credits_remaining, s.grid_energy_kwh) == (100, 400, 0)


def test_balanced_and_zero_values():
    assert settle_month(400, 400, 5, 8).balance_status == "balanced"
    s = settle_month(0, 0, 0, 8)
    assert s.savings_inr == 0 and s.grid_energy_kwh == 0


def test_negative_values_rejected():
    with pytest.raises(ValueError):
        settle_month(-1, 10, 0, 8)


# ---- model loading ------------------------------------------------------------------------------
@needs_model
def test_model_loads_as_stacking_ensemble():
    info = prediction.model_info()
    assert info["name"] == "Stacking Ensemble"
    assert info["implementation"] == "StackingRegressor"
    assert "year" in info["features"] and "month" in info["features"]
    assert info["metrics"] is None  # no real evaluation results are bundled


@needs_model
def test_predict_year_returns_twelve_positive_values():
    values = prediction.predict_year(2026)
    assert len(values) == 12 and all(v > 0 for v in values)


# ---- endpoint -----------------------------------------------------------------------------------
@needs_model
def test_monthly_endpoint_success_and_persistence(client):
    c, store = client
    res = c.post("/api/v1/predictions/monthly", json=VALID)
    assert res.status_code == 200
    body = res.json()
    assert body["model"]["name"] == "Stacking Ensemble"
    assert len(body["monthly_trend"]) == 12
    assert body["generation_kwh"] == body["monthly_trend"][5]["generation_kwh"]
    assert body["saved"] is True and body["history_id"] == 1 and len(store) == 1
    expected = settle_month(body["generation_kwh"], 400, 25, 8)
    assert body["credits_remaining"] == expected.credits_remaining
    assert body["savings_inr"] == expected.savings_inr
    assert body["grid_energy_kwh"] == expected.grid_energy_kwh


@needs_model
def test_prediction_survives_history_store_failure(client, monkeypatch):
    c, _ = client

    def boom(*a, **k):
        raise RuntimeError("db down")

    monkeypatch.setattr(prediction_history, "save_prediction", boom)
    res = c.post("/api/v1/predictions/monthly", json=VALID)
    assert res.status_code == 200
    assert res.json()["saved"] is False and res.json()["warning"]


@pytest.mark.parametrize(
    "patch",
    [
        {"month": 0}, {"month": 13}, {"year": 1999}, {"year": 2101},
        {"consumption_kwh": -1}, {"existing_credits": -5}, {"tariff_per_kwh": 0},
        {"tariff_per_kwh": -2}, {"consumption_kwh": "abc"}, {"tariff_per_kwh": None},
    ],
)
def test_invalid_inputs_rejected(client, patch):
    c, store = client
    res = c.post("/api/v1/predictions/monthly", json={**VALID, **patch})
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "validation_error"
    assert store == []


def test_missing_field_rejected(client):
    c, _ = client
    body = {k: v for k, v in VALID.items() if k != "year"}
    assert c.post("/api/v1/predictions/monthly", json=body).status_code == 422


def test_requires_authentication():
    app.dependency_overrides.clear()
    res = TestClient(app).post("/api/v1/predictions/monthly", json=VALID)
    assert res.status_code == 401


def test_missing_model_files_return_503(client, monkeypatch):
    c, store = client

    def missing():
        raise FileNotFoundError("solar_stacking_model.pkl")

    monkeypatch.setattr(prediction, "load_artifacts", missing)
    for call in (
        lambda: c.post("/api/v1/predictions/monthly", json=VALID),
        lambda: c.get("/api/v1/predictions/model-info"),
    ):
        res = call()
        assert res.status_code == 503
        assert res.json()["error"]["message"] == "The prediction model is currently unavailable"
    assert store == []


def test_history_endpoint_maps_and_filters_rows(client, monkeypatch):
    c, _ = client

    class Res:
        data = [
            {"id": 2, "created_at": "2026-10-02T10:00:00+00:00", "inputs": {
                "kind": "monthly_prediction",
                "inputs": {"year": 2026, "month": 6, "tariff_per_kwh": 8},
                "results": {"generation_kwh": 640.9, "consumption_kwh": 400, "balance_kwh": 240.9,
                            "credits_remaining": 265.9, "savings_inr": 3200}}},
            {"id": 1, "created_at": "2026-10-01T10:00:00+00:00", "inputs": {"something": "else"}},
        ]

    class Q:
        def __getattr__(self, _):
            return lambda *a, **k: self

        def execute(self):
            return Res()

    class Sb:
        def table(self, _):
            return Q()

    monkeypatch.setattr(prediction_history, "get_supabase", lambda: Sb())
    res = c.get("/api/v1/predictions/history")
    assert res.status_code == 200
    items = res.json()["items"]
    assert len(items) == 1 and items[0]["month"] == 6 and items[0]["savings_inr"] == 3200


def test_history_store_failure_returns_503(client, monkeypatch):
    c, _ = client
    monkeypatch.setattr(prediction_history, "get_supabase", lambda: (_ for _ in ()).throw(RuntimeError("x")))
    assert c.get("/api/v1/predictions/history").status_code == 503


# ---- latest prediction (Dashboard) ---------------------------------------------------------------
def _stored_row(**over):
    row = {
        "id": 7,
        "created_at": "2026-11-20T09:30:00+00:00",
        "inputs": {
            "kind": "monthly_prediction",
            "inputs": {"year": 2026, "month": 6, "consumption_kwh": 400, "existing_credits": 25, "tariff_per_kwh": 8},
            "results": {
                "year": 2026, "month": 6, "generation_kwh": 640.9, "consumption_kwh": 400, "balance_kwh": 240.9,
                "balance_status": "surplus", "credits_earned": 240.9, "credits_used": 0,
                "credits_remaining": 265.9, "grid_energy_kwh": 0, "savings_inr": 3200,
            },
        },
    }
    row.update(over)
    return row


class _Recorder:
    """Fake Supabase client that records every chained call and returns the given rows."""

    def __init__(self, rows):
        self.rows, self.calls = rows, []

    def table(self, name):
        self.calls.append(("table", name))
        return self

    def __getattr__(self, name):
        def call(*a, **k):
            self.calls.append((name, a))
            return self

        return call

    def execute(self):
        class Res:
            pass

        r = Res()
        r.data = self.rows
        return r


def test_latest_returns_saved_inputs_and_outputs_for_this_user_only(client, monkeypatch):
    c, _ = client
    sb = _Recorder([_stored_row()])
    monkeypatch.setattr(prediction_history, "get_supabase", lambda: sb)
    res = c.get("/api/v1/predictions/latest")
    assert res.status_code == 200
    item = res.json()["item"]
    assert (item["year"], item["month"], item["consumption_kwh"]) == (2026, 6, 400)
    assert (item["existing_credits"], item["tariff_per_kwh"]) == (25, 8)
    assert (item["generation_kwh"], item["savings_inr"], item["credits_remaining"]) == (640.9, 3200, 265.9)
    assert item["created_at"].startswith("2026-11-20")
    assert "credits_earned" not in item
    assert ("eq", ("user_id", "u1")) in sb.calls
    assert ("order", ("created_at",)) in [(n, a[:1]) for n, a in sb.calls if n == "order"]
    assert ("limit", (1,)) in sb.calls


def test_latest_is_null_when_user_has_no_prediction(client, monkeypatch):
    c, _ = client
    monkeypatch.setattr(prediction_history, "get_supabase", lambda: _Recorder([]))
    res = c.get("/api/v1/predictions/latest")
    assert res.status_code == 200 and res.json() == {"item": None}


def test_latest_incomplete_record_is_an_error_not_an_empty_state(client, monkeypatch):
    c, _ = client
    bad = _stored_row()
    del bad["inputs"]["results"]["generation_kwh"]
    monkeypatch.setattr(prediction_history, "get_supabase", lambda: _Recorder([bad]))
    assert c.get("/api/v1/predictions/latest").status_code == 503


def test_latest_store_failure_returns_503(client, monkeypatch):
    c, _ = client
    monkeypatch.setattr(prediction_history, "get_supabase", lambda: (_ for _ in ()).throw(RuntimeError("x")))
    assert c.get("/api/v1/predictions/latest").status_code == 503


def test_latest_requires_authentication():
    app.dependency_overrides.clear()
    assert TestClient(app).get("/api/v1/predictions/latest").status_code == 401
