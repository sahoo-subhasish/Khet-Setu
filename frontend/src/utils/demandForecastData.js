/**
 * Authentic Mandi Demand Forecasting & Price Outlook Mock Database.
 * 
 * Accurately structured according to backend API specifications:
 * - backend/demand_forecasting/forecast_service_cli.py
 * - backend/demand_forecasting/forecasting/service.py
 * - backend/demand_forecasting/summarizer.py
 */

export const COMMODITIES = [
  { id: 'Onion', nameEn: 'Onion (Nashik Red)', nameHi: 'प्याज (लाल)', icon: '🧅', defaultMarket: 'Pune (Pimpri)' },
  { id: 'Tomato', nameEn: 'Tomato (Hybrid)', nameHi: 'टमाटर (हाइब्रिड)', icon: '🍅', defaultMarket: 'Kolar' },
  { id: 'Potato', nameEn: 'Potato (Jyoti)', nameHi: 'आलू (ज्योति)', icon: '🥔', defaultMarket: 'Agra' },
  { id: 'Wheat', nameEn: 'Wheat (Sharbati Gold)', nameHi: 'गेहूं (शरबती)', icon: '🌾', defaultMarket: 'Indore' },
  { id: 'Soybean', nameEn: 'Soybean (Yellow)', nameHi: 'सोयाबीन (पीला)', icon: '🌱', defaultMarket: 'Ujjain' },
  { id: 'Rice', nameEn: 'Basmati Rice (Pusa 1121)', nameHi: 'बासमती धान (1121)', icon: '🍚', defaultMarket: 'Karnal' },
  { id: 'Mustard', nameEn: 'Mustard Seed (Black)', nameHi: 'सरसों (काली)', icon: '🌻', defaultMarket: 'Jaipur' },
];

export const MARKETS_BY_COMMODITY = {
  Onion: [
    { id: 'Pune (Pimpri)', nameEn: 'Pune (Pimpri)', state: 'Maharashtra', district: 'Pune' },
    { id: 'Lasalgaon (Nashik)', nameEn: 'Lasalgaon (Nashik)', state: 'Maharashtra', district: 'Nashik' },
    { id: 'Azadpur (Delhi)', nameEn: 'Azadpur (Delhi)', state: 'Delhi', district: 'North Delhi' },
    { id: 'Solapur', nameEn: 'Solapur Mandi', state: 'Maharashtra', district: 'Solapur' },
  ],
  Tomato: [
    { id: 'Kolar', nameEn: 'Kolar APMC', state: 'Karnataka', district: 'Kolar' },
    { id: 'Madanapalle', nameEn: 'Madanapalle', state: 'Andhra Pradesh', district: 'Chittoor' },
    { id: 'Azadpur (Delhi)', nameEn: 'Azadpur (Delhi)', state: 'Delhi', district: 'North Delhi' },
    { id: 'Nashik (Pimpalgaon)', nameEn: 'Pimpalgaon', state: 'Maharashtra', district: 'Nashik' },
  ],
  Potato: [
    { id: 'Agra', nameEn: 'Agra Mandi', state: 'Uttar Pradesh', district: 'Agra' },
    { id: 'Farrukhabad', nameEn: 'Farrukhabad', state: 'Uttar Pradesh', district: 'Farrukhabad' },
    { id: 'Azadpur (Delhi)', nameEn: 'Azadpur (Delhi)', state: 'Delhi', district: 'North Delhi' },
    { id: 'Hooghly', nameEn: 'Hooghly Mandi', state: 'West Bengal', district: 'Hooghly' },
  ],
  Wheat: [
    { id: 'Indore', nameEn: 'Indore (Choithram)', state: 'Madhya Pradesh', district: 'Indore' },
    { id: 'Khanna', nameEn: 'Khanna Mandi', state: 'Punjab', district: 'Ludhiana' },
    { id: 'Kota', nameEn: 'Kota Mandi', state: 'Rajasthan', district: 'Kota' },
    { id: 'Hapur', nameEn: 'Hapur Mandi', state: 'Uttar Pradesh', district: 'Hapur' },
  ],
  Soybean: [
    { id: 'Ujjain', nameEn: 'Ujjain APMC', state: 'Madhya Pradesh', district: 'Ujjain' },
    { id: 'Indore', nameEn: 'Indore Mandi', state: 'Madhya Pradesh', district: 'Indore' },
    { id: 'Latur', nameEn: 'Latur Mandi', state: 'Maharashtra', district: 'Latur' },
    { id: 'Nagpur', nameEn: 'Nagpur APMC', state: 'Maharashtra', district: 'Nagpur' },
  ],
  Rice: [
    { id: 'Karnal', nameEn: 'Karnal Mandi', state: 'Haryana', district: 'Karnal' },
    { id: 'Amritsar', nameEn: 'Amritsar APMC', state: 'Punjab', district: 'Amritsar' },
    { id: 'Taraori', nameEn: 'Taraori Mandi', state: 'Haryana', district: 'Karnal' },
    { id: 'Burdwan', nameEn: 'Burdwan Mandi', state: 'West Bengal', district: 'Purba Bardhaman' },
  ],
  Mustard: [
    { id: 'Jaipur', nameEn: 'Jaipur (Surajpole)', state: 'Rajasthan', district: 'Jaipur' },
    { id: 'Bharatpur', nameEn: 'Bharatpur Mandi', state: 'Rajasthan', district: 'Bharatpur' },
    { id: 'Alwar', nameEn: 'Alwar APMC', state: 'Rajasthan', district: 'Alwar' },
    { id: 'Agra', nameEn: 'Agra Mandi', state: 'Uttar Pradesh', district: 'Agra' },
  ],
};

