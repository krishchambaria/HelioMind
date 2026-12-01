from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.auth import dependencies as auth_deps
from app.main import app
from app.services import profile as svc

API = "/api/v1/profile"
U1, U2 = "00000000-0000-0000-0000-000000000001", "00000000-0000-0000-0000-000000000002"
T1, T2 = {"Authorization": "Bearer token-u1"}, {"Authorization": "Bearer token-u2"}


class FakeQuery:
    def __init__(self, db, table):
        self.db, self.table = db, table
        self.op, self.values, self.filters, self.opts = "select", None, [], {}

    def select(self, _cols):
        self.op = "select"
        return self

    def update(self, values):
        self.op, self.values = "update", values
        return self

    def upsert(self, values, on_conflict=None, ignore_duplicates=False):
        self.op, self.values, self.opts = "upsert", values, {"ignore": ignore_duplicates}
        return self

    def eq(self, col, val):
        self.filters.append((col, val))
        return self

    def limit(self, _n):
        return self

    def execute(self):
        db = self.db
        if db.fail_db:
            raise Exception("connection string postgres://secret-host leaked")
        assert self.table == "profiles"
        if self.op in ("select", "update"):
            # every read/write must be scoped to a single user id
            if not any(col == "id" for col, _ in self.filters):
                db.unscoped_queries += 1
        matched = [r for r in db.rows if all(r.get(c) == v for c, v in self.filters)]
        if self.op == "select":
            return SimpleNamespace(data=[dict(r) for r in matched])
        if self.op == "update":
            for r in matched:
                r.update(self.values)
            db.writes.append(("update", dict(self.values), list(self.filters)))
            return SimpleNamespace(data=[dict(r) for r in matched])
        if not any(r["id"] == self.values["id"] for r in db.rows):  # upsert, ignore duplicates
            db.rows.append({"full_name": None, "created_at": "2026-01-01T00:00:00+00:00", **self.values})
        db.writes.append(("upsert", dict(self.values), []))
        return SimpleNamespace(data=[])


class FakeAdmin:
    def __init__(self, db):
        self.db = db

    def get_user_by_id(self, uid):
        return SimpleNamespace(user=SimpleNamespace(user_metadata=dict(self.db.metadata.get(uid, {}))))

    def update_user_by_id(self, uid, attrs):
        if self.db.fail_admin:
            raise Exception("admin api down")
        self.db.metadata[uid] = attrs["user_metadata"]


class FakeAuth:
    USERS = {"token-u1": (U1, "one@example.test"), "token-u2": (U2, "two@example.test")}

    def __init__(self, db):
        self.admin = FakeAdmin(db)

    def get_user(self, token):
        if token not in self.USERS:
            raise Exception("invalid jwt")
        uid, email = self.USERS[token]
        return SimpleNamespace(user=SimpleNamespace(id=uid, email=email))


class FakeSupabase:
    def __init__(self):
        self.rows = [
            {"id": U1, "full_name": "User One", "email": "stale-one@example.test", "created_at": "2026-01-01T00:00:00+00:00"},
            {"id": U2, "full_name": "User Two", "email": "two@example.test", "created_at": "2026-02-02T00:00:00+00:00"},
        ]
        self.metadata = {U1: {"full_name": "User One", "other": "keep"}, U2: {"full_name": "User Two"}}
        self.writes, self.unscoped_queries = [], 0
        self.fail_db = self.fail_admin = False
        self.auth = FakeAuth(self)

    def table(self, name):
        return FakeQuery(self, name)

    def row(self, uid):
        return next((r for r in self.rows if r["id"] == uid), None)


@pytest.fixture
def env(monkeypatch):
    db = FakeSupabase()
    monkeypatch.setattr(svc, "get_supabase", lambda: db)
    monkeypatch.setattr(auth_deps, "get_supabase", lambda: db)  # real get_current_user runs against the fake
    yield TestClient(app), db
    assert db.unscoped_queries == 0, "a profile query was not scoped to a user id"
    app.dependency_overrides.clear()


