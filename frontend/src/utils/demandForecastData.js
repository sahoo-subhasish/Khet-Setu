/**
 * Real forecasting series available to the farmer demand-forecast page.
 *
 * Numerical forecasts are never stored here. They are returned by the
 * backend /api/forecast endpoint from the AGMARKNET-direct forecasting
 * service.
 *
 * Add new entries here only after the corresponding real production series
 * has been validated on the Python side.
 */

export const COMMODITIES = [
  {
    id: 'Onion',
    nameEn: 'Onion',
    nameHi: 'प्याज',
    icon: '🧅',
  },
  {
    id: 'Potato',
    nameEn: 'Potato',
    nameHi: 'आलू',
    icon: '🥔',
  },
  {
    id: 'Tomato',
    nameEn: 'Tomato',
    nameHi: 'टमाटर',
    icon: '🍅',
  },
];

export const MARKETS_BY_COMMODITY = {
  Onion: [
    {
      id: 'Pune (Pimpri)',
      nameEn: 'Pune (Pimpri)',
      nameHi: 'पुणे (पिंपरी)',
      state: 'Maharashtra',
      district: 'Pune',
      apiMarket: 'Pune(Pimpri)',
      variety: 'All',
      grade: 'All',
    },
  ],

  Potato: [
    {
      id: 'Hindol APMC',
      nameEn: 'Hindol APMC',
      nameHi: 'हिंदोल एपीएमसी',
      state: 'Odisha',
      district: 'Dhenkanal',
      apiMarket: 'Hindol APMC',
      variety: 'All',
      grade: 'All',
    },
  ],

  Tomato: [
    {
      id: 'Kolar',
      nameEn: 'Kolar',
      nameHi: 'कोलार',
      state: 'Karnataka',
      district: 'Kolar',
      apiMarket: 'Kolar',
      variety: 'All',
      grade: 'All',
    },
  ],
};

export function getMarketConfig(commodity, market) {
  const markets = MARKETS_BY_COMMODITY[commodity] || [];

  return markets.find(
    (item) => item.id === market,
  ) || null;
}

export function buildForecastRequest(
  commodity,
  market,
  horizons = [1, 3, 7],
) {
  const config = getMarketConfig(
    commodity,
    market,
  );

  if (!config) {
    throw new Error(
      `Unsupported forecasting series: ${commodity} / ${market}`,
    );
  }

  return {
    commodity,
    state: config.state,
    district: config.district,
    market: config.apiMarket || config.id,
    variety: config.variety || 'All',
    grade: config.grade || 'All',
    horizons,
  };
}

export function isValidForecastResponse(payload) {
  return Boolean(
    payload &&
      payload.success !== false &&
      payload.series &&
      Array.isArray(payload.price_forecasts) &&
      payload.price_forecasts.length > 0 &&
      payload.arrival_forecast &&
      Array.isArray(payload.arrival_forecast.forecast) &&
      payload.arrival_forecast.forecast.length > 0,
  );
}