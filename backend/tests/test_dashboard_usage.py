from datetime import date, datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.auth.dependencies import AuthUser, get_current_user
from app.main import app
from app.schemas.dashboard_usage import DashboardUsageHistoryResponse, DashboardUsageResponse
from app.services import dashboard_usage as svc
from app.services import energy_credits
from app.services import savings as savings_svc
from app.services.prediction_history import KIND

API = "/api/v1/dashboard"
NOW = datetime(2026, 4, 15, 12, 0, tzinfo=timezone.utc)


def srow(uid, period, gen, cons, grid, direct, credit, used=0, earned=0, tariff=8):
    return {"id": hash((uid, period)) % 10**6, "user_id": uid, "recorded_at": "2026-04-01T00:00:00+00:00",
            "billing_period": period, "generation_kwh": gen, "consumption_kwh": cons, "direct_solar_kwh": min(gen, cons),
            "credits_used": used, "credits_earned": earned, "grid_energy_kwh": grid, "tariff_per_kwh": tariff,
            "direct_savings_inr": direct, "credit_savings_inr": credit, "amount_saved": direct + credit,
            "energy_saved_kwh": 0, "basis": "calculated"}


def lrow(uid, tx_type, points, period=None, created="2026-01-01T00:00:00+00:00"):
    return {"id": 1, "user_id": uid, "type": tx_type, "points": points, "billing_period": period, "created_at": created}


def prow(uid, year, month, gen, cons, created="2026-02-01T00:00:00+00:00"):
    return {"id": 1, "user_id": uid, "created_at": created, "inputs": {"kind": KIND, "inputs": {
        "year": year, "month": month, "tariff_per_kwh": 8}, "results": {
        "generation_kwh": gen, "consumption_kwh": cons, "savings_inr": 10, "credits_used": 0, "grid_energy_kwh": 0}}}


@pytest.fixture
def env(monkeypatch):
    data = {"savings": [], "ledger": [], "pred": []}
    current = {"id": "u1"}
    monkeypatch.setattr(savings_svc, "fetch_all", lambda uid: [r for r in data["savings"] if r["user_id"] == uid])
    monkeypatch.setattr(energy_credits, "fetch_ledger", lambda uid: [r for r in data["ledger"] if r["user_id"] == uid])
    monkeypatch.setattr(svc, "fetch_prediction_rows", lambda uid: ([r for r in data["pred"] if r["user_id"] == uid], False))
    monkeypatch.setattr(svc, "_utc", lambda now=None: NOW)
    app.dependency_overrides[get_current_user] = lambda: AuthUser(id=current["id"], email="a@b.c")
    yield TestClient(app), data, current
    app.dependency_overrides.clear()


def seed(data):
    data["savings"] += [
        srow("u1", "2026-01-01", 500, 400, 0, 3200, 0, earned=100),
        srow("u1", "2026-02-01", 300, 350, 0, 2400, 400, used=50),
        srow("u1", "2026-06-01", 300, 350, 0, 2400, 400, used=50),  # future projection
    ]
    data["ledger"] += [
        lrow("u1", "earned", 100, "2026-01-01"), lrow("u1", "used", 50, "2026-02-01"),
        lrow("u1", "used", 25, "2026-06-01"),  # future
        lrow("u2", "used", 999, "2026-01-01"),
    ]
    data["savings"].append(srow("u2", "2026-01-01", 1, 1, 0, 777, 0))


def test_authenticated_user_gets_own_data_only(env):
    client, data, current = env
    seed(data)
    data["pred"] += [prow_full("u1", 2026, 3, 400, 380, 50, 300, pid=1), prow_full("u2", 2026, 3, 400, 380, 999, 777, pid=2)]
    body = client.get(f"{API}/usage").json()
    assert body["totals"]["total_credits_used"] == 50 and body["totals"]["total_money_saved_inr"] == 300
    current["id"] = "u2"
    other = client.get(f"{API}/usage").json()
    assert other["totals"]["total_credits_used"] == 999 and other["totals"]["total_money_saved_inr"] == 777


def test_requires_authentication(monkeypatch):
    app.dependency_overrides.clear()
    c = TestClient(app)
    for path in ("usage", "usage/current-month", "usage/history"):
        assert c.get(f"{API}/{path}").status_code == 401


