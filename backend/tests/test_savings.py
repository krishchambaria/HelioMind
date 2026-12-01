from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.auth.dependencies import AuthUser, get_current_user
from app.main import app
from app.services import energy_credits, prediction
from app.services import savings as svc

API = "/api/v1/savings"


class FakeStore:
    """In-memory stand-in for savings_history; mirrors record_savings() (idempotent per user + period)."""

    def __init__(self):
        self.rows: list[dict] = []

    def fetch_all(self, user_id):
        return [r for r in self.rows if r["user_id"] == user_id and r.get("billing_period")]

    def find(self, user_id, period):
        return next((r for r in self.fetch_all(user_id) if r["billing_period"] == period.isoformat()), None)

    def record(self, user_id, period, v):
        existing = self.find(user_id, period)
        if existing:
            return {"duplicate": True, "record": existing}
        row = {"id": len(self.rows) + 1, "user_id": user_id, "recorded_at": datetime.now(timezone.utc).isoformat(),
               "billing_period": period.isoformat(), "basis": "calculated", **v}
        self.rows.append(row)
        return {"duplicate": False, "record": row}


def tx(user, tx_type, points, period):
    return {"id": len(period) + int(points), "user_id": user, "type": tx_type, "points": points,
            "billing_period": period, "created_at": "2026-01-01T00:00:00+00:00"}


@pytest.fixture
def env(monkeypatch):
    store, ledger = FakeStore(), []
    gen, current = {"kwh": 500.0}, {"id": "u1"}
    monkeypatch.setattr(svc, "fetch_all", store.fetch_all)
    monkeypatch.setattr(svc, "find_record", store.find)
    monkeypatch.setattr(svc, "record_savings", store.record)
    monkeypatch.setattr(energy_credits, "fetch_ledger", lambda uid: [r for r in ledger if r["user_id"] == uid])
    monkeypatch.setattr(prediction, "predict_year", lambda year: [gen["kwh"]] * 12)
    app.dependency_overrides[get_current_user] = lambda: AuthUser(id=current["id"], email="a@b.c")
    yield TestClient(app), store, ledger, gen, current
    app.dependency_overrides.clear()


def calc(client, month, usage, tariff=8, year=2026):
    return client.post(f"{API}/calculate", json={"year": year, "month": month, "consumption_kwh": usage, "tariff_per_kwh": tariff})


def seed_three_months(env):
    """Jan surplus (+100 credits), Feb deficit covered by credits, Mar deficit partly from grid."""
    client, _, ledger, gen, _ = env
    ledger += [tx("u1", "earned", 100, "2026-01-01"), tx("u1", "used", 50, "2026-02-01"), tx("u1", "used", 50, "2026-03-01")]
    assert calc(client, 1, 400).status_code == 200
    gen["kwh"] = 300.0
    assert calc(client, 2, 350).status_code == 200
    assert calc(client, 3, 450).status_code == 200


def test_surplus_savings_are_direct_solar_only(env):
    client, _, ledger, _, _ = env
    ledger.append(tx("u1", "earned", 100, "2026-01-01"))
    b = calc(client, 1, 400).json()
    r = b["record"]
    assert not b["duplicate"] and r["basis"] == "calculated"
    assert (r["savings_inr"], r["direct_savings_inr"], r["credit_savings_inr"]) == (3200, 3200, 0)  # surplus not valued
    assert (r["credits_earned"], r["grid_energy_kwh"], r["grid_energy_avoided_kwh"]) == (100, 0, 400)


def test_credits_cover_deficit(env):
    seed_three_months(env)
    h = {r["label"]: r for r in env[0].get(f"{API}/history").json()["items"]}
    feb = h["Feb 2026"]
    assert (feb["savings_inr"], feb["credit_savings_inr"], feb["direct_savings_inr"]) == (2800, 400, 2400)
    assert (feb["credits_used"], feb["grid_energy_kwh"], feb["grid_cost_inr"]) == (50, 0, 0)
    mar = h["Mar 2026"]
    assert (mar["savings_inr"], mar["grid_energy_kwh"], mar["grid_cost_inr"]) == (2800, 100, 800)
    assert mar["cost_without_solar_inr"] == 3600 and mar["savings_inr"] + mar["grid_cost_inr"] == 3600


