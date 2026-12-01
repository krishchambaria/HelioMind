from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class AnalyticsTotals(BaseModel):
    months_count: int  # months with a calculated savings record (the source of generation/usage/savings)
    generation_kwh: float | None = None  # ML-predicted, not measured
    consumption_kwh: float | None = None  # entered by the user
    net_balance_kwh: float | None = None
    surplus_kwh: float | None = None
    deficit_kwh: float | None = None
    grid_energy_kwh: float | None = None
    savings_inr: float | None = None  # calculated estimate, not verified bill savings
    direct_savings_inr: float | None = None
    credit_savings_inr: float | None = None
    credits_earned: float | None = None  # credit ledger
    credits_used: float | None = None
    energy_covered_pct: float | None = None  # share of consumption met by solar + credits


class AnalyticsSummary(AnalyticsTotals):
    generation_source: Literal["ml_predicted"] = "ml_predicted"
    measured_generation_kwh: None = None  # sensor energy totals are not aggregated
    savings_basis: Literal["calculated"] = "calculated"
    credits_remaining: float | None = None  # current ledger balance (all time)
    first_period: str | None = None
    last_period: str | None = None


class AnalyticsMonthlyPoint(BaseModel):
    month: str  # YYYY-MM
    label: str
    year: int
    has_savings_record: bool
    generation_kwh: float | None = None
    consumption_kwh: float | None = None
    balance_kwh: float | None = None
    surplus_kwh: float | None = None
    deficit_kwh: float | None = None
    grid_energy_kwh: float | None = None
    savings_inr: float | None = None
    direct_savings_inr: float | None = None
    credit_savings_inr: float | None = None
    credits_earned: float | None = None
    credits_used: float | None = None
    credits_balance: float | None = None  # ledger balance at month end


class AnalyticsMonthlyResponse(BaseModel):
    months: list[AnalyticsMonthlyPoint]


class AnalyticsYearlyPoint(AnalyticsTotals):
    year: int
    credits_closing_balance: float | None = None


class AnalyticsYearlyResponse(BaseModel):
    years: list[AnalyticsYearlyPoint]


class AnalyticsReport(BaseModel):
    period: Literal["monthly", "yearly"]
    generated_at: datetime
    start: str | None = None
    end: str | None = None
    monthly: list[AnalyticsMonthlyPoint] | None = None
    yearly: list[AnalyticsYearlyPoint] | None = None
    totals: AnalyticsSummary
    notes: list[str]
