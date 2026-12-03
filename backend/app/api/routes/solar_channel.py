import logging
from fastapi import APIRouter, Depends, HTTPException
from app.auth.dependencies import AuthUser, get_current_user
from app.database.supabase_client import get_supabase
from app.schemas.solar_channel import SolarChannelRequest, SolarChannelResponse
from app.services import solar_channel as svc

logger = logging.getLogger("heliomind")

router = APIRouter(prefix="/monitoring/channel", tags=["monitoring"])

@router.get("", response_model=SolarChannelResponse)
def get_channel(user: AuthUser = Depends(get_current_user)):
    try:
        row = svc.get_channel(user.id)
        return {"connected": bool(row), "channel_id": row.get("channel_id") if row else None,
                "device_name": row.get("device_name") if row else None,
                "updated_at": row.get("updated_at") if row else None}
    except Exception as exc:
        logger.exception("Could not load solar channel settings for account %s", user.id, exc_info=exc)
        raise HTTPException(status_code=503, detail="Solar channel settings are unavailable. Check the backend Supabase configuration and apply migration 0008.")

@router.put("", response_model=SolarChannelResponse)
def save_channel(body: SolarChannelRequest, user: AuthUser = Depends(get_current_user)):
    try:
        row = svc.save_channel(user.id, body.channel_id, body.read_api_key, body.device_name)
        return {"connected": True, "channel_id": row["channel_id"], "device_name": row.get("device_name"),
                "updated_at": row.get("updated_at")}
    except svc.SolarChannelError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message)
    except Exception as exc:
        logger.exception("Could not save solar channel settings for account %s", user.id, exc_info=exc)
        raise HTTPException(status_code=503, detail="Could not save solar channel settings. Check the backend Supabase configuration and apply migration 0008.")

@router.delete("", status_code=204)
def disconnect_channel(user: AuthUser = Depends(get_current_user)):
    try:
        svc.delete_channel(user.id)
    except Exception as exc:
        logger.exception("Could not disconnect solar channel for account %s", user.id, exc_info=exc)
        raise HTTPException(status_code=503, detail="Could not disconnect solar channel. Check the backend Supabase configuration.")
