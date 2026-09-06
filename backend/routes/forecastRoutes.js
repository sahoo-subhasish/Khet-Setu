const express = require('express');
const { createForecastController } = require('../controllers/forecastController');
const auth = require('../middleware/authMiddleware');

/**
 * Builds the forecast router with an injectable controller dependency.
 * `createForecastRoutes({ controller })` is used by tests to substitute a
 * mock controller and avoid a live Python/ML call.
 *
 * POST / is protected: follows the project's authenticated farmer API
 * convention (crops POST / and all profile routes require `protect`).
 *
 * `protect` is read from the auth module at request time (not captured at
 * import time) so tests can substitute it via the module export.
 */
function createForecastRoutes({ controller } = {}) {
  const router = express.Router();
  const ctl = controller || createForecastController();
  router.post('/', (req, res, next) => auth.protect(req, res, next), ctl.getForecast);
  return router;
}

// Default instance mounting the real Python-backed controller.
const router = createForecastRoutes();
module.exports = { router, createForecastRoutes };
module.exports.default = router;