# ---- retrieval --------------------------------------------------------------------------------------
def test_authenticated_user_gets_own_profile(env):
    client, _ = env
    r = client.get(API, headers=T1)
    assert r.status_code == 200
    body = r.json()
    assert set(body) == {"id", "full_name", "email", "created_at"}  # no invented fields
    assert (body["id"], body["full_name"]) == (U1, "User One")
    assert body["email"] == "one@example.test"  # verified auth email, not the stale profiles.email
    assert body["created_at"].startswith("2026-01-01")


def test_unauthenticated_requests_are_rejected(env):
    client, db = env
    assert client.get(API).status_code == 401
    assert client.patch(API, json={"full_name": "Hacker"}).status_code == 401
    assert client.get(API, headers={"Authorization": "Bearer forged"}).status_code == 401
    assert client.patch(API, json={"full_name": "Hacker"}, headers={"Authorization": "Bearer forged"}).status_code == 401
    assert db.writes == [] and db.row(U1)["full_name"] == "User One"


def test_user_only_ever_sees_their_own_profile(env):
    client, _ = env
    assert client.get(API, headers=T1).json()["id"] == U1
    assert client.get(API, headers=T2).json()["id"] == U2
    # identity cannot be chosen through the query string
    assert client.get(API, params={"user_id": U2, "id": U2}, headers=T1).json()["id"] == U1


def test_missing_profile_row_is_created_for_the_verified_user(env):
    client, db = env
    db.rows = [r for r in db.rows if r["id"] != U1]
    r = client.get(API, headers=T1)
    assert r.status_code == 200 and r.json()["id"] == U1 and r.json()["full_name"] is None
    assert db.row(U1)["email"] == "one@example.test"


# ---- updates ----------------------------------------------------------------------------------------
def test_valid_update_returns_and_persists_profile(env):
    client, db = env
    r = client.patch(API, json={"full_name": "  Asha Patil  "}, headers=T1)
    assert r.status_code == 200
    assert r.json()["full_name"] == "Asha Patil"  # trimmed
    assert (r.json()["id"], r.json()["email"]) == (U1, "one@example.test")
    assert db.row(U1)["full_name"] == "Asha Patil"
    assert client.get(API, headers=T1).json()["full_name"] == "Asha Patil"
    assert db.writes[-1][2] == [("id", U1)]  # the write was scoped to the caller


def test_update_keeps_auth_display_name_in_sync_without_dropping_other_metadata(env):
    client, db = env
    client.patch(API, json={"full_name": "Asha Patil"}, headers=T1)
    assert db.metadata[U1] == {"full_name": "Asha Patil", "other": "keep"}


def test_update_preserves_untouched_data(env):
    client, db = env
    before = dict(db.row(U1))
    client.patch(API, json={"full_name": "Asha Patil"}, headers=T1)
    after = db.row(U1)
    assert (after["email"], after["created_at"], after["id"]) == (before["email"], before["created_at"], before["id"])


def test_omitted_fields_are_preserved_and_nothing_is_written(env):
    client, db = env
    r = client.patch(API, json={}, headers=T1)
    assert r.status_code == 200 and r.json()["full_name"] == "User One"
    assert db.writes == [] and db.row(U1)["full_name"] == "User One"
    assert db.metadata[U1]["full_name"] == "User One"


def test_unicode_names_are_accepted(env):
    client, _ = env
    for name in ("आशा पाटील", "Zoë O’Connor-Smith", "ක්‍රිෂ් ප්‍රනාන්දු"):  # last one contains a ZWJ
        r = client.patch(API, json={"full_name": name}, headers=T1)
        assert r.status_code == 200 and r.json()["full_name"] == name


