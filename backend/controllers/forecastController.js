const {
  ForecastServiceError,
  runForecast,
  runForecastSummary,
  STATUS_BY_CODE,
} = require('../services/forecastService');

const DEFAULT_SUMMARY_CACHE_TTL_MS =
  6 * 60 * 60 * 1000;

const DEFAULT_SUMMARY_CACHE_MAX_ENTRIES = 200;

function stableSerialize(value) {
  if (value === null) {
    return 'null';
  }

  if (value === undefined) {
    return 'undefined';
  }

  if (Array.isArray(value)) {
    return `[${value.map(stableSerialize).join(',')}]`;
  }

  if (typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map(
        (key) =>
          `${JSON.stringify(key)}:${stableSerialize(value[key])}`,
      )
      .join(',')}}`;
  }

  return JSON.stringify(value);
}

function buildSummaryCacheKey(
  summaryInput,
  lang,
) {
  return stableSerialize({
    cache_version: 1,
    lang,
    summary_input: summaryInput,
  });
}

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
  summaryCacheTtlMs = DEFAULT_SUMMARY_CACHE_TTL_MS,
  summaryCacheMaxEntries = DEFAULT_SUMMARY_CACHE_MAX_ENTRIES,
} = {}) {
  const summaryCache =
    new Map();

  const summaryInflight =
    new Map();

  function getCachedSummary(key) {
    const entry =
      summaryCache.get(key);

    if (!entry) {
      return null;
    }

    if (
      summaryCacheTtlMs <= 0
      || Date.now() >= entry.expiresAt
    ) {
      summaryCache.delete(key);
      return null;
    }

    // Refresh insertion order for simple LRU behavior.
    summaryCache.delete(key);
    summaryCache.set(key, entry);

    return entry.response;
  }

  function setCachedSummary(key, response) {
    if (
      summaryCacheTtlMs <= 0
      || summaryCacheMaxEntries <= 0
    ) {
      return;
    }

    // Remove expired entries first.
    const now = Date.now();

    for (const [
      existingKey,
      entry,
    ] of summaryCache) {
      if (now >= entry.expiresAt) {
        summaryCache.delete(existingKey);
      }
    }

    // Remove oldest entries if at capacity.
    while (
      summaryCache.size
      >= summaryCacheMaxEntries
    ) {
      const oldestKey =
        summaryCache.keys().next().value;

      if (oldestKey === undefined) {
        break;
      }

      summaryCache.delete(oldestKey);
    }

    summaryCache.set(
      key,
      {
        response,
        expiresAt:
          now + summaryCacheTtlMs,
      },
    );
  }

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

      const cacheKey =
        buildSummaryCacheKey(
          summaryInput,
          lang,
        );

      const cached =
        getCachedSummary(cacheKey);

      if (cached) {
        return res.status(
          200,
        ).json(cached);
      }

      let pending =
        summaryInflight.get(cacheKey);

      if (!pending) {
        pending = Promise.resolve()
          .then(() =>
            runSummary(
              summaryInput,
              {
                lang,
              },
            ),
          )
          .then((result) => {
            if (
              result
              && result.success === true
              && typeof result.summary === 'string'
              && result.summary.trim()
            ) {
              const cachedResponse = {
                ...result,
                summary:
                  result.summary.trim(),
              };             
              setCachedSummary(
                cacheKey,
                cachedResponse,
              );

              return cachedResponse;
            }

            // Never cache unsuccessful/incomplete summaries.
            return result;
          })
          .finally(() => {
            summaryInflight.delete(cacheKey);
          });

        summaryInflight.set(
          cacheKey,
          pending,
        );
      }

      const result =
        await pending;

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