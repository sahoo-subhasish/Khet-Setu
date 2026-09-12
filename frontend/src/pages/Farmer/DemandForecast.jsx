import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  TrendingUp,
  TrendingDown,
  Activity,
  Calendar,
  MapPin,
  Sparkles,
  Volume2,
  VolumeX,
  RefreshCw,
  Info,
  ShieldCheck,
  ChevronDown,
  Check,
  Layers,
  ArrowRight,
  HelpCircle,
  Clock,
  Wheat,
  BarChart3,
  BadgeAlert
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ReferenceLine
} from 'recharts';
import IndianRupee from '../../components/icons/IndianRupee';
import { farmerTranslations } from '../../utils/farmerTranslations';
import {
  COMMODITIES,
  MARKETS_BY_COMMODITY,
  getForecastData
} from '../../utils/demandForecastData';

/**
 * Reusable DPI Explanation Hover Tooltip.
 * Displays clear, intuitive numerical explanations of the Demand Pressure Index (DPI).
 * Features an invisible hover bridge and click-toggle to avoid flickering or closing prematurely.
 */
function DpiInfoTooltip({ lang, align = 'left', label = null }) {
  const [isOpen, setIsOpen] = useState(false);
  const tooltipRef = useRef(null);

  // Close when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (tooltipRef.current && !tooltipRef.current.contains(event.target)) {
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
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(!isOpen);
        }}
        className={`inline-flex items-center gap-1 text-slate-500 hover:text-emerald-700 bg-slate-100 hover:bg-emerald-50 px-1.5 py-0.5 rounded-full border border-slate-200 hover:border-emerald-300 transition-all cursor-pointer shadow-2xs group-hover:shadow-xs focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
          label ? 'px-2' : ''
        }`}
        title={lang === 'hi' ? 'DPI संख्यात्मक मान जानकारी' : 'DPI Numerical Guide'}
        aria-label="What is DPI?"
      >
        <Info className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
        {label && <span className="text-[11px] font-bold text-emerald-800">{label}</span>}
      </button>

      {/* Hover & Click Tooltip Popover with Invisible Bridge */}
      <div
        className={`absolute top-full ${
          align === 'right' ? 'right-0' : 'left-0 sm:-left-8'
        } mt-1.5 w-72 sm:w-80 p-4 bg-white rounded-2xl shadow-2xl border border-slate-200/90 text-left z-50 transition-all duration-200 ease-out before:content-[''] before:absolute before:-top-2 before:left-0 before:right-0 before:h-2 ${
          isOpen
            ? 'opacity-100 translate-y-0 pointer-events-auto visible'
            : 'opacity-0 translate-y-1 pointer-events-none invisible group-hover:opacity-100 group-hover:translate-y-0 group-hover:pointer-events-auto group-hover:visible'
        }`}
      >
        {/* Pointer Arrow */}
        <div
          className={`absolute -top-1.5 ${
            align === 'right' ? 'right-4' : 'left-4 sm:left-10'
          } w-3 h-3 bg-white border-t border-l border-slate-200/90 rotate-45`}
        />

        <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2.5">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <Info className="w-3.5 h-3.5" />
            </div>
            <div>
              <h4 className="text-xs font-black text-slate-900 tracking-tight leading-tight">
                {lang === 'hi' ? 'DPI (मांग दबाव सूचकांक)' : 'Demand Pressure Index (DPI)'}
              </h4>
              <span className="text-[10px] text-slate-400 font-medium block">
                {lang === 'hi' ? 'संख्यात्मक मानों का अर्थ' : 'What the numbers mean'}
              </span>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-slate-600 leading-relaxed mb-3">
          {lang === 'hi'
            ? 'DPI वर्तमान थोक मंडी भावों और आवक मात्रा की तुलना 30 दिनों के ऐतिहासिक औसत से करके आपूर्ति-मांग दबाव को मापता है।'
            : 'DPI measures market demand pressure by comparing current modal wholesale prices against arrival supply volumes relative to 30-day historical norms.'}
        </p>

        <div className="space-y-1.5 text-[10px]">
          <div className="font-extrabold uppercase tracking-wider text-slate-400 text-[9px] mb-1">
            {lang === 'hi' ? 'संख्यात्मक श्रेणियां:' : 'Numerical Ranges:'}
          </div>

          <div className="flex items-start gap-2 p-2 rounded-xl bg-rose-50/80 border border-rose-100">
            <span className="font-black text-rose-700 bg-white px-1.5 py-0.5 rounded border border-rose-200 shrink-0">
              &gt; 1.1 HIGH
            </span>
            <span className="text-slate-700 leading-tight">
              {lang === 'hi'
                ? 'आवक की तुलना में भाव मजबूत हैं। खरीदारों में प्रतिस्पर्धा अधिक है (फसल बेचने का अनुकूल समय)।'
                : 'Prices are elevated relative to arrivals. High buyer competition (favorable selling window).'}
            </span>
          </div>

          <div className="flex items-start gap-2 p-2 rounded-xl bg-emerald-50/80 border border-emerald-100">
            <span className="font-black text-emerald-800 bg-white px-1.5 py-0.5 rounded border border-emerald-200 shrink-0">
              0.9 - 1.1 NORMAL
            </span>
            <span className="text-slate-700 leading-tight">
              {lang === 'hi'
                ? 'संतुलित बाजार; आवक और मांग ऐतिहासिक औसत के अनुरूप स्थिर हैं।'
                : 'Balanced market equilibrium between supply arrivals and procurement demand.'}
            </span>
          </div>

          <div className="flex items-start gap-2 p-2 rounded-xl bg-sky-50/80 border border-sky-100">
            <span className="font-black text-sky-700 bg-white px-1.5 py-0.5 rounded border border-sky-200 shrink-0">
              &lt; 0.9 LOW
            </span>
            <span className="text-slate-700 leading-tight">
              {lang === 'hi'
                ? 'मंडी में आवक अधिक है या कीमतों में नरमी है (कम मांग दबाव)।'
                : 'Heavy market supplies or subdued wholesale rates relative to usual patterns.'}
            </span>
          </div>
        </div>

        <div className="mt-3 pt-2 border-t border-slate-100 text-[9px] text-slate-400 flex items-center justify-between">
          <span>
            {lang === 'hi'
              ? '💡 टिप: DPI > 1.1 पर उच्चतम भाव मिलते हैं'
              : '💡 Tip: DPI > 1.1 yields peak selling rates'}
          </span>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="text-slate-400 hover:text-slate-600 font-bold ml-2 cursor-pointer sm:hidden"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}

