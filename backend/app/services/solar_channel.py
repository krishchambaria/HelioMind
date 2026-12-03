"""Per-account ThingSpeak channel credentials. Read API keys never leave the backend."""
import re
from app.database.supabase_client import get_supabase
from app.services.thingspeak import ThingSpeakError, fetch_feeds

TABLE = "solar_channels"

class SolarChannelError(Exception):
    def __init__(self, status: int, message: str):
        self.status, self.message = status, message
        super().__init__(message)

def get_channel(user_id: str):
    result = get_supabase().table(TABLE).select("channel_id,device_name,created_at,updated_at").eq("user_id", user_id).limit(1).execute()
    return (result.data or [None])[0]

def get_credentials(user_id: str):
    result = get_supabase().table(TABLE).select("channel_id,read_api_key").eq("user_id", user_id).limit(1).execute()
    return (result.data or [None])[0]

def save_channel(user_id: str, channel_id: str, read_api_key: str, device_name: str = "My Solar Panel"):
    channel_id = str(channel_id or "").strip()
    read_api_key = str(read_api_key or "").strip()
    device_name = str(device_name or "My Solar Panel").strip()[:80]
    if not re.fullmatch(r"\d{1,20}", channel_id):
        raise SolarChannelError(422, "Enter a valid numeric ThingSpeak Channel ID.")
    if not read_api_key or len(read_api_key) > 128:
        raise SolarChannelError(422, "Enter the ThingSpeak Read API Key for this channel.")

    # Verify the supplied channel/key against ThingSpeak before saving them. An empty feed is
    # still a valid channel; the HTTP response itself establishes that the channel is accessible.
    try:
        fetch_feeds(1, channel_override=channel_id, key_override=read_api_key)
    except ThingSpeakError as exc:
        message = str(exc)
        if "HTTP 404" in message:
            raise SolarChannelError(422, "ThingSpeak channel was not found. Check the Channel ID.") from None
        if any(code in message for code in ("HTTP 400", "HTTP 401", "HTTP 403")):
            raise SolarChannelError(422, "ThingSpeak rejected the Read API Key. Check the key and channel privacy settings.") from None
        raise SolarChannelError(502, f"Could not verify the ThingSpeak channel: {message}. Please try again.") from None

    # A channel can belong to only one HelioMind owner.
    existing = get_supabase().table(TABLE).select("user_id").eq("channel_id", channel_id).limit(1).execute()
    if existing.data and existing.data[0]["user_id"] != user_id:
        raise SolarChannelError(409, "This ThingSpeak channel is already linked to another HelioMind account.")
    current = get_credentials(user_id)
    if current and current.get("channel_id") != channel_id:
        # Never mix historical samples from a previously connected panel with the new panel.
        get_supabase().table("sensor_readings").delete().eq("user_id", user_id).execute()
    get_supabase().table(TABLE).upsert({
        "user_id": user_id, "channel_id": channel_id,
        "read_api_key": read_api_key, "device_name": device_name
    }, on_conflict="user_id").execute()
    return get_channel(user_id)

def delete_channel(user_id: str):
    get_supabase().table(TABLE).delete().eq("user_id", user_id).execute()
