import logging
from typing import Callable, TypeVar

from fastapi import APIRouter, Depends, HTTPException

from app.auth.dependencies import AuthUser, get_current_user
from app.schemas.profile import ProfileResponse, ProfileUpdateRequest
from app.services import profile as svc

logger = logging.getLogger("heliomind")

router = APIRouter(prefix="/profile", tags=["profile"])

T = TypeVar("T")


def _run(fn: Callable[[], T]) -> T:
    try:
        return fn()
    except svc.ProfileError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message)
    except RuntimeError:  # Supabase credentials not configured
        raise HTTPException(status_code=503, detail="Profile service is not configured")
    except Exception as exc:
        logger.exception("Profile store error", exc_info=exc)
        raise HTTPException(status_code=503, detail="Profile is temporarily unavailable")


@router.get("", response_model=ProfileResponse)
def get_profile(user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(lambda: svc.get_profile(user.id, user.email))


@router.patch("", response_model=ProfileResponse)
def update_profile(body: ProfileUpdateRequest, user: AuthUser = Depends(get_current_user)) -> dict:
    # Identity comes only from the verified token; the body can never name a user.
    return _run(lambda: svc.update_profile(user.id, user.email, body.model_dump(exclude_unset=True)))