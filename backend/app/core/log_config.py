"""Logging setup for the API.

Without this, the "heliomind" logger has no handler and no level, so everything below WARNING is dropped and
Render shows nothing for the ThingSpeak integration even when it works.

Only the "heliomind" logger is configured (never the root logger). httpx/httpcore log full request URLs at INFO,
and the ThingSpeak URL carries the read key as ?api_key=..., so they are pinned to WARNING here to keep the key
out of the logs no matter what level the rest of the process uses.
"""
import logging
import sys

from app.config import get_settings

LOGGER_NAME = "heliomind"
_FORMAT = "%(asctime)s %(levelname)s [%(name)s] %(message)s"
_MARK = "_heliomind_handler"


def configure_logging(level: str | None = None) -> None:
    """Idempotent: safe to call at import time and again from tests."""
    name = str(level or get_settings().log_level or "INFO").strip().upper()
    numeric = logging.getLevelName(name)
    if not isinstance(numeric, int):
        numeric = logging.INFO

    logger = logging.getLogger(LOGGER_NAME)
    logger.setLevel(numeric)
    # Attach our own handler only when the process has none (uvicorn leaves the root logger bare). If a root
    # handler exists (pytest, a custom log config) records propagate to it instead, so nothing prints twice.
    has_ours = any(getattr(h, _MARK, False) for h in logger.handlers)
    if not has_ours and not logging.getLogger().handlers:
        handler = logging.StreamHandler(sys.stderr)
        handler.setFormatter(logging.Formatter(_FORMAT))
        setattr(handler, _MARK, True)
        logger.addHandler(handler)

    for noisy in ("httpx", "httpcore"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
