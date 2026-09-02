"""
Canonical Taxonomy, Text Normalization, and Unit Standardization
for Indian Agricultural Market Data.
"""

import re
import logging
from typing import Optional, Dict, Any, Tuple, List
import pandas as pd
import numpy as np

logger = logging.getLogger(__name__)


# Standard Canonical Commodity Mapping Dictionary
COMMODITY_CANONICAL_MAP = {
    # Cereals & Grains
    r"\bpaddy\b|\bdhan\b": "Paddy",
    r"\brice\b": "Rice",
    r"\bwheat\b": "Wheat",
    r"\bmaize\b|\bcorn\b": "Maize",
    r"\bjowar\b|\bsorghum\b": "Jowar",
    r"\bbajra\b|\bpearl millet\b": "Bajra",
    r"\bragi\b|\bfinger millet\b": "Ragi",
    r"\bbarley\b": "Barley",

    # Pulses
    r"\barhar\b|\btur\b|\bred gram\b|\bpigeon pea\b": "Arhar (Tur)",
    r"\bgram\s*\(whole\)|\bbengal gram\b|\bchana\b": "Gram (Chana)",
    r"\bmoong\b|\bgreen gram\b": "Moong",
    r"\burad\b|\bblack gram\b": "Urad",
    r"\bmasur\b|\blentil\b": "Masur",

    # Vegetables
    r"\bonion\s*green\b": "Green Onion",
    r"\bonion\b": "Onion",
    r"\bsweet\s*potato\b": "Sweet Potato",
    r"\bpotato\b": "Potato",
    r"\btomato\b": "Tomato",
    r"\bbhindi\b|\bladies\s*finger\b|\bokra\b": "Bhindi (Ladies Finger)",
    r"\bbrinjal\b|\beggplant\b|\baubergine\b": "Brinjal",
    r"\bcabbage\b": "Cabbage",
    r"\bcauliflower\b": "Cauliflower",
    r"\bgreen\s*chilli\b|\bgreen\s*chilly\b": "Green Chilli",
    r"\bdry\s*chilli\b|\bred\s*chilli\b": "Dry Chilli",
    r"\bgarlic\b": "Garlic",
    r"\bginger\s*\(green\)|\bgreen\s*ginger\b": "Green Ginger",
    r"\bginger\s*\(dry\)|\bdry\s*ginger\b": "Dry Ginger",
    r"\bcarrot\b": "Carrot",
    r"\bradish\b": "Radish",
    r"\bbitter\s*gourd\b|\bkarela\b": "Bitter Gourd",
    r"\bbottle\s*gourd\b|\blauki\b": "Bottle Gourd",
    r"\bcluster\s*beans\b|\bguar\b": "Cluster Beans",
    r"\bcapsicum\b": "Capsicum",
    r"\bcucumber\b": "Cucumber",
    r"\bpeas\s*\(wet\)|\bgreen\s*peas\b": "Green Peas",

    # Fruits
    r"\bbanana\s*-\s*green\b|\braw\s*banana\b": "Banana (Green)",
    r"\bbanana\b": "Banana",
    r"\bapple\b": "Apple",
    r"\bmango\b": "Mango",
    r"\borange\b|\bmousambi\b|\bsweet\s*lime\b": "Mousambi (Sweet Lime)",
    r"\bpineapple\b": "Pineapple",
    r"\bpomegranate\b": "Pomegranate",
    r"\bwatermelon\b": "Watermelon",
    r"\bgrapes\b": "Grapes",
    r"\bpapaya\b": "Papaya",

    # Oilseeds & Commercial Crops
    r"\bcotton\b": "Cotton",
    r"\bsoyabean\b|\bsoybean\b": "Soybean",
    r"\bmustard\b|\brape\s*seed\b": "Mustard",
    r"\bgroundnut\b|\bpeanut\b": "Groundnut",
    r"\bsunflower\b": "Sunflower",
    r"\bsugarcane\b": "Sugarcane",
    r"\bjute\b": "Jute",
}

# State Canonical Standardization
STATE_CANONICAL_MAP = {
    "orissa": "Odisha",
    "keralam": "Kerala",
    "pondicherry": "Puducherry",
    "uttaranchal": "Uttarakhand",
    "nct of delhi": "Delhi",
    "delhi": "Delhi",
    "jammu and kashmir": "Jammu & Kashmir",
    "andaman and nicobar": "Andaman & Nicobar Islands",
}


