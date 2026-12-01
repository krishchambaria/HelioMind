from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.auth.dependencies import AuthUser, get_current_user
from app.main import app
from app.services import energy_credits as svc
from app.services import prediction

API = "/api/v1/credits"


class FakeLedger:
    """In-memory stand-in for the DB; mirrors the semantics of record_credit_transaction()."""

    def __init__(self):
        self.rows: list[dict] = []
        self.stale_reads = 0  # simulate a concurrent write between balance read and record

    def fetch(self, user_id):
        return [r for r in self.rows if r["user_id"] == user_id]

    def find(self, user_id, period):
        return next((r for r in self.fetch(user_id) if r["billing_period"] == period.isoformat()), None)

    def record(self, user_id, *, tx_type, credits, energy_kwh, period, prediction_id, description, expected_balance):
        if self.stale_reads:
            self.stale_reads -= 1
            self.rows.append(self._row(user_id, "earned", 1.0, 1.0, "2000-01-01", "concurrent"))
            raise svc.BalanceChanged()
        existing = self.find(user_id, period)
        balance = svc.balance_of(self.fetch(user_id))
        if existing:
            return {"duplicate": True, "transaction": existing, "balance": balance}
        if round(expected_balance, 2) != round(balance, 2):
            raise svc.BalanceChanged()
        if tx_type == "used" and credits > balance:
            raise svc.CreditError(409, "Insufficient credit balance")
        row = self._row(user_id, tx_type, credits, energy_kwh, period.isoformat(), description)
        self.rows.append(row)
        return {"duplicate": False, "transaction": row, "balance": svc.balance_of(self.fetch(user_id))}

    def _row(self, user_id, tx_type, credits, energy, period, description):
        n = len(self.rows) + 1
        return {
            "id": n, "user_id": user_id, "created_at": datetime.now(timezone.utc).isoformat(),
            "type": tx_type, "points": credits, "energy_kwh": energy, "billing_period": period,
            "prediction_id": None, "description": description,
        }

    def list(self, user_id, limit, offset, tx_type):
        rows = [r for r in reversed(self.fetch(user_id)) if tx_type in (None, r["type"])]
        return rows[offset: offset + limit], len(rows)


@pytest.fixture
def env(monkeypatch):
    ledger = FakeLedger()
    gen = {"kwh": 500.0}
    current = {"id": "u1"}
    monkeypatch.setattr(svc, "fetch_ledger", ledger.fetch)
    monkeypatch.setattr(svc, "find_by_period", ledger.find)
    monkeypatch.setattr(svc, "record_transaction", ledger.record)
    monkeypatch.setattr(svc, "list_rows", ledger.list)
    monkeypatch.setattr(prediction, "predict_year", lambda year: [gen["kwh"]] * 12)
    app.dependency_overrides[get_current_user] = lambda: AuthUser(id=current["id"], email="a@b.c")
    yield TestClient(app), ledger, gen, current
    app.dependency_overrides.clear()


def process(client, month, usage, **extra):
    return client.post(f"{API}/process", json={"year": 2026, "month": month, "consumption_kwh": usage, **extra})


def test_surplus_earns_credits(env):
    client, ledger, _, _ = env
    r = process(client, 1, 400)
    assert r.status_code == 200
    body = r.json()
    assert body["recorded"] and not body["duplicate"]
    assert body["settlement"]["credits_earned"] == 100
    assert body["transaction"]["type"] == "earned" and body["transaction"]["credits"] == 100
    assert body["transaction"]["energy_kwh"] == 100 and body["balance"] == 100
    assert body["transaction"]["billing_period"] == "2026-01-01"


def test_deficit_uses_credits_and_remaining_grid(env):
    client, _, gen, _ = env
    process(client, 1, 400)  # +100
    gen["kwh"] = 300.0
    body = process(client, 2, 350).json()  # deficit 50, covered fully
    assert body["transaction"]["type"] == "used" and body["transaction"]["credits"] == 50
    assert body["settlement"]["grid_energy_kwh"] == 0 and body["balance"] == 50
    body = process(client, 3, 450).json()  # deficit 150, only 50 available
    assert body["transaction"]["credits"] == 50 and body["settlement"]["grid_energy_kwh"] == 100
    assert body["balance"] == 0


def test_insufficient_balance_records_nothing(env):
    client, ledger, gen, _ = env
    gen["kwh"] = 100.0
    body = process(client, 1, 300).json()
    assert not body["recorded"] and body["transaction"] is None
    assert body["settlement"]["credits_used"] == 0 and body["settlement"]["grid_energy_kwh"] == 200
    assert ledger.rows == [] and body["balance"] == 0


