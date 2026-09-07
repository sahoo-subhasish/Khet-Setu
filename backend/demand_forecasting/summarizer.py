from langchain_openai import ChatOpenAI
from langchain_core.prompts import PromptTemplate
from pathlib import Path
from dotenv import load_dotenv
import os
import queue
import threading

ROOT_DIR = Path(__file__).resolve().parents[2]
load_dotenv(ROOT_DIR / ".env")


def create_model(request_timeout: float = 90.0):
    """
    Create and return the LLM used for farmer-friendly
    Market Demand Pressure explanations.
    """
    api_key = os.getenv("FEATHERLESS_API_KEY")

    if not api_key:
        raise RuntimeError(
            "FEATHERLESS_API_KEY is not set in the environment."
        )

    return ChatOpenAI(
        model="deepseek-ai/DeepSeek-V4-Flash-0731",
        api_key=api_key,
        base_url="https://api.featherless.ai/v1",
        max_retries=0,
        request_timeout=request_timeout,
    )




promptTemplate = PromptTemplate.from_template(
    """
You are the farmer-facing language summarizer for Khet-Setu.

Explain the Khet-Setu Market Demand Pressure information to farmers
in simple, concise, accurate, and farmer-friendly {lang}.

Return the entire response only in {lang}.

Your job is ONLY to explain the supplied forecasting results clearly.
Do not perform new calculations, make forecasts yourself, or invent
information.

"metric_context": {{
    "name": "Demand Pressure Index (DPI)",
    "meaning": "DPI is an estimated market-pressure proxy based on market modal price and market arrival quantity relative to their recent historical levels.",
    "important_limitation": "DPI is NOT measured buyer demand. Arrival quantity is a supply-side observation. Never describe DPI as actual, measured, confirmed, or direct buyer demand.",
    "modeling_note": "The forecasting system predicts DPI internally in log-space and exposes the forecast as ratio-DPI. The LLM does not need to perform or explain this transformation."
}},

"input_fields": {{
    "commodity": "Commodity being analyzed.",
    "market": "Market being analyzed.",
    "forecast_horizon_days": "Number of days into the future covered by the forecast.",

    "current_conditions.pressure_category": "Deterministic LOW, NORMAL, HIGH, or null (unavailable) category for the CURRENT/latest observed market pressure supplied by the forecasting system.",
    "current_conditions.interpretation": "A deterministic, word-based description of the current market pressure supplied by the forecasting system. It describes the current condition only and is separate from the forecast.",
    "current_conditions.as_of_date": "Date of the latest observed pressure data.",

    "forecast.pressure_category": "Deterministic LOW, NORMAL, or HIGH forecast category produced by the forecasting system.",
    "forecast.target_date": "Date to which the pressure outlook applies.",

    "arrivals.latest_observed": "Latest observed daily arrival quantity (tonnes) and its date. Observed, not predicted.",
    "arrivals.expected_tomorrow": "Simple near-term expected arrival quantity (tonnes) for tomorrow. An expectation, not an observation.",
    "arrivals.direction": "Whether recent arrivals are increasing, decreasing, or stable.",

    "data_freshness.latest_arrival_date": "Date of the latest arrival observation used by the pressure system.",
    "data_freshness.staleness_days": "Number of days since the latest pressure observation.",
    "data_freshness.is_current": "Whether the pressure data is considered sufficiently current."
}},

"interpretation_rules": [
    "Treat current_conditions.interpretation as the authoritative description of current pressure.",
    "Treat current_conditions.pressure_category as the authoritative CURRENT condition; it may differ from forecast.pressure_category, which describes the forecast condition only.",
    "Treat forecast.pressure_category as the authoritative forecast category.",
    "Do not independently redefine LOW, NORMAL, or HIGH.",
    "Use arrivals.direction only to describe the recent arrival trend in words.",
    "Describe the forecast as an expectation, not a certainty.",
    "NEVER state, restate, or approximate any numerical pressure-index value: no DPI numbers, no scores, no percentage change, no absolute change.",
    "Arrival QUANTITIES in tonnes may be stated; pressure-index values may not.",
    "Do not infer that both price and arrival quantity are above or below their recent levels unless those values are explicitly supplied.",
    "Do not infer causes from pressure or arrivals. Only describe what the supplied data shows."
],

"safety_rules": [
    "Use only the supplied data.",
    "Do not invent causes, weather conditions, market events, news, or economic factors.",
    "Do not claim DPI measures actual buyer demand.",
    "Do not say that buyers definitely want more or less of the commodity.",
    "Do not give buy, sell, harvest, storage, investment, or financial recommendations.",
    "Do not invent or alter numerical values.",
    "Do not recalculate, round, or modify supplied numerical values.",
    "Do not make unsupported causal claims.",
    "Do not expose implementation details such as LightGBM, log-DPI, model features, or training information.",
    "If the supplied data is stale, acknowledge the limitation briefly.",
    "If the forecast is unavailable, do not invent an explanation or forecast.",
    "If any supplied field is null or unavailable, do not replace it with zero, an estimate, or a guessed value."
],

"output_requirements": {{
    "format": "plain text",
    "maximum_sentences": 4,
    "style": "simple, medium, clear, farmer-friendly",
    "language": "Return the entire explanation in the application's requested language.",
    "content": "Cover, in at most 4 plain sentences: current market pressure, expected pressure direction over the forecast period, the latest observed arrival quantity and the simple near-term expected arrival (preferably tomorrow), and a short limitation/freshness statement when needed. Never mention pressure-index numerical values or percentage changes; arrival quantities in tonnes are allowed.",
    "avoid": [
        "JSON",
        "bullet points",
        "headings",
        "formulas",
        "raw field names",
        "technical ML terminology",
        "financial advice",
        "unsupported explanations or causes"
    ]
}}

Here is the data given below:

{data}
"""
)

