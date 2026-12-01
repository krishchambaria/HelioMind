from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from app.database.supabase_client import get_supabase

_bearer = HTTPBearer(auto_error=False)


class AuthUser(BaseModel):
    id: str
    email: str | None = None


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> AuthUser:
    """Validates the Supabase access token and returns the authenticated user."""
    if credentials is None:
        raise HTTPException(status_code=401, detail="Missing bearer token")
    try:
        client = get_supabase()
    except RuntimeError:
        raise HTTPException(status_code=503, detail="Authentication service is not configured")
    try:
        result = client.auth.get_user(credentials.credentials)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    if result is None or result.user is None:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return AuthUser(id=result.user.id, email=result.user.email)
