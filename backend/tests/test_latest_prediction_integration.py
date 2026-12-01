"""Latest-prediction behaviour through the real Supabase/PostgREST client against a mocked PostgREST server.

Unlike the recorder-based tests in test_predictions.py, these exercise the real query (filters, ordering, JSON
filter on inputs->>kind) and real PostgREST error bodies, so a broken query or schema surfaces here.
"""
import json
from urllib.parse import parse_qs, urlparse

import httpx
import pytest
from fastapi.testclient import TestClient
from supabase import create_client

from app.auth.dependencies import AuthUser, get_current_user
from app.main import app
from app.services import prediction_history as ph

INPUTS = {"year": 2026, "month": 6, "consumption_kwh": 400, "existing_credits": 25, "tariff_per_kwh": 8}


def _results(gen=640.9):
    return {
        "generation_kwh": gen, "consumption_kwh": 400, "balance_kwh": round(gen - 400, 2), "balance_status": "surplus",
        "credits_earned": 1, "credits_used": 0, "credits_remaining": 265.9, "grid_energy_kwh": 0, "savings_inr": 3200,
    }


class FakePostgrest:
    def __init__(self):
        self.rows, self.error, self.insert_error = [], None, None

    def __call__(self, req: httpx.Request) -> httpx.Response:
        if self.error:
            return httpx.Response(self.error[0], json=self.error[1])
        q = parse_qs(urlparse(str(req.url)).query)
        if not req.url.path.endswith("/prediction_history"):  # any other table: this user has no rows
            return httpx.Response(200, json=[], headers={"content-range": "*/0"})
        if req.method == "POST":
            if self.insert_error:
                return httpx.Response(500, json={"code": "XX000", "message": "insert failed", "details": None, "hint": None})
            body = json.loads(req.content)
            body["id"] = len(self.rows) + 1
            body["created_at"] = f"2026-11-28T09:10:{len(self.rows):02d}.000000+00:00"
            self.rows.append(body)
            return httpx.Response(201, json=[body])
        rows = [r for r in self.rows if q.get("user_id") == [f"eq.{r['user_id']}"]]
        if "inputs->>kind" in q:
            rows = [r for r in rows if r["inputs"].get("kind") == q["inputs->>kind"][0].removeprefix("eq.")]
        rows.sort(key=lambda r: (r["created_at"], r["id"]), reverse=True)
        cols = q["select"][0].split(",")
        start = int(q.get("offset", ["0"])[0])
        page = rows[start : start + int(q["limit"][0])]
        headers = {}
        if "count=exact" in req.headers.get("prefer", ""):  # PostgREST reports the filtered total in Content-Range
            headers["content-range"] = f"{start}-{start + len(page) - 1}/{len(rows)}" if page else f"*/{len(rows)}"
        return httpx.Response(200, json=[{c: r[c] for c in cols} for r in page], headers=headers)


@pytest.fixture
def env(monkeypatch):
    pg = FakePostgrest()
    sb = create_client("http://x.supabase.co", "k" * 40)
    sb.postgrest.session = httpx.Client(transport=httpx.MockTransport(pg), base_url="http://x.supabase.co/rest/v1")
    from app.services import dashboard, dashboard_usage, energy_credits, savings

    for module in (ph, dashboard, dashboard_usage, energy_credits, savings):
        monkeypatch.setattr(module, "get_supabase", lambda: sb)
    current = {"id": "u1"}
    app.dependency_overrides[get_current_user] = lambda: AuthUser(id=current["id"])
    yield TestClient(app), pg, current
    app.dependency_overrides.clear()


def latest(c):
    return c.get("/api/v1/predictions/latest")


def test_new_user_gets_null_item_not_an_error(env):
    c, _, _ = env
    res = latest(c)
    assert res.status_code == 200 and res.json() == {"item": None}


def test_existing_user_gets_latest_saved_inputs_and_outputs(env):
    c, _, _ = env
    ph.save_prediction("u1", INPUTS, _results())
    item = latest(c).json()["item"]
    assert (item["year"], item["month"], item["consumption_kwh"], item["existing_credits"]) == (2026, 6, 400, 25)
    assert (item["generation_kwh"], item["savings_inr"]) == (640.9, 3200) and item["created_at"].startswith("2026-11-28")


def test_new_prediction_replaces_latest_and_keeps_history(env):
    c, pg, _ = env
    ph.save_prediction("u1", INPUTS, _results(600))
    ph.save_prediction("u1", {**INPUTS, "month": 7}, _results(700))
    item = latest(c).json()["item"]
    assert (item["month"], item["generation_kwh"]) == (7, 700)
    assert len(pg.rows) == 2 and len(ph.list_predictions("u1", 20)) == 2


def test_latest_persists_across_requests(env):
    c, _, _ = env
    ph.save_prediction("u1", INPUTS, _results())
    assert latest(c).json() == latest(c).json() and latest(c).json()["item"] is not None


