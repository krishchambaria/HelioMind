import logging
from typing import Callable, TypeVar

from fastapi import APIRouter, Depends, HTTPException, Query

from app.auth.dependencies import AuthUser, get_current_user
from app.schemas.savings import (
    SavingsCalculateRequest,
    SavingsCalculateResponse,
    SavingsHistoryResponse,
    SavingsMonthlyResponse,
    SavingsSummary,
)
from app.services import energy_credits
from app.services import savings as svc

logger = logging.getLogger("heliomind")

router = APIRouter(prefix="/savings", tags=["savings"])

T = TypeVar("T")
Year = Query(None, ge=2000, le=2100)


def _run(fn: Callable[[], T]) -> T:
    try:
        return fn()
    except (svc.SavingsError, energy_credits.CreditError) as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message)
    except RuntimeError:  # Supabase credentials not configured
        raise HTTPException(status_code=503, detail="Savings service is not configured")
    except Exception as exc:
        logger.exception("Savings store error", exc_info=exc)
        raise HTTPException(status_code=503, detail="Savings are temporarily unavailable")


@router.get("/summary", response_model=SavingsSummary)
def get_summary(year: int | None = Year, user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(lambda: svc.get_summary(user.id, year))


@router.get("/history", response_model=SavingsHistoryResponse)
def get_history(
    year: int | None = Year,
    month: int | None = Query(None, ge=1, le=12),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0, le=100_000),
    user: AuthUser = Depends(get_current_user),
) -> dict:
    if month is not None and year is None:
        raise HTTPException(status_code=422, detail="A month filter requires a year")
    return _run(lambda: svc.get_history(user.id, year, month, limit, offset))


@router.get("/monthly", response_model=SavingsMonthlyResponse)
def get_monthly(year: int | None = Year, user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(lambda: svc.get_monthly(user.id, year))


@router.post("/calculate", response_model=SavingsCalculateResponse)
def calculate(body: SavingsCalculateRequest, user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(
        lambda: svc.calculate(
            user.id,
            year=body.year,
            month=body.month,
            consumption_kwh=body.consumption_kwh,
            tariff_per_kwh=body.tariff_per_kwh,
        )
    )
