from datetime import date, timedelta

import numpy as np

from app.forecast import anomalies, forecast


def series(prices, step=7, start=date(2025, 1, 5)):
    return [{"date": (start + timedelta(days=i * step)).isoformat(), "priceCad": float(p)}
            for i, p in enumerate(prices)]


def test_refuses_to_forecast_short_history():
    result = forecast(series([400, 395, 390]), 6)
    assert not result["available"] and result["scenarios"] == []
    assert "Needs at least" in result["reason"]


def test_recovers_a_known_decline():
    # 1% per week exponential decline: the next month should be roughly 4% lower.
    prices = [500 * 0.99**i for i in range(30)]
    result = forecast(series(prices), 3)
    assert result["available"] and result["method"].startswith("Huber")
    assert result["backtest"]["trend"]["maeCad"] < result["backtest"]["naive"]["maeCad"]
    expected = prices[-1] * 0.99 ** (30.44 / 7)
    assert abs(result["scenarios"][0]["expectedCad"] - expected) / expected < 0.01


def test_falls_back_to_naive_when_trend_does_not_help():
    result = forecast(series([400] * 20), 6)
    assert result["method"].startswith("Flat")
    assert all(s["expectedCad"] == 400 for s in result["scenarios"])


def test_ranges_widen_with_horizon_and_contain_the_estimate():
    rng = np.random.default_rng(1)
    result = forecast(series(400 + rng.normal(0, 15, 30)), 6)
    widths = [s["highCad"] - s["lowCad"] for s in result["scenarios"]]
    assert widths == sorted(widths)
    assert all(s["lowCad"] <= s["expectedCad"] <= s["highCad"] for s in result["scenarios"])


def test_flags_an_obvious_anomaly():
    assert anomalies(np.array([400, 405, 395, 402, 398, 40.0])) == [5]
    assert anomalies(np.array([400, 405, 395, 402, 398.0])) == []
