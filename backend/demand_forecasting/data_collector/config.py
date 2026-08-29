"""
Configuration settings for the Mandi Data Collector.
"""

import os
from dataclasses import dataclass, field
from pathlib import Path


@dataclass
class Config:
    # API Keys & URLs
    DATA_GOV_API_KEY: str = os.getenv(
        "DATA_GOV_API_KEY",
        "579b464db66ec23bdd0000019406fe359ee7466977f5dd31ac86e797",
    )
    DATA_GOV_BASE_URL: str = "https://api.data.gov.in/resource"
    # Live today feed
    DATA_GOV_RESOURCE_LIVE: str = "9ef84268-d588-465a-a308-a864a43d0070"
    # Deep historical + recent multi-year archive (81.4M records)
    DATA_GOV_RESOURCE_HISTORICAL: str = "35985678-0d79-46b4-9ed6-6f13308a1d24"
    DATA_GOV_RESOURCE_ID: str = "9ef84268-d588-465a-a308-a864a43d0070"

    CEDA_BASE_URL: str = "https://agmarknet.ceda.ashoka.edu.in/api"
    AGMARKNET_OFFICIAL_URL: str = "https://api.agmarknet.gov.in/v1"

    # Networking & Request Policies
    REQUEST_TIMEOUT: float = 45.0
    MAX_RETRIES: int = 5
    BACKOFF_FACTOR: float = 2.0
    INITIAL_RETRY_DELAY: float = 2.0
    MAX_RETRY_DELAY: float = 60.0
    REQUEST_PACING_DELAY: float = 0.5  # seconds between successive API requests

    # Storage Paths
    BASE_DIR: Path = Path(__file__).resolve().parent.parent
    DATA_DIR: Path = BASE_DIR / "data"
    DUCKDB_PATH: Path = DATA_DIR / "mandi_data.duckdb"
    PARQUET_DIR: Path = DATA_DIR / "parquet"

    # User Agent Header
    USER_AGENT: str = (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36 (Khet-Setu Agricultural Research)"
    )

    def __post_init__(self):
        self.DATA_DIR.mkdir(parents=True, exist_ok=True)
        self.PARQUET_DIR.mkdir(parents=True, exist_ok=True)


default_config = Config()
