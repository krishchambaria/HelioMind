from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class MonthlyPredictionRequest(BaseModel):
    year: int = Field(ge=2000, le=2100)
    month: int = Field(ge=1, le=12)
    consumption_kwh: float = Field(ge=0, le=1_000_000, allow_inf_nan=False)
    existing_credits: float = Field(ge=0, le=1_000_000, allow_inf_nan=False)
    tariff_per_kwh: float = Field(gt=0, le=1000, allow_inf_nan=False)


class TrendPoint(BaseModel):
    month: int
    generation_kwh: float
    balance_kwh: float  # generation minus the entered monthly consumption


class ModelMetrics(BaseModel):
    mae: float | None = None
    rmse: float | None = None
    r2: float | None = None


class ModelInfo(BaseModel):
    name: str
    implementation: str
    base_estimators: list[str]
    final_estimator: str | None = None
    features: list[str]
    metrics: ModelMetrics | None = None  # None unless real evaluation results are bundled


class MonthlyPredictionResponse(BaseModel):
    year: int
    month: int
    tariff_per_kwh: float
    existing_credits: float
    generation_kwh: float
    consumption_kwh: float
    balance_kwh: float
    balance_status: Literal["surplus", "deficit", "balanced"]
    credits_earned: float
    credits_used: float
    credits_remaining: float
    grid_energy_kwh: float
    savings_inr: float
    monthly_trend: list[TrendPoint]
    model: ModelInfo
    saved: bool
    history_id: int | None = None
    warning: str | None = None


class PredictionHistoryItem(BaseModel):
    """One saved prediction. year/month are the TARGET billing period; created_at is when it was made.

    Anything that was not stored with the prediction is None (never zero-filled).
    """

    id: int
    created_at: datetime
    year: int
    month: int
    tariff_per_kwh: float | None = None
    generation_kwh: float
    consumption_kwh: float | None = None
    balance_kwh: float | None = None
    credits_used: float | None = None
    credits_remaining: float | None = None
    savings_inr: float | None = None


class LatestPrediction(BaseModel):
    """The user's latest saved prediction. Only fields stored with the prediction; credits earned is not exposed."""

    id: int
    created_at: datetime
    year: int
    month: int
    consumption_kwh: float | None = None
    existing_credits: float | None = None
    tariff_per_kwh: float | None = None
    generation_kwh: float
    balance_kwh: float | None = None
    balance_status: Literal["surplus", "deficit", "balanced"] | None = None
    credits_used: float | None = None
    credits_remaining: float | None = None
    grid_energy_kwh: float | None = None
    savings_inr: float | None = None


class LatestPredictionResponse(BaseModel):
    item: LatestPrediction | None = None  # None: the user has not made a prediction yet


class PredictionHistoryResponse(BaseModel):
    items: list[PredictionHistoryItem]
    total: int | None = None  # all of the user's saved predictions, for pagination
    limit: int | None = None
    offset: int | None = None
