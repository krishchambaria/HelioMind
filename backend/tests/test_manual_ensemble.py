"""Focused tests for the manual StackingRegressor prediction path in app.services.prediction."""
import sys
from types import SimpleNamespace

import numpy as np
import pandas as pd
import pytest

from app.config import get_settings
from app.ml import loader
from app.services import prediction

FEATURES = ["year", "month"] + [f"f{i}" for i in range(11)]  # 13 features, same shape as the real model


class FakeBooster:
    def __init__(self, calls):
        self.calls = calls

    def predict(self, dmatrix):
        self.calls["booster_input"] = dmatrix
        return np.full(len(dmatrix.data), 100.0)


class FakeEstimator:
    def __init__(self, value, calls=None, name=None):
        self.value, self.calls, self.name = value, calls, name

    def get_booster(self):
        return FakeBooster(self.calls)

    def predict(self, X):
        self.calls[self.name] = X
        return np.full(len(X), self.value)


class FakeFinal:
    def __init__(self, calls):
        self.calls = calls

    def predict(self, base):
        self.calls["final_input"] = base
        return base @ np.array([1.0, 2.0, 3.0])  # distinct weights: proves column order


class FakeStacking:
    passthrough = False

    def __init__(self, calls):
        self.named_estimators_ = {
            "xgb": FakeEstimator(0, calls),
            "extra": FakeEstimator(10.0, calls, "extra"),
            "gb": FakeEstimator(1.0, calls, "gb"),
        }
        self.final_estimator_ = FakeFinal(calls)

    def predict(self, X):  # the broken path; must never be used
        raise AssertionError("StackingRegressor.predict() must not be called")


@pytest.fixture
def fake_xgboost(monkeypatch):
    class DMatrix:
        def __init__(self, data, feature_names=None):
            self.data, self.feature_names = data, feature_names

    monkeypatch.setitem(sys.modules, "xgboost", SimpleNamespace(DMatrix=DMatrix))


def _frame():
    return pd.DataFrame([[2026.0, float(m)] + [0.5] * 11 for m in range(1, 13)], columns=FEATURES)


def test_manual_path_combines_base_predictions_in_order(fake_xgboost):
    calls = {}
    out = prediction._ensemble_predict(FakeStacking(calls), _frame(), FEATURES)
    assert calls["booster_input"].feature_names == FEATURES
    assert list(calls["extra"].columns) == FEATURES and list(calls["gb"].columns) == FEATURES
    base = calls["final_input"]
    assert base.shape == (12, 3)
    assert np.all(base[:, 0] == 100.0) and np.all(base[:, 1] == 10.0) and np.all(base[:, 2] == 1.0)  # xgb, extra, gb
    assert np.allclose(out, 100 + 20 + 3)


def test_passthrough_is_not_silently_ignored(fake_xgboost):
    model = FakeStacking({})
    model.passthrough = True
    with pytest.raises(prediction.ModelUnavailableError):
        prediction._ensemble_predict(model, _frame(), FEATURES)


def test_predict_year_uses_manual_path_for_all_twelve_months(fake_xgboost, monkeypatch):
    cond = pd.DataFrame({"month": range(1, 13), **{f: 0.5 for f in FEATURES[2:]}})
    arts = {"model": FakeStacking({}), "monthly_conditions": cond, "features": FEATURES}
    monkeypatch.setattr(prediction, "load_artifacts", lambda: arts)
    values = prediction.predict_year(2026)
    assert values == [123.0] * 12


def test_prediction_failure_maps_to_model_unavailable(fake_xgboost, monkeypatch):
    model = FakeStacking({})
    model.named_estimators_.pop("gb")
    cond = pd.DataFrame({"month": range(1, 13), **{f: 0.5 for f in FEATURES[2:]}})
    monkeypatch.setattr(prediction, "load_artifacts", lambda: {"model": model, "monthly_conditions": cond, "features": FEATURES})
    with pytest.raises(prediction.ModelUnavailableError):
        prediction.predict_year(2026)


# ---- real, untouched artifacts (skipped when the .pkl files are not present) -----------------------
BASE = get_settings().model_path
HAS_MODEL = all((BASE / f).is_file() for f in (loader.MODEL_FILE, loader.CONDITIONS_FILE, loader.FEATURES_FILE))


@pytest.mark.skipif(not HAS_MODEL, reason="model artifacts not present")
def test_real_model_january_2026_matches_verified_value():
    values = prediction.predict_year(2026)
    assert len(values) == 12 and all(v >= 0 for v in values)
    assert values[0] == pytest.approx(347.1349, abs=0.01)