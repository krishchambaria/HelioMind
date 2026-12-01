"""Energy-management calculations: the single source of truth for balance, credits, grid draw and savings.

Net-metering model used by HelioMind:
  * 1 energy credit (pt) == 1 kWh of exported surplus (CREDITS_PER_KWH).
  * A surplus month banks credits; a deficit month consumes existing credits first, the rest comes from the grid.
  * Savings = energy that did not have to be bought from the grid (direct solar use + credits used) x tariff.
"""
from dataclasses import dataclass

CREDITS_PER_KWH = 1.0
BALANCE_EPSILON_KWH = 0.005


@dataclass(frozen=True)
class EnergySettlement:
    generation_kwh: float
    consumption_kwh: float
    balance_kwh: float
    balance_status: str  # "surplus" | "deficit" | "balanced"
    credits_earned: float
    credits_used: float
    credits_remaining: float
    grid_energy_kwh: float
    savings_inr: float


def energy_balance(generation_kwh: float, consumption_kwh: float) -> float:
    return generation_kwh - consumption_kwh


def settle_month(
    generation_kwh: float,
    consumption_kwh: float,
    existing_credits: float,
    tariff_per_kwh: float,
) -> EnergySettlement:
    if min(generation_kwh, consumption_kwh, existing_credits, tariff_per_kwh) < 0:
        raise ValueError("Energy, credit and tariff values must not be negative")

    balance = energy_balance(generation_kwh, consumption_kwh)
    if abs(balance) < BALANCE_EPSILON_KWH:
        balance = 0.0

    if balance >= 0:
        status = "balanced" if balance == 0 else "surplus"
        credits_earned = balance * CREDITS_PER_KWH
        covered_kwh = 0.0
        grid_kwh = 0.0
    else:
        status = "deficit"
        credits_earned = 0.0
        deficit = -balance
        covered_kwh = min(existing_credits / CREDITS_PER_KWH, deficit)
        grid_kwh = deficit - covered_kwh

    credits_used = covered_kwh * CREDITS_PER_KWH
    credits_remaining = existing_credits + credits_earned - credits_used
    solar_direct_kwh = min(generation_kwh, consumption_kwh)
    savings = (solar_direct_kwh + covered_kwh) * tariff_per_kwh

    r = lambda v: round(v, 2)  # noqa: E731
    return EnergySettlement(
        generation_kwh=r(generation_kwh),
        consumption_kwh=r(consumption_kwh),
        balance_kwh=r(balance),
        balance_status=status,
        credits_earned=r(credits_earned),
        credits_used=r(credits_used),
        credits_remaining=r(credits_remaining),
        grid_energy_kwh=r(grid_kwh),
        savings_inr=r(savings),
    )
