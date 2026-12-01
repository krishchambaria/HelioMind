import logging
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query

from app.auth.dependencies import AuthUser, get_current_user
from app.schemas.tracker import (
    CommandResponse,
    HistoryResponse,
    ModeRequest,
    PositionRequest,
    TrackerPosition,
    TrackerStatus,
)
from app.services.tracker_control import (
    ControlUnavailable,
    InvalidCommand,
    TrackerController,
    get_tracker_controller,
)
from app.services.tracker_sources import TrackerSource, get_tracker_source

logger = logging.getLogger("heliomind")

router = APIRouter(prefix="/tracker", tags=["tracker"])


def _store_unavailable(exc: Exception) -> HTTPException:
    logger.exception("Tracker data store error", exc_info=exc)
    return HTTPException(status_code=503, detail="Tracker data store is unavailable")


def _command(call) -> CommandResponse:
    try:
        return call()
    except ControlUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    except InvalidCommand as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@router.get("/status", response_model=TrackerStatus)
def tracker_status(
    user: AuthUser = Depends(get_current_user),
    source: TrackerSource = Depends(get_tracker_source),
) -> TrackerStatus:
    try:
        return source.status(user.id)
    except Exception as exc:
        raise _store_unavailable(exc)


@router.get("/position", response_model=TrackerPosition)
def tracker_position(
    user: AuthUser = Depends(get_current_user),
    source: TrackerSource = Depends(get_tracker_source),
) -> TrackerPosition:
    try:
        return source.position(user.id)
    except Exception as exc:
        raise _store_unavailable(exc)


@router.get("/history", response_model=HistoryResponse)
def tracker_history(
    start: datetime | None = None,
    end: datetime | None = None,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    user: AuthUser = Depends(get_current_user),
    source: TrackerSource = Depends(get_tracker_source),
) -> HistoryResponse:
    if start and end and start > end:
        raise HTTPException(status_code=422, detail="start must not be after end")
    try:
        items, total = source.history(user.id, start, end, limit, offset)
    except Exception as exc:
        raise _store_unavailable(exc)
    return HistoryResponse(
        source=source.name, items=items, total=total, limit=limit, offset=offset
    )


@router.post("/mode", response_model=CommandResponse)
def set_tracker_mode(
    body: ModeRequest,
    user: AuthUser = Depends(get_current_user),
    controller: TrackerController = Depends(get_tracker_controller),
) -> CommandResponse:
    return _command(lambda: controller.set_mode(user.id, body.mode))


@router.post("/position", response_model=CommandResponse)
def set_tracker_position(
    body: PositionRequest,
    user: AuthUser = Depends(get_current_user),
    controller: TrackerController = Depends(get_tracker_controller),
) -> CommandResponse:
    return _command(lambda: controller.move_to(user.id, body.azimuth, body.elevation))