def test_failed_save_does_not_overwrite_previous_latest(env):
    c, pg, _ = env
    ph.save_prediction("u1", INPUTS, _results(600))
    pg.insert_error = True
    with pytest.raises(Exception):
        ph.save_prediction("u1", {**INPUTS, "month": 9}, _results(900))
    pg.insert_error = None
    assert latest(c).json()["item"]["generation_kwh"] == 600 and len(pg.rows) == 1


def test_users_see_only_their_own_prediction(env):
    c, _, current = env
    ph.save_prediction("u1", INPUTS, _results(600))
    ph.save_prediction("u2", {**INPUTS, "month": 8}, _results(800))
    assert latest(c).json()["item"]["generation_kwh"] == 600
    current["id"] = "u2"
    assert latest(c).json()["item"]["generation_kwh"] == 800
    current["id"] = "u3"
    assert latest(c).json() == {"item": None}


@pytest.mark.parametrize(
    "status,pg_code,code",
    [
        (404, "PGRST205", "database_table_missing"),
        (404, "42P01", "database_table_missing"),
        (403, "42501", "database_permission_denied"),
        (400, "42703", "database_schema_mismatch"),
        (500, "XX000", "database_error"),
    ],
)
def test_database_failures_return_specific_error_never_empty_state(env, status, pg_code, code):
    c, pg, _ = env
    pg.error = (status, {"code": pg_code, "message": "boom", "details": None, "hint": None})
    res = latest(c)
    assert res.status_code == 503
    assert res.json()["error"]["code"] == code and res.json()["error"]["message"]
    assert "item" not in res.json()


def test_unreachable_database_is_reported(env, monkeypatch):
    c, _, _ = env

    def boom():
        raise httpx.ConnectError("no route")

    class Broken:
        def table(self, *_):
            raise httpx.ConnectError("no route")

    monkeypatch.setattr(ph, "get_supabase", lambda: Broken())
    res = latest(c)
    assert res.status_code == 503 and res.json()["error"]["code"] == "database_unreachable"


def test_missing_backend_credentials_reported(env, monkeypatch):
    c, _, _ = env
    monkeypatch.setattr(ph, "get_supabase", lambda: (_ for _ in ()).throw(RuntimeError("Supabase credentials are not configured")))
    assert latest(c).json()["error"]["code"] == "service_not_configured"


def test_invalid_stored_record_is_an_error_not_an_empty_state(env):
    c, pg, _ = env
    ph.save_prediction("u1", INPUTS, _results())
    del pg.rows[0]["inputs"]["results"]["generation_kwh"]
    res = latest(c)
    assert res.status_code == 503 and res.json()["error"]["code"] == "invalid_record"


def test_unauthenticated_request_is_401():
    app.dependency_overrides.clear()
    res = TestClient(app).get("/api/v1/predictions/latest")
    assert res.status_code == 401


# ---- error classification (never mislabel a failure as "unreachable") ---------------------------------------------
def test_api_error_without_code_is_a_database_error_not_unreachable(env):
    c, pg, _ = env
    pg.error = (401, {"message": "Invalid API key", "hint": "Double check your Supabase `anon` or `service_role` API key."})
    err = latest(c).json()["error"]
    assert err["code"] == "database_permission_denied" and "Invalid API key" in err["detail"]


def test_unexpected_exception_is_reported_with_its_type_and_no_secrets(env, monkeypatch):
    c, _, _ = env
    key = "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.c2lnbmF0dXJl"

    class Broken:
        def table(self, *_):
            raise TypeError(f"bad thing with {key}")

    monkeypatch.setattr(ph, "get_supabase", lambda: Broken())
    res = latest(c)
    body = res.json()["error"]
    assert res.status_code == 503 and body["code"] == "backend_unexpected_error"
    assert "TypeError" in body["detail"] and key not in res.text and "[redacted]" in body["detail"]


def test_detail_is_hidden_in_production(env, monkeypatch):
    c, pg, _ = env
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "app_env", "production")
    pg.error = (500, {"code": "XX000", "message": "internal", "details": None, "hint": None})
    assert latest(c).json()["error"].get("detail") is None


# ---- dashboard endpoints through the real client ------------------------------------------------------------------
@pytest.mark.parametrize("path", ["/summary", "/usage", "/usage/current-month", "/usage/history", "/monthly", "/balance"])
def test_dashboard_new_user_returns_200_not_a_database_error(env, path):
    c, _, _ = env
    res = c.get(f"/api/v1/dashboard{path}")
    assert res.status_code == 200, res.text


@pytest.mark.parametrize("path", ["/summary", "/usage", "/usage/current-month", "/usage/history"])
def test_dashboard_database_failure_returns_specific_code(env, path):
    c, pg, _ = env
    pg.error = (404, {"code": "PGRST205", "message": "no table", "details": None, "hint": None})
    res = c.get(f"/api/v1/dashboard{path}")
    assert res.status_code == 503 and res.json()["error"]["code"] == "database_table_missing"


def test_dashboard_requires_authentication():
    app.dependency_overrides.clear()
    assert TestClient(app).get("/api/v1/dashboard/summary").status_code == 401


# ---- dashboard prediction history: every saved prediction, newest first, target month = inputs year/month -----------
HISTORY = "/api/v1/predictions/history"


