from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field


class SavingsCalculateRequest(BaseModel):
    year: int = Field(ge=2000, le=2100)
    month: int = Field(ge=1, le=12)
    consumption_kwh: float = Field(ge=0, le=1_000_000, allow_inf_nan=False)
    tariff_per_kwh: float = Field(gt=0, le=1000, allow_inf_nan=False)  # never defaulted: no invented tariffs


class SavingsRecord(BaseModel):
    id: int
    billing_period: date
    label: str
    calculated_at: datetime
    generation_kwh: float
    consumption_kwh: float
    credits_used: float
    credits_earned: float
    tariff_per_kwh: float
    direct_solar_kwh: float
    grid_energy_kwh: float  # still to be bought from the grid
    grid_energy_avoided_kwh: float  # direct solar + credits used
    direct_savings_inr: float
    credit_savings_inr: float
    savings_inr: float
    grid_cost_inr: float  # estimated: grid_energy_kwh x tariff
    cost_without_solar_inr: float  # estimated: consumption_kwh x tariff
    basis: Literal["calculated"]  # never a verified bill saving


class SavingsSummary(BaseModel):
    basis: Literal["calculated"] = "calculated"
    verified_bill_savings: None = None  # no verified bill data is collected
    scope_year: int | None = None
    record_count: int
    available_years: list[int]
    latest_period: str | None = None
    total_savings: float | None = None
    cumulative_savings: float | None = None  # all-time running total up to the end of the scope
    direct_solar_savings: float | None = None
    credit_savings: float | None = None
    credits_used: float | None = None
    grid_energy_avoided_kwh: float | None = None
    remaining_grid_kwh: float | None = None
    estimated_grid_cost: float | None = None
    cost_without_solar: float | None = None
    current_month_label: str
    this_month_savings: float | None = None


class SavingsHistoryResponse(BaseModel):
    items: list[SavingsRecord]
    total: int
    limit: int
    offset: int


class SavingsMonthlyPoint(BaseModel):
    month: str  # YYYY-MM
    label: str
    generation_kwh: float
    consumption_kwh: float
    direct_savings_inr: float
    credit_savings_inr: float
    savings_inr: float
    grid_energy_kwh: float
    grid_cost_inr: float
    cost_without_solar_inr: float
    cumulative_savings_inr: float


class SavingsMonthlyResponse(BaseModel):
    months: list[SavingsMonthlyPoint]


class SavingsCalculateResponse(BaseModel):
    year: int
    month: int
    duplicate: bool  # True: this billing month already has a record; nothing was written
    record: SavingsRecord
    message: str
