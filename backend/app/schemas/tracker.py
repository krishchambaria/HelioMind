from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

Source = Literal["hardware", "none"]
Connection = Literal["connected", "disconnected", "device_error", "no_data"]
Mode = Literal["automatic", "manual"]
State = Literal["idle", "tracking", "moving", "error"]

AZIMUTH_RANGE = (0.0, 360.0)
ELEVATION_RANGE = (0.0, 90.0)


class Orientation(BaseModel):
    azimuth: float | None = None
    elevation: float | None = None
    timestamp: datetime | None = None


class TrackerStatus(BaseModel):
    connection: Connection
    source: Source
    mode: Mode | None = None
    state: State | None = None
    last_update: datetime | None = None
    last_movement: datetime | None = None
    efficiency_percent: float | None = None  # only set when supported by real measurements
    control_available: bool
    messages: list[str] = []


class TrackerPosition(BaseModel):
    source: Source
    actual: Orientation | None = None  # confirmed / reported position
    requested: Orientation | None = None  # last requested manual position
    target: Orientation | None = None  # automatic-mode target, when known
    sun: Orientation | None = None  # sun position, when known


class HistoryItem(BaseModel):
    timestamp: datetime
    azimuth: float | None = None
    elevation: float | None = None
    mode: Mode | None = None
    state: State | None = None
    movement_deg: float | None = None  # change vs the previous (older) reading


class HistoryResponse(BaseModel):
    source: Source
    items: list[HistoryItem]
    total: int
    limit: int
    offset: int


class ModeRequest(BaseModel):
    mode: Mode


class PositionRequest(BaseModel):
    azimuth: float = Field(ge=AZIMUTH_RANGE[0], le=AZIMUTH_RANGE[1])
    elevation: float = Field(ge=ELEVATION_RANGE[0], le=ELEVATION_RANGE[1])


class CommandResponse(BaseModel):
    accepted: bool
    physically_confirmed: bool  # True only when a real device confirms
    mode: Mode | None = None
    requested: Orientation | None = None
    message: str
