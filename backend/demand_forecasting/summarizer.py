from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.prompts import PromptTemplate
from pathlib import Path
from dotenv import load_dotenv
import os
import queue
import threading

ROOT_DIR = Path(__file__).resolve().parents[2]
load_dotenv(ROOT_DIR / ".env")


def create_model(request_timeout: float = 20.0):
    """
    Create and return the LLM used for farmer-friendly
    Market Demand Pressure explanations.
    """
    api_key = os.getenv("GEMINI_API_KEY")

    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY is not set in the environment."
        )

    return ChatGoogleGenerativeAI(
        model="gemini-3.5-flash",
        api_key=api_key,
        max_retries=0,
        thinking_level="minimal",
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
    "name": "Market Condition Indicator",
    "meaning": "This is an estimated indicator based on market modal price and market arrival quantity compared with their recent historical levels.",
    "important_limitation": "This is NOT measured buyer demand. Arrival quantity is a supply-side observation. Never describe this indicator as actual, measured, confirmed, or direct buyer demand.",
    "modeling_note": "The forecasting system calculates the indicator internally. The LLM does not need to explain the calculation."
}},

"input_fields": {{
    "commodity": "Commodity being analyzed.",
    "market": "Market being analyzed.",
    "forecast_horizon_days": "Number of days into the future covered by the forecast.",

    "current_conditions.pressure_category": "Deterministic LOW, NORMAL, HIGH, or null (unavailable) category for the CURRENT/latest observed market condition supplied by the forecasting system.",
    "current_conditions.interpretation": "A deterministic, word-based description of the current market condition supplied by the forecasting system. It describes the current condition only and is separate from the expected future condition.",
    "current_conditions.as_of_date": "Date of the latest observed pressure data.",

    "forecast.pressure_category": "Deterministic LOW, NORMAL, HIGH, or null (unavailable) expected future market condition category produced by the forecasting system.",
    "forecast.target_date": "Date to which the pressure outlook applies.",

    "arrivals.latest_observed": "Latest observed daily arrival quantity (tonnes) and its date. Observed, not predicted.",
    "arrivals.expected_tomorrow": "Simple near-term expected arrival quantity (tonnes) for tomorrow. An expectation, not an observation.",
    "arrivals.direction": "Whether recent arrivals are increasing, decreasing, or stable.",

    "data_freshness.latest_arrival_date": "Date of the latest arrival observation used by the pressure system.",
    "data_freshness.staleness_days": "Number of days since the latest pressure observation.",
    "data_freshness.is_current": "Whether the pressure data is considered sufficiently current."
}},

"interpretation_rules": [
    "Treat current_conditions.interpretation as the authoritative description of the CURRENT market condition.",
    "Treat current_conditions.pressure_category as the authoritative CURRENT condition; it may differ from forecast.pressure_category, which describes the EXPECTED future condition.",
    "Treat forecast.pressure_category as the authoritative expected future condition.",
    "Do not independently redefine LOW, NORMAL, or HIGH.",
    "Use arrivals.direction only to describe the arrival trend in simple words.",
    "Describe the future condition as an expectation, not a certainty.",
    "NEVER state, restate, or approximate any numerical pressure-index value.",
    "Arrival quantities in tonnes may be stated; pressure-index values may not.",
    "Never imply that one supplied condition caused another unless the forecasting system explicitly provides that relationship.",
    "Describe market condition and arrival trend separately when no explicit causal relationship is supplied."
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
    "style": "very simple, natural, concise, farmer-friendly",
    "language": "Return the entire explanation in the requested language.",
    "content": "Explain the current market condition, the expected future market condition, and the recent/expected arrival trend. Include the latest observed arrival and expected near-term arrival when available. Mention freshness briefly when useful.",
    "wording_rules": [
        "Use 'market condition' instead of 'market pressure'.",
        "Use 'expected market condition' instead of 'pressure forecast'.",
        "Do not use 'market outlook'.",
        "Do not use technical terms such as DPI, pressure index, model, algorithm, LightGBM, or log-space.",
        "Use simple, natural, everyday language that a farmer can understand easily.",
        "Prefer short, direct sentences.",
        "Do not imply that arrivals caused the expected market condition.",
        "Describe the market condition and arrival trend separately unless an explicit relationship is supplied.",
        "Do not give buying, selling, harvesting, storage, or investment advice."
    ],
    "avoid": [
        "JSON",
        "bullet points",
        "headings",
        "formulas",
        "raw field names",
        "technical ML terminology",
        "financial advice",
        "unsupported causes"
    ]
}}

Here is the data given below:

{data}
"""
)

def summarize_market_pressure(data, lang="english", timeout_seconds=20.0):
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
            text = getattr(response, "text", None)

            if not isinstance(text, str) or not text.strip():
                content = getattr(response, "content", None)

                if isinstance(content, str):
                    text = content

                elif isinstance(content, list):
                    parts = []

                    for block in content:
                        if isinstance(block, str):
                            parts.append(block)

                        elif isinstance(block, dict):
                            block_text = block.get("text")

                            if isinstance(block_text, str):
                                parts.append(block_text)

                    text = "".join(parts)

                else:
                    text = ""

            result_queue.put(("ok", text))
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