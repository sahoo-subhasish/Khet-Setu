"""Daily expected-arrival outlook for the /api/forecast response.

This is a lightweight deterministic expected-arrival outlook, not a
validated ML forecasting model.

Method:
- Recent level: mean of the latest 7 observed arrival quantities.
- Recent trend: difference between the latest 7-observation mean and the
  previous 7-observation mean, converted to a per-day trend.
- Day-of-week adjustment: applied only when at least two observations exist
  for the relevant weekday in the recent calendar window.
- Forecast: level + day-scaled trend, optionally adjusted by weekday.
- Direction: derived from the generated forecast path itself.

All calculations are causal: only observations on or before the latest
observed date (or explicit max_date cutoff) are used.
"""

from __future__ import annotations

import logging
from datetime import date, datetime, timedelta
from typing import Optional

import duckdb

from .pressure_data import _resolve_agmarknet_market

logger = logging.getLogger(__name__)

_STABLE_BAND = 0.05
_MAX_TREND_PER_DAY = 0.20
_DOW_LOOKBACK_DAYS = 56
_DOW_MIN_OBSERVATIONS = 2
_DOW_MIN_FACTOR = 0.75
_DOW_MAX_FACTOR = 1.25


def _as_date(value) -> date:
    """Convert common date/datetime/string values to a date."""
    if isinstance(value, datetime):
        return value.date()

    if isinstance(value, date):
        return value

    return datetime.fromisoformat(str(value)).date()


def _mean(values: list[float]) -> float:
    return sum(values) / len(values)


def _direction(first: float, last: float) -> str:
    """Determine direction from the generated forecast path."""
    if first <= 0:
        return "stable"

    relative_change = (last - first) / first

    if relative_change > _STABLE_BAND:
        return "increasing"

    if relative_change < -_STABLE_BAND:
        return "decreasing"

    return "stable"


def _bounded_trend(
    level: float,
    recent: float,
    previous: float,
    elapsed_days: int,
) -> float:
    """Return a conservative per-calendar-day trend estimate."""
    if level <= 0:
        return 0.0

    elapsed_days = max(int(elapsed_days), 1)
    raw_trend = (recent - previous) / elapsed_days
    limit = level * _MAX_TREND_PER_DAY

    return max(-limit, min(limit, raw_trend))


def _weekday_factors(
    rows: list[tuple],
    last_date: date,
) -> dict[int, float]:
    """Estimate weekday multipliers from recent observed history.

    A weekday factor is used only when at least two observed values exist
    for that weekday in the recent 56-calendar-day window. Factors are
    bounded to avoid extreme adjustments caused by sparse data.
    """
    window_start = last_date - timedelta(days=_DOW_LOOKBACK_DAYS - 1)

    recent_rows = [
        (_as_date(row[0]), float(row[1]))
        for row in rows
        if window_start <= _as_date(row[0]) <= last_date
    ]

    if len(recent_rows) < _DOW_MIN_OBSERVATIONS:
        return {}

    overall_mean = _mean([quantity for _, quantity in recent_rows])

    if overall_mean <= 0:
        return {}

    grouped: dict[int, list[float]] = {}

    for observed_date, quantity in recent_rows:
        grouped.setdefault(observed_date.weekday(), []).append(quantity)

    factors: dict[int, float] = {}

    for weekday, values in grouped.items():
        if len(values) < _DOW_MIN_OBSERVATIONS:
            continue

        factor = _mean(values) / overall_mean
        factor = max(_DOW_MIN_FACTOR, min(_DOW_MAX_FACTOR, factor))
        factors[weekday] = factor

    return factors


def build_arrival_outlook(
    db_path: str,
    commodity: str = "Onion",
    state: str = "Maharashtra",
    district: str = "Pune",
    market: str = "Pune(Pimpri)",
    horizon_days: int = 7,
    max_date: Optional[date | datetime | str] = None,
) -> Optional[dict]:
    """Build a lightweight daily expected-arrival outlook.

    Parameters
    ----------
    db_path:
        DuckDB database path.

    commodity/state/district/market:
        Series identity used to select AGMARKNET-direct observations.

    horizon_days:
        Number of future calendar days to return.

    max_date:
        Optional historical cutoff used primarily for testing and
        reproducibility. Observations after this date are excluded.
    """
    if horizon_days < 1:
        raise ValueError("horizon_days must be a positive integer")

    resolved = _resolve_agmarknet_market(db_path, market)

    cutoff = _as_date(max_date) if max_date is not None else None

    con = duckdb.connect(db_path, read_only=True)

    try:
        sql = """
            SELECT arrival_date, arrival_quantity
            FROM daily_mandi_prices
            WHERE LOWER(source) = 'agmarknet-direct'
              AND LOWER(commodity) = LOWER(?)
              AND LOWER(state) = LOWER(?)
              AND LOWER(district) = LOWER(?)
              AND market = ?
              AND arrival_quantity IS NOT NULL
              AND arrival_quantity > 0
        """

        params = [
            commodity,
            state,
            district,
            resolved,
        ]

        if cutoff is not None:
            sql += " AND arrival_date <= ?"
            params.append(cutoff)

        sql += " ORDER BY arrival_date"

        rows = con.execute(sql, params).fetchall()

    finally:
        con.close()

    # Seven recent observed values + seven previous values are needed for
    # the trend estimate.
    if len(rows) < 8:
        logger.info(
            "arrival outlook unavailable: only %d observed rows",
            len(rows),
        )
        return None

    last_date = _as_date(rows[-1][0])

    recent_rows = rows[-7:]
    previous_rows = rows[-14:-7]

    recent_values = [float(row[1]) for row in recent_rows]
    previous_values = [float(row[1]) for row in previous_rows]

    recent_level = _mean(recent_values)

    if len(previous_rows) == 7:
        previous_level = _mean(previous_values)

        previous_mid = _as_date(previous_rows[len(previous_rows) // 2][0])
        recent_mid = _as_date(recent_rows[len(recent_rows) // 2][0])

        elapsed_days = max(
            (recent_mid - previous_mid).days,
            1,
        )

        trend_per_day = _bounded_trend(
            recent_level,
            recent_level,
            previous_level,
            elapsed_days,
        )
    else:
        trend_per_day = 0.0

    weekday_factors = _weekday_factors(rows, last_date)

    forecast = []

    for offset in range(1, horizon_days + 1):
        forecast_date = last_date + timedelta(days=offset)

        expected = recent_level + (offset * trend_per_day)

        factor = weekday_factors.get(
            forecast_date.weekday(),
            1.0,
        )

        expected *= factor
        expected = max(0.0, expected)

        forecast.append({
            "date": forecast_date.strftime("%Y-%m-%d"),
            "expected_quantity": round(expected, 1),
        })

    historical = [
        {
            "date": _as_date(row[0]).strftime("%Y-%m-%d"),
            "quantity": round(float(row[1]), 1),
        }
        for row in rows[-4:]
    ]

    first_expected = forecast[0]["expected_quantity"]
    last_expected = forecast[-1]["expected_quantity"]

    today = date.today()
    staleness = max(0, (today - last_date).days)

    return {
        "method": (
            "Deterministic level+trend+optional weekday expected-arrival "
            "outlook; not a validated ML forecast"
        ),
        "latest_observed": {
            "quantity": round(recent_values[-1], 1),
            "date": last_date.strftime("%Y-%m-%d"),
        },
        "historical": historical,
        "forecast": forecast,
        "horizon_days": horizon_days,
        "direction": _direction(
            first_expected,
            last_expected,
        ),
        "is_current": staleness <= 3,
        "staleness_days": staleness,
    }