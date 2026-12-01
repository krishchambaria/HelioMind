from datetime import datetime
from typing import Literal

from pydantic import BaseModel

Source = Literal["hardware", "none"]
Connection = Literal["connected", "disconnected", "sensor_error", "no_data"]


class Reading(BaseModel):
    timestamp: datetime
    voltage: float | None = None
    current: float | None = None
    power: float | None = None
    energy_kwh: float | None = None


class CurrentResponse(BaseModel):
    source: Source
    reading: Reading | None = None
    previous: Reading | None = None


class HistoryResponse(BaseModel):
    source: Source
    items: list[Reading]
    total: int
    limit: int
    offset: int


class SensorStatus(BaseModel):
    name: str
    available: bool | None = None  # None = unknown


class StatusResponse(BaseModel):
    connection: Connection
    source: Source
    last_update: datetime | None = None
    monitoring_active: bool
    sensors: list[SensorStatus]
    messages: list[str] = []