def test_credits_savings_and_separation(env):
    client, data, _ = env
    seed(data)
    t = client.get(f"{API}/usage").json()["totals"]
    assert t["total_credits_earned"] == 100  # still the ledger (future 25 used excluded)
    assert t["total_consumption_kwh"] == 750 and t["total_generation_kwh"] == 800  # separate fields
    # credits used / money saved come from saved predictions only; ledger and savings records no longer feed them
    assert t["total_credits_used"] == 0 and t["total_money_saved_inr"] == 0 and t["savings_months"] == 0
    assert t["direct_savings_inr"] == 5600 and t["credit_savings_inr"] == 400  # savings records unchanged, future excluded


def test_response_flags_estimate_not_verified(env):
    client, data, _ = env
    seed(data)
    b = client.get(f"{API}/usage").json()
    assert b["savings_basis"] == "calculated" and b["verified_bill_savings"] is None


def test_current_month_boundaries(env):
    client, data, _ = env
    data["savings"].append(srow("u1", "2026-04-01", 300, 250, 0, 2000, 0))
    data["savings"].append(srow("u1", "2026-03-01", 300, 100, 0, 800, 0))
    cm = client.get(f"{API}/usage/current-month").json()
    assert (cm["month"], cm["period_start"], cm["period_end"]) == ("2026-04", "2026-04-01", "2026-04-30")
    assert cm["consumption_kwh"] == 250 and cm["has_data"] and cm["message"] is None and cm["days_elapsed"] == 15


def test_current_month_no_data_message(env):
    client, data, _ = env
    data["savings"].append(srow("u1", "2026-02-01", 300, 100, 0, 800, 0))
    cm = client.get(f"{API}/usage/current-month").json()
    assert cm["has_data"] is False and cm["consumption_kwh"] is None and "No usage" in cm["message"]


def test_utc_month_boundary():
    last = datetime(2026, 4, 30, 23, 59, 59, tzinfo=timezone.utc)
    assert svc.build_current_month([], last)["period_end"] == date(2026, 4, 30)
    assert svc.build_current_month([], datetime(2026, 5, 1, tzinfo=timezone.utc))["month"] == "2026-05"
    # created_at fallback is bucketed by UTC month
    assert svc._ledger_key({"created_at": "2026-04-30T20:00:00-05:00"}) == (2026, 5)


def test_history_starts_at_earliest_and_excludes_future(env):
    client, data, _ = env
    seed(data)
    b = client.get(f"{API}/usage/history").json()
    assert [m["month"] for m in b["months"]] == ["2026-01", "2026-02", "2026-03", "2026-04"]
    assert b["data_range"]["earliest_period"] == "2026-01" and b["data_range"]["through"] == "2026-04-15"
    assert b["excluded_future_periods"] == {"count": 1, "periods": ["2026-06"]}
    DashboardUsageHistoryResponse.model_validate(b)


def test_missing_values_not_fabricated(env):
    client, data, _ = env
    seed(data)
    mar = next(m for m in client.get(f"{API}/usage/history").json()["months"] if m["month"] == "2026-03")
    assert mar["sources"] == [] and mar["consumption_kwh"] is None and mar["credits_used"] is None
    assert mar["savings_inr"] is None and mar["generation_kwh"] is None


def test_saved_prediction_fallback_when_no_savings_record(env):
    client, data, _ = env
    data["pred"].append(prow("u1", 2026, 3, 400, 380))
    data["pred"].append(prow("u2", 2026, 1, 1, 1))
    b = client.get(f"{API}/usage/history").json()
    assert [m["month"] for m in b["months"]][0] == "2026-03"
    m = b["months"][0]
    assert m["usage_source"] == "saved_prediction" and m["consumption_kwh"] == 380 and m["generation_kwh"] == 400
    assert m["savings_inr"] is None  # what-if predictions never count as savings


def test_savings_record_wins_over_prediction(env):
    client, data, _ = env
    data["savings"].append(srow("u1", "2026-03-01", 300, 100, 0, 800, 0))
    data["pred"].append(prow("u1", 2026, 3, 999, 999))
    b = client.get(f"{API}/usage").json()
    assert b["totals"]["total_consumption_kwh"] == 100 and b["totals"]["consumption_months_by_source"] == {"savings_record": 1}


def test_empty_account(env):
    client, _, _ = env
    for path in ("usage", "usage/history"):
        b = client.get(f"{API}/{path}").json()
        assert b["has_data"] is False and "No energy usage" in b["message"]
    u = client.get(f"{API}/usage").json()
    assert u["totals"]["total_credits_used"] == 0 and u["totals"]["total_money_saved_inr"] == 0  # no predictions = 0
    assert client.get(f"{API}/usage/history").json()["months"] == []
    DashboardUsageResponse.model_validate(u)


