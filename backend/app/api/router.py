from fastapi import APIRouter

from app.api.routes import (
    analytics,
    dashboard,
    energy_credits,
    health,
    live_monitoring,
    ml_prediction,
    profile,
    savings,
    solar_channel,
    solar_tracker,
)

api_router = APIRouter()

for module in (
    health,
    dashboard,
    live_monitoring,
    solar_tracker,
    ml_prediction,
    energy_credits,
    savings,
    analytics,
    profile,
    solar_channel,
):
    api_router.include_router(module.router)
