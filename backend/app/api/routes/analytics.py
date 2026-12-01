import logging
from datetime import date
from typing import Callable, Literal, TypeVar

from fastapi import APIRouter, Depends, HTTPException, Query

from app.auth.dependencies import AuthUser, get_current_user
from app.schemas.analytics import (
    AnalyticsMonthlyResponse,
    AnalyticsReport,
    AnalyticsSummary,
    AnalyticsYearlyResponse,
)
from app.services import analytics as svc

logger = logging.getLogger("heliomind")

router = APIRouter(prefix="/analytics", tags=["analytics"])

T = TypeVar("T")


def _range(
    start_date: date | None = Query(None, description="Range start; the month containing it is included"),
    end_date: date | None = Query(None, description="Range end; the month containing it is included"),
) -> tuple[date | None, date | None]:
    if start_date and end_date and (start_date.year, start_date.month) > (end_date.year, end_date.month):
        raise HTTPException(status_code=422, detail="start_date must not be after end_date")
    return start_date, end_date


def _run(fn: Callable[[], T]) -> T:
    try:
        return fn()
    except RuntimeError:  # Supabase credentials not configured
        raise HTTPException(status_code=503, detail="Analytics service is not configured")
    except Exception as exc:
        logger.exception("Analytics store error", exc_info=exc)
        raise HTTPException(status_code=503, detail="Analytics are temporarily unavailable")


@router.get("/summary", response_model=AnalyticsSummary)
def get_summary(rng=Depends(_range), user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(lambda: svc.get_summary(user.id, *rng))


@router.get("/monthly", response_model=AnalyticsMonthlyResponse)
def get_monthly(rng=Depends(_range), user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(lambda: svc.get_monthly(user.id, *rng))


@router.get("/yearly", response_model=AnalyticsYearlyResponse)
def get_yearly(rng=Depends(_range), user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(lambda: svc.get_yearly(user.id, *rng))


@router.get("/reports", response_model=AnalyticsReport)
def get_report(
    period: Literal["monthly", "yearly"] = Query("monthly"),
    rng=Depends(_range),
    user: AuthUser = Depends(get_current_user),
) -> dict:
    return _run(lambda: svc.get_report(user.id, period, *rng))