// Preset forecast datasets matching exact backend DemandPressureOutlook & arrival_forecast schemas
const FORECAST_DATABASE = {
  'Onion_Pune (Pimpri)': {
    commodity: 'Onion',
    market: 'Pune (Pimpri)',
    state: 'Maharashtra',
    district: 'Pune',
    demand_pressure: {
      as_of_date: '2026-09-08',
      latest_dpi: 1.996,
      current_pressure_category: 'HIGH',
      current_pressure_interpretation: 'High market demand pressure: wholesale prices are elevated relative to recent market supplies.',
      current_pressure_interpretation_hi: 'उच्च बाजार मांग दबाव: हालिया आपूर्ति की तुलना में थोक कीमतें मजबूत बनी हुई हैं।',
      predicted_dpi: 1.269,
      predicted_target_date: '2026-09-15',
      horizon_days: 7,
      pressure_score: 1.269,
      pressure_category: 'NORMAL',
      latest_arrival_date: '2026-09-08',
      dpi_staleness_days: 0,
      dpi_is_current: true,
      disclaimer: 'DPI is an estimated market-pressure proxy based on Agmarknet modal price and arrival quantity, not direct measured buyer demand.'
    },
    arrival_forecast: {
      latest_observed: { quantity: 1234.0, date: '2026-09-08' },
      direction: 'decreasing',
      horizon_days: 7,
      is_current: true,
      staleness_days: 0,
      forecast: [
        { date: '2026-09-09', dayLabel: 'Wed', dayLabelHi: 'बुध', expected_quantity: 1180.0, modal_price: 2450, min_price: 2100, max_price: 2750, isForecast: true, dpi: 1.82 },
        { date: '2026-09-10', dayLabel: 'Thu', dayLabelHi: 'गुरु', expected_quantity: 1120.0, modal_price: 2490, min_price: 2150, max_price: 2800, isForecast: true, dpi: 1.71 },
        { date: '2026-09-11', dayLabel: 'Fri', dayLabelHi: 'शुक्र', expected_quantity: 1085.0, modal_price: 2540, min_price: 2200, max_price: 2880, isForecast: true, dpi: 1.58 },
        { date: '2026-09-12', dayLabel: 'Sat', dayLabelHi: 'शनि', expected_quantity: 1040.0, modal_price: 2580, min_price: 2250, max_price: 2920, isForecast: true, dpi: 1.45 },
        { date: '2026-09-13', dayLabel: 'Sun', dayLabelHi: 'रवि', expected_quantity: 1010.0, modal_price: 2610, min_price: 2300, max_price: 2950, isForecast: true, dpi: 1.38 },
        { date: '2026-09-14', dayLabel: 'Mon', dayLabelHi: 'सोम', expected_quantity: 980.0, modal_price: 2640, min_price: 2320, max_price: 2980, isForecast: true, dpi: 1.31 },
        { date: '2026-09-15', dayLabel: 'Tue', dayLabelHi: 'मंगल', expected_quantity: 960.0, modal_price: 2660, min_price: 2350, max_price: 3000, isForecast: true, dpi: 1.27 },
      ],
      historical: [
        { date: '2026-09-05', dayLabel: 'Sat', dayLabelHi: 'शनि', quantity: 1310.0, modal_price: 2380, isForecast: false, dpi: 2.1 },
        { date: '2026-09-06', dayLabel: 'Sun', dayLabelHi: 'रवि', quantity: 1290.0, modal_price: 2400, isForecast: false, dpi: 2.05 },
        { date: '2026-09-07', dayLabel: 'Mon', dayLabelHi: 'सोम', quantity: 1265.0, modal_price: 2420, isForecast: false, dpi: 2.02 },
        { date: '2026-09-08', dayLabel: 'Tue (Today)', dayLabelHi: 'आज', quantity: 1234.0, modal_price: 2440, isForecast: false, dpi: 1.99 },
      ]
    },
    summaryEn: "Current market demand pressure is high as wholesale prices remain elevated relative to recent market supplies. Over the next 7 days, arrivals are projected to decrease slightly from 1,234 tonnes to ~1,180 tonnes tomorrow, keeping market pressure firm but transitioning towards normal ranges. Recommended action: Favorable harvest dispatch window within 48 to 72 hours to capitalize on peak modal pricing.",
    summaryHi: "वर्तमान बाजार मांग दबाव उच्च स्तर पर है क्योंकि हालिया मंडी आवक की तुलना में थोक कीमतें मजबूत हैं। अगले 7 दिनों में, आवक 1,234 टन से घटकर कल लगभग 1,180 टन रहने का अनुमान है, जिससे मांग स्थिर रहेगी। अनुशंसित कदम: अगले 48 से 72 घंटों में फसल की निकासी करके उच्चतम मॉडल मूल्य का लाभ उठाएं।",
    insights: {
      sentiment: 'Bullish',
      sentimentHi: 'मजबूत (तेजी)',
      action: 'Dispatch within 48-72 hrs',
      actionHi: '48-72 घंटों में बेचें',
      supplyPressure: 'Tightening Supply',
      supplyPressureHi: 'आवक में कमी',
      targetPrice: '₹2,660 / Qtl',
      mspOrBenchmark: 'MSP: ₹2,100 / Qtl'
    }
  },

  'Tomato_Kolar': {
    commodity: 'Tomato',
    market: 'Kolar',
    state: 'Karnataka',
    district: 'Kolar',
    demand_pressure: {
      as_of_date: '2026-09-08',
      latest_dpi: 2.34,
      current_pressure_category: 'HIGH',
      current_pressure_interpretation: 'Severe demand pressure spike: rapid arrival reduction driving sharp wholesale buying competition.',
      current_pressure_interpretation_hi: 'अत्यधिक मांग दबाव: आवक में अचानक गिरावट से व्यापारियों के बीच तीव्र प्रतिस्पर्धा।',
      predicted_dpi: 1.88,
      predicted_target_date: '2026-09-15',
      horizon_days: 7,
      pressure_score: 1.88,
      pressure_category: 'HIGH',
      latest_arrival_date: '2026-09-08',
      dpi_staleness_days: 0,
      dpi_is_current: true,
      disclaimer: 'DPI is an estimated market-pressure proxy based on Agmarknet modal price and arrival quantity, not direct measured buyer demand.'
    },
    arrival_forecast: {
      latest_observed: { quantity: 820.0, date: '2026-09-08' },
      direction: 'decreasing',
      horizon_days: 7,
      is_current: true,
      staleness_days: 0,
      forecast: [
        { date: '2026-09-09', dayLabel: 'Wed', dayLabelHi: 'बुध', expected_quantity: 780.0, modal_price: 3200, min_price: 2800, max_price: 3600, isForecast: true, dpi: 2.25 },
        { date: '2026-09-10', dayLabel: 'Thu', dayLabelHi: 'गुरु', expected_quantity: 740.0, modal_price: 3350, min_price: 2900, max_price: 3750, isForecast: true, dpi: 2.18 },
        { date: '2026-09-11', dayLabel: 'Fri', dayLabelHi: 'शुक्र', expected_quantity: 710.0, modal_price: 3450, min_price: 3000, max_price: 3900, isForecast: true, dpi: 2.05 },
        { date: '2026-09-12', dayLabel: 'Sat', dayLabelHi: 'शनि', expected_quantity: 680.0, modal_price: 3550, min_price: 3100, max_price: 4050, isForecast: true, dpi: 1.98 },
        { date: '2026-09-13', dayLabel: 'Sun', dayLabelHi: 'रवि', expected_quantity: 670.0, modal_price: 3600, min_price: 3150, max_price: 4100, isForecast: true, dpi: 1.94 },
        { date: '2026-09-14', dayLabel: 'Mon', dayLabelHi: 'सोम', expected_quantity: 650.0, modal_price: 3680, min_price: 3200, max_price: 4180, isForecast: true, dpi: 1.90 },
        { date: '2026-09-15', dayLabel: 'Tue', dayLabelHi: 'मंगल', expected_quantity: 630.0, modal_price: 3750, min_price: 3250, max_price: 4250, isForecast: true, dpi: 1.88 },
      ],
      historical: [
        { date: '2026-09-05', dayLabel: 'Sat', dayLabelHi: 'शनि', quantity: 950.0, modal_price: 2900, isForecast: false, dpi: 2.45 },
        { date: '2026-09-06', dayLabel: 'Sun', dayLabelHi: 'रवि', quantity: 910.0, modal_price: 3000, isForecast: false, dpi: 2.41 },
        { date: '2026-09-07', dayLabel: 'Mon', dayLabelHi: 'सोम', quantity: 860.0, modal_price: 3100, isForecast: false, dpi: 2.38 },
        { date: '2026-09-08', dayLabel: 'Tue (Today)', dayLabelHi: 'आज', quantity: 820.0, modal_price: 3200, isForecast: false, dpi: 2.34 },
      ]
    },
    summaryEn: "Tomato demand pressure in Kolar remains at High levels due to constrained regional arrivals. Daily mandi inflow is projected to decline from 820 tonnes to 780 tonnes tomorrow, driving modal prices upward towards ₹3,750 / Qtl. Recommended action: Direct harvest lots to Tier-1 wholesale buyers immediately to capture peak premium rates.",
    summaryHi: "क्षेत्रीय आवक में कमी के कारण कोलार में टमाटर की मांग का दबाव उच्च बना हुआ है। दैनिक मंडी आवक 820 टन से घटकर कल 780 टन रहने की संभावना है, जिससे मॉडल कीमतें ₹3,750/क्विंटल तक पहुंच सकती हैं। अनुशंसित कदम: अधिकतम मुनाफा कमाने के लिए तैयार फसल को तुरंत प्रमुख थोक व्यापारियों को भेजें।",
    insights: {
      sentiment: 'Very Bullish',
      sentimentHi: 'अत्यधिक तेजी',
      action: 'Sell Immediately',
      actionHi: 'तत्काल बिक्री करें',
      supplyPressure: 'Acute Shortage',
      supplyPressureHi: 'आपूर्ति में भारी कमी',
      targetPrice: '₹3,750 / Qtl',
      mspOrBenchmark: 'Historical Avg: ₹2,400 / Qtl'
    }
  },

  'Wheat_Indore': {
    commodity: 'Wheat',
    market: 'Indore',
    state: 'Madhya Pradesh',
    district: 'Indore',
    demand_pressure: {
      as_of_date: '2026-09-08',
      latest_dpi: 1.04,
      current_pressure_category: 'NORMAL',
      current_pressure_interpretation: 'Balanced demand and arrival equilibrium: steady mill procurement meeting sustained arrivals.',
      current_pressure_interpretation_hi: 'संतुलित बाजार मांग: फ्लोर मिलों की निरंतर खरीद और स्थिर आवक के बीच संतुलन।',
      predicted_dpi: 1.12,
      predicted_target_date: '2026-09-15',
      horizon_days: 7,
      pressure_score: 1.12,
      pressure_category: 'NORMAL',
      latest_arrival_date: '2026-09-08',
      dpi_staleness_days: 0,
      dpi_is_current: true,
      disclaimer: 'DPI is an estimated market-pressure proxy based on Agmarknet modal price and arrival quantity, not direct measured buyer demand.'
    },
    arrival_forecast: {
      latest_observed: { quantity: 2450.0, date: '2026-09-08' },
      direction: 'stable',
      horizon_days: 7,
      is_current: true,
      staleness_days: 0,
      forecast: [
        { date: '2026-09-09', dayLabel: 'Wed', dayLabelHi: 'बुध', expected_quantity: 2480.0, modal_price: 2650, min_price: 2450, max_price: 2850, isForecast: true, dpi: 1.05 },
        { date: '2026-09-10', dayLabel: 'Thu', dayLabelHi: 'गुरु', expected_quantity: 2510.0, modal_price: 2660, min_price: 2470, max_price: 2860, isForecast: true, dpi: 1.06 },
        { date: '2026-09-11', dayLabel: 'Fri', dayLabelHi: 'शुक्र', expected_quantity: 2530.0, modal_price: 2675, min_price: 2480, max_price: 2870, isForecast: true, dpi: 1.08 },
        { date: '2026-09-12', dayLabel: 'Sat', dayLabelHi: 'शनि', expected_quantity: 2490.0, modal_price: 2685, min_price: 2490, max_price: 2880, isForecast: true, dpi: 1.10 },
        { date: '2026-09-13', dayLabel: 'Sun', dayLabelHi: 'रवि', expected_quantity: 2460.0, modal_price: 2690, min_price: 2500, max_price: 2890, isForecast: true, dpi: 1.11 },
        { date: '2026-09-14', dayLabel: 'Mon', dayLabelHi: 'सोम', expected_quantity: 2440.0, modal_price: 2700, min_price: 2510, max_price: 2900, isForecast: true, dpi: 1.12 },
        { date: '2026-09-15', dayLabel: 'Tue', dayLabelHi: 'मंगल', expected_quantity: 2420.0, modal_price: 2710, min_price: 2520, max_price: 2910, isForecast: true, dpi: 1.12 },
      ],
      historical: [
        { date: '2026-09-05', dayLabel: 'Sat', dayLabelHi: 'शनि', quantity: 2410.0, modal_price: 2620, isForecast: false, dpi: 1.02 },
        { date: '2026-09-06', dayLabel: 'Sun', dayLabelHi: 'रवि', quantity: 2430.0, modal_price: 2630, isForecast: false, dpi: 1.03 },
        { date: '2026-09-07', dayLabel: 'Mon', dayLabelHi: 'सोम', quantity: 2440.0, modal_price: 2640, isForecast: false, dpi: 1.04 },
        { date: '2026-09-08', dayLabel: 'Tue (Today)', dayLabelHi: 'आज', quantity: 2450.0, modal_price: 2650, isForecast: false, dpi: 1.04 },
      ]
    },
    summaryEn: "Sharbati wheat demand in Indore is in a healthy equilibrium with Normal pressure. Arrivals are stable around 2,450 tonnes daily, and prices are projected to appreciate gradually by ₹60 / Qtl over the coming week. Recommended action: Standard staggered sales; no urgency for panic selling as MSP price support is solid.",
    summaryHi: "इंदौर में शरबती गेहूं की मांग सामान्य दबाव के साथ स्वस्थ संतुलन में है। दैनिक आवक लगभग 2,450 टन पर स्थिर है, और कीमतों में अगले सप्ताह के दौरान ₹60/क्विंटल की क्रमिक वृद्धि का अनुमान है। अनुशंसित कदम: नियमित अंतराल पर बिक्री करें; एमएसपी समर्थन मजबूत है।",
    insights: {
      sentiment: 'Stable',
      sentimentHi: 'संतुलित (स्थिर)',
      action: 'Staggered Dispatches',
      actionHi: 'क्रमिक बिक्री करें',
      supplyPressure: 'Adequate Supply',
      supplyPressureHi: 'पर्याप्त आवक',
      targetPrice: '₹2,710 / Qtl',
      mspOrBenchmark: 'MSP: ₹2,275 / Qtl'
    }
  },

  'Soybean_Ujjain': {
    commodity: 'Soybean',
    market: 'Ujjain',
    state: 'Madhya Pradesh',
    district: 'Ujjain',
    demand_pressure: {
      as_of_date: '2026-09-08',
      latest_dpi: 1.35,
      current_pressure_category: 'HIGH',
      current_pressure_interpretation: 'Strong crush-plant demand: institutional oilseed mills aggressively bidding as global meal rates rise.',
      current_pressure_interpretation_hi: 'मजबूत मांग: खाद्य तेल मिलों द्वारा सक्रिय खरीद के कारण मांग दबाव ऊंचा।',
      predicted_dpi: 1.28,
      predicted_target_date: '2026-09-15',
      horizon_days: 7,
      pressure_score: 1.28,
      pressure_category: 'NORMAL',
      latest_arrival_date: '2026-09-08',
      dpi_staleness_days: 0,
      dpi_is_current: true,
      disclaimer: 'DPI is an estimated market-pressure proxy based on Agmarknet modal price and arrival quantity, not direct measured buyer demand.'
    },
    arrival_forecast: {
      latest_observed: { quantity: 1890.0, date: '2026-09-08' },
      direction: 'increasing',
      horizon_days: 7,
      is_current: true,
      staleness_days: 0,
      forecast: [
        { date: '2026-09-09', dayLabel: 'Wed', dayLabelHi: 'बुध', expected_quantity: 1950.0, modal_price: 4850, min_price: 4500, max_price: 5100, isForecast: true, dpi: 1.33 },
        { date: '2026-09-10', dayLabel: 'Thu', dayLabelHi: 'गुरु', expected_quantity: 2020.0, modal_price: 4880, min_price: 4520, max_price: 5150, isForecast: true, dpi: 1.32 },
        { date: '2026-09-11', dayLabel: 'Fri', dayLabelHi: 'शुक्र', expected_quantity: 2100.0, modal_price: 4900, min_price: 4550, max_price: 5200, isForecast: true, dpi: 1.30 },
        { date: '2026-09-12', dayLabel: 'Sat', dayLabelHi: 'शनि', expected_quantity: 2160.0, modal_price: 4920, min_price: 4570, max_price: 5220, isForecast: true, dpi: 1.29 },
        { date: '2026-09-13', dayLabel: 'Sun', dayLabelHi: 'रवि', expected_quantity: 2190.0, modal_price: 4940, min_price: 4600, max_price: 5240, isForecast: true, dpi: 1.28 },
        { date: '2026-09-14', dayLabel: 'Mon', dayLabelHi: 'सोम', expected_quantity: 2240.0, modal_price: 4950, min_price: 4610, max_price: 5260, isForecast: true, dpi: 1.28 },
        { date: '2026-09-15', dayLabel: 'Tue', dayLabelHi: 'मंगल', expected_quantity: 2280.0, modal_price: 4960, min_price: 4620, max_price: 5280, isForecast: true, dpi: 1.28 },
      ],
      historical: [
        { date: '2026-09-05', dayLabel: 'Sat', dayLabelHi: 'शनि', quantity: 1780.0, modal_price: 4790, isForecast: false, dpi: 1.38 },
        { date: '2026-09-06', dayLabel: 'Sun', dayLabelHi: 'रवि', quantity: 1820.0, modal_price: 4810, isForecast: false, dpi: 1.37 },
        { date: '2026-09-07', dayLabel: 'Mon', dayLabelHi: 'सोम', quantity: 1850.0, modal_price: 4830, isForecast: false, dpi: 1.36 },
        { date: '2026-09-08', dayLabel: 'Tue (Today)', dayLabelHi: 'आज', quantity: 1890.0, modal_price: 4850, isForecast: false, dpi: 1.35 },
      ]
    },
    summaryEn: "Soybean demand in Ujjain exhibits High pressure driven by aggressive crushers. Expected arrivals will rise from 1,890 tonnes to 1,950 tonnes tomorrow as early harvesting starts, keeping modal prices well supported near ₹4,900 / Qtl. Recommended action: Sell moisture-controlled beans early in the week to secure top spot margins.",
    summaryHi: "उज्जैन में सॉल्वेंट प्लांटों की तेज खरीद से सोयाबीन में उच्च मांग का दबाव है। नई कटाई शुरू होने से कल आवक 1,890 टन से बढ़कर 1,950 टन होने का अनुमान है, जिससे कीमतें ₹4,900/क्विंटल के पास बनी रहेंगी। अनुशंसित कदम: अधिकतम लाभ के लिए सप्ताह के पहले भाग में सूखी फसल बेचें।",
    insights: {
      sentiment: 'Bullish',
      sentimentHi: 'मजबूत तेजी',
      action: 'Hold Dry Lots for Early Week',
      actionHi: 'सप्ताह की शुरुआत में बेचें',
      supplyPressure: 'Expanding Inflow',
      supplyPressureHi: 'बढ़ती आवक',
      targetPrice: '₹4,960 / Qtl',
      mspOrBenchmark: 'MSP: ₹4,892 / Qtl'
    }
  },

  'Potato_Agra': {
    commodity: 'Potato',
    market: 'Agra',
    state: 'Uttar Pradesh',
    district: 'Agra',
    demand_pressure: {
      as_of_date: '2026-09-08',
      latest_dpi: 0.82,
      current_pressure_category: 'LOW',
      current_pressure_interpretation: 'Subdued demand pressure: ample cold-storage releases leading to higher market availability.',
      current_pressure_interpretation_hi: 'कम मांग दबाव: कोल्ड स्टोरेज से पर्याप्त आपूर्ति के कारण बाजार में प्रचुर उपलब्धता।',
      predicted_dpi: 0.91,
      predicted_target_date: '2026-09-15',
      horizon_days: 7,
      pressure_score: 0.91,
      pressure_category: 'NORMAL',
      latest_arrival_date: '2026-09-08',
      dpi_staleness_days: 0,
      dpi_is_current: true,
      disclaimer: 'DPI is an estimated market-pressure proxy based on Agmarknet modal price and arrival quantity, not direct measured buyer demand.'
    },
    arrival_forecast: {
      latest_observed: { quantity: 3100.0, date: '2026-09-08' },
      direction: 'decreasing',
      horizon_days: 7,
      is_current: true,
      staleness_days: 0,
      forecast: [
        { date: '2026-09-09', dayLabel: 'Wed', dayLabelHi: 'बुध', expected_quantity: 3020.0, modal_price: 1380, min_price: 1200, max_price: 1550, isForecast: true, dpi: 0.84 },
        { date: '2026-09-10', dayLabel: 'Thu', dayLabelHi: 'गुरु', expected_quantity: 2950.0, modal_price: 1410, min_price: 1220, max_price: 1580, isForecast: true, dpi: 0.86 },
        { date: '2026-09-11', dayLabel: 'Fri', dayLabelHi: 'शुक्र', expected_quantity: 2880.0, modal_price: 1440, min_price: 1250, max_price: 1610, isForecast: true, dpi: 0.88 },
        { date: '2026-09-12', dayLabel: 'Sat', dayLabelHi: 'शनि', expected_quantity: 2810.0, modal_price: 1470, min_price: 1270, max_price: 1640, isForecast: true, dpi: 0.89 },
        { date: '2026-09-13', dayLabel: 'Sun', dayLabelHi: 'रवि', expected_quantity: 2790.0, modal_price: 1490, min_price: 1280, max_price: 1660, isForecast: true, dpi: 0.90 },
        { date: '2026-09-14', dayLabel: 'Mon', dayLabelHi: 'सोम', expected_quantity: 2750.0, modal_price: 1510, min_price: 1300, max_price: 1680, isForecast: true, dpi: 0.91 },
        { date: '2026-09-15', dayLabel: 'Tue', dayLabelHi: 'मंगल', expected_quantity: 2720.0, modal_price: 1530, min_price: 1310, max_price: 1700, isForecast: true, dpi: 0.91 },
      ],
      historical: [
        { date: '2026-09-05', dayLabel: 'Sat', dayLabelHi: 'शनि', quantity: 3250.0, modal_price: 1320, isForecast: false, dpi: 0.78 },
        { date: '2026-09-06', dayLabel: 'Sun', dayLabelHi: 'रवि', quantity: 3200.0, modal_price: 1340, isForecast: false, dpi: 0.79 },
        { date: '2026-09-07', dayLabel: 'Mon', dayLabelHi: 'सोम', quantity: 3150.0, modal_price: 1360, isForecast: false, dpi: 0.80 },
        { date: '2026-09-08', dayLabel: 'Tue (Today)', dayLabelHi: 'आज', quantity: 3100.0, modal_price: 1380, isForecast: false, dpi: 0.82 },
      ]
    },
    summaryEn: "Potato market in Agra is experiencing Low demand pressure due to substantial inventory in regional cold stores. However, daily arrivals are tapering from 3,100 tonnes to 3,020 tonnes tomorrow, allowing wholesale rates to recover toward ₹1,530 / Qtl. Recommended action: Hold inventory in certified cold hubs if possible; avoid distress sales.",
    summaryHi: "आगरा में कोल्ड स्टोरेज से पर्याप्त आपूर्ति के कारण आलू की मांग पर कम दबाव है। हालांकि, कल आवक 3,100 टन से घटकर 3,020 टन रहने का अनुमान है, जिससे कीमतें धीरे-धीरे ₹1,530/क्विंटल तक सुधरेंगी। अनुशंसित कदम: यदि संभव हो तो कोल्ड स्टोरेज में माल रोकें; जल्दबाजी में कम भाव पर न बेचें।",
    insights: {
      sentiment: 'Recovering',
      sentimentHi: 'सुधार की ओर',
      action: 'Store in Cold Hub / Avoid Distress Sale',
      actionHi: 'कोल्ड स्टोरेज में रोकें',
      supplyPressure: 'Heavy Stock Release',
      supplyPressureHi: 'पर्याप्त स्टॉक',
      targetPrice: '₹1,530 / Qtl',
      mspOrBenchmark: 'Production Cost: ₹1,100 / Qtl'
    }
  },

  'Rice_Karnal': {
    commodity: 'Rice',
    market: 'Karnal',
    state: 'Haryana',
    district: 'Karnal',
    demand_pressure: {
      as_of_date: '2026-09-08',
      latest_dpi: 1.62,
      current_pressure_category: 'HIGH',
      current_pressure_interpretation: 'Elevated export inquiry pressure: robust Gulf and domestic consumer demand for 1121 Basmati.',
      current_pressure_interpretation_hi: 'मजबूत निर्यात मांग: 1121 बासमती धान के लिए घरेलू और खाड़ी देशों से उच्च मांग।',
      predicted_dpi: 1.54,
      predicted_target_date: '2026-09-15',
      horizon_days: 7,
      pressure_score: 1.54,
      pressure_category: 'HIGH',
      latest_arrival_date: '2026-09-08',
      dpi_staleness_days: 0,
      dpi_is_current: true,
      disclaimer: 'DPI is an estimated market-pressure proxy based on Agmarknet modal price and arrival quantity, not direct measured buyer demand.'
    },
    arrival_forecast: {
      latest_observed: { quantity: 1420.0, date: '2026-09-08' },
      direction: 'stable',
      horizon_days: 7,
      is_current: true,
      staleness_days: 0,
      forecast: [
        { date: '2026-09-09', dayLabel: 'Wed', dayLabelHi: 'बुध', expected_quantity: 1440.0, modal_price: 3850, min_price: 3500, max_price: 4150, isForecast: true, dpi: 1.61 },
        { date: '2026-09-10', dayLabel: 'Thu', dayLabelHi: 'गुरु', expected_quantity: 1460.0, modal_price: 3880, min_price: 3520, max_price: 4180, isForecast: true, dpi: 1.59 },
        { date: '2026-09-11', dayLabel: 'Fri', dayLabelHi: 'शुक्र', expected_quantity: 1480.0, modal_price: 3910, min_price: 3550, max_price: 4200, isForecast: true, dpi: 1.57 },
        { date: '2026-09-12', dayLabel: 'Sat', dayLabelHi: 'शनि', expected_quantity: 1510.0, modal_price: 3940, min_price: 3580, max_price: 4250, isForecast: true, dpi: 1.56 },
        { date: '2026-09-13', dayLabel: 'Sun', dayLabelHi: 'रवि', expected_quantity: 1530.0, modal_price: 3970, min_price: 3600, max_price: 4280, isForecast: true, dpi: 1.55 },
        { date: '2026-09-14', dayLabel: 'Mon', dayLabelHi: 'सोम', expected_quantity: 1550.0, modal_price: 4000, min_price: 3620, max_price: 4320, isForecast: true, dpi: 1.54 },
        { date: '2026-09-15', dayLabel: 'Tue', dayLabelHi: 'मंगल', expected_quantity: 1570.0, modal_price: 4020, min_price: 3650, max_price: 4350, isForecast: true, dpi: 1.54 },
      ],
      historical: [
        { date: '2026-09-05', dayLabel: 'Sat', dayLabelHi: 'शनि', quantity: 1380.0, modal_price: 3780, isForecast: false, dpi: 1.65 },
        { date: '2026-09-06', dayLabel: 'Sun', dayLabelHi: 'रवि', quantity: 1390.0, modal_price: 3800, isForecast: false, dpi: 1.64 },
        { date: '2026-09-07', dayLabel: 'Mon', dayLabelHi: 'सोम', quantity: 1410.0, modal_price: 3820, isForecast: false, dpi: 1.63 },
        { date: '2026-09-08', dayLabel: 'Tue (Today)', dayLabelHi: 'आज', quantity: 1420.0, modal_price: 3850, isForecast: false, dpi: 1.62 },
      ]
    },
    summaryEn: "Pusa 1121 Basmati in Karnal commands High demand pressure with steady miller bidding. Arrivals will gently expand to 1,440 tonnes tomorrow, but modal prices remain exceptionally strong, trending towards ₹4,020 / Qtl. Recommended action: Direct procurement deals with registered export millers are highly advantageous.",
    summaryHi: "करनाल में पूसा 1121 बासमती के लिए मिलर्स की मजबूत मांग के चलते उच्च दबाव बना हुआ है। कल आवक बढ़कर 1,440 टन होने का अनुमान है, फिर भी कीमतें ₹4,020/क्विंटल की ओर बढ़ रही हैं। अनुशंसित कदम: पंजीकृत निर्यातकों और राइस मिलों को सीधी बिक्री से अधिकतम लाभ मिलेगा।",
    insights: {
      sentiment: 'Strong Bullish',
      sentimentHi: 'तेजी का रुख',
      action: 'Direct Deal with Millers',
      actionHi: 'राइस मिलर्स को सीधे बेचें',
      supplyPressure: 'Controlled Outflow',
      supplyPressureHi: 'नियंत्रित आपूर्ति',
      targetPrice: '₹4,020 / Qtl',
      mspOrBenchmark: 'Paddy MSP: ₹2,320 / Qtl'
    }
  },

  'Mustard_Jaipur': {
    commodity: 'Mustard',
    market: 'Jaipur',
    state: 'Rajasthan',
    district: 'Jaipur',
    demand_pressure: {
      as_of_date: '2026-09-08',
      latest_dpi: 1.18,
      current_pressure_category: 'NORMAL',
      current_pressure_interpretation: 'Moderate oil mill inquiries keeping demand steady against normal daily arrivals.',
      current_pressure_interpretation_hi: 'तेल मिलों की सामान्य मांग के कारण बाजार में संतुलित और स्थिर मांग दबाव।',
      predicted_dpi: 1.25,
      predicted_target_date: '2026-09-15',
      horizon_days: 7,
      pressure_score: 1.25,
      pressure_category: 'NORMAL',
      latest_arrival_date: '2026-09-08',
      dpi_staleness_days: 0,
      dpi_is_current: true,
      disclaimer: 'DPI is an estimated market-pressure proxy based on Agmarknet modal price and arrival quantity, not direct measured buyer demand.'
    },
    arrival_forecast: {
      latest_observed: { quantity: 1150.0, date: '2026-09-08' },
      direction: 'stable',
      horizon_days: 7,
      is_current: true,
      staleness_days: 0,
      forecast: [
        { date: '2026-09-09', dayLabel: 'Wed', dayLabelHi: 'बुध', expected_quantity: 1170.0, modal_price: 5450, min_price: 5100, max_price: 5750, isForecast: true, dpi: 1.19 },
        { date: '2026-09-10', dayLabel: 'Thu', dayLabelHi: 'गुरु', expected_quantity: 1180.0, modal_price: 5470, min_price: 5120, max_price: 5780, isForecast: true, dpi: 1.20 },
        { date: '2026-09-11', dayLabel: 'Fri', dayLabelHi: 'शुक्र', expected_quantity: 1190.0, modal_price: 5500, min_price: 5150, max_price: 5800, isForecast: true, dpi: 1.21 },
        { date: '2026-09-12', dayLabel: 'Sat', dayLabelHi: 'शनि', expected_quantity: 1200.0, modal_price: 5520, min_price: 5170, max_price: 5830, isForecast: true, dpi: 1.22 },
        { date: '2026-09-13', dayLabel: 'Sun', dayLabelHi: 'रवि', expected_quantity: 1210.0, modal_price: 5540, min_price: 5190, max_price: 5850, isForecast: true, dpi: 1.23 },
        { date: '2026-09-14', dayLabel: 'Mon', dayLabelHi: 'सोम', expected_quantity: 1215.0, modal_price: 5560, min_price: 5200, max_price: 5880, isForecast: true, dpi: 1.24 },
        { date: '2026-09-15', dayLabel: 'Tue', dayLabelHi: 'मंगल', expected_quantity: 1220.0, modal_price: 5580, min_price: 5220, max_price: 5900, isForecast: true, dpi: 1.25 },
      ],
      historical: [
        { date: '2026-09-05', dayLabel: 'Sat', dayLabelHi: 'शनि', quantity: 1120.0, modal_price: 5380, isForecast: false, dpi: 1.15 },
        { date: '2026-09-06', dayLabel: 'Sun', dayLabelHi: 'रवि', quantity: 1130.0, modal_price: 5400, isForecast: false, dpi: 1.16 },
        { date: '2026-09-07', dayLabel: 'Mon', dayLabelHi: 'सोम', quantity: 1140.0, modal_price: 5420, isForecast: false, dpi: 1.17 },
        { date: '2026-09-08', dayLabel: 'Tue (Today)', dayLabelHi: 'आज', quantity: 1150.0, modal_price: 5450, isForecast: false, dpi: 1.18 },
      ]
    },
    summaryEn: "Mustard demand pressure in Jaipur APMC remains Normal and well-balanced. Daily arrivals are forecasted at 1,170 tonnes tomorrow, and modal prices are trending firmly above MSP at ₹5,450 to ₹5,580 / Qtl. Recommended action: Standard market dispatch or hold high-oil seed batches for premium mill pricing.",
    summaryHi: "जयपुर मंडी में सरसों का मांग दबाव सामान्य और संतुलित बना हुआ है। कल 1,170 टन आवक का अनुमान है, और थोक भाव एमएसपी से ऊपर ₹5,450 से ₹5,580/क्विंटल के बीच मजबूत हैं। अनुशंसित कदम: नियमित बिक्री जारी रखें या उच्च तेल प्रतिशत वाले बीज को प्रीमियम मूल्य पर बेचें।",
    insights: {
      sentiment: 'Steady',
      sentimentHi: 'स्थिर',
      action: 'Staggered Dispatch',
      actionHi: 'सामान्य बिक्री करें',
      supplyPressure: 'Stable Inflow',
      supplyPressureHi: 'स्थिर आवक',
      targetPrice: '₹5,580 / Qtl',
      mspOrBenchmark: 'MSP: ₹5,650 / Qtl'
    }
  }
};