export default function DemandForecast() {
  const context = useOutletContext() || {};
  const lang = context.lang || 'en';
  const t = context.t || farmerTranslations[lang] || farmerTranslations.en;
  const p = t.demandForecastPage || {};

  // Interactive control states
  const [selectedCommodity, setSelectedCommodity] = useState('Onion');
  const [selectedMarket, setSelectedMarket] = useState('Pune (Pimpri)');
  const [horizonDays, setHorizonDays] = useState(7); // 1, 3, or 7 days
  const [forecastMode, setForecastMode] = useState('demand'); // 'demand' (arrivals & DPI) | 'price' (modal price ₹/qtl)
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeTooltipIndex, setActiveTooltipIndex] = useState(null);

  // Available markets for current crop
  const availableMarkets = useMemo(() => {
    return MARKETS_BY_COMMODITY[selectedCommodity] || [];
  }, [selectedCommodity]);

  // Ensure selectedMarket is valid when commodity changes
  useEffect(() => {
    if (availableMarkets.length > 0 && !availableMarkets.some(m => m.id === selectedMarket)) {
      setSelectedMarket(availableMarkets[0].id);
    }
  }, [selectedCommodity, availableMarkets, selectedMarket]);

  // Retrieve computed forecast data from mock engine matching backend API contract
  const forecastData = useMemo(() => {
    return getForecastData(selectedCommodity, selectedMarket, horizonDays);
  }, [selectedCommodity, selectedMarket, horizonDays]);

  const {
    demand_pressure,
    arrival_forecast,
    summaryEn,
    summaryHi,
    insights
  } = forecastData;

  const currentSummary = lang === 'hi' ? summaryHi : summaryEn;

  // Audio Speech Synthesis for AI Summarizer (Empowers farmers with voice narration)
  const synthRef = useRef(null);
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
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
      alert(p.audioNotSupported || 'Speech synthesis not supported in this browser.');
      return;
    }

    if (isSpeaking) {
      synthRef.current.cancel();
      setIsSpeaking(false);
    } else {
      synthRef.current.cancel();
      const utterance = new SpeechSynthesisUtterance(currentSummary);
      utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      utterance.rate = 0.95; // Farmer-friendly clear pacing
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      synthRef.current.speak(utterance);
      setIsSpeaking(true);
    }
  };

  // Switch crop quickly
  const handleCropChange = (cropId) => {
    setSelectedCommodity(cropId);
    if (synthRef.current && isSpeaking) {
      synthRef.current.cancel();
      setIsSpeaking(false);
    }
  };

  // Color mapping helper for Demand Pressure Category
  const getPressureBadgeStyle = (category) => {
    switch (category) {
      case 'HIGH':
        return {
          bg: 'bg-rose-50 text-rose-700 border-rose-200',
          dot: 'bg-rose-500',
          label: lang === 'hi' ? 'उच्च मांग दबाव' : 'High Pressure',
          gradient: 'from-rose-500/10 to-amber-500/5'
        };
      case 'LOW':
        return {
          bg: 'bg-sky-50 text-sky-700 border-sky-200',
          dot: 'bg-sky-500',
          label: lang === 'hi' ? 'कम मांग दबाव' : 'Low Pressure',
          gradient: 'from-sky-500/10 to-indigo-500/5'
        };
      case 'NORMAL':
      default:
        return {
          bg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
          dot: 'bg-emerald-600',
          label: lang === 'hi' ? 'संतुलित दबाव' : 'Normal Pressure',
          gradient: 'from-emerald-500/10 to-teal-500/5'
        };
    }
  };

  const currBadge = getPressureBadgeStyle(demand_pressure.current_pressure_category);
  const expBadge = getPressureBadgeStyle(demand_pressure.pressure_category);

  // Next day forecast arrival calculation
  const tomorrowForecast = arrival_forecast.forecast && arrival_forecast.forecast[0];
  const observedToday = arrival_forecast.latest_observed.quantity;
  const tomorrowQty = tomorrowForecast ? tomorrowForecast.expected_quantity : observedToday;
  const qtyDelta = tomorrowQty - observedToday;
  const qtyDeltaPct = observedToday > 0 ? ((qtyDelta / observedToday) * 100).toFixed(1) : 0;
  const isDecreasing = qtyDelta < 0;

  // Chart data from engine
  const chartData = arrival_forecast.combinedChartData || [];

  // Custom Chart Tooltip
  const CustomChartTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      const dataPoint = payload[0].payload;
      return (
        <div className="bg-white/95 backdrop-blur-md p-3 rounded-xl shadow-lg border border-slate-200 text-xs font-sans space-y-1.5 min-w-[170px]">
          <div className="flex items-center justify-between pb-1 border-b border-slate-100">
            <span className="font-bold text-slate-800">
              {lang === 'hi' ? dataPoint.chartDateHi : dataPoint.chartDate}
            </span>
            <span className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
              dataPoint.isForecast ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'
            }`}>
              {dataPoint.isForecast ? (lang === 'hi' ? 'अनुमानित' : 'Forecast') : (lang === 'hi' ? 'दर्ज आवक' : 'Observed')}
            </span>
          </div>

          {forecastMode === 'demand' ? (
            <>
              <div className="flex items-center justify-between text-slate-600">
                <span>{lang === 'hi' ? 'दैनिक आवक:' : 'Arrival Volume:'}</span>
                <span className="font-extrabold text-emerald-800 text-sm">
                  {dataPoint.arrivalTonnes} <span className="text-[10px] font-normal text-slate-500">MT</span>
                </span>
              </div>
              {dataPoint.dpi && (
                <div className="flex items-center justify-between text-slate-500 text-[11px]">
                  <span>{lang === 'hi' ? 'DPI इंडेक्स:' : 'DPI Proxy:'}</span>
                  <span className="font-bold text-slate-700">{dataPoint.dpi}</span>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex items-center justify-between text-slate-600">
                <span>{lang === 'hi' ? 'मॉडल मूल्य:' : 'Modal Price:'}</span>
                <span className="font-extrabold text-emerald-800 text-sm flex items-center">
                  <IndianRupee className="w-3 h-3" />
                  {dataPoint.priceModal?.toLocaleString('en-IN')}
                  <span className="text-[10px] font-normal text-slate-500 ml-0.5">/ Qtl</span>
                </span>
              </div>
              {dataPoint.priceMin && (
                <div className="flex items-center justify-between text-slate-500 text-[11px]">
                  <span>{lang === 'hi' ? 'रेंज (न्यून - अधि):' : 'Range (Min-Max):'}</span>
                  <span className="font-semibold text-slate-700">
                    ₹{dataPoint.priceMin} - ₹{dataPoint.priceMax}
                  </span>
                </div>
              )}
            </>
          )}

          <div className="pt-1 text-[10px] text-slate-400 border-t border-slate-100 flex items-center gap-1">
            <MapPin className="w-3 h-3 text-slate-400" />
            <span className="truncate">{selectedMarket}</span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6 pb-16 font-sans text-slate-800">
      {/* ========================================================================= */}
      {/* 1. PAGE HEADER & QUICK CROP SELECTOR */}
      {/* ========================================================================= */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {p.title || 'Demand Forecasting'}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1 max-w-2xl">
            {p.subtitle || 'Predictive market arrival trends, Demand Pressure Index (DPI), and modal price forecasts across Indian mandis.'}
          </p>
        </div>

        {/* Quick Commodity Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full custom-scrollbar">
          {COMMODITIES.map((c) => {
            const isActive = selectedCommodity === c.id;
            return (
              <button
                key={c.id}
                onClick={() => handleCropChange(c.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer shadow-2xs ${
                  isActive
                    ? 'bg-emerald-700 text-white shadow-emerald-700/20'
                    : 'bg-white hover:bg-emerald-50/80 text-slate-700 border border-slate-200 hover:border-emerald-200'
                }`}
              >
                <span>{c.icon}</span>
                <span>{lang === 'hi' ? c.nameHi : c.id}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. TOP METRIC CARDS (3 CARDS FROM THE USER'S SKETCH) */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* CARD 1: market demand pressure (curr) */}
        <div className="relative bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between hover:z-30 focus-within:z-30">
          <div className="absolute top-0 right-0 w-28 h-28 bg-gradient-to-br from-emerald-100/40 via-transparent to-transparent rounded-tr-2xl rounded-bl-full pointer-events-none" />
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-emerald-600" />
                <span>{p.marketDemandPressureCurr || 'Market Demand Pressure (Curr)'}</span>
              </span>
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${currBadge.bg}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${currBadge.dot}`}></span>
                <span>{demand_pressure.current_pressure_category}</span>
              </span>
            </div>

            <div className="flex items-baseline gap-2 mb-1.5">
              <span className="text-3xl font-black text-slate-900 tracking-tight">
                {demand_pressure.latest_dpi}
              </span>
              <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                <span>Ratio-DPI</span>
                <DpiInfoTooltip lang={lang} label={null} />
              </span>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
              {lang === 'hi'
                ? demand_pressure.current_pressure_interpretation_hi
                : demand_pressure.current_pressure_interpretation}
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
            <span className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>{p.asOfDate || 'As of'}: {demand_pressure.as_of_date}</span>
            </span>
            <span className="font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
              {p.freshnessLive || 'Verified Live'}
            </span>
          </div>
        </div>

        {/* CARD 2: market demand pressure (expected) */}
        <div className="relative bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between hover:z-20">
          <div className="absolute top-0 right-0 w-28 h-28 bg-gradient-to-br from-indigo-100/40 via-transparent to-transparent rounded-tr-2xl rounded-bl-full pointer-events-none" />
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-indigo-600" />
                <span>{p.marketDemandPressureExpected || 'Market Demand Pressure (Expected)'}</span>
              </span>
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${expBadge.bg}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${expBadge.dot}`}></span>
                <span>{demand_pressure.pressure_category}</span>
              </span>
            </div>

            <div className="flex items-baseline gap-2 mb-1.5">
              <span className="text-3xl font-black text-slate-900 tracking-tight">
                {demand_pressure.pressure_score}
              </span>
              <span className="text-xs font-semibold text-slate-400">
                {horizonDays}-Day Outlook
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-1">
              <span className="font-semibold text-slate-700">
                {lang === 'hi' ? 'अनुमानित दिशा:' : 'Projected Shift:'}
              </span>
              <span className="inline-flex items-center gap-1 font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md">
                <span>{demand_pressure.current_pressure_category}</span>
                <ArrowRight className="w-3 h-3 text-slate-400" />
                <span className="text-indigo-700">{demand_pressure.pressure_category}</span>
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>{p.targetDate || 'Target Date'}: {demand_pressure.predicted_target_date}</span>
            </span>
            <span className="font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">
              +{horizonDays} {lang === 'hi' ? 'दिन' : 'Days'}
            </span>
          </div>
        </div>

        {/* CARD 3: demand forecasting (next day) */}
        <div className="relative bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between hover:z-10">
          <div className="absolute top-0 right-0 w-28 h-28 bg-gradient-to-br from-amber-100/40 via-transparent to-transparent rounded-tr-2xl rounded-bl-full pointer-events-none" />
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-amber-600" />
                <span>{p.demandForecastingNextDay || 'Demand Forecasting (Next Day)'}</span>
              </span>
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-extrabold ${
                isDecreasing ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
              }`}>
                {isDecreasing ? <TrendingDown className="w-3.5 h-3.5" /> : <TrendingUp className="w-3.5 h-3.5" />}
                <span>{qtyDeltaPct}%</span>
              </span>
            </div>

            <div className="flex items-baseline gap-2 mb-1.5">
              <span className="text-3xl font-black text-slate-900 tracking-tight">
                {(Number(tomorrowQty) || 0).toLocaleString('en-IN')}
              </span>
              <span className="text-xs font-semibold text-slate-500">
                {lang === 'hi' ? 'टन (अनुमानित)' : 'Tonnes (Tomorrow)'}
              </span>
            </div>

            <div className="text-xs text-slate-600 flex items-center gap-1.5 mt-1">
              <span>{lang === 'hi' ? 'आज की दर्ज आवक:' : 'Today Observed:'}</span>
              <span className="font-bold text-slate-800">
                {(Number(observedToday) || 0).toLocaleString('en-IN')} Tonnes
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
            <span className="flex items-center gap-1 font-medium text-slate-600">
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              <span className="truncate max-w-[130px]">{selectedMarket}</span>
            </span>
            <span className="font-extrabold capitalize text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
              {arrival_forecast.direction}
            </span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. MAIN WORKSPACE: CHART CONTAINER (LEFT) + AI SUMMARIZER (RIGHT) */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* ======================================================================= */}
        {/* LEFT / WIDER COLUMN: CHART WORKSPACE WITH CONTROLS */}
        {/* ======================================================================= */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 flex flex-col justify-between">
          <div>
            {/* CONTROLS HEADER BAR (Directly matching sketch: Commodity, Market, Days 7/3/1, Price/Demand Toggle) */}
            <div className="pb-5 border-b border-slate-100 flex flex-col gap-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Dropdowns Row: Commodity & Market */}
                <div className="flex items-center gap-2.5 flex-wrap">
                  {/* Commodity Selector */}
                  <div className="relative">
                    <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                      {p.commodity || 'Commodity'}
                    </label>
                    <div className="relative">
                      <select
                        value={selectedCommodity}
                        onChange={(e) => handleCropChange(e.target.value)}
                        className="appearance-none pl-3 pr-8 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition-colors cursor-pointer shadow-2xs"
                      >
                        {COMMODITIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.icon} {lang === 'hi' ? c.nameHi : c.nameEn}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* Market Selector */}
                  <div className="relative">
                    <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                      {p.market || 'Market / Mandi'}
                    </label>
                    <div className="relative">
                      <select
                        value={selectedMarket}
                        onChange={(e) => setSelectedMarket(e.target.value)}
                        className="appearance-none pl-3 pr-8 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition-colors cursor-pointer shadow-2xs"
                      >
                        {availableMarkets.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.nameEn} ({m.state})
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {/* Horizon & Mode Toggle Row */}
                <div className="flex items-center gap-3 flex-wrap">
                  {/* How Many Days: (7 / 3 / 1) Horizon selector pills */}
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                      {p.howManyDays || 'Forecast Horizon'}
                    </label>
                    <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200/80">
                      {[1, 3, 7].map((days) => (
                        <button
                          key={days}
                          onClick={() => setHorizonDays(days)}
                          className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                            horizonDays === days
                              ? 'bg-emerald-700 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                          }`}
                        >
                          {days} {lang === 'hi' ? 'दिन' : 'Days'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Mode Toggle: Price Forecast / Demand Forecast */}
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                      {lang === 'hi' ? 'दृश्य मोड' : 'Forecast Mode'}
                    </label>
                    <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200/80">
                      <button
                        onClick={() => setForecastMode('demand')}
                        className={`flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                          forecastMode === 'demand'
                            ? 'bg-white text-emerald-800 shadow-xs border border-emerald-200/60'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <BarChart3 className="w-3.5 h-3.5" />
                        <span>{p.demandForecastToggle || 'Demand Forecast'}</span>
                      </button>
                      <button
                        onClick={() => setForecastMode('price')}
                        className={`flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                          forecastMode === 'price'
                            ? 'bg-white text-emerald-800 shadow-xs border border-emerald-200/60'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <IndianRupee className="w-3.5 h-3.5" />
                        <span>{p.priceForecastToggle || 'Price Forecast'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Dynamic Mode Explanatory Subheader */}
              <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                <span className="flex items-center gap-2">
                  <span className="font-semibold text-slate-800">
                    {forecastMode === 'demand' 
                      ? (lang === 'hi' ? 'दैनिक आवक मात्रा (मीट्रिक टन) एवं मांग दबाव' : 'Daily Market Arrival Volume (Tonnes) & Demand Pressure')
                      : (lang === 'hi' ? 'मॉडल थोक मंडी मूल्य (₹/क्विंटल) एवं अनुमानित रेंज' : 'Daily Modal Wholesale Price (₹/Quintal) & Trading Bands')}
                  </span>
                </span>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#10b981]"></span>
                    <span>{p.observedArrivals || 'Observed (Recorded)'}</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#3b82f6]"></span>
                    <span>{p.projectedArrivals || 'Projected Horizon'}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* VISUALIZATION: RECHARTS BAR CHART (As drawn in the sketch) */}
            <div className="mt-5 h-[320px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 15, right: 10, left: -10, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis
                    dataKey={lang === 'hi' ? 'chartDateHi' : 'chartDate'}
                    tickLine={false}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                    tickFormatter={(val) => forecastMode === 'demand' ? `${val} MT` : `₹${val}`}
                    domain={['auto', 'auto']}
                  />
                  <Tooltip content={<CustomChartTooltip />} />

                  {/* Visual Reference line for today's observed baseline */}
                  <ReferenceLine
                    y={forecastMode === 'demand' ? observedToday : chartData[chartData.length - 1]?.priceModal}
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                    label={{
                      value: forecastMode === 'demand' ? `Today: ${observedToday} MT` : `Latest: ₹${chartData[3]?.priceModal}`,
                      fill: '#d97706',
                      fontSize: 10,
                      fontWeight: 700,
                      position: 'top'
                    }}
                  />

                  {/* Render the bars with rounded top corners matching the sketch */}
                  <Bar
                    dataKey={forecastMode === 'demand' ? 'arrivalTonnes' : 'priceModal'}
                    radius={[8, 8, 0, 0]}
                    animationDuration={800}
                  >
                    {chartData.map((entry, index) => {
                      // Observed baseline days in emerald; forecasted future days in vibrant blue
                      const fillColor = entry.isForecast ? '#3b82f6' : '#10b981';
                      return (
                        <Cell
                          key={`cell-${index}`}
                          fill={fillColor}
                          opacity={entry.isForecast ? 0.95 : 0.85}
                          className="transition-all hover:opacity-100 cursor-pointer"
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Quick Stats Summary Footer Under the Chart */}
          <div className="mt-4 pt-3.5 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
              <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">
                {lang === 'hi' ? 'उच्चतम अनुमान' : 'Peak Projected'}
              </span>
              <span className="text-sm font-black text-slate-800">
                {forecastMode === 'demand'
                  ? `${Math.max(...chartData.map(d => d.arrivalTonnes))} MT`
                  : `₹${Math.max(...chartData.map(d => d.priceModal)).toLocaleString('en-IN')}`}
              </span>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
              <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">
                {lang === 'hi' ? 'न्यूनतम अनुमान' : 'Lowest Projected'}
              </span>
              <span className="text-sm font-black text-slate-800">
                {forecastMode === 'demand'
                  ? `${Math.min(...chartData.map(d => d.arrivalTonnes))} MT`
                  : `₹${Math.min(...chartData.map(d => d.priceModal)).toLocaleString('en-IN')}`}
              </span>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
              <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">
                {lang === 'hi' ? 'लक्षित मूल्य' : 'Target Price'}
              </span>
              <span className="text-sm font-black text-emerald-700">
                {insights.targetPrice}
              </span>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
              <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">
                {lang === 'hi' ? 'सरकारी बेंचमार्क' : 'Benchmark'}
              </span>
              <span className="text-xs font-bold text-slate-700 truncate block mt-0.5">
                {insights.mspOrBenchmark}
              </span>
            </div>
          </div>
        </div>

        {/* ======================================================================= */}
        {/* RIGHT COLUMN: AI SUMMARIZER (Directly matching sketch) */}
        {/* ======================================================================= */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 flex flex-col justify-between relative overflow-hidden">
          {/* Subtle glowing accent background */}
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-bl from-emerald-100/50 via-teal-50/20 to-transparent rounded-bl-full pointer-events-none" />

          <div>
            {/* Header with Title */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center shadow-xs">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 tracking-tight">
                    {p.aiSummarizer || 'AI Summarizer'}
                  </h3>
                </div>
              </div>

              {/* Audio Listen Button */}
              <button
                onClick={toggleSpeech}
                className={`p-2 rounded-xl border transition-all flex items-center gap-1 text-xs font-bold cursor-pointer shadow-2xs ${
                  isSpeaking
                    ? 'bg-rose-50 text-rose-700 border-rose-200 animate-pulse'
                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200/80'
                }`}
                title={isSpeaking ? (p.stopAudio || 'Stop') : (p.readAloud || 'Listen to summary')}
              >
                {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{isSpeaking ? (p.stopAudio || 'Stop') : (p.readAloud || 'Listen')}</span>
              </button>
            </div>

            {/* AI Natural Language Summary Narrative */}
            <div className="mt-4 p-4 rounded-xl bg-gradient-to-br from-slate-50 via-emerald-50/20 to-teal-50/20 border border-slate-200/70 text-slate-700 text-xs sm:text-sm leading-relaxed">
              <p className="font-normal text-slate-800 leading-relaxed">
                {currentSummary}
              </p>
            </div>

            {/* Key Actionable Insight Badges (Farmer Guidance) */}
            <div className="mt-4 space-y-2.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                {lang === 'hi' ? 'प्रमुख अंतर्दृष्टि एवं सिफारिशें' : 'Key Market Takeaways'}
              </span>

              {/* Insight 1: Market Sentiment */}
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-xs text-slate-600 font-medium">
                  {p.sentimentLabel || 'Market Sentiment'}
                </span>
                <span className="text-xs font-extrabold text-emerald-800 bg-emerald-100/70 px-2 py-0.5 rounded-md">
                  {lang === 'hi' ? insights.sentimentHi : insights.sentiment}
                </span>
              </div>

              {/* Insight 2: Recommended Farmer Action */}
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/80 border border-amber-200/70">
                <span className="text-xs text-amber-900 font-medium">
                  {p.recommendedAction || 'Recommended Action'}
                </span>
                <span className="text-xs font-extrabold text-amber-800 text-right">
                  {lang === 'hi' ? insights.actionHi : insights.action}
                </span>
              </div>

              {/* Insight 3: Supply Pressure Status */}
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-xs text-slate-600 font-medium">
                  {p.supplyInflow || 'Supply Inflow'}
                </span>
                <span className="text-xs font-bold text-slate-700">
                  {lang === 'hi' ? insights.supplyPressureHi : insights.supplyPressure}
                </span>
              </div>
            </div>
          </div>

          {/* Official Backend Demand Pressure Disclaimer */}
          <div className="mt-5 pt-3.5 border-t border-slate-100">
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-[10px] text-slate-500 leading-relaxed flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                <strong>{lang === 'hi' ? 'सांविधिक सूचना:' : 'Notice:'}</strong>{' '}
                {p.disclaimerText || demand_pressure.disclaimer}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