@pytest.mark.parametrize(
    "payload",
    [
        {"full_name": ""},
        {"full_name": "   "},
        {"full_name": "A"},
        {"full_name": "x" * 101},
        {"full_name": None},
        {"full_name": 123},
        {"full_name": ["Asha"]},
        {"full_name": "bad\x00name"},
        {"full_name": "line\nbreak"},
    ],
)
def test_invalid_updates_are_rejected_and_change_nothing(env, payload):
    client, db = env
    assert client.patch(API, json=payload, headers=T1).status_code == 422
    assert db.writes == [] and db.row(U1)["full_name"] == "User One"


def test_max_length_name_is_accepted(env):
    assert env[0].patch(API, json={"full_name": "x" * 100}, headers=T1).status_code == 200


@pytest.mark.parametrize(
    "payload",
    [
        {"id": U2, "full_name": "Taken Over"},
        {"user_id": U2, "full_name": "Taken Over"},
        {"email": "evil@example.test"},
        {"full_name": "Fine Name", "email": "evil@example.test"},
        {"created_at": "1999-01-01T00:00:00+00:00"},
        {"password": "NewPass123"},
    ],
)
def test_users_cannot_change_other_users_or_protected_fields(env, payload):
    client, db = env
    assert client.patch(API, json=payload, headers=T1).status_code == 422
    assert db.writes == []
    assert db.row(U2)["full_name"] == "User Two" and db.row(U1)["email"] == "stale-one@example.test"


def test_update_only_touches_the_authenticated_users_row(env):
    client, db = env
    client.patch(API, json={"full_name": "Asha Patil"}, headers=T1)
    assert db.row(U2)["full_name"] == "User Two" and db.metadata[U2] == {"full_name": "User Two"}
    client.patch(API, json={"full_name": "Ravi Kumar"}, headers=T2)
    assert db.row(U1)["full_name"] == "Asha Patil" and db.row(U2)["full_name"] == "Ravi Kumar"


def test_non_json_body_is_rejected(env):
    r = env[0].patch(API, content="not json", headers={**T1, "Content-Type": "application/json"})
    assert r.status_code == 422


# ---- failures ---------------------------------------------------------------------------------------
def test_database_error_on_read_is_safe(env):
    client, db = env
    db.fail_db = True
    r = client.get(API, headers=T1)
    assert r.status_code == 503
    assert "secret-host" not in r.text and "postgres" not in r.text


def test_database_error_on_update_is_safe_and_changes_nothing(env):
    client, db = env
    db.fail_db = True
    r = client.patch(API, json={"full_name": "Asha Patil"}, headers=T1)
    assert r.status_code == 503 and "secret-host" not in r.text
    db.fail_db = False
    assert db.row(U1)["full_name"] == "User One"


def test_auth_metadata_sync_failure_is_reported_and_retry_succeeds(env):
    client, db = env
    db.fail_admin = True
    r = client.patch(API, json={"full_name": "Asha Patil"}, headers=T1)
    assert r.status_code == 503 and "admin api down" not in r.text
    db.fail_admin = False
    assert client.patch(API, json={"full_name": "Asha Patil"}, headers=T1).status_code == 200
    assert db.metadata[U1]["full_name"] == "Asha Patil"


def test_unconfigured_supabase_maps_to_503(env, monkeypatch):
    client, _ = env

    def boom():
        raise RuntimeError("Supabase credentials are not configured")

    monkeypatch.setattr(svc, "get_supabase", boom)
    r = client.get(API, headers=T1)  # auth still works (fake), profile store is "unconfigured"
    assert r.status_code == 503 and "not configured" in r.json()["error"]["message"]


# ---- existing auth keeps working --------------------------------------------------------------------
def test_existing_auth_dependency_still_rejects_bad_tokens_and_accepts_good_ones(env):
    client, _ = env
    assert client.get(API, headers={"Authorization": "Bearer nope"}).status_code == 401
    assert client.get(API, headers=T1).status_code == 200
