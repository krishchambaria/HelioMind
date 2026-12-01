"""Loads the existing, pre-trained model artifacts unchanged. No training or prediction logic."""
from functools import lru_cache

import joblib

from app.config import get_settings

MODEL_FILE = "solar_stacking_model.pkl"
CONDITIONS_FILE = "monthly_conditions.pkl"
FEATURES_FILE = "model_features.pkl"


@lru_cache
def load_artifacts() -> dict:
    base = get_settings().model_path
    return {
        "model": joblib.load(base / MODEL_FILE),
        "monthly_conditions": joblib.load(base / CONDITIONS_FILE),
        "features": joblib.load(base / FEATURES_FILE),
    }
