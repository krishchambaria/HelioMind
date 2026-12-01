import pytest
from fastapi.testclient import TestClient

from app.auth.dependencies import AuthUser, get_current_user
from app.main import app
from app.services import analytics, energy_credits
from app.services import savings as savings_svc

API = "/api/v1/analytics"


def srow(uid, period, gen, cons, grid, direct, credit, used=0, earned=0, tariff=8):
    return {"id": hash((uid, period)) % 10**6, "user_id": uid, "recorded_at": "2026-04-01T00:00:00+00:00",
            "billing_period": period, "generation_kwh": gen, "consumption_kwh": cons, "direct_solar_kwh": min(gen, cons),
            "credits_used": used, "credits_earned": earned, "grid_energy_kwh": grid, "tariff_per_kwh": tariff,
            "direct_savings_inr": direct, "credit_savings_inr": credit, "amount_saved": direct + credit,
            "energy_saved_kwh": 0, "basis": "calculated"}


def lrow(uid, tx_type, points, period):
    return {"id": 1, "user_id": uid, "type": tx_type, "points": points, "billing_period": period,
            "created_at": f"{period}T00:00:00+00:00"}


@pytest.fixture
def env(monkeypatch):
    data = {"savings": [], "ledger": []}
    current = {"id": "u1"}
    monkeypatch.setattr(savings_svc, "fetch_all", lambda uid: [r for r in data["savings"] if r["user_id"] == uid])
    monkeypatch.setattr(energy_credits, "fetch_ledger", lambda uid: [r for r in data["ledger"] if r["user_id"] == uid])
    app.dependency_overrides[get_current_user] = lambda: AuthUser(id=current["id"], email="a@b.c")
    yield TestClient(app), data, current
    app.dependency_overrides.clear()


def seed(data):
    # Jan surplus +100 credits, Feb deficit covered by 50 credits, Mar deficit 150 (50 credits + 100 grid); 2025-12 grid-only
    data["savings"] += [
        srow("u1", "2025-12-01", 500, 600, 100, 4000, 0),
        srow("u1", "2026-01-01", 500, 400, 0, 3200, 0, earned=100),
        srow("u1", "2026-02-01", 300, 350, 0, 2400, 400, used=50),
        srow("u1", "2026-03-01", 300, 450, 100, 2400, 400, used=50),
    ]
    data["ledger"] += [lrow("u1", "earned", 100, "2026-01-01"), lrow("u1", "used", 50, "2026-02-01"), lrow("u1", "used", 50, "2026-03-01")]


def test_empty_state_has_no_values(env):
    client, _, _ = env
    s = client.get(f"{API}/summary").json()
    assert s["months_count"] == 0 and s["generation_kwh"] is None and s["savings_inr"] is None
    assert s["credits_earned"] is None and s["credits_remaining"] is None and s["energy_covered_pct"] is None
    assert client.get(f"{API}/monthly").json() == {"months": []}
    assert client.get(f"{API}/yearly").json() == {"years": []}
    r = client.get(f"{API}/reports").json()
    assert r["monthly"] == [] and r["totals"]["generation_kwh"] is None


def test_summary_totals_and_labels(env):
    client, data, _ = env
    seed(data)
    s = client.get(f"{API}/summary").json()
    assert (s["generation_kwh"], s["consumption_kwh"], s["net_balance_kwh"]) == (1600, 1800, -200)
    assert (s["surplus_kwh"], s["deficit_kwh"], s["grid_energy_kwh"]) == (100, 300, 200)
    assert s["savings_inr"] == 12800 == s["direct_savings_inr"] + s["credit_savings_inr"]
    assert (s["credits_earned"], s["credits_used"], s["credits_remaining"]) == (100, 100, 0)
    assert s["energy_covered_pct"] == 88.89
    assert s["generation_source"] == "ml_predicted" and s["measured_generation_kwh"] is None
    assert s["savings_basis"] == "calculated" and (s["first_period"], s["last_period"]) == ("Dec 2025", "Mar 2026")


def test_monthly_points_and_credit_balance(env):
    client, data, _ = env
    seed(data)
    m = client.get(f"{API}/monthly").json()["months"]
    assert [p["month"] for p in m] == ["2025-12", "2026-01", "2026-02", "2026-03"]
    assert [p["credits_balance"] for p in m] == [0, 100, 50, 0]
    jan, feb = m[1], m[2]
    assert (jan["surplus_kwh"], jan["deficit_kwh"], jan["credits_earned"]) == (100, 0, 100)
    assert (feb["surplus_kwh"], feb["deficit_kwh"], feb["credits_used"], feb["savings_inr"]) == (0, 50, 50, 2800)


