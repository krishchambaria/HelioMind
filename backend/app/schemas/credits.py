from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field


class CreditProcessRequest(BaseModel):
    year: int = Field(ge=2000, le=2100)
    month: int = Field(ge=1, le=12)
    consumption_kwh: float = Field(ge=0, le=1_000_000, allow_inf_nan=False)
    tariff_per_kwh: float = Field(default=8.0, gt=0, le=1000, allow_inf_nan=False)
    prediction_id: int | None = Field(default=None, gt=0)


class CreditTransaction(BaseModel):
    id: int
    user_id: str
    date: datetime
    type: Literal["earned", "used"]
    energy_kwh: float
    credits: float
    billing_period: date | None = None
    prediction_id: int | None = None
    description: str | None = None


class CreditSummary(BaseModel):
    credits_per_kwh: float
    total_earned: float
    total_used: float
    balance: float
    earned_this_month: float
    used_this_month: float
    surplus_kwh_converted: float
    deficit_kwh_covered: float
    transaction_count: int


class CreditTransactionsResponse(BaseModel):
    items: list[CreditTransaction]
    total: int
    limit: int
    offset: int


class MonthlyCreditPoint(BaseModel):
    month: str  # YYYY-MM
    label: str
    earned: float
    used: float
    net: float


class BalancePoint(BaseModel):
    date: datetime
    balance: float
    type: Literal["earned", "used"]
    credits: float


class MonthlyHistoryResponse(BaseModel):
    months: list[MonthlyCreditPoint]
    balance_series: list[BalancePoint]


class CreditSettlement(BaseModel):
    generation_kwh: float
    consumption_kwh: float
    balance_kwh: float
    balance_status: Literal["surplus", "deficit", "balanced"]
    opening_balance: float
    credits_earned: float
    credits_used: float
    credits_remaining: float
    grid_energy_kwh: float


class CreditProcessResponse(BaseModel):
    year: int
    month: int
    duplicate: bool  # True: this billing month was already settled; nothing was written
    recorded: bool  # True: a ledger transaction exists for this billing month
    balance: float
    settlement: CreditSettlement | None = None  # None for duplicates (no recalculation is done)
    transaction: CreditTransaction | None = None
    message: str