def test_no_credits_available(env):
    client, _, _, gen, current = env
    current["id"] = "u2"
    gen["kwh"] = 100.0
    r = calc(client, 1, 300).json()["record"]
    assert (r["credits_used"], r["grid_energy_kwh"], r["savings_inr"], r["credit_savings_inr"]) == (0, 200, 800, 0)


def test_zero_generation_and_zero_consumption(env):
    client, store, _, gen, _ = env
    gen["kwh"] = 0.0
    r = calc(client, 1, 0).json()["record"]
    assert (r["savings_inr"], r["grid_energy_kwh"], r["grid_energy_avoided_kwh"]) == (0, 0, 0)
    assert len(store.rows) == 1
    s = client.get(f"{API}/summary").json()
    assert s["total_savings"] == 0 and s["record_count"] == 1


def test_different_tariffs(env):
    client, _, _, _, _ = env
    assert calc(client, 1, 600, tariff=6).json()["record"]["savings_inr"] == 3000
    assert calc(client, 2, 600, tariff=10).json()["record"]["savings_inr"] == 5000
    assert calc(client, 3, 600, tariff=7.5).json()["record"]["savings_inr"] == 3750


def test_duplicate_calculation_creates_one_record(env):
    client, store, _, _, _ = env
    first = calc(client, 4, 600).json()
    again = calc(client, 4, 600).json()
    other_inputs = calc(client, 4, 100, tariff=20).json()
    assert not first["duplicate"] and again["duplicate"] and other_inputs["duplicate"]
    assert other_inputs["record"]["id"] == first["record"]["id"] and other_inputs["record"]["savings_inr"] == 4000
    assert len(store.rows) == 1


def test_user_isolation(env):
    client, store, _, _, current = env
    calc(client, 1, 600)
    current["id"] = "u2"
    assert client.get(f"{API}/summary").json()["record_count"] == 0
    assert client.get(f"{API}/history").json()["items"] == []
    assert client.get(f"{API}/monthly").json()["months"] == []
    assert not calc(client, 1, 600).json()["duplicate"]  # same period, other user
    assert len(store.rows) == 2
    current["id"] = "u1"
    assert client.get(f"{API}/history").json()["total"] == 1


def test_credits_must_be_settled_first_and_match_ledger(env):
    client, store, ledger, _, _ = env
    r = calc(client, 1, 400)  # surplus but no ledger row
    assert r.status_code == 409 and "Energy Credits" in r.json()["error"]["message"] and store.rows == []
    ledger.append(tx("u1", "earned", 60, "2026-01-01"))  # ledger settled with different inputs
    assert calc(client, 1, 400).status_code == 409 and store.rows == []
    ledger.append(tx("u1", "earned", 5, "2026-02-01"))  # balanced month must not have a ledger row
    assert calc(client, 2, 500).status_code == 409


def test_summary_monthly_history_and_no_double_counting(env):
    seed_three_months(env)
    client = env[0]
    s = client.get(f"{API}/summary").json()
    assert s["total_savings"] == 8800 == s["direct_solar_savings"] + s["credit_savings"]
    assert (s["direct_solar_savings"], s["credit_savings"], s["credits_used"]) == (8000, 800, 100)
    assert (s["grid_energy_avoided_kwh"], s["remaining_grid_kwh"], s["estimated_grid_cost"]) == (1100, 100, 800)
    assert s["cost_without_solar"] == 9600 and s["basis"] == "calculated" and s["verified_bill_savings"] is None
    assert s["cumulative_savings"] == 8800 and s["available_years"] == [2026]
    m = client.get(f"{API}/monthly").json()["months"]
    assert [p["cumulative_savings_inr"] for p in m] == [3200, 6000, 8800]
    assert [p["label"] for p in m] == ["Jan 2026", "Feb 2026", "Mar 2026"]