/**
 * Retrieve forecast outlook for commodity, market, horizon (1, 3, 7), and mode (demand / price).
 */
export function getForecastData(commodityId = 'Onion', marketId = 'Pune (Pimpri)', horizonDays = 7) {
  const key = `${commodityId}_${marketId}`;
  let baseData = FORECAST_DATABASE[key];

  // Fallback if specific combo doesn't have exact database entry
  if (!baseData) {
    const firstKey = Object.keys(FORECAST_DATABASE).find(k => k.startsWith(commodityId)) || 'Onion_Pune (Pimpri)';
    baseData = {
      ...FORECAST_DATABASE[firstKey],
      commodity: commodityId,
      market: marketId,
    };
  }

  // Slice forecast array according to selected horizon (1, 3, or 7 days)
  const slicedForecast = baseData.arrival_forecast.forecast.slice(0, horizonDays);
  
  // Combine historical baseline (last 3-4 days) + forecasted days for rich chart visualization
  const combinedChartData = [
    ...baseData.arrival_forecast.historical.map(h => ({
      ...h,
      chartDate: h.dayLabel,
      chartDateHi: h.dayLabelHi,
      arrivalTonnes: h.quantity,
      priceModal: h.modal_price,
      isForecast: false,
    })),
    ...slicedForecast.map(f => ({
      ...f,
      chartDate: f.dayLabel,
      chartDateHi: f.dayLabelHi,
      arrivalTonnes: f.expected_quantity,
      priceModal: f.modal_price,
      priceMin: f.min_price,
      priceMax: f.max_price,
      isForecast: true,
    }))
  ];

  return {
    ...baseData,
    horizonDays,
    arrival_forecast: {
      ...baseData.arrival_forecast,
      forecast: slicedForecast,
      combinedChartData,
    }
  };
}
