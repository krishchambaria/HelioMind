from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")

    app_name: str = "HelioMind API"
    app_version: str = "0.1.0"
    app_env: str = "development"
    log_level: str = "INFO"  # LOG_LEVEL: DEBUG, INFO, WARNING, ... (applies to the "heliomind" logger)
    api_prefix: str = "/api/v1"
    cors_origins: str = "http://localhost:5173"

    supabase_url: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""

    model_dir: str = "app/ml/artifacts"

    monitoring_stale_seconds: int = 120

    # ThingSpeak channel feeding sensor_readings. Credentials stay in backend env vars only.
    thingspeak_channel_id: str = ""
    thingspeak_read_key: str = ""  # empty for public channels
    thingspeak_owner_user_id: str = ""  # Supabase user that owns the channel's readings
    thingspeak_base_url: str = "https://api.thingspeak.com"
    thingspeak_min_sync_seconds: int = 15  # ThingSpeak's free-tier update interval
    thingspeak_backfill_results: int = 500  # entries pulled on first sync (max 8000)
    thingspeak_timeout_seconds: float = 8.0
    tracker_stale_seconds: int = 300

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def model_path(self) -> Path:
        path = Path(self.model_dir)
        return path if path.is_absolute() else BASE_DIR / path


@lru_cache
def get_settings() -> Settings:
    return Settings()