def test_this_month_uses_calendar_month(env):
    seed_three_months(env)
    rows = env[1].fetch_all("u1")
    assert svc.summarize(rows, None, now=datetime(2026, 3, 15, tzinfo=timezone.utc))["this_month_savings"] == 2800
    s = svc.summarize(rows, None, now=datetime(2026, 7, 1, tzinfo=timezone.utc))
    assert s["this_month_savings"] is None and s["current_month_label"] == "Jul 2026"


def test_year_and_month_filters(env):
    seed_three_months(env)
    client = env[0]
    env[3]["kwh"] = 500.0
    assert calc(client, 12, 600, year=2025).status_code == 200  # grid-only month, 500 kWh x 8
    assert client.get(f"{API}/summary").json()["total_savings"] == 12800
    s26 = client.get(f"{API}/summary", params={"year": 2026}).json()
    assert (s26["total_savings"], s26["cumulative_savings"], s26["record_count"]) == (8800, 12800, 3)
    s25 = client.get(f"{API}/summary", params={"year": 2025}).json()
    assert (s25["total_savings"], s25["cumulative_savings"]) == (4000, 4000)
    assert client.get(f"{API}/summary", params={"year": 2030}).json()["total_savings"] is None
    h = client.get(f"{API}/history", params={"year": 2026, "month": 2}).json()
    assert h["total"] == 1 and h["items"][0]["label"] == "Feb 2026"
    assert client.get(f"{API}/history", params={"limit": 2}).json()["total"] == 4
    assert [p["month"] for p in client.get(f"{API}/monthly", params={"year": 2026}).json()["months"]] == ["2026-01", "2026-02", "2026-03"]
    assert client.get(f"{API}/monthly", params={"year": 2026}).json()["months"][0]["cumulative_savings_inr"] == 7200


def test_missing_data_is_null_not_invented(env):
    client, store, _, _, _ = env
    store.rows.append({"id": 99, "user_id": "u1", "billing_period": None, "amount_saved": 999})  # legacy row
    s = client.get(f"{API}/summary").json()
    assert s["record_count"] == 0 and s["total_savings"] is None and s["cumulative_savings"] is None
    assert s["this_month_savings"] is None and s["grid_energy_avoided_kwh"] is None and s["available_years"] == []
    assert client.get(f"{API}/history").json()["items"] == []


@pytest.mark.parametrize(
    "payload",
    [
        {"year": 2026, "month": 13, "consumption_kwh": 1, "tariff_per_kwh": 8},
        {"year": 1999, "month": 1, "consumption_kwh": 1, "tariff_per_kwh": 8},
        {"year": 2026, "month": 1, "consumption_kwh": -1, "tariff_per_kwh": 8},
        {"year": 2026, "month": 1, "consumption_kwh": "abc", "tariff_per_kwh": 8},
        {"year": 2026, "month": 1, "consumption_kwh": 1, "tariff_per_kwh": 0},
        {"year": 2026, "month": 1, "consumption_kwh": 1, "tariff_per_kwh": 1001},
        {"year": 2026, "month": 1, "consumption_kwh": 1},  # tariff is never defaulted
        {"year": 2026, "month": 1, "tariff_per_kwh": 8},
    ],
)
def test_invalid_input_rejected(env, payload):
    assert env[0].post(f"{API}/calculate", json=payload).status_code == 422
    assert env[1].rows == []


@pytest.mark.parametrize("params", [{"limit": 0}, {"limit": 101}, {"offset": -1}, {"month": 3}, {"year": 1999}, {"year": 2026, "month": 13}])
def test_invalid_query_params(env, params):
    assert env[0].get(f"{API}/history", params=params).status_code == 422


def test_requires_authentication():
    app.dependency_overrides.clear()
    client = TestClient(app)
    for path in ("summary", "history", "monthly"):
        assert client.get(f"{API}/{path}").status_code == 401
    assert client.post(f"{API}/calculate", json={"year": 2026, "month": 1, "consumption_kwh": 1, "tariff_per_kwh": 8}).status_code == 401


def test_model_unavailable_maps_to_503(env, monkeypatch):
    def boom(year):
        raise prediction.ModelUnavailableError("x")

    monkeypatch.setattr(prediction, "predict_year", boom)
    assert calc(env[0], 1, 100).status_code == 503 and env[1].rows == []