def history(c, **params):
    res = c.get(HISTORY, params=params)
    assert res.status_code == 200, res.text
    return res.json()


def test_history_is_empty_for_a_new_user(env):
    c, _, _ = env
    assert history(c) == {"items": [], "total": 0, "limit": 20, "offset": 0}


def test_every_saved_prediction_is_listed_newest_first(env):
    c, pg, _ = env
    for month, gen in ((6, 600), (7, 700), (8, 800)):
        ph.save_prediction("u1", {**INPUTS, "month": month}, _results(gen))
    body = history(c)
    assert [i["month"] for i in body["items"]] == [8, 7, 6] and body["total"] == 3
    assert [i["generation_kwh"] for i in body["items"]] == [800, 700, 600] and len(pg.rows) == 3


def test_same_target_month_predicted_twice_keeps_both_records(env):
    c, _, _ = env
    ph.save_prediction("u1", INPUTS, _results(600))
    ph.save_prediction("u1", {**INPUTS, "consumption_kwh": 450}, {**_results(610), "consumption_kwh": 450})
    items = history(c)["items"]
    assert len(items) == 2 and [i["generation_kwh"] for i in items] == [610, 600]
    assert [i["consumption_kwh"] for i in items] == [450, 400]


def test_december_prediction_made_in_november_keeps_december_as_target(env):
    c, _, _ = env
    ph.save_prediction("u1", {**INPUTS, "year": 2026, "month": 12}, _results(500))
    item = history(c)["items"][0]
    assert (item["year"], item["month"]) == (2026, 12)  # target period
    assert item["created_at"].startswith("2026-11-28")  # creation date kept separately


def test_history_pagination_offsets_and_total(env):
    c, _, _ = env
    for i in range(5):
        ph.save_prediction("u1", {**INPUTS, "month": i + 1}, _results(100 + i))
    first, second, third = history(c, limit=2), history(c, limit=2, offset=2), history(c, limit=2, offset=4)
    assert [len(p["items"]) for p in (first, second, third)] == [2, 2, 1]
    assert {p["total"] for p in (first, second, third)} == {5}
    ids = [i["id"] for p in (first, second, third) for i in p["items"]]
    assert ids == sorted(ids, reverse=True) and len(set(ids)) == 5


def test_history_never_exposes_another_users_records(env):
    c, _, current = env
    ph.save_prediction("u1", INPUTS, _results(600))
    ph.save_prediction("u2", {**INPUTS, "month": 8}, _results(800))
    ph.save_prediction("u2", {**INPUTS, "month": 9}, _results(900))
    assert [i["generation_kwh"] for i in history(c)["items"]] == [600] and history(c)["total"] == 1
    current["id"] = "u2"
    assert [i["generation_kwh"] for i in history(c)["items"]] == [900, 800]
    current["id"] = "u3"
    assert history(c)["items"] == [] and history(c)["total"] == 0


def test_missing_credits_and_savings_are_none_not_zero(env):
    c, pg, _ = env
    ph.save_prediction("u1", INPUTS, _results(600))
    for key in ("credits_used", "savings_inr", "balance_kwh"):
        del pg.rows[0]["inputs"]["results"][key]
    item = history(c)["items"][0]
    assert item["credits_used"] is None and item["savings_inr"] is None and item["balance_kwh"] is None
    assert item["generation_kwh"] == 600 and item["consumption_kwh"] == 400


def test_recorded_zero_credits_stay_zero(env):
    c, _, _ = env
    ph.save_prediction("u1", INPUTS, _results(600))  # _results stores credits_used = 0
    assert history(c)["items"][0]["credits_used"] == 0


def test_history_requires_authentication():
    app.dependency_overrides.clear()
    assert TestClient(app).get(HISTORY).status_code == 401


def test_new_prediction_via_endpoint_is_saved_and_listed_immediately_without_replacing_old_ones(env):
    """End to end with the real model: POST /predictions/monthly, then the history endpoint."""
    from app.config import get_settings
    from app.ml import loader

    folder = get_settings().model_path
    if not all((folder / f).is_file() for f in (loader.MODEL_FILE, loader.CONDITIONS_FILE, loader.FEATURES_FILE)):
        pytest.skip("model artifacts not present")
    c, pg, _ = env
    body = {"year": 2026, "month": 11, "consumption_kwh": 400, "existing_credits": 25, "tariff_per_kwh": 8}
    first = c.post("/api/v1/predictions/monthly", json=body)
    second = c.post("/api/v1/predictions/monthly", json={**body, "month": 12, "consumption_kwh": 420})
    assert first.json()["saved"] is True and second.json()["saved"] is True
    items = history(c)["items"]
    assert [(i["year"], i["month"]) for i in items] == [(2026, 12), (2026, 11)]  # Dec target listed first, Nov kept
    assert items[0]["generation_kwh"] == second.json()["generation_kwh"] and items[0]["consumption_kwh"] == 420
    assert items[0]["created_at"].startswith("2026-11-28") and len(pg.rows) == 2
