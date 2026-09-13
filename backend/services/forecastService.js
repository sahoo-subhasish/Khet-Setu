const { execFile } = require('child_process');
const path = require('path');

/**
 * Thin bridge to the Python forecasting service.
 *
 * Forecast and AI-summary operations intentionally use separate Python
 * invocations so Gemini latency can never block the forecast response.
 */
class ForecastServiceError extends Error {
  constructor(code, status, message) {
    super(message);
    this.name = 'ForecastServiceError';
    this.code = code;
    this.statusCode = status;
  }
}

const STATUS_BY_CODE = {
  INVALID_REQUEST: 400,
  NO_DATA: 404,
  MODEL_NOT_AVAILABLE: 404,
  SERIES_MISMATCH: 409,
  SUMMARY_TIMEOUT: 504,
  SUMMARY_UNAVAILABLE: 503,
  SERVICE_UNAVAILABLE: 503,
  SERVICE_ERROR: 500,
  TIMEOUT: 504,
  PYTHON_UNAVAILABLE: 503,
};

const PYTHON = process.env.PYTHON || 'python';
const SCRIPT_DIR = path.resolve(
  __dirname,
  '..',
  'demand_forecasting',
);
const SCRIPT = path.join(
  SCRIPT_DIR,
  'forecast_service_cli.py',
);

const DEFAULT_FORECAST_TIMEOUT_MS = 105000;
const DEFAULT_SUMMARY_TIMEOUT_MS = 25000;

function runPython(
  payload,
  {
    timeoutMs,
    operation,
  },
) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      PYTHON,
      [SCRIPT],
      {
        cwd: SCRIPT_DIR,
        timeout: timeoutMs,
        maxBuffer: 10 * 1024 * 1024,
      },
      (error, stdout) => {
        if (error) {
          if (
            error.code === 'ETIMEDOUT'
            || error.killed
          ) {
            return reject(
              new ForecastServiceError(
                operation === 'summary'
                  ? 'SUMMARY_TIMEOUT'
                  : 'TIMEOUT',
                operation === 'summary'
                  ? 504
                  : 504,
                operation === 'summary'
                  ? 'AI summary timed out.'
                  : 'Forecasting service timed out.',
              ),
            );
          }

          if (
            error.code
            && String(error.code).startsWith('E')
            && error.status == null
          ) {
            return reject(
              new ForecastServiceError(
                'PYTHON_UNAVAILABLE',
                503,
                `Python could not be executed (${PYTHON}). Is Python on PATH?`,
              ),
            );
          }

          if (stdout) {
            try {
              const parsed = JSON.parse(
                stdout,
              );

              if (
                parsed
                && parsed.success === false
                && parsed.error
              ) {
                const code =
                  parsed.error.code
                  || (
                    operation === 'summary'
                      ? 'SUMMARY_UNAVAILABLE'
                      : 'SERVICE_ERROR'
                  );

                return reject(
                  new ForecastServiceError(
                    code,
                    STATUS_BY_CODE[code] || 500,
                    parsed.error.message
                      || 'Service failed.',
                  ),
                );
              }
            } catch {
              // Fall through.
            }
          }

          return reject(
            new ForecastServiceError(
              operation === 'summary'
                ? 'SUMMARY_UNAVAILABLE'
                : 'SERVICE_ERROR',
              operation === 'summary'
                ? 503
                : 500,
              operation === 'summary'
                ? 'AI summary unavailable.'
                : `Forecasting service failed: ${
                    error.message || 'unknown error'
                  }`,
            ),
          );
        }

        let parsed;

        try {
          parsed = JSON.parse(
            stdout,
          );
        } catch {
          return reject(
            new ForecastServiceError(
              operation === 'summary'
                ? 'SUMMARY_UNAVAILABLE'
                : 'SERVICE_ERROR',
              operation === 'summary'
                ? 503
                : 500,
              operation === 'summary'
                ? 'AI summary returned invalid JSON.'
                : 'Forecasting service returned invalid JSON.',
            ),
          );
        }

        if (
          parsed
          && parsed.success === false
        ) {
          const code =
            parsed.error
              && parsed.error.code
              ? parsed.error.code
              : (
                operation === 'summary'
                  ? 'SUMMARY_UNAVAILABLE'
                  : 'SERVICE_ERROR'
              );

          return reject(
            new ForecastServiceError(
              code,
              STATUS_BY_CODE[code] || 500,
              (
                parsed.error
                && parsed.error.message
              )
                || 'Service failed.',
            ),
          );
        }

        resolve(parsed);
      },
    );

    child.stdin.end(
      JSON.stringify(payload),
    );
  });
}


/**
 * Run the actual forecast.
 *
 * This operation does not invoke Gemini.
 */
function runForecast(
  request,
  {
    timeoutMs = DEFAULT_FORECAST_TIMEOUT_MS,
  } = {},
) {
  return runPython(
    {
      mode: 'forecast',
      ...request,
    },
    {
      timeoutMs,
      operation: 'forecast',
    },
  );
}


/**
 * Generate the optional farmer-facing AI summary.
 *
 * `summaryInput` is built from the already-returned forecast response on the
 * Node/route side, so this operation never has to recompute the forecast.
 */
function runForecastSummary(
  summaryInput,
  {
    lang = 'english',
    timeoutMs = DEFAULT_SUMMARY_TIMEOUT_MS,
  } = {},
) {
  return runPython(
    {
      mode: 'summary',
      lang,
      summary_input: summaryInput,
    },
    {
      timeoutMs,
      operation: 'summary',
    },
  );
}


module.exports = {
  runForecast,
  runForecastSummary,
  ForecastServiceError,
  STATUS_BY_CODE,
};