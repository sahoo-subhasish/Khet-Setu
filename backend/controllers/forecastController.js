const {
  ForecastServiceError,
  runForecast,
  runForecastSummary,
  STATUS_BY_CODE,
} = require('../services/forecastService');


function getErrorResponse(
  res,
  err,
  fallbackCode,
  fallbackStatus,
) {
  if (
    err instanceof ForecastServiceError
    || (
      err
      && (
        err.statusCode
        || err.code
      )
    )
  ) {
    const code =
      err.code
      || fallbackCode;

    const statusCode =
      err.statusCode
      || STATUS_BY_CODE[code]
      || fallbackStatus;

    return res.status(
      statusCode,
    ).json({
      success: false,
      error: {
        code,
        message:
          err.message
          || 'Service request failed.',
      },
    });
  }

  return null;
}


function createForecastController({
  run = runForecast,
  runSummary = runForecastSummary,
} = {}) {
  function validateForecastRequest(body) {
    const errors = [];

    for (const field of [
      'commodity',
      'state',
      'district',
      'market',
    ]) {
      if (
        !body
        || typeof body[field] !== 'string'
        || !body[field].trim()
      ) {
        errors.push(
          `${field} is required and must be a non-empty string`,
        );
      }
    }

    if (body && body.horizons != null) {
      if (
        !Array.isArray(body.horizons)
        || body.horizons.length === 0
        || !body.horizons.every(
          (h) =>
            Number.isInteger(
              Number(h),
            )
            && Number(h) >= 1,
        )
      ) {
        errors.push(
          'horizons must be a non-empty array of positive integers',
        );
      }
    }

    return errors;
  }


  function validateSummaryRequest(body) {
    const errors = [];

    if (
      !body
      || !body.summary_input
      || typeof body.summary_input !== 'object'
      || Array.isArray(body.summary_input)
    ) {
      errors.push(
        'summary_input is required and must be a JSON object',
      );
    }

    if (
      body
      && body.lang != null
      && typeof body.lang !== 'string'
    ) {
      errors.push(
        'lang must be a string',
      );
    }

    return errors;
  }


  async function getForecast(
    req,
    res,
    next,
  ) {
    try {
      const errors =
        validateForecastRequest(
          req.body,
        );

      if (errors.length > 0) {
        return res.status(
          400,
        ).json({
          success: false,
          error: {
            code: 'INVALID_REQUEST',
            message: errors.join('; '),
          },
        });
      }

      const request = {
        commodity:
          String(
            req.body.commodity,
          ).trim(),

        state:
          String(
            req.body.state,
          ).trim(),

        district:
          String(
            req.body.district,
          ).trim(),

        market:
          String(
            req.body.market,
          ).trim(),
      };

      if (req.body.variety) {
        request.variety =
          String(
            req.body.variety,
          ).trim();
      }

      if (req.body.grade) {
        request.grade =
          String(
            req.body.grade,
          ).trim();
      }

      if (req.body.horizons) {
        request.horizons =
          (
            Array.isArray(
              req.body.horizons,
            )
              ? req.body.horizons
              : [req.body.horizons]
          ).map(
            (h) => Number(h),
          );
      }

      const result =
        await run(request);

      return res.status(
        200,
      ).json(result);
    } catch (err) {
      const handled =
        getErrorResponse(
          res,
          err,
          'SERVICE_ERROR',
          500,
        );

      if (handled) {
        return handled;
      }

      return next(err);
    }
  }


  /**
   * POST /api/forecast/summary
   *
   * This endpoint receives the already-computed forecast context and asks
   * Gemini to turn it into farmer-friendly language.
   *
   * It does NOT rerun forecasting and it does NOT expose the Gemini key.
   */
  async function getForecastSummary(
    req,
    res,
    next,
  ) {
    try {
      const errors =
        validateSummaryRequest(
          req.body,
        );

      if (errors.length > 0) {
        return res.status(
          400,
        ).json({
          success: false,
          error: {
            code: 'INVALID_REQUEST',
            message: errors.join('; '),
          },
        });
      }

      const summaryInput =
        req.body.summary_input;

      const lang =
        typeof req.body.lang === 'string'
          && req.body.lang.trim()
          ? req.body.lang.trim()
          : 'english';

      const result =
        await runSummary(
          summaryInput,
          {
            lang,
          },
        );

      return res.status(
        200,
      ).json(result);
    } catch (err) {
      const handled =
        getErrorResponse(
          res,
          err,
          'SUMMARY_UNAVAILABLE',
          503,
        );

      if (handled) {
        return handled;
      }

      return next(err);
    }
  }


  return {
    getForecast,
    getForecastSummary,
  };
}


module.exports = {
  createForecastController,
};