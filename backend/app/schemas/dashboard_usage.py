from datetime import date
from typing import Literal

from pydantic import BaseModel

UsageSource = Literal["savings_record", "saved_prediction"]


class UsageMonth(BaseModel):
    month: str  # YYYY-MM (calendar month, UTC)
    label: str
    year: int
    period_start: date
    period_end: date
    is_current_month: bool
    is_future_period: bool = False  # target month of a saved prediction that has not started yet
    sources: list[str]  # savings_record | saved_prediction | credit_ledger; empty = no stored record
    usage_source: UsageSource | None = None
    has_prediction: bool = False  # a saved prediction targets this month
    consumption_kwh: float | None = None  # user entered; None = not recorded (never zero-filled)
    generation_kwh: float | None = None  # ML-predicted; reported separately from consumption
    credits_used: float | None = None  # credit_transactions ledger
    credits_earned: float | None = None
    prediction_credits_used: float | None = None  # saved with the month's latest prediction; None = not recorded
    prediction_savings_inr: float | None = None  # estimate saved with that prediction; None = not recorded
    savings_inr: float | None = None  # calculated estimate, not verified bill savings
    direct_savings_inr: float | None = None
    credit_savings_inr: float | None = None
    grid_energy_kwh: float | None = None
    tariff_per_kwh: float | None = None


class UsageRange(BaseModel):
    through: date
    earliest_period: str | None = None
    earliest_date: date | None = None
    latest_period: str | None = None
    months_spanned: int = 0
    months_with_data: int = 0


class UsageTotals(BaseModel):
    total_credits_used: float | None = None  # sum over saved predictions (one per target month); 0 with none
    credits_used_months: int = 0  # months whose prediction stored credits used
    total_credits_earned: float | None = None
    total_money_saved_inr: float | None = None
    direct_savings_inr: float | None = None
    credit_savings_inr: float | None = None
    savings_months: int = 0
    total_consumption_kwh: float | None = None
    consumption_months: int = 0
    consumption_months_by_source: dict[str, int] = {}
    total_generation_kwh: float | None = None


class CurrentMonthUsage(BaseModel):
    month: str
    label: str
    period_start: date
    period_end: date
    days_elapsed: int
    days_in_month: int
    has_data: bool
    message: str | None = None
    usage_source: UsageSource | None = None
    consumption_kwh: float | None = None
    generation_kwh: float | None = None
    credits_used: float | None = None
    credits_earned: float | None = None
    savings_inr: float | None = None
    grid_energy_kwh: float | None = None


class CreditValuation(BaseModel):
    fixed_rate_per_credit: None = None
    credits_per_kwh: float
    formula: str
    tariff_source: str
    credits_used_in_ledger: float | None = None
    credits_used_valued: float | None = None
    credits_used_unvalued: float | None = None
    credit_savings_inr: float | None = None


class ExcludedFuturePeriods(BaseModel):
    count: int
    periods: list[str]


class DashboardUsageResponse(BaseModel):
    as_of: date
    has_data: bool
    message: str | None = None
    data_range: UsageRange
    totals: UsageTotals
    current_month: CurrentMonthUsage
    credit_valuation: CreditValuation
    excluded_future_periods: ExcludedFuturePeriods
    warnings: list[str]
    notes: list[str]
    savings_basis: Literal["calculated"] = "calculated"
    verified_bill_savings: None = None


class DashboardUsageHistoryResponse(BaseModel):
    as_of: date
    has_data: bool
    message: str | None = None
    start: str | None = None
    end: str | None = None
    data_range: UsageRange
    months: list[UsageMonth]
    excluded_future_periods: ExcludedFuturePeriods
    warnings: list[str]
