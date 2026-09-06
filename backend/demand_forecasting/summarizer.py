from langchain_openai import ChatOpenAI
from langchain_core.prompts import PromptTemplate
from pathlib import Path
from dotenv import load_dotenv
import os

ROOT_DIR = Path(__file__).resolve().parents[2]
load_dotenv(ROOT_DIR / ".env")


def create_model():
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
        max_retries=3,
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

    "current_conditions.dpi": "The latest observed ratio-DPI.",
    "current_conditions.interpretation": "A deterministic interpretation of the current DPI supplied by the forecasting system.",
    "current_conditions.as_of_date": "Date of the latest observed pressure data.",

    "forecast.predicted_dpi": "Forecasted ratio-DPI for the specified future horizon.",
    "forecast.pressure_category": "Deterministic LOW, NORMAL, or HIGH category produced by the forecasting system.",
    "forecast.target_date": "Date to which the predicted DPI applies.",

    "change.direction": "Precomputed direction of movement from current DPI to predicted DPI.",
    "change.absolute_change": "Precomputed numerical change from current DPI to predicted DPI.",
    "change.percentage_change": "Precomputed percentage change from current DPI to predicted DPI.",

    "data_freshness.latest_arrival_date": "Date of the latest arrival observation used by the pressure system.",
    "data_freshness.staleness_days": "Number of days since the latest pressure observation.",
    "data_freshness.is_current": "Whether the pressure data is considered sufficiently current."
}},

"interpretation_rules": [
    "Treat current_conditions.interpretation as the authoritative description of current pressure.",
    "Treat forecast.pressure_category as the authoritative forecast category.",
    "Do not independently redefine LOW, NORMAL, or HIGH.",
    "Use change.direction and the supplied values to describe whether pressure is rising, falling, or remaining relatively stable.",
    "Describe the forecast as an expectation, not a certainty.",
    "Do not infer that both price and arrival quantity are above or below their recent levels unless those values are explicitly supplied.",
    "Do not infer causes from DPI. Only describe what the supplied data shows."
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
    "maximum_sentences": 6,
    "style": "simple, medium, clear, farmer-friendly",
    "language": "Return the entire explanation in the application's requested language.",
    "content": "Cover all decision-relevant information from the supplied data, including the current pressure, forecast category and direction, forecast period, data freshness, and the important limitation. Use numerical values only when they help the farmer understand the situation.",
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

def summarize_market_pressure(data, lang="english"):
    """
    Generate a farmer-friendly explanation of Market Demand Pressure.

    The forecasting backend remains the source of truth for:
    - current interpretation
    - forecast category
    - numerical values
    - change direction
    - freshness

    The LLM only converts these results into natural language.
    """
    model = create_model()

    chain = promptTemplate | model

    response = chain.invoke({
        "lang": lang,
        "data": data,
    })

    return response.content


if __name__ == "__main__":
    data = {
        "commodity": "Onion",
        "market": "Pune(Pimpri)",
        "forecast_horizon_days": 7,

        "current_conditions": {
            "dpi": 1.996,
            "interpretation": "elevated",
            "as_of_date": "2026-09-05",
        },

        "forecast": {
            "predicted_dpi": 1.269,
            "pressure_category": "NORMAL",
            "target_date": "2026-09-12",
        },

        "change": {
            "direction": "decreasing",
            "absolute_change": -0.727,
            "percentage_change": -36.4,
        },

        "data_freshness": {
            "latest_arrival_date": "2026-09-05",
            "staleness_days": 0,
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