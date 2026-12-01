import logging

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import ValidationError

from app.auth.dependencies import AuthUser, get_current_user
from app.calculations.energy import energy_balance, settle_month
from app.schemas.prediction import (
    LatestPredictionResponse,
    ModelInfo,
    MonthlyPredictionRequest,
    MonthlyPredictionResponse,
    PredictionHistoryResponse,
    TrendPoint,
)
from app.services import prediction, prediction_history

logger = logging.getLogger("heliomind")

router = APIRouter(prefix="/predictions", tags=["ml-prediction"])


def _model_unavailable(exc: Exception) -> HTTPException:
    return HTTPException(status_code=503, detail="The prediction model is currently unavailable")


@router.get("/model-info", response_model=ModelInfo)
def get_model_info(user: AuthUser = Depends(get_current_user)) -> ModelInfo:
    try:
        return ModelInfo(**prediction.model_info())
    except prediction.ModelUnavailableError as exc:
        raise _model_unavailable(exc)


@router.post("/monthly", response_model=MonthlyPredictionResponse)
def predict_monthly(
    body: MonthlyPredictionRequest,
    user: AuthUser = Depends(get_current_user),
) -> MonthlyPredictionResponse:
    try:
        monthly = prediction.predict_year(body.year)
        info = ModelInfo(**prediction.model_info())
    except prediction.ModelUnavailableError as exc:
        raise _model_unavailable(exc)

    generation = monthly[body.month - 1]
    settlement = settle_month(generation, body.consumption_kwh, body.existing_credits, body.tariff_per_kwh)
    trend = [
        TrendPoint(month=i + 1, generation_kwh=g, balance_kwh=round(energy_balance(g, body.consumption_kwh), 2))
        for i, g in enumerate(monthly)
    ]
    result = {
        "year": body.year,
        "month": body.month,
        "tariff_per_kwh": body.tariff_per_kwh,
        "existing_credits": body.existing_credits,
        "generation_kwh": settlement.generation_kwh,
        "consumption_kwh": settlement.consumption_kwh,
        "balance_kwh": settlement.balance_kwh,
        "balance_status": settlement.balance_status,
        "credits_earned": settlement.credits_earned,
        "credits_used": settlement.credits_used,
        "credits_remaining": settlement.credits_remaining,
        "grid_energy_kwh": settlement.grid_energy_kwh,
        "savings_inr": settlement.savings_inr,
    }

    saved, history_id, warning = False, None, None
    try:
        row = prediction_history.save_prediction(user.id, body.model_dump(), result)
        saved, history_id = True, row.get("id")
    except Exception as exc:
        logger.exception("Could not store prediction history", exc_info=exc)
        warning = "Prediction completed but could not be saved to history."

    return MonthlyPredictionResponse(
        **result, monthly_trend=trend, model=info, saved=saved, history_id=history_id, warning=warning
    )


@router.get("/latest", response_model=LatestPredictionResponse)
def get_latest(user: AuthUser = Depends(get_current_user)) -> LatestPredictionResponse:
    """200 {item: null} = the user has no prediction (normal). Any failure is a non-200 with a specific error code."""
    try:
        return LatestPredictionResponse(item=prediction_history.get_latest_prediction(user.id))
    except prediction_history.PredictionStoreError as exc:
        raise HTTPException(status_code=503, detail=exc.http_detail())
    except ValidationError as exc:  # a stored record that does not fit the response contract
        logger.error("Latest prediction record failed response validation: %s", exc)
        raise HTTPException(status_code=503, detail=prediction_history.DatabaseError(prediction_history.INVALID_RECORD).http_detail())


@router.get("/history", response_model=PredictionHistoryResponse)
def get_history(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0, le=1_000_000),
    user: AuthUser = Depends(get_current_user),
) -> PredictionHistoryResponse:
    try:
        return PredictionHistoryResponse(**prediction_history.list_predictions_page(user.id, limit, offset))
    except Exception as exc:
        logger.exception("Prediction history store error", exc_info=exc)
        raise HTTPException(status_code=503, detail="Prediction history is unavailable")