def test_only_future_records(env):
    client, data, _ = env
    data["savings"].append(srow("u1", "2026-08-01", 1, 1, 0, 8, 0))
    b = client.get(f"{API}/usage").json()
    assert b["has_data"] is False and "future" in b["message"] and b["excluded_future_periods"]["periods"] == ["2026-08"]


def test_date_range_filter_and_validation(env):
    client, data, _ = env
    seed(data)
    b = client.get(f"{API}/usage/history", params={"start_date": "2026-02-10", "end_date": "2026-03-01"}).json()
    assert [m["month"] for m in b["months"]] == ["2026-02", "2026-03"] and (b["start"], b["end"]) == ("2026-02", "2026-03")
    empty = client.get(f"{API}/usage/history", params={"start_date": "2025-01-01", "end_date": "2025-06-01"}).json()
    assert empty["months"] == [] and empty["has_data"] is False
    assert client.get(f"{API}/usage/history", params={"start_date": "2026-03-01", "end_date": "2026-01-01"}).status_code == 422
    assert client.get(f"{API}/usage/history", params={"start_date": "not-a-date"}).status_code == 422


def test_existing_dashboard_endpoints_still_work(env, monkeypatch):
    client, data, _ = env
    seed(data)
    from app.services import dashboard
    monkeypatch.setattr(dashboard, "fetch_predictions", lambda uid: [])
    assert client.get(f"{API}/summary").status_code == 200
    assert client.get(f"{API}/credits").json()["used"] == 75  # untouched: legacy endpoint counts the whole ledger


# ---- prediction target month (inputs year/month), not creation date ---------------------------------------------
def test_future_target_prediction_appears_under_its_target_month(env):
    client, data, _ = env
    # made in April (NOW) for May: May is the target period, April is only the creation date
    data["pred"].append(prow("u1", 2026, 5, 700, 420, created="2026-04-14T09:00:00+00:00"))
    data["pred"].append(prow("u1", 2026, 4, 650, 400, created="2026-04-10T09:00:00+00:00"))
    b = client.get(f"{API}/usage/history").json()
    assert [m["month"] for m in b["months"]] == ["2026-04", "2026-05"]
    may = b["months"][-1]
    assert may["is_future_period"] is True and may["usage_source"] == "saved_prediction"
    assert (may["consumption_kwh"], may["generation_kwh"]) == (420, 700)
    assert may["savings_inr"] is None and may["credits_used"] is None  # nothing invented for the target month
    assert b["has_data"] is True and b["excluded_future_periods"]["periods"] == []
    DashboardUsageHistoryResponse.model_validate(b)


def test_future_target_is_not_counted_in_totals_or_current_month(env):
    client, data, _ = env
    data["pred"].append(prow("u1", 2026, 4, 650, 400))
    data["pred"].append(prow("u1", 2026, 5, 700, 420))
    u = client.get(f"{API}/usage").json()
    assert u["totals"]["total_consumption_kwh"] == 400 and u["current_month"]["consumption_kwh"] == 400


def test_only_future_target_prediction_still_has_history(env):
    client, data, _ = env
    data["pred"].append(prow("u1", 2026, 5, 700, 420))
    b = client.get(f"{API}/usage/history").json()
    assert [m["month"] for m in b["months"]] == ["2026-05"] and b["has_data"] is True


def test_graph_month_uses_latest_prediction_for_that_target_month(env):
    client, data, _ = env
    data["pred"].append(prow("u1", 2026, 3, 410, 390, created="2026-03-20T00:00:00+00:00"))
    data["pred"].append(prow("u1", 2026, 3, 999, 999, created="2026-03-01T00:00:00+00:00"))
    mar = client.get(f"{API}/usage/history").json()["months"][0]
    assert (mar["month"], mar["generation_kwh"], mar["consumption_kwh"]) == ("2026-03", 410, 390)


def test_future_credit_and_savings_records_stay_excluded_beside_a_future_prediction(env):
    client, data, _ = env
    data["savings"].append(srow("u1", "2026-05-01", 1, 1, 0, 8, 0))
    data["ledger"].append(lrow("u1", "used", 25, "2026-05-01"))
    data["pred"].append(prow("u1", 2026, 5, 700, 420))
    may = client.get(f"{API}/usage/history").json()["months"][-1]
    assert may["month"] == "2026-05" and may["savings_inr"] is None and may["credits_used"] is None
    assert may["usage_source"] == "saved_prediction" and may["sources"] == ["saved_prediction"]


