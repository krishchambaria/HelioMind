"""Classification of failures when talking to Supabase, so the real cause is reported instead of being hidden.

Every failure becomes a DatabaseError with a stable `code` and a safe `message`. In non-production environments a
`detail` (exception type and a redacted message) is included as well, so the cause is visible in the HTTP response
and the backend log. Keys, tokens and the Supabase service-role value are always redacted.
"""
import logging
import re

import httpx

from app.config import get_settings

logger = logging.getLogger("heliomind")

NOT_CONFIGURED = "service_not_configured"
TABLE_MISSING = "database_table_missing"
PERMISSION_DENIED = "database_permission_denied"
SCHEMA_MISMATCH = "database_schema_mismatch"
DATABASE_ERROR = "database_error"
DATABASE_UNREACHABLE = "database_unreachable"
UNEXPECTED_ERROR = "backend_unexpected_error"
INVALID_RECORD = "invalid_record"

MESSAGES = {
    NOT_CONFIGURED: "The data service is not configured on the backend (Supabase URL / service role key).",
    TABLE_MISSING: "A required database table does not exist. Apply the Supabase migrations.",
    PERMISSION_DENIED: "The backend is not allowed to read the database. Check the Supabase service role key.",
    SCHEMA_MISMATCH: "A database table does not match the expected columns. Apply the Supabase migrations.",
    DATABASE_ERROR: "The database returned an error while reading your data.",
    DATABASE_UNREACHABLE: "The database could not be reached from the backend.",
    UNEXPECTED_ERROR: "The backend failed while reading your data. See the backend log for details.",
    INVALID_RECORD: "A saved record is incomplete or has an unexpected format.",
}

_SECRET_PATTERNS = [
    re.compile(r"eyJ[\w-]{5,}\.[\w-]{5,}\.[\w-]*"),  # JWTs (anon / service-role keys, user tokens)
    re.compile(r"sb_(?:secret|publishable)_[\w-]+"),
    re.compile(r"(?i)(apikey|authorization|bearer)\W{0,3}[\w.\-]{12,}"),
]


def redact(text: str) -> str:
    s = get_settings()
    for secret in (s.supabase_service_role_key, s.supabase_jwt_secret):
        if secret and len(secret) >= 8:
            text = text.replace(secret, "[redacted]")
    for pat in _SECRET_PATTERNS:
        text = pat.sub("[redacted]", text)
    return text[:400]


class DatabaseError(Exception):
    def __init__(self, code: str, log_detail: str = ""):
        super().__init__(MESSAGES[code])
        self.code, self.message, self.log_detail = code, MESSAGES[code], redact(log_detail)

    def http_detail(self) -> dict:
        body = {"code": self.code, "message": self.message}
        if get_settings().app_env.lower() != "production" and self.log_detail:
            body["detail"] = self.log_detail
        return body


def classify(exc: Exception) -> DatabaseError:
    """Maps any failure raised while reading Supabase to a DatabaseError. Nothing is labelled 'unreachable' unless
    it really is a transport failure."""
    if isinstance(exc, DatabaseError):
        return exc
    name = f"{type(exc).__name__}: {exc}"
    if isinstance(exc, RuntimeError) and "not configured" in str(exc):
        return DatabaseError(NOT_CONFIGURED, name)
    if isinstance(exc, httpx.TransportError):  # connect / DNS / TLS / timeout / read errors
        return DatabaseError(DATABASE_UNREACHABLE, name)
    if hasattr(exc, "message") and hasattr(exc, "code") and hasattr(exc, "hint"):  # postgrest APIError (code may be None)
        code = str(exc.code) if exc.code is not None else ""
        detail = f"APIError code={code or 'none'}: {exc.message}"
        if code in ("PGRST205", "42P01"):
            return DatabaseError(TABLE_MISSING, detail)
        if code in ("42501", "PGRST301", "PGRST302") or re.search(r"(?i)invalid api key|jwt|permission denied", str(exc.message)):
            return DatabaseError(PERMISSION_DENIED, detail)
        if code in ("42703", "PGRST204", "PGRST100", "22P02"):
            return DatabaseError(SCHEMA_MISMATCH, detail)
        return DatabaseError(DATABASE_ERROR, detail)
    return DatabaseError(UNEXPECTED_ERROR, name)
