"""Read-only Supabase connectivity check for the backend. Run from the backend folder:

    python -m scripts.check_supabase

Uses the same settings and client as the API. It never prints keys or tokens and never writes or deletes data.
"""
import base64
import json
import sys
from urllib.parse import urlparse

from app.config import BASE_DIR, get_settings
from app.database.errors import classify, redact
from app.database.supabase_client import get_supabase

TABLES = ["prediction_history", "credit_transactions", "savings_history", "energy_records", "profiles"]

# Columns the backend selects. A missing table (PGRST205) or column (42703) shows which migration is not applied.
REQUIRED_COLUMNS = {
    "prediction_history": "id,user_id,created_at,inputs,predicted_output",  # 0001 / 0006 / 0007
    "credit_transactions": "id,user_id,type,points,energy_kwh,billing_period,prediction_id,description",  # 0001 + 0003
    "savings_history": "id,user_id,amount_saved,energy_saved_kwh,billing_period,generation_kwh,consumption_kwh,tariff_per_kwh",  # 0001 + 0004
    "profiles": "id,full_name,email",  # 0002
}


def key_kind(key: str) -> str:
    if key.startswith("sb_secret_"):
        return "new-style secret key (sb_secret_...)"
    if key.startswith("sb_publishable_"):
        return "PUBLISHABLE key (sb_publishable_...) - this is NOT a service-role key"
    try:
        payload = json.loads(base64.urlsafe_b64decode(key.split(".")[1] + "=="))
        return f"JWT, role claim = {payload.get('role')!r}, project ref = {payload.get('ref')!r}"
    except Exception:
        return "unrecognised format"


def main() -> int:
    s = get_settings()
    env_file = BASE_DIR / ".env"
    print(f".env file: {env_file} -> {'found' if env_file.is_file() else 'NOT FOUND'}")
    host = urlparse(s.supabase_url).netloc if s.supabase_url else ""
    print(f"SUPABASE_URL: {'set, host ' + host if host else 'EMPTY'}  (scheme {urlparse(s.supabase_url).scheme or '-'})")
    print(f"SUPABASE_SERVICE_ROLE_KEY: {key_kind(s.supabase_service_role_key) if s.supabase_service_role_key else 'EMPTY'}")
    if not (s.supabase_url and s.supabase_service_role_key):
        print("RESULT: credentials not loaded; the backend cannot connect.")
        return 1
    failures = 0
    try:
        client = get_supabase()
    except Exception as exc:
        err = classify(exc)
        print(f"client creation FAILED [{err.code}] {err.log_detail}")
        return 1
    print("client creation: ok")
    for table in TABLES:
        try:
            client.table(table).select("*", count="exact").limit(1).execute()
            print(f"  {table}: ok")
        except Exception as exc:
            err = classify(exc)
            failures += 1
            print(f"  {table}: FAILED [{err.code}] {err.log_detail}")
    print("required columns (read-only; shows which migrations are missing):")
    for table, cols in REQUIRED_COLUMNS.items():
        try:
            client.table(table).select(cols).limit(1).execute()
            print(f"  {table}: ok")
        except Exception as exc:
            err = classify(exc)
            failures += 1
            print(f"  {table}: FAILED [{err.code}] {err.log_detail}")
    # Same query the Dashboard uses, for a user id that cannot exist: success + no rows proves the query works.
    try:
        from app.services.prediction_history import get_latest_prediction

        result = get_latest_prediction("00000000-0000-0000-0000-000000000000")
        print(f"latest-prediction query: ok (returned {'a record' if result else 'no record'} for a nonexistent user)")
    except Exception as exc:
        err = classify(exc)
        failures += 1
        print(f"latest-prediction query: FAILED [{err.code}] {err.log_detail}")
    try:
        client.auth.get_user("not-a-real-token")
    except Exception as exc:
        print(f"auth endpoint reachable: {'yes' if 'Invalid' in str(exc) or 'invalid' in str(exc) or 'JWT' in str(exc) else 'unclear - ' + redact(f'{type(exc).__name__}: {exc}')}")
    print("RESULT:", "all checks passed" if not failures else f"{failures} table check(s) failed")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