# ---- credits / savings graphs read the same saved prediction values as Historical Records ------------------------
def prow_full(uid, year, month, gen, cons, credits, savings, created="2026-11-28T09:00:00+00:00", pid=1):
    out = {"generation_kwh": gen, "consumption_kwh": cons, "grid_energy_kwh": 0}
    if credits is not None:
        out["credits_used"] = credits
    if savings is not None:
        out["savings_inr"] = savings
    return {"id": pid, "user_id": uid, "created_at": created, "inputs": {"kind": KIND, "inputs": {
        "year": year, "month": month, "consumption_kwh": cons, "tariff_per_kwh": 8}, "results": out}}


FOUR = [  # (year, month, credits_used, savings_inr) as shown in Historical Records
    (2026, 2, 100, 3834.08), (2027, 1, 25, 2977.04), (2026, 12, 50, 3029.60), (2026, 11, 0, 2678.40),
]


def seed_four(data, now_month=11):
    for i, (y, m, c, s) in enumerate(FOUR):
        data["pred"].append(prow_full("u1", y, m, 500, 400, c, s, pid=i + 1))


def test_months_carry_saved_prediction_credits_and_savings_in_target_month_order(env, monkeypatch):
    client, data, _ = env
    monkeypatch.setattr(svc, "_utc", lambda now=None: datetime(2026, 11, 28, 12, 0, tzinfo=timezone.utc))
    seed_four(data)
    with_data = [m for m in client.get(f"{API}/usage/history").json()["months"] if m["sources"]]
    assert [m["month"] for m in with_data] == ["2026-02", "2026-11", "2026-12", "2027-01"]
    assert [m["prediction_credits_used"] for m in with_data] == [100, 0, 50, 25]
    assert [m["prediction_savings_inr"] for m in with_data] == [3834.08, 2678.40, 3029.60, 2977.04]
    # ledger / savings-record fields are unchanged: nothing is recorded there for these months
    assert all(m["credits_used"] is None and m["savings_inr"] is None for m in with_data)


def test_recorded_zero_stays_zero_and_missing_stays_none(env):
    client, data, _ = env
    data["pred"].append(prow_full("u1", 2026, 3, 400, 380, 0, 0, pid=1))
    data["pred"].append(prow_full("u1", 2026, 4, 400, 380, None, None, pid=2))
    by = {m["month"]: m for m in client.get(f"{API}/usage/history").json()["months"]}
    assert by["2026-03"]["prediction_credits_used"] == 0 and by["2026-03"]["prediction_savings_inr"] == 0
    assert by["2026-04"]["prediction_credits_used"] is None and by["2026-04"]["prediction_savings_inr"] is None


def test_prediction_values_are_per_user(env):
    client, data, _ = env
    data["pred"].append(prow_full("u2", 2026, 3, 400, 380, 77, 999))
    data["pred"].append(prow_full("u1", 2026, 3, 400, 380, 5, 10))
    m = client.get(f"{API}/usage/history").json()["months"][0]
    assert (m["prediction_credits_used"], m["prediction_savings_inr"]) == (5, 10)


# ---- Total Credits Used / Total Money Saved come from saved predictions -------------------------------------------
NOV = datetime(2026, 11, 28, 12, 0, tzinfo=timezone.utc)


def test_totals_sum_saved_predictions_one_per_target_month(env, monkeypatch):
    client, data, _ = env
    monkeypatch.setattr(svc, "_utc", lambda now=None: NOV)
    data["pred"] += [
        prow_full("u1", 2026, 2, 500, 400, 100, 3834.08, pid=1),
        prow_full("u1", 2026, 11, 500, 400, 50, 3078.40, pid=2),
        prow_full("u1", 2026, 12, 500, 400, 50, 3029.60, pid=3),   # future target month: projection, excluded
        prow_full("u2", 2026, 11, 500, 400, 999, 999, pid=4),       # another user
    ]
    u = client.get(f"{API}/usage").json()
    assert u["totals"]["total_credits_used"] == 150 and u["totals"]["total_money_saved_inr"] == 6912.48
    assert u["totals"]["credits_used_months"] == 2 and u["totals"]["savings_months"] == 2
    DashboardUsageResponse.model_validate(u)