def test_balanced_month_records_nothing(env):
    client, ledger, _, _ = env
    body = process(client, 1, 500).json()
    assert not body["recorded"] and body["settlement"]["balance_status"] == "balanced"
    assert ledger.rows == []


def test_repeated_request_is_idempotent(env):
    client, ledger, _, _ = env
    first = process(client, 4, 400).json()
    second = process(client, 4, 400).json()
    third = process(client, 4, 100).json()  # different usage, same period: still not re-settled
    assert second["duplicate"] and third["duplicate"]
    assert second["transaction"]["id"] == first["transaction"]["id"]
    assert len(ledger.rows) == 1 and third["balance"] == 100


def test_user_cannot_overspend_even_if_store_is_stale(env):
    client, ledger, gen, _ = env
    process(client, 1, 400)
    gen["kwh"] = 0.0
    body = process(client, 2, 1000).json()
    assert body["transaction"]["credits"] == 100  # capped at the owned balance
    assert svc.balance_of(ledger.rows) == 0
    with pytest.raises(svc.CreditError):
        ledger.record("u1", tx_type="used", credits=1, energy_kwh=1, period=datetime(2026, 9, 1),
                      prediction_id=None, description="x", expected_balance=0)


def test_concurrent_write_triggers_retry(env):
    client, ledger, _, _ = env
    ledger.stale_reads = 1
    body = process(client, 5, 400).json()
    assert body["recorded"] and body["balance"] == 101  # concurrent +1 credit seen on retry


def test_multi_user_isolation(env):
    client, ledger, _, current = env
    process(client, 1, 400)
    current["id"] = "u2"
    assert client.get(f"{API}/summary").json()["balance"] == 0
    assert client.get(f"{API}/transactions").json()["items"] == []
    process(client, 1, 450)  # same period, different user: not a duplicate
    assert len(ledger.rows) == 2
    assert client.get(f"{API}/summary").json()["balance"] == 50
    current["id"] = "u1"
    assert client.get(f"{API}/summary").json()["balance"] == 100
    assert {t["user_id"] for t in client.get(f"{API}/transactions").json()["items"]} == {"u1"}


def test_summary_transactions_and_monthly_history(env):
    client, _, gen, _ = env
    process(client, 1, 400)
    gen["kwh"] = 300.0
    process(client, 2, 340)
    s = client.get(f"{API}/summary").json()
    assert (s["total_earned"], s["total_used"], s["balance"]) == (100, 40, 60)
    assert (s["earned_this_month"], s["used_this_month"]) == (100, 40)
    assert (s["surplus_kwh_converted"], s["deficit_kwh_covered"], s["credits_per_kwh"]) == (100, 40, 1.0)
    t = client.get(f"{API}/transactions", params={"type": "used"}).json()
    assert t["total"] == 1 and t["items"][0]["type"] == "used"
    h = client.get(f"{API}/monthly-history", params={"months": 3}).json()
    assert len(h["months"]) == 3 and h["months"][-1]["earned"] == 100 and h["months"][-1]["used"] == 40
    assert [p["balance"] for p in h["balance_series"]] == [100, 60]


def test_zero_state(env):
    client, _, _, _ = env
    s = client.get(f"{API}/summary").json()
    assert s["balance"] == 0 and s["transaction_count"] == 0
    assert client.get(f"{API}/monthly-history").json()["balance_series"] == []


@pytest.mark.parametrize(
    "payload",
    [
        {"year": 2026, "month": 13, "consumption_kwh": 100},
        {"year": 2026, "month": 0, "consumption_kwh": 100},
        {"year": 1999, "month": 1, "consumption_kwh": 100},
        {"year": 2026, "month": 1, "consumption_kwh": -5},
        {"year": 2026, "month": 1, "consumption_kwh": "abc"},
        {"year": 2026, "month": 1, "consumption_kwh": 100, "tariff_per_kwh": 0},
        {"year": 2026, "month": 1, "consumption_kwh": 100, "prediction_id": -1},
        {"year": 2026, "month": 1},
    ],
)
def test_invalid_input_rejected(env, payload):
    client, ledger, _, _ = env
    assert client.post(f"{API}/process", json=payload).status_code == 422
    assert ledger.rows == []


@pytest.mark.parametrize("params", [{"limit": 0}, {"limit": 101}, {"offset": -1}, {"type": "bogus"}])
def test_invalid_query_params(env, params):
    assert env[0].get(f"{API}/transactions", params=params).status_code == 422


