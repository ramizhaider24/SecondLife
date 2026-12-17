"""Resale forecasting from observed prices, with rolling-origin backtesting.

The forecast is only produced when there is enough history, and a trend model is only used when
it beats the naive "next price equals last price" baseline in the backtest.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.linear_model import HuberRegressor

MIN_WEEKS = 8
MIN_SPAN_DAYS = 90
SEASONAL_SPAN_DAYS = 730


def anomalies(prices: np.ndarray) -> list[int]:
    """Indexes flagged by a robust z-score; with 30+ points IsolationForest must agree."""
    if len(prices) < 5:
        return []
    logs = np.log(prices)
    median = np.median(logs)
    mad = max(np.median(np.abs(logs - median)), 0.05)
    flagged = 0.6745 * np.abs(logs - median) / mad > 3.5
    if len(prices) >= 30:
        forest = IsolationForest(n_estimators=100, contamination="auto", random_state=0)
        flagged &= forest.fit_predict(logs.reshape(-1, 1)) == -1
    return np.flatnonzero(flagged).tolist()


def weekly(points: list[dict]) -> pd.Series:
    frame = pd.DataFrame(points)
    frame["date"] = pd.to_datetime(frame["date"])
    return frame.set_index("date")["priceCad"].resample("W").median().dropna()


def _fit(days: np.ndarray, prices: np.ndarray):
    model = HuberRegressor(alpha=0.0, max_iter=500)
    scale = 30.0  # months keep the feature well conditioned
    model.fit((days / scale).reshape(-1, 1), np.log(prices))
    return lambda d: np.exp(model.predict((np.asarray(d, dtype=float) / scale).reshape(-1, 1)))


def backtest(days: np.ndarray, prices: np.ndarray) -> dict:
    start = max(4, int(len(prices) * 0.6))
    trend_errors, naive_errors = [], []
    for split in range(start, len(prices)):
        predict = _fit(days[:split], prices[:split])
        trend_errors.append(float(predict([days[split]])[0] - prices[split]))
        naive_errors.append(float(prices[split - 1] - prices[split]))
    def summary(errors):
        e = np.abs(errors)
        return {"maeCad": round(float(e.mean()), 2),
                "mapePercent": round(float(np.mean(e / prices[start:]) * 100), 2)}
    return {"folds": len(trend_errors), "trend": summary(trend_errors), "naive": summary(naive_errors),
            "_trend": trend_errors, "_naive": naive_errors}


def forecast(points: list[dict], months: int) -> dict:
    prices = np.array([p["priceCad"] for p in points], dtype=float)
    out = {"anomalyIndexes": anomalies(prices), "available": False, "scenarios": [], "reason": None,
           "method": None, "backtest": None,
           "seasonality": "Not assessed: needs at least two years of history."}
    series = weekly(points)
    span = int((series.index[-1] - series.index[0]).days) if len(series) else 0
    if len(series) < MIN_WEEKS or span < MIN_SPAN_DAYS:
        out["reason"] = (f"Needs at least {MIN_WEEKS} weeks with prices spanning {MIN_SPAN_DAYS} days; "
                         f"found {len(series)} weeks over {span} days.")
        return out
    days = np.array((series.index - series.index[0]).days, dtype=float)
    values = series.to_numpy(dtype=float)
    result = backtest(days, values)
    use_trend = result["trend"]["maeCad"] < result["naive"]["maeCad"]
    errors = np.array(result.pop("_trend" if use_trend else "_naive"))
    result.pop("_naive", None)
    result.pop("_trend", None)
    sigma = float(np.std(errors / values[-len(errors):]))
    if use_trend:
        predict = _fit(days, values)
        base_now = float(predict([days[-1]])[0])
    for month in range(1, months + 1):
        horizon = days[-1] + month * 30.44
        # Never extrapolate a rising trend: used electronics price spikes rarely persist.
        expected = min(float(predict([horizon])[0]), base_now) if use_trend else float(values[-1])
        spread = 1.28 * sigma * np.sqrt(month)
        out["scenarios"].append({"monthsAhead": month, "expectedCad": round(expected, 2),
                                 "lowCad": round(expected * max(0.0, 1 - spread), 2),
                                 "highCad": round(expected * (1 + spread), 2)})
    out.update(available=True, backtest=result,
               method="Huber trend on log weekly medians" if use_trend
               else "Flat (naive) forecast: the trend model did not beat it in backtesting")
    return out