def test_current_month_credits_and_savings_use_the_current_month_prediction(env, monkeypatch):
    client, data, _ = env
    monkeypatch.setattr(svc, "_utc", lambda now=None: NOV)
    data["pred"] += [prow_full("u1", 2026, 11, 334.8, 500, 50, 3078.40, pid=1),
                     prow_full("u1", 2026, 10, 300, 450, 20, 1000, pid=2)]
    cm = client.get(f"{API}/usage/current-month").json()
    assert (cm["credits_used"], cm["savings_inr"]) == (50, 3078.40)


def test_current_month_without_prediction_is_not_recorded_not_zero(env, monkeypatch):
    client, data, _ = env
    monkeypatch.setattr(svc, "_utc", lambda now=None: NOV)
    data["pred"].append(prow_full("u1", 2026, 10, 300, 450, 20, 1000, pid=1))
    cm = client.get(f"{API}/usage/current-month").json()
    assert cm["credits_used"] is None and cm["savings_inr"] is None


def test_rerunning_a_month_does_not_double_count(env, monkeypatch):
    client, data, _ = env
    monkeypatch.setattr(svc, "_utc", lambda now=None: NOV)
    data["pred"] += [
        prow_full("u1", 2026, 11, 334.8, 500, 50, 3078.40, created="2026-11-28T10:00:00+00:00", pid=2),
        prow_full("u1", 2026, 11, 334.8, 500, 20, 1000, created="2026-11-28T09:00:00+00:00", pid=1),  # older run, same month
    ]
    t = client.get(f"{API}/usage").json()["totals"]
    assert (t["total_credits_used"], t["total_money_saved_inr"]) == (50, 3078.40)  # the latest run only


def test_the_same_row_returned_twice_is_counted_once():
    row = prow_full("u1", 2026, 11, 334.8, 500, 50, 3078.40, pid=7)
    assert [r["id"] for r in svc._unique([row, dict(row), prow_full("u1", 2026, 10, 1, 1, 1, 1, pid=8)])] == [7, 8]


def test_unrecorded_values_are_unavailable_not_zero(env, monkeypatch):
    client, data, _ = env
    monkeypatch.setattr(svc, "_utc", lambda now=None: NOV)
    data["pred"].append(prow_full("u1", 2026, 11, 334.8, 500, None, None, pid=1))
    t = client.get(f"{API}/usage").json()["totals"]
    assert t["total_credits_used"] is None and t["total_money_saved_inr"] is None


def test_recorded_zero_totals_stay_zero(env, monkeypatch):
    client, data, _ = env
    monkeypatch.setattr(svc, "_utc", lambda now=None: NOV)
    data["pred"].append(prow_full("u1", 2026, 11, 600, 500, 0, 0, pid=1))
    t = client.get(f"{API}/usage").json()["totals"]
    assert t["total_credits_used"] == 0 and t["total_money_saved_inr"] == 0 and t["credits_used_months"] == 1


def test_a_month_missing_a_value_adds_nothing_to_that_total(env, monkeypatch):
    client, data, _ = env
    monkeypatch.setattr(svc, "_utc", lambda now=None: NOV)
    data["pred"] += [prow_full("u1", 2026, 10, 300, 450, 20, None, pid=1), prow_full("u1", 2026, 11, 334.8, 500, 50, 3078.40, pid=2)]
    t = client.get(f"{API}/usage").json()["totals"]
    assert t["total_credits_used"] == 70 and t["total_money_saved_inr"] == 3078.40 and t["savings_months"] == 1


def test_new_prediction_is_reflected_on_the_next_read(env, monkeypatch):
    client, data, _ = env
    monkeypatch.setattr(svc, "_utc", lambda now=None: NOV)
    assert client.get(f"{API}/usage").json()["totals"]["total_credits_used"] == 0
    data["pred"].append(prow_full("u1", 2026, 11, 334.8, 500, 50, 3078.40, pid=1))
    t = client.get(f"{API}/usage").json()["totals"]
    assert (t["total_credits_used"], t["total_money_saved_inr"]) == (50, 3078.40)
    again = client.get(f"{API}/usage").json()["totals"]  # a refresh / reopen gives the same figures
    assert again == t


def test_credit_valuation_still_reports_the_ledger(env, monkeypatch):
    client, data, _ = env
    monkeypatch.setattr(svc, "_utc", lambda now=None: NOV)
    data["ledger"].append(lrow("u1", "used", 40, "2026-10-01"))
    data["pred"].append(prow_full("u1", 2026, 11, 334.8, 500, 50, 3078.40, pid=1))
    cv = client.get(f"{API}/usage").json()["credit_valuation"]
    assert cv["credits_used_in_ledger"] == 40
