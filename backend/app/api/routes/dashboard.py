import logging
from datetime import date
from typing import Callable

from fastapi import APIRouter, Depends, HTTPException, Query

from app.auth.dependencies import AuthUser, get_current_user
from app.database.errors import UNEXPECTED_ERROR, classify
from app.schemas.dashboard_usage import CurrentMonthUsage, DashboardUsageHistoryResponse, DashboardUsageResponse
from app.services import dashboard as svc
from app.services import dashboard_usage as usage_svc

logger = logging.getLogger("heliomind")

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def _run(fn: Callable[[], dict]) -> dict:
    """Runs a dashboard read. Failures are classified (not configured / table missing / permission / schema /
    unreachable / unexpected) and returned with a specific error code instead of one generic message."""
    try:
        return fn()
    except HTTPException:
        raise
    except Exception as exc:
        err = classify(exc)
        logger.error("Dashboard read failed [%s] %s", err.code, err.log_detail, exc_info=err.code == UNEXPECTED_ERROR)
        raise HTTPException(status_code=503, detail=err.http_detail())


@router.get("/summary")
def get_summary(user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(lambda: svc.summary(user.id))


@router.get("/monthly")
def get_monthly(user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(lambda: svc.monthly(user.id))


@router.get("/balance")
def get_balance(user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(lambda: svc.balance(user.id))


@router.get("/credits")
def get_credits(user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(lambda: svc.credits(user.id))


@router.get("/savings")
def get_savings(user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(lambda: svc.savings(user.id))


@router.get("/activity")
def get_activity(user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(lambda: svc.activity(user.id))


# ---- usage & history (credits used, money saved, consumption, generation) ------------------------
def _range(
    start_date: date | None = Query(None, description="Range start; the month containing it is included"),
    end_date: date | None = Query(None, description="Range end; the month containing it is included"),
) -> tuple[date | None, date | None]:
    if start_date and end_date and (start_date.year, start_date.month) > (end_date.year, end_date.month):
        raise HTTPException(status_code=422, detail="start_date must not be after end_date")
    return start_date, end_date


@router.get("/usage", response_model=DashboardUsageResponse)
def get_usage(user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(lambda: usage_svc.get_usage(user.id))


@router.get("/usage/current-month", response_model=CurrentMonthUsage)
def get_current_month_usage(user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(lambda: usage_svc.get_usage(user.id)["current_month"])


@router.get("/usage/history", response_model=DashboardUsageHistoryResponse)
def get_usage_history(rng=Depends(_range), user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(lambda: usage_svc.get_history(user.id, *rng))