def test_credit_only_month_has_no_invented_energy_values(env):
    client, data, _ = env
    data["ledger"].append(lrow("u1", "earned", 40, "2026-05-01"))
    p = client.get(f"{API}/monthly").json()["months"][0]
    assert not p["has_savings_record"] and p["credits_earned"] == 40 and p["credits_balance"] == 40
    assert p["generation_kwh"] is None and p["savings_inr"] is None and p["grid_energy_kwh"] is None
    s = client.get(f"{API}/summary").json()
    assert s["months_count"] == 0 and s["generation_kwh"] is None and s["credits_remaining"] == 40


def test_savings_months_without_ledger_report_credits_as_missing(env):
    client, data, _ = env
    data["savings"].append(srow("u1", "2026-01-01", 500, 600, 100, 4000, 0))
    s = client.get(f"{API}/summary").json()
    assert s["savings_inr"] == 4000 and s["credits_earned"] is None and s["credits_remaining"] is None
    assert client.get(f"{API}/monthly").json()["months"][0]["credits_balance"] is None


def test_yearly(env):
    client, data, _ = env
    seed(data)
    y = {r["year"]: r for r in client.get(f"{API}/yearly").json()["years"]}
    assert y[2025]["months_count"] == 1 and y[2025]["savings_inr"] == 4000 and y[2025]["credits_closing_balance"] == 0
    assert (y[2026]["generation_kwh"], y[2026]["consumption_kwh"], y[2026]["grid_energy_kwh"]) == (1100, 1200, 100)
    assert (y[2026]["savings_inr"], y[2026]["credits_earned"], y[2026]["credits_used"]) == (8800, 100, 100)
    assert y[2026]["energy_covered_pct"] == 91.67


def test_date_range_filtering_and_reports(env):
    client, data, _ = env
    seed(data)
    p = {"start_date": "2026-02-10", "end_date": "2026-03-01"}
    assert [m["month"] for m in client.get(f"{API}/monthly", params=p).json()["months"]] == ["2026-02", "2026-03"]
    s = client.get(f"{API}/summary", params=p).json()
    assert (s["savings_inr"], s["months_count"], s["credits_remaining"]) == (5600, 2, 0)
    assert client.get(f"{API}/yearly", params={"start_date": "2026-01-01"}).json()["years"][0]["year"] == 2026
    r = client.get(f"{API}/reports", params={"period": "yearly", **p}).json()
    assert r["period"] == "yearly" and r["monthly"] is None and r["yearly"][0]["months_count"] == 2
    assert (r["start"], r["end"]) == ("2026-02", "2026-03") and len(r["notes"]) == 3
    rm = client.get(f"{API}/reports", params={"period": "monthly"}).json()
    assert rm["yearly"] is None and len(rm["monthly"]) == 4
    assert client.get(f"{API}/monthly", params={"start_date": "2030-01-01"}).json()["months"] == []


@pytest.mark.parametrize("params", [{"start_date": "2026-05-01", "end_date": "2026-01-01"}, {"start_date": "bogus"}])
def test_invalid_range(env, params):
    for path in ("summary", "monthly", "yearly", "reports"):
        assert env[0].get(f"{API}/{path}", params=params).status_code == 422
    assert env[0].get(f"{API}/reports", params={"period": "weekly"}).status_code == 422


def test_user_isolation(env):
    client, data, current = env
    seed(data)
    current["id"] = "u2"
    assert client.get(f"{API}/summary").json()["months_count"] == 0
    assert client.get(f"{API}/monthly").json()["months"] == []
    assert client.get(f"{API}/summary").json()["credits_remaining"] is None


def test_requires_authentication():
    app.dependency_overrides.clear()
    client = TestClient(app)
    for path in ("summary", "monthly", "yearly", "reports"):
        assert client.get(f"{API}/{path}").status_code == 401


def test_no_double_counting_between_sources(env):
    client, data, _ = env
    seed(data)
    # savings records also store credits_used/earned; analytics must take credits from the ledger only
    data["savings"][2]["credits_used"] = 999
    assert client.get(f"{API}/summary").json()["credits_used"] == 100
