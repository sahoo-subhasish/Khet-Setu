"""Validation-based training-window selector for price forecasting.

Deterministic, chronological, leakage-safe selection of how much historical
data to use when training a price forecaster.

Existing finding: no fixed early-history cutoff (2021+/2016+/2006+ ...) is
universally best. This module lets us CHOOSE a training window using ONLY
validation data available before the final test period, then freeze that choice
for an untouched future evaluation.

METHODOLOGY / LEAKAGE SAFETY
* A "candidate window" of N years before a forecast origin is a pure date range:
  [Jan 1 of (origin_year - N), origin_end]. ``None`` years == all available
  history.
* Each candidate is scored by fitting a model on the earlier part of that
  window and evaluating on the LAST ``val_frac`` (chronological) of the same
  window -- this is the validation MAE. No test-year target is used here.
* Selection aggregates validation MAE across earlier, already-available
  historical selection years (e.g. 2023/2024/2025) and picks the most
  consistently good window. The 2026 test year is never touched during choice.
* Gaps are preserved: rows are subset by date only; no forward-fill, no
  fabrication.

SELECTION RULE (frozen, deterministic)
1. For each candidate window w and horizon h, collect validation MAE across the
   available historical selection years.
2. Primary: smallest mean validation MAE.
3. Secondary (tie-break): smallest median validation MAE.
4. Final tie-break: the window with the MOST history.
"""

from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence, Tuple

import numpy as np
import pandas as pd

CANDIDATE_YEARS: Tuple[Optional[int], ...] = (3, 5, 7, 10, None)
VAL_FRAC = 0.15


@dataclass(frozen=True)
class CandidateWindow:
    """A pure-date training-history window ending at a forecast origin."""
    name: str
    years: Optional[int]      # None == all history
    start: pd.Timestamp
    end: pd.Timestamp
def candidate_windows(origin_end, years: Sequence[Optional[int]] = CANDIDATE_YEARS,
                      ) -> List[CandidateWindow]:
    """Candidate windows of N years ending at ``origin_end``.

    N-year window = [Jan 1 of (origin_end.year - N + 1), origin_end].
    ``None`` == all available history (nominal 1900-01-01 start).
    """
    origin_end = pd.Timestamp(origin_end)
    origin_year = origin_end.year
    wins: List[CandidateWindow] = []
    for n in years:
        if n is None:
            name, start = "all", pd.Timestamp("1900-01-01")
        else:
            name, start = f"{n}yr", pd.Timestamp(f"{origin_year - n + 1}-01-01")
        wins.append(CandidateWindow(name=name, years=n,
                                    start=start, end=origin_end))
    return wins


def slice_by_window(feats: pd.DataFrame, win: CandidateWindow) -> pd.DataFrame:
    """Subset feature rows strictly inside the window's date range (no fill).

    Preserves genuine gaps: rows are selected by date only; missing stretches
    inside the range stay missing.
    """
    d = feats.sort_values("date").reset_index(drop=True)
    dates = pd.to_datetime(d["date"])
    return d[(dates >= win.start) & (dates <= win.end)].reset_index(drop=True)


def window_metadata(feats: pd.DataFrame, win: CandidateWindow) -> Dict[str, object]:
    """Report a candidate window's size, date coverage and gap summary."""
    sub = slice_by_window(feats, win)
    dates = pd.to_datetime(sub["date"]) if len(sub) else pd.Series(dtype="datetime64[ns]")
    n_rows = int(len(sub))
    n_distinct = int(dates.nunique())
    n_missing = int((sub["value_status"].eq("missing")).sum()) if "value_status" in sub.columns else 0
    # gap runs of >= 2 consecutive missing calendar days
    gaps: List[Tuple[str, str, int]] = []
    if "value_status" in sub.columns and len(sub) > 1:
        status = sub["value_status"].reset_index(drop=True)
        missing = status.eq("missing").to_numpy()
        run_start = None
        run_len = 0
        for i, is_m in enumerate(missing):
            if is_m:
                if run_start is None:
                    run_start = pd.Timestamp(sub["date"].iloc[i])
                run_len += 1
            else:
                if run_len >= 2:
                    gaps.append((str(run_start.date()),
                                 str((run_start + pd.Timedelta(days=run_len - 1)).date()),
                                 run_len))
                run_start, run_len = None, 0
        if run_len >= 2:
            gaps.append((str(run_start.date()),
                         str((run_start + pd.Timedelta(days=run_len - 1)).date()),
                         run_len))
    return {
        "window": win.name, "years": win.years,
        "start": str(win.start.date()), "end": str(win.end.date()),
        "n_rows": n_rows, "n_distinct_dates": n_distinct,
        "n_missing_days": n_missing, "gaps": gaps,
    }


def make_candidate_train_val(feats: pd.DataFrame, win: CandidateWindow,
                             val_frac: float = VAL_FRAC,
                             ) -> Tuple[pd.DataFrame, pd.DataFrame]:
    """Chronological train/validation split of one candidate window.

    train = earliest 1-val_frac of the window's rows; validation = the tail.
    Returns train first, then validation.
    """
    sub = slice_by_window(feats, win)
    if sub.empty:
        raise ValueError(f"window {win.name}: no rows")
    n_val = max(1, int(len(sub) * val_frac))
    train, validation = sub.iloc[:-n_val], sub.iloc[-n_val:]
    return train, validation


def _years_rank(wins: Sequence[CandidateWindow]) -> Dict[str, int]:
    """Map window name -> number of years (None -> +inf treated as largest)."""
    m = {}
    for w in wins:
        m[w.name] = w.years if w.years is not None else float("inf")
    return m


def select_window(per_window_mae: Dict[str, List[float]],
                  wins: Sequence[CandidateWindow],
                  tol: float = 1e-6) -> str:
    """Frozen deterministic selection rule.

    ``per_window_mae`` maps window name -> list of validation MAE values across
    the available historical selection years. Returns the winning window name.

    Primary: lowest mean; Secondary: lowest median; Final: most history.
    """
    rank = _years_rank(wins)
    scored = []
    for name, maes in per_window_mae.items():
        arr = np.asarray(maes, dtype=float)
        arr = arr[~np.isnan(arr)]
        if len(arr) == 0:
            continue
        scored.append((name, float(arr.mean()), float(np.median(arr)), arr.size))
    if not scored:
        raise ValueError("select_window: no windows with any validation MAE")

    # lowest mean
    best_mean = min(s for _, s, _, _ in scored)
    cands = [(n, med, rank.get(n, 0)) for n, m, med, _ in scored
             if abs(m - best_mean) <= tol]
    if len(cands) == 1:
        return cands[0][0]
    # lowest median among mean-tied
    best_med = min(c for _, c, _ in cands)
    cands = [(n, r) for n, med, r in cands if abs(med - best_med) <= tol]
    if len(cands) == 1:
        return cands[0][0]
    # most history (largest years; None/inf wins)
    return max(cands, key=lambda x: x[1])[0]