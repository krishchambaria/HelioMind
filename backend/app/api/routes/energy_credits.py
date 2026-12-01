import logging
from typing import Callable, Literal, TypeVar

from fastapi import APIRouter, Depends, HTTPException, Query

from app.auth.dependencies import AuthUser, get_current_user
from app.schemas.credits import (
    CreditProcessRequest,
    CreditProcessResponse,
    CreditSummary,
    CreditTransactionsResponse,
    MonthlyHistoryResponse,
)
from app.services import energy_credits as svc

logger = logging.getLogger("heliomind")

router = APIRouter(prefix="/credits", tags=["energy-credits"])

T = TypeVar("T")


def _run(fn: Callable[[], T]) -> T:
    try:
        return fn()
    except svc.CreditError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message)
    except RuntimeError:  # Supabase credentials not configured
        raise HTTPException(status_code=503, detail="Credit service is not configured")
    except Exception as exc:
        logger.exception("Energy credits store error", exc_info=exc)
        raise HTTPException(status_code=503, detail="Energy credits are temporarily unavailable")


@router.get("/summary", response_model=CreditSummary)
def get_summary(user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(lambda: svc.get_summary(user.id))


@router.get("/transactions", response_model=CreditTransactionsResponse)
def get_transactions(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0, le=100_000),
    type: Literal["earned", "used"] | None = Query(None),
    user: AuthUser = Depends(get_current_user),
) -> dict:
    return _run(lambda: svc.get_transactions(user.id, limit, offset, type))


@router.get("/monthly-history", response_model=MonthlyHistoryResponse)
def get_monthly_history(
    months: int = Query(12, ge=1, le=36),
    user: AuthUser = Depends(get_current_user),
) -> dict:
    return _run(lambda: svc.get_monthly_history(user.id, months))


@router.post("/process", response_model=CreditProcessResponse)
def process_credits(body: CreditProcessRequest, user: AuthUser = Depends(get_current_user)) -> dict:
    return _run(
        lambda: svc.process_month(
            user.id,
            year=body.year,
            month=body.month,
            consumption_kwh=body.consumption_kwh,
            tariff_per_kwh=body.tariff_per_kwh,
            prediction_id=body.prediction_id,
        )
    )