class MandiCanonicalizer:
    """Standardizes names, units, and flags outliers."""

    @staticmethod
    def canonicalize_commodity(commodity_name: Optional[str]) -> str:
        """Maps raw commodity variations to standard canonical names."""
        if not commodity_name:
            return "Unknown"
        s = str(commodity_name).strip()
        
        # Check against regex dictionary
        for pattern, canonical in COMMODITY_CANONICAL_MAP.items():
            if re.search(pattern, s, re.IGNORECASE):
                return canonical
        
        # Clean basic parentheticals if no specific match
        s_clean = re.sub(r"\s+", " ", s).strip()
        return s_clean.title()

    @staticmethod
    def canonicalize_state(state_name: Optional[str]) -> str:
        """Standardizes state spelling."""
        if not state_name:
            return "Unknown"
        s = str(state_name).strip().lower()
        if s in STATE_CANONICAL_MAP:
            return STATE_CANONICAL_MAP[s]
        return state_name.strip().title()

    @staticmethod
    def canonicalize_market(market_name: Optional[str]) -> str:
        """Removes administrative suffixes and standardizes mandi names."""
        if not market_name:
            return "Unknown"
        s = str(market_name).strip()
        # Remove administrative / market suffixes
        s = re.sub(r"\s+\(?(?:APMC|Apmc|Market|Mandi|Mkt|Yard|Sub\s*yard|Uzhavar\s*Sandhai)\)?\b", "", s, flags=re.IGNORECASE)
        s = re.sub(r"[\(\)]", " ", s)  # replace remaining brackets with space
        s = re.sub(r"\s+", " ", s).strip()
        return s.title()

    @staticmethod
    def canonicalize_variety(variety_name: Optional[str]) -> str:
        """Standardizes variety names."""
        if not variety_name:
            return "Standard"
        s = str(variety_name).strip()
        if s.upper() in ["NA", "N/A", "NULL", "NONE", "-", "OTHER", "OTHERS"]:
            return "Other"
        if s.upper() in ["LOCAL", "DESI"]:
            return "Local"
        if s.upper() in ["FAQ", "COMMERCIAL"]:
            return "FAQ"
        return s.title()

    @staticmethod
    def canonicalize_grade(grade_name: Optional[str]) -> str:
        """
        Standardizes grade spellings so 'FAQ' stays 'FAQ' (instead of being
        title-cased to 'Faq') and 'Local'/'Desi' collapse to 'Local'.
        """
        if not grade_name:
            return "FAQ"
        s = str(grade_name).strip()
        if s.upper() in ["FAQ", "COMMERCIAL"]:
            return "FAQ"
        if s.upper() in ["LOCAL", "DESI"]:
            return "Local"
        if s.upper() in ["NA", "N/A", "NULL", "NONE", "-", "OTHER", "OTHERS"]:
            return "FAQ"
        return s.title()

    @staticmethod
    def detect_price_outliers(
        df_series: pd.Series,
        threshold_z: float = 3.5,
    ) -> pd.Series:
        """
        Detects statistical price anomalies using Modified Z-Score (Median Absolute Deviation).
        Robust against extreme price spikes and data entry typos.

        EXPLORATORY-ONLY: the median/MAD reference is computed over the ENTIRE
        series, i.e. it uses future observations relative to every historical
        point. This is acceptable for one-off exploratory reports over fully
        observed history, but it must NOT be used to build/evaluate
        forecasting features -- use `detect_price_outliers_causal` for that.
        """
        median = df_series.median()
        mad = (df_series - median).abs().median()
        if mad == 0 or np.isnan(mad):
            mad = df_series.std()
            if mad == 0 or np.isnan(mad):
                return pd.Series(False, index=df_series.index)

        modified_z_scores = 0.6745 * (df_series - median).abs() / mad
        return modified_z_scores > threshold_z

    @staticmethod
    def detect_price_outliers_causal(
        df_series: pd.Series,
        threshold_z: float = 3.5,
        min_history: int = 10,
        max_window: int = 90,
    ) -> pd.Series:
        """
        LEAKAGE-FREE (causal) outlier detection for forecasting datasets.

        For each observation at position i, the median/MAD reference is
        computed ONLY from observations up to and including i (bounded by the
        last `max_window` observations). A point can therefore be flagged by
        how much it deviates from *prior* history, but never by future data.
        Complexity is O(n * max_window), which is cheap for the series sizes
        handled here.

        Points before `min_history` observations have accumulated are never
        flagged (not enough reference history to judge them).
        """
        values = pd.to_numeric(df_series, errors="coerce")
        arr = values.to_numpy(dtype=float)
        n = len(arr)
        flags = np.zeros(n, dtype=bool)

        for i in range(n):
            lo = max(0, i + 1 - max_window)
            history = arr[lo:i + 1]
            history = history[~np.isnan(history)]
            if len(history) < min_history:
                continue
            if np.isnan(arr[i]):
                continue

            median = np.median(history)
            mad = np.median(np.abs(history - median))
            if mad == 0 or np.isnan(mad):
                # Fall back to plain z-score on the same causal window.
                std = history.std() if len(history) > 1 else 0.0
                if std == 0 or np.isnan(std):
                    continue
                score = abs(arr[i] - history.mean()) / std
            else:
                score = 0.6745 * abs(arr[i] - median) / mad
            flags[i] = score > threshold_z

        return pd.Series(flags, index=df_series.index)

    @classmethod
    def clean_and_standardize_dataframe(
        cls,
        df: pd.DataFrame,
    ) -> pd.DataFrame:
        """
        Produces the canonical forecasting-ready dataframe from stored records:
        - Canonical names (commodity, state, district, market, variety)
        - Price consistency checks
        - Explicitly-labelled modal price imputation (`modal_price_type`)
        - LEAKAGE-FREE (causal) outlier flagging
        - Deduplication

        Any `state_raw` / `market_raw` / ... provenance columns present in the
        input are preserved untouched so original source values survive.
        """
        if df.empty:
            return df

        df_clean = df.copy()

        # 1. Canonicalize Text Columns
        df_clean["commodity"] = df_clean["commodity"].apply(cls.canonicalize_commodity)
        df_clean["state"] = df_clean["state"].apply(cls.canonicalize_state)
        df_clean["market"] = df_clean["market"].apply(cls.canonicalize_market)
        df_clean["variety"] = df_clean["variety"].apply(cls.canonicalize_variety)
        if "grade" in df_clean.columns:
            df_clean["grade"] = df_clean["grade"].apply(cls.canonicalize_grade)
        if "district" in df_clean.columns:
            df_clean["district"] = df_clean["district"].astype(str).str.strip().str.title()

        # 2. Date conversion
        df_clean["arrival_date"] = pd.to_datetime(df_clean["arrival_date"]).dt.date

        # 3. Handle Price Anomalies & Bounds
        # Ensure min <= modal <= max
        invalid_min_max = df_clean["min_price"] > df_clean["max_price"]
        if invalid_min_max.any():
            # Swap transposed min and max
            temp = df_clean.loc[invalid_min_max, "min_price"]
            df_clean.loc[invalid_min_max, "min_price"] = df_clean.loc[invalid_min_max, "max_price"]
            df_clean.loc[invalid_min_max, "max_price"] = temp

        # Filter out zero or negative prices
        for col in ["min_price", "modal_price", "max_price"]:
            if col in df_clean.columns:
                df_clean.loc[df_clean[col] <= 0, col] = np.nan

        # 3b. Modal price provenance + explicit imputation.
        # Missing modal prices are NEVER silently turned into source-reported
        # values. When min & max are available we may ESTIMATE the modal price
        # as their midpoint, but only in this canonical layer and only while
        # labelling it "imputed" so forecasting code can exclude/flag it.
        if "modal_price_type" not in df_clean.columns:
            df_clean["modal_price_type"] = np.where(
                df_clean["modal_price"].notna(), "reported", "missing"
            )
        else:
            df_clean["modal_price_type"] = np.where(
                df_clean["modal_price"].notna(), "reported", df_clean["modal_price_type"]
            )
        imputable = (
            df_clean["modal_price"].isna()
            & df_clean["min_price"].notna()
            & df_clean["max_price"].notna()
        )
        if imputable.any():
            df_clean.loc[imputable, "modal_price"] = (
                (df_clean.loc[imputable, "min_price"] + df_clean.loc[imputable, "max_price"]) / 2.0
            ).round(2)
            df_clean.loc[imputable, "modal_price_type"] = "imputed"

        # 4. Outlier Flagging per (Commodity, State) group -- CAUSAL so that no
        # future observation influences the flag of a historical point
        # (temporal-leakage protection for forecasting use).
        df_clean["is_price_outlier"] = False
        for (comm, st), group in df_clean.groupby(["commodity", "state"]):
            if len(group) >= 10 and group["modal_price"].notna().sum() >= 5:
                outlier_mask = cls.detect_price_outliers_causal(group["modal_price"].dropna())
                df_clean.loc[outlier_mask.index[outlier_mask], "is_price_outlier"] = True

        # 5. Deduplication
        # If multiple records exist for (arrival_date, state, market, commodity, variety),
        # keep the record with highest non-null fields or average prices
        dedup_keys = ["arrival_date", "state", "market", "commodity", "variety"]
        df_clean = df_clean.sort_values(
            by=dedup_keys + ["retrieved_at"] if "retrieved_at" in df_clean.columns else dedup_keys
        ).drop_duplicates(subset=dedup_keys, keep="last")

        return df_clean

