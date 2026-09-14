const express = require('express');
const {
  createForecastController,
} = require('../controllers/forecastController');
const auth = require('../middleware/authMiddleware');


function createForecastRoutes({
  controller,
} = {}) {
  const router =
    express.Router();

  const ctl =
    controller
    || createForecastController();

  const protect =
    (req, res, next) =>
      auth.protect(
        req,
        res,
        next,
      );

  router.post(
    '/',
    protect,
    ctl.getForecast,
  );

  router.post(
    '/summary',
    protect,
    ctl.getForecastSummary,
  );

  return router;
}


const router =
  createForecastRoutes();


module.exports = {
  router,
  createForecastRoutes,
};

module.exports.default =
  router;