def test_requires_authentication():
    app.dependency_overrides.clear()
    client = TestClient(app)
    for path in ("summary", "transactions", "monthly-history"):
        assert client.get(f"{API}/{path}").status_code == 401
    assert client.post(f"{API}/process", json={"year": 2026, "month": 1, "consumption_kwh": 1}).status_code == 401


def test_model_unavailable_maps_to_503(env, monkeypatch):
    client, ledger, _, _ = env

    def boom(year):
        raise prediction.ModelUnavailableError("x")

    monkeypatch.setattr(prediction, "predict_year", boom)
    assert process(client, 1, 100).status_code == 503 and ledger.rows == []


# ---- dashboard aggregates: stored records only --------------------------------------------------
def _pred(year, month, gen, cons, used, grid, sav, tariff=8):
    return {"id": 1, "created_at": f"2026-0{month}-01T00:00:00+00:00", "inputs": {
        "kind": "monthly_prediction",
        "inputs": {"year": year, "month": month, "tariff_per_kwh": tariff},
        "results": {"generation_kwh": gen, "consumption_kwh": cons, "balance_kwh": gen - cons,
                    "credits_used": used, "grid_energy_kwh": grid, "savings_inr": sav}}}


def _sav(month, inr, used, grid, tariff=8.0):
    from datetime import date
    return {"id": month, "billing_period": date(2026, month, 1), "savings_inr": inr, "credits_used": used,
            "grid_energy_kwh": grid, "tariff_per_kwh": tariff}


def test_dashboard_empty_has_no_values(env, monkeypatch):
    from app.services import dashboard
    monkeypatch.setattr(dashboard, "fetch_predictions", lambda uid: [])
    monkeypatch.setattr(dashboard, "fetch_savings", lambda uid: [])
    client = env[0]
    s = client.get("/api/v1/dashboard/summary").json()
    assert s["generated_kwh"] is None and s["total_savings"] is None and s["credits_available"] == 0
    assert client.get("/api/v1/dashboard/monthly").json() == {"items": []}
    assert client.get("/api/v1/dashboard/activity").json() == {"items": []}
    sv = client.get("/api/v1/dashboard/savings").json()
    assert sv["total"] is None and sv["tariff"] is None


def test_dashboard_uses_saved_records_latest_per_month(env, monkeypatch):
    from app.services import dashboard
    rows = [_pred(2026, 2, 300, 350, 50, 0, 400), _pred(2026, 1, 500, 400, 0, 0, 3200), _pred(2026, 1, 999, 1, 0, 0, 1)]
    monkeypatch.setattr(dashboard, "fetch_predictions", lambda uid: rows)
    monkeypatch.setattr(dashboard, "fetch_savings", lambda uid: [_sav(1, 3200, 0, 0), _sav(2, 400, 50, 0)])
    client, _, _, _ = env
    process(client, 1, 400)  # +100 ledger credits
    s = client.get("/api/v1/dashboard/summary").json()
    assert s["period"] == "Feb 2026" and s["generated_kwh"] == 300 and s["saved_kwh"] == 350
    assert s["total_savings"] == 3600 and s["previous_month"]["generated_kwh"] == 500
    assert (s["credits_earned"], s["credits_available"]) == (100, 100)
    m = client.get("/api/v1/dashboard/monthly").json()["items"]
    assert [i["month"] for i in m] == ["Jan 2026", "Feb 2026"]
    assert client.get("/api/v1/dashboard/savings").json()["covered_by_credits_kwh"] == 50
    assert client.get("/api/v1/dashboard/credits").json()["status"] == "Active"


def test_dashboard_savings_ignore_whatif_predictions_and_match_savings_source(env, monkeypatch):
    from app.services import dashboard
    # saved what-if predictions exist, but no calculated savings record -> nothing is counted
    monkeypatch.setattr(dashboard, "fetch_predictions", lambda uid: [_pred(2026, 1, 500, 400, 0, 0, 3200)])
    monkeypatch.setattr(dashboard, "fetch_savings", lambda uid: [])
    client = env[0]
    assert client.get("/api/v1/dashboard/summary").json()["total_savings"] is None
    assert client.get("/api/v1/dashboard/savings").json()["total"] is None
    # with savings records the dashboard shows exactly their sum (single source of truth, no double counting)
    recs = [_sav(1, 3200, 0, 0), _sav(2, 400, 50, 0)]
    monkeypatch.setattr(dashboard, "fetch_savings", lambda uid: recs)
    sv = client.get("/api/v1/dashboard/savings").json()
    assert sv["total"] == 3600 and sv["current_month"] == 400 and sv["covered_by_credits_kwh"] == 50
    assert client.get("/api/v1/dashboard/summary").json()["total_savings"] == sv["total"]
