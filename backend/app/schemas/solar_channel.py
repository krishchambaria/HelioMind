from pydantic import BaseModel, Field

class SolarChannelRequest(BaseModel):
    channel_id: str = Field(min_length=1, max_length=20)
    read_api_key: str = Field(min_length=1, max_length=128)
    device_name: str = Field(default="My Solar Panel", max_length=80)

class SolarChannelResponse(BaseModel):
    connected: bool
    channel_id: str | None = None
    device_name: str | None = None
    updated_at: str | None = None
