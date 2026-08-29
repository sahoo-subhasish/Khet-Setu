"""
Time Series Suitability Diagnostic Engine for Agricultural Crop Price Forecasting.
Evaluates time series continuity, sparsity, gaps, price dynamics, and model readiness
for individual (crop + market) pairs.
"""

import logging
import warnings
from dataclasses import dataclass, field, asdict
from datetime import datetime, date, timedelta
from typing import List, Dict, Any, Optional, Tuple

import pandas as pd
import numpy as np

from .canonical import MandiCanonicalizer

logger = logging.getLogger(__name__)


@dataclass
class MarketSuitabilityReport:
    commodity: str
    state: str
    market: str
    total_observations: int
    start_date: str
    end_date: str
    calendar_span_days: int
    trading_density_pct: float
    max_gap_days: int
    median_gap_days: float
    days_since_last_trade: int
    avg_modal_price: float
    std_modal_price: float
    min_modal_price: float
    max_modal_price: float
    price_cv: float                         # Coefficient of Variation
    lag1_autocorr: Optional[float]          # AR(1) persistence
    lag7_autocorr: Optional[float]          # Weekly seasonality
    arrival_quantity_coverage_pct: float    # How often arrival quantity is reported
    readiness_tier: str                     # "Tier 1 (High Confidence Daily)", "Tier 2 (Weekly / Aggregated)", "Tier 3 (Sparse / Pooled Only)"
    recommended_forecasting_approach: str
    tier_reasons: List[str] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class TimeSeriesSuitabilityAnalyzer:
    """Analyzes agricultural price datasets for time series forecasting viability."""

    @staticmethod
    def compute_series_diagnostics(
        df_group: pd.DataFrame,
        commodity: str,
        state: str,
        market: str,
        as_of_date: Optional[date] = None,
    ) -> Optional[MarketSuitabilityReport]:
        """Computes time series metrics for a single (commodity, state, market) series."""
        # Sort by date
        df_sorted = df_group.sort_values("arrival_date").drop_duplicates("arrival_date")
        dates = pd.to_datetime(df_sorted["arrival_date"])
        prices = df_sorted["modal_price"].dropna()
        arrivals = df_sorted["arrival_quantity"].dropna() if "arrival_quantity" in df_sorted.columns else pd.Series(dtype=float)

        n_obs = len(dates)
        if n_obs == 0:
            return None

        s_dt = dates.min()
        e_dt = dates.max()
        span_days = max(1, (e_dt - s_dt).days + 1)
        density_pct = round((n_obs / span_days) * 100.0, 1)

        # Date Gaps
        if n_obs > 1:
            diffs = (dates.diff().dt.days).dropna()
            max_gap = int(diffs.max())
            median_gap = float(diffs.median())
        else:
            max_gap = 0
            median_gap = 0.0

        # Recency
        current_ref_date = pd.to_datetime(as_of_date or datetime.now().date())
        days_since_last = max(0, int((current_ref_date - e_dt).days))

        # Price Stats
        avg_p = round(float(prices.mean()), 2) if len(prices) > 0 else 0.0
        std_p = round(float(prices.std()), 2) if len(prices) > 1 else 0.0
        min_p = round(float(prices.min()), 2) if len(prices) > 0 else 0.0
        max_p = round(float(prices.max()), 2) if len(prices) > 0 else 0.0
        cv = round((std_p / avg_p), 3) if avg_p > 0 else 0.0

        # Autocorrelation (Resampled to daily grid for accurate lag metrics)
        lag1_ac = None
        lag7_ac = None
        if n_obs >= 10 and std_p > 0:
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                try:
                    s_daily = df_sorted.set_index("arrival_date")["modal_price"].astype(float)
                    s_daily.index = pd.DatetimeIndex(s_daily.index)
                    s_daily_resampled = s_daily.resample("D").last().ffill(limit=3)
                    
                    if len(s_daily_resampled.dropna()) >= 10:
                        val1 = s_daily_resampled.autocorr(lag=1)
                        if not np.isnan(val1):
                            lag1_ac = round(float(val1), 3)
                        val7 = s_daily_resampled.autocorr(lag=7)
                        if not np.isnan(val7):
                            lag7_ac = round(float(val7), 3)
                except Exception:
                    pass

        # Arrival quantity coverage
        qty_cov_pct = round((len(arrivals) / n_obs) * 100.0, 1) if n_obs > 0 else 0.0

        # Readiness Evaluation Logic
        tier_reasons = []
        if n_obs >= 90 and density_pct >= 50.0 and max_gap <= 14:
            readiness = "Tier 1 (High Confidence Daily)"
            approach = "Direct Daily Standalone Model (ARIMA/SARIMAX, Prophet, XGBoost with Lag Features, PatchTST)"
            tier_reasons.append("Sufficient continuous historical observations (>90 trading days)")
            tier_reasons.append("High trading density (>50% calendar coverage)")
            tier_reasons.append(f"Well-controlled maximum gap ({max_gap} days)")
        elif n_obs >= 20 and max_gap <= 60:
            readiness = "Tier 2 (Weekly / Aggregated Horizon)"
            approach = "Weekly Resampled Model (Resample W-SUN, Holt-Winters, LightGBM, Multi-step Forecast)"
            tier_reasons.append(f"Moderate observation count ({n_obs} days)")
            tier_reasons.append("Regular enough for weekly aggregated forecasts without daily noise")
        else:
            readiness = "Tier 3 (Sparse / Pooled Only)"
            approach = "Hierarchical / District-Pooled Spatial Model (Cluster with state benchmark mandis)"
            if n_obs < 20:
                tier_reasons.append(f"Low observation count ({n_obs} points - standalone models will overfit)")
            if max_gap > 60:
                tier_reasons.append(f"Large consecutive gap detected ({max_gap} missing days)")
            if density_pct < 20.0:
                tier_reasons.append(f"Low trading density ({density_pct}%)")

        if days_since_last > 45:
            tier_reasons.append(f"Stale data: Last trade reported {days_since_last} days ago")

        return MarketSuitabilityReport(
            commodity=commodity,
            state=state,
            market=market,
            total_observations=n_obs,
            start_date=str(s_dt.date()),
            end_date=str(e_dt.date()),
            calendar_span_days=span_days,
            trading_density_pct=density_pct,
            max_gap_days=max_gap,
            median_gap_days=median_gap,
            days_since_last_trade=days_since_last,
            avg_modal_price=avg_p,
            std_modal_price=std_p,
            min_modal_price=min_p,
            max_modal_price=max_p,
            price_cv=cv,
            lag1_autocorr=lag1_ac,
            lag7_autocorr=lag7_ac,
            arrival_quantity_coverage_pct=qty_cov_pct,
            readiness_tier=readiness,
            recommended_forecasting_approach=approach,
            tier_reasons=tier_reasons,
        )

    @classmethod
    def analyze_dataset(
        cls,
        df: pd.DataFrame,
        min_observations: int = 5,
    ) -> List[MarketSuitabilityReport]:
        """Runs time series diagnostics across all (commodity, state, market) pairs in DataFrame."""
        if df.empty:
            return []

        # Standardize first
        df_clean = MandiCanonicalizer.clean_and_standardize_dataframe(df)

        reports = []
        for (comm, state, market), group in df_clean.groupby(["commodity", "state", "market"]):
            if len(group) >= min_observations:
                rep = cls.compute_series_diagnostics(group, comm, state, market)
                if rep:
                    reports.append(rep)

        # Sort by total observations descending
        reports.sort(key=lambda r: (r.total_observations, r.trading_density_pct), reverse=True)
        return reports

    @classmethod
    def generate_markdown_report(cls, reports: List[MarketSuitabilityReport]) -> str:
        """Generates a structured executive diagnostic report."""
        if not reports:
            return "No market series met the minimum observation criteria."

        tier1_count = sum(1 for r in reports if "Tier 1" in r.readiness_tier)
        tier2_count = sum(1 for r in reports if "Tier 2" in r.readiness_tier)
        tier3_count = sum(1 for r in reports if "Tier 3" in r.readiness_tier)

        lines = [
            "================================================================================",
            "        AGRICULTURAL CROP PRICE FORECASTING SUITABILITY DIAGNOSTIC REPORT        ",
            "================================================================================",
            "",
            f"Total Analyzed Market Series: {len(reports)}",
            f"- [Tier 1: High Confidence Daily Standalone Forecasts]: {tier1_count} markets",
            f"- [Tier 2: Weekly / Aggregated Horizon Forecasts]:      {tier2_count} markets",
            f"- [Tier 3: Sparse Data / Hierarchical Pooling Only]:    {tier3_count} markets",
            "",
            "--------------------------------------------------------------------------------",
            "MARKET-WISE DIAGNOSTIC BREAKDOWN (Top Markets by Data Continuity)",
            "--------------------------------------------------------------------------------",
        ]

        # Format summary table
        table_rows = []
        for r in reports[:25]: # Show top 25
            ar1_str = f"{r.lag1_autocorr:.2f}" if r.lag1_autocorr is not None else "N/A"
            tier_short = "[Tier 1]" if "Tier 1" in r.readiness_tier else ("[Tier 2]" if "Tier 2" in r.readiness_tier else "[Tier 3]")
            table_rows.append({
                "Commodity": r.commodity[:10],
                "State": r.state[:12],
                "Market": r.market[:16],
                "Days": r.total_observations,
                "Span": f"{r.start_date[5:]} to {r.end_date[5:]}",
                "Density": f"{r.trading_density_pct}%",
                "MaxGap": f"{r.max_gap_days}d",
                "AvgPrice": f"Rs.{r.avg_modal_price:,.0f}",
                "CV": f"{r.price_cv:.2f}",
                "AR(1)": ar1_str,
                "Tier": tier_short,
            })

        df_table = pd.DataFrame(table_rows)
        lines.append(df_table.to_string(index=False))

        lines.extend([
            "",
            "--------------------------------------------------------------------------------",
            "STRATEGIC RECOMMENDATIONS FOR PRODUCTION FORECASTING",
            "--------------------------------------------------------------------------------",
            "",
            "1. Granularity: Can we forecast separately per Crop + Market?",
            "   - YES for Hub / Tier 1 Mandis: Major APMCs have dense, continuous daily reporting",
            "     with strong autoregressive autocorrelation (AR(1) > 0.70). You can train direct",
            "     standalone market models (e.g. ARIMA, Prophet, LightGBM).",
            "   - NO for Tier 3 Small APMCs: Small mandis have irregular 1-2 day/week trading with",
            "     frequent gaps. Standalone models will overfit. Use Hierarchical Forecasting:",
            "     Train a base model at District/State level and estimate market-specific basis spreads.",
            "",
            "2. Handling Missing Trading Days:",
            "   - Mandis are closed on weekends/holidays. Do NOT linearly interpolate long gaps.",
            "   - Resample active days to weekly average (W-SUN) or business days (B) with forward-fill (max 2 days).",
            "",
            "3. Multi-Crop & Market Feature Engineering:",
            "   - Include Arrival Volumes: Supply arrival spikes strongly precede price drops.",
            "   - Include Spatial Price Transmission: Prices in key production hubs (e.g., Lasalgaon)",
            "     lead consumer city mandis (e.g., Mumbai/Delhi) by 1-3 days.",
            "================================================================================",
        ])

        return "\n".join(lines)

