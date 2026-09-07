const { execFile } = require('child_process');
const path = require('path');

/**
 * Thin bridge to the Python forecasting service.
 *
 * The Express backend never contains forecasting/ML logic. It only:
 *   1. validates/forwards a request to `forecast_service_cli.py`,
 *   2. parses the JSON the Python process prints on stdout,
 *   3. maps failures to HTTP-friendly errors.
 */
class ForecastServiceError extends Error {
  /**
   * @param {string} code    stable machine code (e.g. 'NO_DATA')
   * @param {number} status  HTTP status to return
   * @param {string} message human-readable message
   */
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
  SERVICE_UNAVAILABLE: 503,
  SERVICE_ERROR: 500,
};

const PYTHON = process.env.PYTHON || 'python';
const SCRIPT_DIR = path.resolve(__dirname, '..', 'demand_forecasting');
const SCRIPT = path.join(SCRIPT_DIR, 'forecast_service_cli.py');
const DEFAULT_TIMEOUT_MS = 105000;

/**
 * Invoke the Python forecast CLI and return the parsed JSON response.
 * @param {object} request {commodity,state,district,market,variety?,grade?,horizons?}
 * @returns {Promise<object>} the service result ({success:true, ...})
 */
function runForecast(request, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(request);
    const child = execFile(
      PYTHON,
      [SCRIPT],
      { cwd: SCRIPT_DIR, timeout: timeoutMs, maxBuffer: 10 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          if (error.code === 'ETIMEDOUT' || error.killed) {
            return reject(
              new ForecastServiceError('TIMEOUT', 504,
                'Forecasting service timed out.'));
          }
          if (error.code && String(error.code).startsWith('E')
              && !(error.status != null)) {
            return reject(
              new ForecastServiceError('PYTHON_UNAVAILABLE', 503,
                `Python could not be executed (${PYTHON}). Is Python on PATH?`));
          }
          // Non-zero exit with JSON on stdout => structured Python error.
          if (stdout) {
            try {
              const parsed = JSON.parse(stdout);
              if (parsed && parsed.success === false && parsed.error) {
                return reject(new ForecastServiceError(
                  parsed.error.code || 'SERVICE_ERROR',
                  STATUS_BY_CODE[parsed.error.code] || 500,
                  parsed.error.message || 'Forecasting service failed.'));
              }
            } catch (e) { /* fall through to generic error */ }
          }
          return reject(
            new ForecastServiceError('SERVICE_ERROR', 500,
              `Forecasting service failed: ${(error && error.message) || 'unknown error'}`));
        }
        let parsed;
        try {
          parsed = JSON.parse(stdout);
        } catch (e) {
          return reject(new ForecastServiceError(
            'SERVICE_ERROR', 500,
            'Forecasting service returned invalid JSON.'));
        }
        if (parsed && parsed.success === false) {
          return reject(new ForecastServiceError(
            parsed.error && parsed.error.code ? parsed.error.code : 'SERVICE_ERROR',
            parsed.error && STATUS_BY_CODE[parsed.error.code]
              ? STATUS_BY_CODE[parsed.error.code] : 500,
            (parsed.error && parsed.error.message) || 'Forecasting service failed.'));
        }
        resolve(parsed);
      },
    );

    child.stdin.end(payload);
  });
}

module.exports = { runForecast, ForecastServiceError, STATUS_BY_CODE };