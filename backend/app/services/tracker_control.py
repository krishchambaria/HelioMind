"""Tracker command interface. Real hardware control is intentionally NOT implemented:
no device, driver or protocol is assumed. A future controller implements TrackerController."""
from typing import Protocol

from app.schemas.tracker import CommandResponse, Mode


class ControlUnavailable(Exception):
    """Hardware control is not configured or the device is unreachable."""


class InvalidCommand(Exception):
    """Command is valid input but not allowed in the current state."""


class TrackerController(Protocol):
    def set_mode(self, user_id: str, mode: Mode) -> CommandResponse: ...

    def move_to(self, user_id: str, azimuth: float, elevation: float) -> CommandResponse: ...


class UnconfiguredTrackerController:
    def set_mode(self, user_id, mode):
        raise ControlUnavailable("Tracker hardware control is not configured.")

    def move_to(self, user_id, azimuth, elevation):
        raise ControlUnavailable("Tracker hardware control is not configured.")


def get_tracker_controller() -> TrackerController:
    return UnconfiguredTrackerController()
