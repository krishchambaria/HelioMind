"""Profile service.

The backend talks to Supabase with the service-role client (which bypasses RLS), so every query here is filtered by
the user id taken from the verified access token - never from request input. Only columns in UPDATABLE_FIELDS can be
written. Email and password are NOT handled here: they change through the Supabase Auth flow.
"""
import logging

from app.database.supabase_client import get_supabase

logger = logging.getLogger("heliomind")

TABLE = "profiles"
COLUMNS = "id,full_name,email,created_at"
UPDATABLE_FIELDS = ("full_name",)


class ProfileError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


# ---- persistence ---------------------------------------------------------------------------------
def fetch_row(user_id: str) -> dict | None:
    res = get_supabase().table(TABLE).select(COLUMNS).eq("id", user_id).limit(1).execute()
    rows = res.data or []
    return rows[0] if rows else None


def ensure_row(user_id: str, email: str | None) -> dict:
    """Returns the user's profile row, creating it if the signup trigger / 0006 backfill missed it."""
    row = fetch_row(user_id)
    if row is not None:
        return row
    get_supabase().table(TABLE).upsert(
        {"id": user_id, "email": email}, on_conflict="id", ignore_duplicates=True
    ).execute()
    row = fetch_row(user_id)
    if row is None:
        raise ProfileError(404, "Profile not found")
    return row


def update_row(user_id: str, changes: dict) -> dict:
    res = get_supabase().table(TABLE).update(changes).eq("id", user_id).execute()
    rows = res.data or []
    if not rows:
        raise ProfileError(404, "Profile not found")
    return rows[0]


def sync_display_name(user_id: str, full_name: str) -> None:
    """Keeps auth user_metadata.full_name (read by the app shell) in step with profiles.full_name."""
    admin = get_supabase().auth.admin
    existing = admin.get_user_by_id(user_id)
    metadata = dict(getattr(getattr(existing, "user", None), "user_metadata", None) or {})
    metadata["full_name"] = full_name
    admin.update_user_by_id(user_id, {"user_metadata": metadata})


# ---- use cases -----------------------------------------------------------------------------------
def _to_profile(row: dict, auth_email: str | None) -> dict:
    return {
        "id": row["id"],
        "full_name": row.get("full_name"),
        # The verified auth email is authoritative (profiles.email is only written at signup).
        "email": auth_email or row.get("email"),
        "created_at": row.get("created_at"),
    }


def get_profile(user_id: str, email: str | None) -> dict:
    return _to_profile(ensure_row(user_id, email), email)


def update_profile(user_id: str, email: str | None, changes: dict) -> dict:
    changes = {k: v for k, v in changes.items() if k in UPDATABLE_FIELDS}
    row = ensure_row(user_id, email)
    if not changes:  # nothing supplied: existing values are preserved
        return _to_profile(row, email)
    row = update_row(user_id, changes)
    if "full_name" in changes:
        try:
            sync_display_name(user_id, changes["full_name"])
        except Exception as exc:
            logger.exception("Profile auth-metadata sync failed", exc_info=exc)
            raise ProfileError(
                503, "Your name was saved but your account display name could not be refreshed. Please try again."
            )
    return _to_profile(row, email)
