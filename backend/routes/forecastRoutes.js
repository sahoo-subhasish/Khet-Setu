const express = require('express');
const { createForecastController } = require('../controllers/forecastController');

/**
 * Builds the forecast router with an injectable controller dependency.
 * `createForecastRoutes({ controller })` is used by tests to substitute a
 * mock controller and avoid a live Python/ML call.
 */
function createForecastRoutes({ controller } = {}) {
  const router = express.Router();
  const ctl = controller || createForecastController();
  router.post('/', ctl.getForecast);
  return router;
}

// Default instance mounting the real Python-backed controller.
const router = createForecastRoutes();
module.exports = { router, createForecastRoutes };
module.exports.default = router;