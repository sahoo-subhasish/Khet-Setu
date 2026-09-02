const { ForecastServiceError } = require('../services/forecastService');

/**
 * Builds the forecasting route handlers with an injectable runForecast
 * dependency (defaults to the real Python bridge). Injecting lets unit tests
 * exercise the HTTP boundary without invoking Python.
 */
function createForecastController({ runForecast } = {}) {
  const run = runForecast || require('../services/forecastService').runForecast;

  function validateRequest(body) {
    const errors = [];
    for (const field of ['commodity', 'state', 'district', 'market']) {
      if (!body || typeof body[field] !== 'string' || !body[field].trim()) {
        errors.push(`${field} is required and must be a non-empty string`);
      }
    }
    if (body && body.horizons != null) {
      if (!Array.isArray(body.horizons)
          || body.horizons.length === 0
          || !body.horizons.every((h) => Number.isInteger(Number(h)) && Number(h) >= 1)) {
        errors.push('horizons must be a non-empty array of positive integers');
      }
    }
    return errors;
  }

  /**
   * POST /api/forecast
   * Accepts { commodity, state, district, market, variety?, grade?, horizons? }
   */
  async function getForecast(req, res, next) {
    try {
      const errors = validateRequest(req.body);
      if (errors.length > 0) {
        return res.status(400).json({
          success: false,
          error: { code: 'INVALID_REQUEST', message: errors.join('; ') },
        });
      }

      const request = {
        commodity: String(req.body.commodity).trim(),
        state: String(req.body.state).trim(),
        district: String(req.body.district).trim(),
        market: String(req.body.market).trim(),
      };
      if (req.body.variety) request.variety = String(req.body.variety).trim();
      if (req.body.grade) request.grade = String(req.body.grade).trim();
      if (req.body.horizons) {
        request.horizons = (Array.isArray(req.body.horizons)
          ? req.body.horizons : [req.body.horizons])
          .map((h) => Number(h));
      }

      const result = await run(request);
      // Python already attaches the disclaimer to demand_pressure; the stale/
      // current freshness metadata and warnings pass through untouched.
      return res.status(200).json(result);
    } catch (err) {
      if (err instanceof ForecastServiceError || (err && (err.statusCode || err.code))) {
        const statusCode = err.statusCode
          || { NO_DATA: 404, MODEL_NOT_AVAILABLE: 404, SERIES_MISMATCH: 409 }[err.code]
          || 503;
        return res.status(statusCode).json({
          success: false,
          error: { code: err.code || 'PYTHON_FAILURE', message: err.message },
        });
      }
      return next(err);
    }
  }

  return { getForecast };
}

module.exports = { createForecastController };