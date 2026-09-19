import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Activity,
  BadgeAlert,
  BarChart3,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Info,
  Layers,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Volume2,
  VolumeX,
  Wheat,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import IndianRupee from '../../components/icons/IndianRupee';
import { farmerTranslations } from '../../utils/farmerTranslations';
import { apiClient } from '../../utils/apiClient';
import {
  buildForecastRequest,
  COMMODITIES,
  getMarketConfig,
  isValidForecastResponse,
  MARKETS_BY_COMMODITY,
} from '../../utils/demandForecastData';

const HORIZONS = [1, 3, 7];


function formatNumber(value, digits = 1) {
  if (value == null || !Number.isFinite(Number(value))) {
    return '—';
  }

  return Number(value).toLocaleString('en-IN', {
    maximumFractionDigits: digits,
  });
}


function formatDate(value) {
  if (!value) {
    return '—';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}


function getApiErrorMessage(payload) {
  if (!payload) {
    return 'Forecast service returned no data.';
  }

  const error = payload.error;

  if (typeof error === 'string') {
    return error;
  }

  if (error && typeof error.message === 'string') {
    return error.message;
  }

  return 'Unable to load the forecast.';
}


function getPressureBadgeStyle(category, p) {
  switch (category) {
    case 'HIGH':
      return {
        bg: 'bg-rose-50 text-rose-700 border-rose-200',
        dot: 'bg-rose-500',
        label: p.high || 'High',
        gradient: 'from-rose-500/10 to-amber-500/5',
      };

    case 'LOW':
      return {
        bg: 'bg-sky-50 text-sky-700 border-sky-200',
        dot: 'bg-sky-500',
        label: p.low || 'Low',
        gradient: 'from-sky-500/10 to-indigo-500/5',
      };

    default:
      return {
        bg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        dot: 'bg-emerald-600',
        label: p.normal || 'Normal',
        gradient: 'from-emerald-500/10 to-teal-500/5',
      };
  }
}

function getLocalizedDirection(direction, p) {
  switch (direction) {
    case 'increasing':
      return p.increasing || 'Increasing';
    case 'decreasing':
      return p.decreasing || 'Decreasing';
    case 'stable':
      return p.stable || 'Stable';
    default:
      return '—';
  }
}


function DpiInfoTooltip({ lang, align = 'left', label = null }) {
  const translation = farmerTranslations[lang] || farmerTranslations.en;
  const p = translation.demandForecastPage || {};
  const [isOpen, setIsOpen] = useState(false);
  const tooltipRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (
        tooltipRef.current
        && !tooltipRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div
      ref={tooltipRef}
      className="relative inline-flex items-center group z-30"
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
    >
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          setIsOpen((open) => !open);
        }}
        className={`inline-flex items-center gap-1 text-slate-500 hover:text-emerald-700 bg-slate-100 hover:bg-emerald-50 px-1.5 py-0.5 rounded-full border border-slate-200 hover:border-emerald-300 transition-all cursor-pointer shadow-2xs focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
          label ? 'px-2' : ''
        }`}
        title={p.dpiInfoTitle || 'Market indicator information'}
        aria-label="What is DPI?"
      >
        <Info className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
        {label && (
          <span className="text-[11px] font-bold text-emerald-800">
            {label}
          </span>
        )}
      </button>

      <div
        className={`absolute top-full ${
          align === 'right'
            ? 'right-0'
            : 'left-0 sm:-left-8'
        } mt-1.5 w-72 sm:w-80 p-4 bg-white rounded-2xl shadow-2xl border border-slate-200/90 text-left z-50 transition-all duration-200 before:content-[''] before:absolute before:-top-2 before:left-0 before:right-0 before:h-2 ${
          isOpen
            ? 'opacity-100 translate-y-0 pointer-events-auto visible'
            : 'opacity-0 translate-y-1 pointer-events-none invisible'
        }`}
      >
        <div
          className={`absolute -top-1.5 ${
            align === 'right'
              ? 'right-4'
              : 'left-4 sm:left-10'
          } w-3 h-3 bg-white border-t border-l border-slate-200/90 rotate-45`}
        />

        <div className="flex items-center gap-2 pb-2 border-b border-slate-100 mb-2.5">
          <div className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
            <Info className="w-3.5 h-3.5" />
          </div>
          <div>
            <h4 className="text-xs font-black text-slate-900 tracking-tight leading-tight">
              {p.currentPressureTitle || 'Current Market Condition'}
            </h4>
            <span className="text-[10px] text-slate-400 font-medium block">
              {p.dpiMeaning || 'What this indicator means'}
            </span>
          </div>
        </div>

        <p className="text-[11px] text-slate-600 leading-relaxed mb-3">
          {p.dpiInfoText || 'This indicator compares mandi prices with reported arrivals. It is an estimated market-pressure measure, not a direct measure of buyer demand.'}
        </p>

        <div className="space-y-1.5 text-[10px]">
          <div className="font-extrabold uppercase tracking-wider text-slate-400 text-[9px] mb-1">
            {p.dpiInterpretation || 'Interpretation'}
          </div>

          <div className="flex items-start gap-2 p-2 rounded-xl bg-rose-50/80 border border-rose-100">
            <span className="font-black text-rose-700 bg-white px-1.5 py-0.5 rounded border border-rose-200 shrink-0">
              HIGH
            </span>
            <span className="text-slate-700 leading-tight">
              {p.dpiHighExplanation || 'Prices are relatively high compared with recent arrivals.'}
            </span>
          </div>

          <div className="flex items-start gap-2 p-2 rounded-xl bg-emerald-50/80 border border-emerald-100">
            <span className="font-black text-emerald-800 bg-white px-1.5 py-0.5 rounded border border-emerald-200 shrink-0">
              NORMAL
            </span>
            <span className="text-slate-700 leading-tight">
              {p.dpiNormalExplanation || 'Prices and arrivals are broadly in line with recent levels.'}
            </span>
          </div>

          <div className="flex items-start gap-2 p-2 rounded-xl bg-sky-50/80 border border-sky-100">
            <span className="font-black text-sky-700 bg-white px-1.5 py-0.5 rounded border border-sky-200 shrink-0">
              LOW
            </span>
            <span className="text-slate-700 leading-tight">
              {p.dpiLowExplanation || 'Arrivals are relatively high or prices are relatively subdued.'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}


function buildArrivalChartData(arrivalForecast, horizonDays) {
  if (!arrivalForecast) {
    return [];
  }

  const historical = Array.isArray(arrivalForecast.historical)
    ? arrivalForecast.historical
        .map((item) => ({
          date: item?.date,
          quantity: Number(
            item?.quantity
            ?? item?.arrival_quantity
            ?? item?.arrivalQuantity
            ?? item?.value,
          ),
        }))
        .filter(
          (item) =>
            item.date
            && Number.isFinite(item.quantity),
        )
        .sort(
          (a, b) =>
            new Date(a.date).getTime()
            - new Date(b.date).getTime(),
        )
        .slice(-4)
    : [];

  const latestObservedDate =
    historical.length > 0
      ? historical[historical.length - 1].date
      : arrivalForecast.latest_observed?.date;

  const forecast = Array.isArray(arrivalForecast.forecast)
    ? arrivalForecast.forecast
        .map((item) => {
          const explicitHorizon = Number(item?.horizon_days);
          const derivedHorizon =
            latestObservedDate
            && item?.date
              ? Math.round(
                  (
                    new Date(item.date).getTime()
                    - new Date(latestObservedDate).getTime()
                  ) / 86400000,
                )
              : NaN;

          const horizon =
            Number.isFinite(explicitHorizon)
            && explicitHorizon >= 1
              ? explicitHorizon
              : derivedHorizon;

          return {
            date: item?.date,
            quantity: Number(item?.expected_quantity),
            horizonDays: horizon,
          };
        })
        .filter(
          (item) =>
            item.date
            && Number.isFinite(item.quantity)
            && Number.isFinite(item.horizonDays)
            && item.horizonDays >= 1
            && item.horizonDays <= Number(horizonDays),
        )
        .sort(
          (a, b) =>
            a.horizonDays - b.horizonDays
            || new Date(a.date).getTime()
              - new Date(b.date).getTime(),
        )
    : [];

  return [
    ...historical.map((item) => ({
      chartDate: formatDate(item.date),
      chartDateHi: formatDate(item.date),
      arrivalTonnes: item.quantity,
      isForecast: false,
      date: item.date,
    })),

    ...forecast.map((item) => ({
      chartDate: formatDate(item.date),
      chartDateHi: formatDate(item.date),
      arrivalTonnes: item.quantity,
      isForecast: true,
      date: item.date,
      horizonDays: item.horizonDays,
    })),
  ];
}


export default function DemandForecast() {
  const context = useOutletContext() || {};
  const lang = context.lang || 'en';
  const t = context.t || farmerTranslations[lang] || farmerTranslations.en;
  const p = t.demandForecastPage || {};

  const [selectedCommodity, setSelectedCommodity] = useState('Onion');
  const [selectedMarket, setSelectedMarket] = useState('Pune (Pimpri)');
  const [horizonDays, setHorizonDays] = useState(7);
  const [forecastMode, setForecastMode] = useState('demand');
  const [forecastResponse, setForecastResponse] = useState(null);
  const [forecastLoading, setForecastLoading] = useState(true);
  const [forecastError, setForecastError] = useState('');
  const [aiSummary, setAiSummary] = useState('');
  const [summaryLoading, setSummaryLoading] = useState(false);
  const forecastCacheRef = useRef(new Map());
  const CACHE_TTL_MS = 5 * 60 * 1000;
  const CACHE_STORAGE_KEY = 'khetsetu:forecast-cache:v3';
  const [isSpeaking, setIsSpeaking] = useState(false);

  const availableMarkets = useMemo(
    () => MARKETS_BY_COMMODITY[selectedCommodity] || [],
    [selectedCommodity],
  );

  useEffect(() => {
    if (
      availableMarkets.length > 0
      && !availableMarkets.some((market) => market.id === selectedMarket)
    ) {
      setSelectedMarket(availableMarkets[0].id);
    }
  }, [availableMarkets, selectedMarket]);

  useEffect(() => {
    let cancelled = false;

    async function loadForecast() {
      setForecastError('');

      const config = getMarketConfig(
        selectedCommodity,
        selectedMarket,
      );

      if (!config) {
        setForecastResponse(null);
        setForecastError(
          `Unsupported forecasting series: ${selectedCommodity} / ${selectedMarket}`,
        );
        setForecastLoading(false);
        return;
      }

      const request = buildForecastRequest(
        selectedCommodity,
        selectedMarket,
        HORIZONS,
      );

      const cacheKey = JSON.stringify(request);
      let cached = forecastCacheRef.current.get(cacheKey);

      if (!cached) {
        try {
          const stored = sessionStorage.getItem(
            `${CACHE_STORAGE_KEY}:${cacheKey}`,
          );

          if (stored) {
            const parsed = JSON.parse(stored);

            if (
              parsed
              && isValidForecastResponse(parsed.payload)
              && Number.isFinite(parsed.timestamp)
            ) {
              cached = parsed;
              forecastCacheRef.current.set(
                cacheKey,
                parsed,
              );
            }
          }
        } catch {
          // Session storage is optional.
        }
      }

      const cacheIsFresh = Boolean(
        cached
        && (Date.now() - cached.timestamp) < CACHE_TTL_MS,
      );

      if (cacheIsFresh) {
        setForecastResponse(cached.payload);
        setForecastLoading(false);
        return;
      }

      setForecastLoading(true);

      try {
        const payload = await apiClient.post(
          '/api/forecast',
          request,
        );

        if (cancelled) {
          return;
        }

        if (!payload || payload.success === false) {
          if (cached && isValidForecastResponse(cached.payload)) {
            setForecastResponse(cached.payload);
          } else {
            setForecastResponse(null);
          }
          setForecastError(
            getApiErrorMessage(payload),
          );
          return;
        }

        if (!isValidForecastResponse(payload)) {
          if (cached && isValidForecastResponse(cached.payload)) {
            setForecastResponse(cached.payload);
          } else {
            setForecastResponse(null);
          }
          setForecastError(
            'Forecast service returned an incomplete forecast response.',
          );
          return;
        }

        const cacheEntry = {
          payload,
          timestamp: Date.now(),
        };

        forecastCacheRef.current.set(
          cacheKey,
          cacheEntry,
        );

        try {
          sessionStorage.setItem(
            `${CACHE_STORAGE_KEY}:${cacheKey}`,
            JSON.stringify(cacheEntry),
          );
        } catch {
          // Session storage is optional.
        }

        setForecastResponse(payload);
        setForecastError('');
      } catch (error) {
        if (cancelled) {
          return;
        }

        console.error(
          'Forecast request failed:',
          error,
        );

        if (cached && isValidForecastResponse(cached.payload)) {
          setForecastResponse(cached.payload);
        } else {
          setForecastResponse(null);
        }

        setForecastError(
          error?.message || 'Unable to load the forecast.',
        );
      } finally {
        if (!cancelled) {
          setForecastLoading(false);
        }
      }
    }

    loadForecast();

    return () => {
      cancelled = true;
    };
  }, [selectedCommodity, selectedMarket]);

  useEffect(() => {
    let cancelled = false;

    async function loadAiSummary() {
      if (!forecastResponse) {
        setAiSummary('');
        setSummaryLoading(false);
        return;
      }

      const demandPressure =
        forecastResponse.demand_pressure;

      if (!demandPressure) {
        setAiSummary('');
        setSummaryLoading(false);
        return;
      }

      const arrivalForecast =
        forecastResponse.arrival_forecast;

      const arrivalForecastRows =
        Array.isArray(
          arrivalForecast?.forecast,
        )
          ? arrivalForecast.forecast
          : [];

      const summaryInput = {
        commodity:
          forecastResponse.series?.commodity
          || selectedCommodity,

        market:
          forecastResponse.series?.market
          || selectedMarket,

        forecast_horizon_days:
          horizonDays,

        current_conditions: {
          pressure_category:
            demandPressure.current_pressure_category,

          interpretation:
            demandPressure.current_pressure_interpretation
            || demandPressure.interpretation,

          as_of_date:
            demandPressure.as_of_date,
        },

        forecast: {
          pressure_category:
            demandPressure.pressure_category,

          target_date:
            demandPressure.predicted_target_date,
        },

        arrivals: {
          latest_observed:
            arrivalForecast?.latest_observed
            || null,

          expected_tomorrow:
            arrivalForecastRows[0]
            || null,

          direction:
            arrivalForecast?.direction
            || null,
        },

        data_freshness: {
          latest_arrival_date:
            demandPressure.latest_arrival_date,

          staleness_days:
            demandPressure.dpi_staleness_days,

          is_current:
            demandPressure.dpi_is_current,
        },
      };

      setAiSummary('');
      setSummaryLoading(true);

      try {
        const payload =
          await apiClient.post(
            '/api/forecast/summary',
            {
              summary_input:
                summaryInput,

              lang:
                lang === 'hi'
                  ? 'hindi'
                  : 'english',
            },
          );

        if (cancelled) {
          return;
        }

        if (
          payload
          && payload.success
          && typeof payload.summary === 'string'
          && payload.summary.trim()
        ) {
          setAiSummary(
            payload.summary.trim(),
          );
        } else {
          setAiSummary('');
        }
      } catch (error) {
        if (cancelled) {
          return;
        }

        // Gemini failure is intentionally silent to the user.
        // The deterministic fallback will be displayed.
        console.warn(
          'AI forecast summary unavailable:',
          error,
        );

        setAiSummary('');
      } finally {
        if (!cancelled) {
          setSummaryLoading(false);
        }
      }
    }

    loadAiSummary();

    return () => {
      cancelled = true;
    };
  }, [
    forecastResponse,
    selectedCommodity,
    selectedMarket,
    horizonDays,
    lang,
  ]);
  
  const demandPressure = forecastResponse?.demand_pressure || null;
  const arrivalForecast = forecastResponse?.arrival_forecast || null;
  const priceForecasts = Array.isArray(
    forecastResponse?.price_forecasts,
  )
    ? forecastResponse.price_forecasts
    : [];

  const priceForecastsDaily = Array.isArray(
    forecastResponse?.price_forecasts_daily,
  )
    ? forecastResponse.price_forecasts_daily
    : [];

  const selectedPriceForecast =
    priceForecasts.find(
      (point) =>
        Number(point.horizon_days) === Number(horizonDays),
    )
    || priceForecasts[0]
    || null;

  const fallbackSummary = useMemo(() => {
    const currentCategory =
      demandPressure?.current_pressure_category;

    const forecastCategory =
      demandPressure?.pressure_category;

    const direction =
      arrivalForecast?.direction;

    const currentText =
      currentCategory === 'HIGH'
        ? (
          p.currentSummaryHigh
          || 'Current market condition is higher than usual.'
        )
        : currentCategory === 'LOW'
          ? (
            p.currentSummaryLow
            || 'Current market condition is lower than usual.'
          )
          : (
            p.currentSummaryNormal
            || 'Current market condition is normal.'
          );

    const forecastText =
      forecastCategory === 'HIGH'
        ? (
          p.forecastSummaryHigh
          || 'The market condition is expected to be higher.'
        )
        : forecastCategory === 'LOW'
          ? (
            p.forecastSummaryLow
            || 'The market condition is expected to be lower.'
          )
          : (
            p.forecastSummaryNormal
            || 'The market condition is expected to remain normal.'
          );

    const arrivalText =
      direction === 'increasing'
        ? (
          p.arrivalSummaryIncreasing
          || 'Arrivals are expected to increase.'
        )
        : direction === 'decreasing'
          ? (
            p.arrivalSummaryDecreasing
            || 'Arrivals are expected to decrease.'
          )
          : direction === 'stable'
            ? (
              p.arrivalSummaryStable
              || 'Arrivals are expected to remain broadly stable.'
            )
            : (
              p.arrivalSummaryUnavailable
              || 'The arrival outlook is unavailable.'
            );

    return `${currentText} ${forecastText} ${arrivalText}`;
  }, [
    demandPressure,
    arrivalForecast,
    p,
  ]);

  const currentSummary =
    aiSummary
    || fallbackSummary;

  const chartData = useMemo(
    () =>
      buildArrivalChartData(
        arrivalForecast,
        horizonDays,
      ),
    [arrivalForecast, horizonDays],
  );

  const priceHistory = Array.isArray(forecastResponse?.price_history)
    ? forecastResponse.price_history
    : [];

  const observedPriceHistory = useMemo(() => {
    return priceHistory
      .map((item) => ({
        date: item?.date,
        price: Number(
          item?.price
          ?? item?.modal_price
          ?? item?.modalPrice
          ?? item?.value,
        ),
      }))
      .filter(
        (item) =>
          item.date
          && Number.isFinite(item.price),
      )
      .sort(
        (a, b) =>
          new Date(a.date).getTime()
          - new Date(b.date).getTime(),
      )
      .slice(-4);
  }, [priceHistory]);

  const observedLatestPrice =
    observedPriceHistory.length > 0
      ? observedPriceHistory[observedPriceHistory.length - 1].price
      : null;

  const priceChartData = useMemo(() => {
    const observedPoints = observedPriceHistory.map((item) => ({
      chartDate: formatDate(item.date),
      chartDateHi: formatDate(item.date),
      priceModal: item.price,
      isForecast: false,
      date: item.date,
    }));

    // The backend supplies the complete daily price path.
    // The frontend only selects the requested number of points and never
    // calculates prices.
    const forecastPoints = priceForecastsDaily
      .filter(
        (point) =>
          Number(point.horizon_days) >= 1
          && Number(point.horizon_days) <= Number(horizonDays),
      )
      .sort(
        (a, b) =>
          Number(a.horizon_days)
          - Number(b.horizon_days),
      )
      .map((point) => ({
        chartDate: formatDate(point.target_date),
        chartDateHi: formatDate(point.target_date),
        priceModal: Number(point.predicted_value),
        isForecast: true,
        date: point.target_date,
        horizonDays: Number(point.horizon_days),
      }))
      .filter(
        (item) => Number.isFinite(item.priceModal),
      );

    return [
      ...observedPoints,
      ...forecastPoints,
    ];
      }, [
      observedPriceHistory,
      priceForecastsDaily,
      horizonDays,
    ]);

  const currentChartData =
    forecastMode === 'demand'
      ? chartData
      : priceChartData;

  const chartDomain = useMemo(() => {
    const values = currentChartData
      .map((item) =>
        forecastMode === 'demand'
          ? Number(item.arrivalTonnes)
          : Number(item.priceModal),
      )
      .filter((value) => Number.isFinite(value));

    if (values.length === 0) {
      return ['auto', 'auto'];
    }

    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = Math.max(max - min, 1);

    const lowerPadding =
      forecastMode === 'demand'
        ? Math.max(range * 0.12, 0.1)
        : Math.max(range * 0.12, 1);

    const upperPadding = range * 0.05;

    return [
      Math.max(0, min - lowerPadding),
      max + upperPadding,
    ];
  }, [currentChartData, forecastMode]);

  const observedToday =
    arrivalForecast?.latest_observed?.quantity != null
      ? Number(arrivalForecast.latest_observed.quantity)
      : null;

  const tomorrowForecast =
    Array.isArray(arrivalForecast?.forecast)
      ? (
        arrivalForecast.forecast.find(
          (point) => Number(point?.horizon_days) === 1,
        )
        || arrivalForecast.forecast[0]
      )
      : null;

  const tomorrowQty =
    tomorrowForecast?.expected_quantity != null
      ? Number(tomorrowForecast.expected_quantity)
      : observedToday;

  const qtyDelta =
    observedToday != null
    && tomorrowQty != null
      ? tomorrowQty - observedToday
      : null;

  const qtyDeltaPct =
    observedToday != null
    && observedToday > 0
    && qtyDelta != null
      ? ((qtyDelta / observedToday) * 100).toFixed(1)
      : null;

  const isDecreasing = qtyDelta != null && qtyDelta < 0;

  const currentBadge = getPressureBadgeStyle(
    demandPressure?.current_pressure_category,
    p,
  );

  const forecastBadge = getPressureBadgeStyle(
    demandPressure?.pressure_category,
    p,
  );

  // CURRENT pressure is the latest observed DPI. The forecast card uses the
  // model's predicted DPI. pressure_score is intentionally NOT used for the
  // current card because it represents the forecast score.
  const latestDpi =
    demandPressure?.latest_dpi != null
      ? Number(demandPressure.latest_dpi)
      : null;

  const pressureScore =
    demandPressure?.pressure_score != null
      ? Number(demandPressure.pressure_score)
      : null;

  const forecastPressure =
    demandPressure?.predicted_dpi != null
      ? Number(demandPressure.predicted_dpi)
      : null;

  const activeMarket =
    getMarketConfig(
      selectedCommodity,
      selectedMarket,
    );

  const synthRef = useRef(null);

  useEffect(() => {
    if (
      typeof window !== 'undefined'
      && 'speechSynthesis' in window
    ) {
      synthRef.current = window.speechSynthesis;
    }

    return () => {
      if (synthRef.current) {
        synthRef.current.cancel();
      }
    };
  }, []);

  const toggleSpeech = () => {
    if (!synthRef.current) {
      alert(
        p.audioNotSupported
        || 'Speech synthesis not supported in this browser.',
      );
      return;
    }

    if (isSpeaking) {
      synthRef.current.cancel();
      setIsSpeaking(false);
      return;
    }

    synthRef.current.cancel();

    const utterance = new SpeechSynthesisUtterance(
      currentSummary,
    );

    utterance.lang =
      lang === 'hi'
        ? 'hi-IN'
        : 'en-IN';

    utterance.rate = 0.95;

    utterance.onend = () => {
      setIsSpeaking(false);
    };

    utterance.onerror = () => {
      setIsSpeaking(false);
    };

    synthRef.current.speak(utterance);
    setIsSpeaking(true);
  };

  const handleCropChange = (cropId) => {
    setSelectedCommodity(cropId);

    const markets =
      MARKETS_BY_COMMODITY[cropId] || [];

    if (markets.length > 0) {
      setSelectedMarket(markets[0].id);
    }

    if (
      synthRef.current
      && isSpeaking
    ) {
      synthRef.current.cancel();
      setIsSpeaking(false);
    }
  };

  const CustomChartTooltip = ({
    active,
    payload,
  }) => {
    if (
      !active
      || !payload
      || payload.length === 0
    ) {
      return null;
    }

    const dataPoint = payload[0].payload;

    return (
      <div className="bg-white/95 backdrop-blur-md p-3 rounded-xl shadow-lg border border-slate-200 text-xs font-sans space-y-1.5 min-w-[190px]">
        <div className="flex items-center justify-between pb-1 border-b border-slate-100">
          <span className="font-bold text-slate-800">
            {lang === 'hi'
              ? dataPoint.chartDateHi
              : dataPoint.chartDate}
          </span>

          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
              dataPoint.isForecast
                ? 'bg-amber-100 text-amber-800'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {dataPoint.isForecast
              ? lang === 'hi'
                ? 'अनुमानित'
                : 'Forecast'
              : lang === 'hi'
                ? 'दर्ज'
                : 'Observed'}
          </span>
        </div>

        {forecastMode === 'demand' ? (
          <div className="flex items-center justify-between text-slate-600">
            <span>
              {p.arrivalVolume || 'Arrival volume:'}
            </span>

            <span className="font-extrabold text-emerald-800">
              {formatNumber(
                dataPoint.arrivalTonnes,
              )}{' '}
              <span className="text-[10px] font-normal text-slate-500">
                MT
              </span>
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-between text-slate-600">
            <span>
              {dataPoint.isForecast
                ? (p.forecastPrice || 'Forecast price:')
                : (p.observedPrice || 'Observed price:')}
            </span>

            <span className="font-extrabold text-slate-800 flex items-center">
              <IndianRupee className="w-3 h-3" />
              {formatNumber(
                dataPoint.priceModal,
                0,
              )}
              <span className="text-[10px] font-normal text-slate-500 ml-0.5">
                / Qtl
              </span>
            </span>
          </div>
        )}

        <div className="pt-1 text-[10px] text-slate-400 border-t border-slate-100 flex items-center gap-1">
          <MapPin className="w-3 h-3" />
          <span className="truncate">
            {selectedMarket}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-16 font-sans text-slate-800">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {p.title || 'Demand Forecasting'}
            </h1>

            {activeMarket && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full border border-slate-200 bg-white text-[10px] font-bold text-slate-500">
                <Check className="w-3 h-3 text-emerald-600" />
                AGMARKNET
              </span>
            )}
          </div>

          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1 max-w-2xl">
            {p.subtitle
              || 'Live modal-price, market-arrival and estimated market-pressure forecasts from agmarknet.gov.in data.'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full custom-scrollbar">
          {COMMODITIES.map((commodity) => {
            const isActive =
              selectedCommodity === commodity.id;

            return (
              <button
                key={commodity.id}
                type="button"
                onClick={() =>
                  handleCropChange(
                    commodity.id,
                  )
                }
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer shadow-2xs ${
                  isActive
                    ? 'bg-emerald-700 text-white shadow-emerald-700/20'
                    : 'bg-white hover:bg-emerald-50/80 text-slate-700 border border-slate-200 hover:border-emerald-200'
                }`}
              >
                <span>{commodity.icon}</span>
                <span>
                  {lang === 'hi'
                    ? commodity.nameHi
                    : commodity.nameEn}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {forecastLoading && (
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>
            {lang === 'hi'
              ? 'वास्तविक पूर्वानुमान लोड हो रहा है...'
              : 'Loading live forecast...'}
          </span>
        </div>
      )}

      {!forecastLoading && forecastError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-start gap-2">
          <BadgeAlert className="w-4 h-4 mt-0.5 shrink-0" />
          <div>
            <div className="font-bold">
              {p.forecastUnavailable || 'Forecast unavailable'}
            </div>
            <div className="mt-0.5">
              {forecastError}
            </div>
          </div>
        </div>
      )}

      {!forecastLoading && forecastResponse && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="relative bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:shadow-md transition-all duration-200">
              <div className="absolute top-0 right-0 w-28 h-28 bg-gradient-to-br from-emerald-100/40 via-transparent to-transparent rounded-tr-2xl rounded-bl-full pointer-events-none" />

              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-emerald-600" />
                  {p.marketDemandPressureCurr
                    || 'Current Market Pressure'}
                </span>

                <DpiInfoTooltip lang={lang} />
              </div>

              <div className="flex items-end gap-3">
                <div className="text-3xl font-black text-slate-900">
                  {latestDpi != null
                    ? latestDpi.toFixed(3)
                    : '—'}
                </div>

                <span
                  className={`mb-1 px-2 py-1 rounded-lg border text-[10px] font-black uppercase ${
                    currentBadge.bg
                  }`}
                >
                  {currentBadge.label}
                </span>
              </div>

              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                {demandPressure?.current_pressure_category === 'HIGH'
                  ? (p.dpiHighExplanation || 'Prices are relatively high compared with recent arrivals.')
                  : demandPressure?.current_pressure_category === 'LOW'
                    ? (p.dpiLowExplanation || 'Arrivals are relatively high or prices are relatively subdued.')
                    : demandPressure?.current_pressure_category === 'NORMAL'
                      ? (p.dpiNormalExplanation || 'Prices and arrivals are broadly in line with recent levels.')
                      : (p.pressureUnavailable || 'Current market condition is unavailable.')}
              </p>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  {demandPressure?.as_of_date
                    ? formatDate(
                        demandPressure.as_of_date,
                      )
                    : '—'}
                </span>

                <span>
                  {demandPressure?.dpi_is_current
                    ? (p.forecastStatusCurrent || 'Current')
                    : (p.forecastStatusStale || 'Data may be stale')}
                </span>
              </div>
            </div>

            <div className="relative bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:shadow-md transition-all duration-200">
              <div className="absolute top-0 right-0 w-28 h-28 bg-gradient-to-br from-indigo-100/40 via-transparent to-transparent rounded-tr-2xl rounded-bl-full pointer-events-none" />

              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  {p.expectedCondition
                    || 'Expected Market Condition'}
                </span>

                <DpiInfoTooltip
                  lang={lang}
                  align="right"
                />
              </div>

              <div className="flex items-end gap-3">
                <div className="text-3xl font-black text-slate-900">
                  {forecastPressure != null
                    ? forecastPressure.toFixed(3)
                    : '—'}
                </div>

                <span
                  className={`mb-1 px-2 py-1 rounded-lg border text-[10px] font-black uppercase ${
                    forecastBadge.bg
                  }`}
                >
                  {forecastBadge.label}
                </span>
              </div>

              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                {demandPressure?.predicted_target_date
                  ? (
                    lang === 'hi'
                      ? `लक्ष्य तिथि: ${formatDate(
                          demandPressure.predicted_target_date,
                        )}`
                      : `Target date: ${formatDate(
                          demandPressure.predicted_target_date,
                        )}`
                  )
                  : (
                    lang === 'hi'
                      ? 'दबाव पूर्वानुमान उपलब्ध नहीं है।'
                      : 'Pressure forecast unavailable.'
                  )}
              </p>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  {p.horizonLabel || 'Horizon'}
                </span>

                <span className="font-bold text-indigo-700">
                  +{demandPressure?.horizon_days || horizonDays}{' '}
                  {p.days || 'days'}
                </span>
              </div>
            </div>

            <div className="relative bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:shadow-md transition-all duration-200">
              <div className="absolute top-0 right-0 w-28 h-28 bg-gradient-to-br from-amber-100/40 via-transparent to-transparent rounded-tr-2xl rounded-bl-full pointer-events-none" />

              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-amber-600" />
                  {p.demandForecastingNextDay
                    || 'Arrival Forecast (Next Day)'}
                </span>

                {qtyDeltaPct != null && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-extrabold ${
                      isDecreasing
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {isDecreasing
                      ? <TrendingDown className="w-3.5 h-3.5" />
                      : <TrendingUp className="w-3.5 h-3.5" />}
                    {qtyDeltaPct}%
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-2 mb-1.5">
                <span className="text-3xl font-black text-slate-900 tracking-tight">
                  {formatNumber(tomorrowQty)}
                </span>
                <span className="text-xs font-semibold text-slate-500">
                  {lang === 'hi'
                    ? 'टन (अनुमानित)'
                    : (p.tonnesTomorrow || 'Tonnes (Tomorrow)')}
                </span>
              </div>

              <div className="text-xs text-slate-600 flex items-center gap-1.5 mt-1">
                <span>
                  {lang === 'hi'
                    ? 'आज दर्ज:'
                    : (p.latestObserved || 'Latest observed:')}
                </span>

                <span className="font-bold text-slate-800">
                  {observedToday != null
                    ? `${formatNumber(observedToday)} MT`
                    : '—'}
                </span>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
                <span className="flex items-center gap-1 font-medium">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span className="truncate max-w-[150px]">
                    {selectedMarket}
                  </span>
                </span>

                <span className="font-extrabold capitalize text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                  {getLocalizedDirection(
                    arrivalForecast?.direction,
                    p,
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6">
              <div className="pb-5 border-b border-slate-100 flex flex-col gap-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <div className="relative">
                      <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                        {p.commodity || 'Commodity'}
                      </label>

                      <div className="relative">
                        <select
                          value={selectedCommodity}
                          onChange={(event) =>
                            handleCropChange(
                              event.target.value,
                            )
                          }
                          className="appearance-none pl-3 pr-8 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition-colors cursor-pointer"
                        >
                          {COMMODITIES.map(
                            (commodity) => (
                              <option
                                key={commodity.id}
                                value={commodity.id}
                              >
                                {commodity.icon}{' '}
                                {lang === 'hi'
                                  ? commodity.nameHi
                                  : commodity.nameEn}
                              </option>
                            ),
                          )}
                        </select>

                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    <div className="relative">
                      <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                        {p.market || 'Market / Mandi'}
                      </label>

                      <div className="relative">
                        <select
                          value={selectedMarket}
                          onChange={(event) =>
                            setSelectedMarket(
                              event.target.value,
                            )
                          }
                          className="appearance-none pl-3 pr-8 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition-colors cursor-pointer"
                        >
                          {availableMarkets.map(
                            (market) => (
                              <option
                                key={market.id}
                                value={market.id}
                              >
                                {market.nameEn} (
                                {market.state}
                                )
                              </option>
                            ),
                          )}
                        </select>

                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 flex-wrap">
                    <div>
                      <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                        {p.howManyDays || 'Forecast Horizon'}
                      </label>

                      <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200/80">
                        {HORIZONS.map(
                          (days) => (
                            <button
                              key={days}
                              type="button"
                              onClick={() =>
                                setHorizonDays(
                                  days,
                                )
                              }
                              className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                                horizonDays === days
                                  ? 'bg-emerald-700 text-white shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                              }`}
                            >
                              {days}{' '}
                              {p.days || 'Days'}
                            </button>
                          ),
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                        {p.forecastMode || 'Forecast Mode'}
                      </label>

                      <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200/80">
                        <button
                          type="button"
                          onClick={() =>
                            setForecastMode(
                              'demand',
                            )
                          }
                          className={`flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                            forecastMode === 'demand'
                              ? 'bg-white text-emerald-800 shadow-xs border border-emerald-200/60'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                          {p.demandForecastToggle
                            || 'Arrivals'}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setForecastMode(
                              'price',
                            )
                          }
                          className={`flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                            forecastMode === 'price'
                              ? 'bg-white text-emerald-800 shadow-xs border border-emerald-200/60'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <IndianRupee className="w-3.5 h-3.5" />
                          {p.priceForecastToggle
                            || 'Price'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                  <span className="font-semibold text-slate-800">
                    {forecastMode === 'demand'
                      ? (p.chartArrivals || 'Market arrivals: observed + forecast')
                      : (p.chartPrice || 'Modal price: observed + forecast')}
                  </span>

                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#06b6d4]" />
                      {p.observed || 'Observed'}
                    </span>

                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#3b82f6]" />
                      {p.forecast || 'Forecast'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 h-[320px] w-full">
                {currentChartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-sm text-slate-500">
                    {p.notEnoughData || 'Not enough data for this chart.'}
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={currentChartData}
                      margin={{
                        top: 15,
                        right: 10,
                        left: 0,
                        bottom: 5,
                      }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="#f1f5f9"
                      />

                      <XAxis
                        dataKey={
                          lang === 'hi'
                            ? 'chartDateHi'
                            : 'chartDate'
                        }
                        tickLine={false}
                        axisLine={{
                          stroke: '#e2e8f0',
                        }}
                        tick={{
                          fill: '#64748b',
                          fontSize: 11,
                          fontWeight: 600,
                        }}
                      />

                      <YAxis
                        width={84}
                        tickLine={false}
                        axisLine={{
                          stroke: '#e2e8f0',
                        }}
                        tick={{
                          fill: '#64748b',
                          fontSize: 11,
                          fontWeight: 600,
                        }}
                        tickFormatter={(value) =>
                          forecastMode === 'demand'
                            ? `${formatNumber(value)} MT`
                            : `₹${formatNumber(value, 0)}`
                        }
                        domain={chartDomain}
                      />

                      <Tooltip
                        content={
                          <CustomChartTooltip />
                        }
                        cursor={{
                          fill: '#f8fafc',
                        }}
                      />

                      {(forecastMode === 'demand'
                        ? observedToday
                        : observedLatestPrice) != null && (
                        <ReferenceLine
                          y={
                            forecastMode === 'demand'
                              ? observedToday
                              : observedLatestPrice
                          }
                          stroke="#D4A017"
                          strokeWidth={1.2}
                          strokeDasharray="3 3"
                          label={{
                            value:
                              forecastMode === 'demand'
                                ? `${p.latest || 'Latest'}: ${formatNumber(
                                    observedToday,
                                  )} MT`
                                : `${p.latest || 'Latest'}: ₹${formatNumber(
                                    observedLatestPrice,
                                    0,
                                  )}`,
                            fill: '#D4A017',
                            fontSize: 10,
                            fontWeight: 700,
                            position: 'insideTopRight',
                          }}
                        />
                      )}

                      <Bar
                        dataKey={
                          forecastMode === 'demand'
                            ? 'arrivalTonnes'
                            : 'priceModal'
                        }
                        radius={[
                          8,
                          8,
                          0,
                          0,
                        ]}
                        animationDuration={800}
                      >
                        {currentChartData.map(
                          (entry, index) => (
                            <Cell
                              key={`${entry.date || entry.chartDate}-${index}`}
                              fill={
                                entry.isForecast
                                  ? '#1450B8'
                                  : '#06B6D4'
                              }
                            />
                          ),
                        )}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="mt-4 pt-3.5 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                  <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">
                    {p.selectedForecast || 'Expected Value'}
                  </span>

                  <span className="text-sm font-black text-slate-800">
                    {forecastMode === 'demand'
                      ? tomorrowQty != null
                        ? `${formatNumber(
                            tomorrowQty,
                          )} MT`
                        : '—'
                      : selectedPriceForecast?.predicted_value != null
                        ? `₹${formatNumber(
                            selectedPriceForecast.predicted_value,
                            0,
                          )}`
                        : '—'}
                  </span>
                </div>


                <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                  <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">
                    {p.latestData || 'Latest Data'}
                  </span>

                  <span className="text-xs font-bold text-slate-700 block mt-0.5">
                    {forecastResponse?.freshness?.latest_available_market_data_date
                      ? formatDate(
                          forecastResponse.freshness.latest_available_market_data_date,
                        )
                      : '—'}
                  </span>
                </div>

                <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                  <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">
                    {p.source || 'Source'}
                  </span>

                  <span className="text-xs font-bold text-slate-700 block mt-0.5">
                    agmarknet.gov.in
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-bl from-emerald-100/50 via-teal-50/20 to-transparent rounded-bl-full pointer-events-none" />

              <div>
                <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center shadow-xs">
                      <Sparkles className="w-4 h-4" />
                    </div>

                    <div>
                      <h3 className="text-sm font-black text-slate-900 tracking-tight">
                        {p.aiSummarizer
                          || 'Forecast Summary'}
                      </h3>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={toggleSpeech}
                    className={`p-2 rounded-xl border transition-all flex items-center gap-1 text-xs font-bold cursor-pointer shadow-2xs ${
                      isSpeaking
                        ? 'bg-rose-50 text-rose-700 border-rose-200 animate-pulse'
                        : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200/80'
                    }`}
                    title={
                      isSpeaking
                        ? p.stopAudio || 'Stop'
                        : p.readAloud || 'Listen'
                    }
                  >
                    {isSpeaking
                      ? (
                        <VolumeX className="w-3.5 h-3.5" />
                      )
                      : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}

                    <span>
                      {isSpeaking
                        ? p.stopAudio || 'Stop'
                        : p.readAloud || 'Listen'}
                    </span>
                  </button>
                </div>

                <div className="mt-4 p-4 rounded-xl bg-gradient-to-br from-slate-50 via-emerald-50/20 to-teal-50/20 border border-slate-200/70 text-slate-700 text-xs sm:text-sm leading-relaxed min-h-[92px]">
                  {summaryLoading && !aiSummary ? (
                    <div className="flex items-center gap-2 text-slate-500">
                      <RefreshCw className="w-4 h-4 animate-spin text-emerald-600" />

                      <span>
                        {lang === 'hi'
                          ? 'बाजार सारांश तैयार हो रहा है...'
                          : 'Generating market summary...'}
                      </span>
                    </div>
                  ) : (
                    <p className="font-normal text-slate-800 leading-relaxed">
                      {currentSummary}
                    </p>
                  )}
                </div>

                <div className="mt-4 space-y-2.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                    {p.liveForecastDetails || 'Market Outlook'}
                  </span>

                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-xs text-slate-600 font-medium">
                      {p.currentCondition || 'Current Market Condition'}
                    </span>

                    <span className={`text-xs font-extrabold px-2 py-0.5 rounded-md ${currentBadge.bg}`}>
                      {currentBadge.label}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-xs text-slate-600 font-medium">
                      {p.expectedCondition || 'Expected Market Condition'}
                    </span>

                    <span className={`text-xs font-extrabold px-2 py-0.5 rounded-md ${forecastBadge.bg}`}>
                      {forecastBadge.label}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-xs text-slate-600 font-medium">
                      {p.arrivalTrend || 'Arrival Trend'}
                    </span>

                    <span className="text-xs font-bold text-slate-700">
                      {getLocalizedDirection(
                        arrivalForecast?.direction,
                        p,
                      )}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3.5 border-t border-slate-100">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-[10px] text-slate-500 leading-relaxed flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />

                  <span>
                    <strong>
                      {p.notice || 'Notice:'}
                    </strong>{' '}
                    {p.disclaimerText
                      || p.dpiInfoText
                      || 'This indicator compares mandi prices with reported arrivals. It is an estimated market-pressure measure, not a direct measure of buyer demand.'}
                  </span>
                </div>

                {forecastResponse?.freshness?.warnings?.length > 0 && (
                  <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[10px] text-amber-800 leading-relaxed">
                    {forecastResponse.freshness.warnings.join(' ')}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Wheat className="w-4 h-4 text-emerald-700" />
                  <span className="text-sm font-black text-slate-900">
                    {p.forecastStatusTitle || 'Forecast Status'}
                  </span>
                </div>

                <p className="mt-1 text-xs text-slate-500">
                  {p.forecastStatusSubtitle || 'Current series and data freshness'}
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  {forecastResponse?.freshness?.forecast_is_current
                    ? (p.forecastStatusCurrent || 'Current')
                    : (p.forecastStatusStale || 'Data may be stale')}
                </span>

                <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-slate-50 text-slate-600 border border-slate-200">
                  <Clock className="w-3.5 h-3.5" />
                  {forecastResponse?.freshness?.staleness_days ?? '—'}{' '}
                  {p.staleDays || 'days stale'}
                </span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {p.seriesLabel || 'Series'}
                </div>
                <div className="mt-1 text-xs font-bold text-slate-800">
                  {forecastResponse?.series?.commodity}
                  {' · '}
                  {forecastResponse?.series?.market}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {p.latestMarketData || 'Latest market data'}
                </div>
                <div className="mt-1 text-xs font-bold text-slate-800">
                  {formatDate(
                    forecastResponse?.freshness?.latest_available_market_data_date,
                  )}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {p.dataQuality || 'Data quality'}
                </div>
                <div className="mt-1 text-xs font-bold text-slate-800">
                  {forecastResponse?.data_quality?.eligible
                    ? (p.dataQualityGood || 'Good')
                    : (p.dataQualityCheck || 'Check')}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