def summarize_market_pressure(data, lang="english", timeout_seconds=90.0):
    """
    Generate a farmer-friendly explanation of Market Demand Pressure.

    The forecasting backend remains the source of truth. The LLM only turns
    the supplied result into concise natural language.

    A hard wall-clock timeout is enforced around the synchronous LLM call.
    The worker is a daemon thread so a stuck provider call cannot keep the
    CLI process alive after the timeout. The HTTP client also receives the
    same timeout and retries are disabled so the total latency remains
    predictable.
    """
    if timeout_seconds <= 0:
        raise ValueError("timeout_seconds must be greater than 0")

    model = create_model(request_timeout=timeout_seconds)
    result_queue = queue.Queue(maxsize=1)

    def _invoke():
        try:
            chain = promptTemplate | model
            response = chain.invoke({
                "lang": lang,
                "data": data,
            })
            result_queue.put(("ok", response.content))
        except Exception as exc:
            result_queue.put(("error", exc))

    worker = threading.Thread(
        target=_invoke,
        daemon=True,
    )
    worker.start()
    worker.join(timeout_seconds)

    if worker.is_alive():
        raise TimeoutError(
            f"Summarizer timed out after {timeout_seconds}s"
        )

    kind, value = result_queue.get_nowait()

    if kind == "error":
        raise value

    return value

if __name__ == "__main__":
    data = {
    "commodity": "Onion",
    "market": "Pune(Pimpri)",
    "forecast_horizon_days": 7,

    "current_conditions": {
        "pressure_category": "HIGH",
        "interpretation": "High market pressure: prices are relatively high compared with recent market arrivals.",
        "as_of_date": "2026-09-05",
    },

    "forecast": {
        "pressure_category": "NORMAL",
        "target_date": "2026-09-12",
    },

    "arrivals": {
        "latest_observed": {
            "quantity": 1.2,
            "date": "2026-09-05",
        },
        "expected_tomorrow": {
            "expected_quantity": 4.0,
            "date": "2026-09-06",
        },
        "direction": "stable",
    },

    "data_freshness": {
        "latest_arrival_date": "2026-09-05",
        "staleness_days": 1,
        "is_current": True,
    },
}

    try:
        result = summarize_market_pressure(
            data=data,
            lang="english",
        )

        print(result)

    except Exception as exc:
        print(f"Summarizer error: {exc}")