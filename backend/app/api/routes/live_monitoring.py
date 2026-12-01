import logging
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query

from app.auth.dependencies import AuthUser, get_current_user
from app.schemas.monitoring import CurrentResponse, HistoryResponse, StatusResponse
from app.services.monitoring_sources import ReadingSource, get_reading_source

logger = logging.getLogger("heliomind")

router = APIRouter(prefix="/monitoring", tags=["monitoring"])


def _store_unavailable(exc: Exception) -> HTTPException:
    logger.exception("Monitoring data store error", exc_info=exc)
    return HTTPException(status_code=503, detail="Monitoring data store is unavailable")


@router.get("/current", response_model=CurrentResponse)
def current(
    user: AuthUser = Depends(get_current_user),
    source: ReadingSource = Depends(get_reading_source),
) -> CurrentResponse:
    try:
        rows = source.latest(user.id, 2)
    except Exception as exc:
        raise _store_unavailable(exc)
    return CurrentResponse(
        source=source.name if rows else "none",
        reading=rows[0] if rows else None,
        previous=rows[1] if len(rows) > 1 else None,
    )


@router.get("/history", response_model=HistoryResponse)
def history(
    start: datetime | None = None,
    end: datetime | None = None,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    user: AuthUser = Depends(get_current_user),
    source: ReadingSource = Depends(get_reading_source),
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


@router.get("/status", response_model=StatusResponse)
def status(
    user: AuthUser = Depends(get_current_user),
    source: ReadingSource = Depends(get_reading_source),
) -> StatusResponse:
    try:
        return source.status(user.id)
    except Exception as exc:
        raise _store_unavailable(exc)
