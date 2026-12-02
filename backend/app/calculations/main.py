import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.config import get_settings
from app.core.errors import register_exception_handlers
from app.core.log_config import configure_logging
from app.services import thingspeak

settings = get_settings()
configure_logging()
logger = logging.getLogger("heliomind")


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Boot-time facts that explain most "nothing shows up" reports. Booleans/hosts only, never secrets."""
    logger.info(
        "%s %s starting: env=%s api_prefix=%s cors_origins=%s supabase_url=%s supabase_service_key=%s",
        settings.app_name, settings.app_version, settings.app_env, settings.api_prefix, settings.cors_origin_list,
        "set" if settings.supabase_url else "MISSING", "set" if settings.supabase_service_role_key else "MISSING",
    )
    thingspeak.log_startup_status()
    yield


is_prod = settings.app_env.lower() == "production"
app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    lifespan=lifespan,
    docs_url=None if is_prod else "/docs",
    redoc_url=None if is_prod else "/redoc",
    openapi_url=None if is_prod else "/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)
app.include_router(api_router, prefix=settings.api_prefix)
