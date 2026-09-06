/* eslint-env node */
/**
 * Unit tests for the Express <-> Python forecasting boundary.
 * Never invokes Python/ML: injects a mock `runForecast` into the controller
 * factory and exercises the HTTP layer (validation + error mapping +
 * metadata passthrough) with mock req/res. Run: node --test backend/tests
 */
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const { createForecastController } = require('../controllers/forecastController');
const { createForecastRoutes } = require('../routes/forecastRoutes');

function makeRes() {
  const res = {
    statusCode: 200, body: undefined,
    status(code) { this.statusCode = code; return this; },
    json(obj) { this.body = obj; return this; },
  };
  return res;
}

function makeNext() {
  const calls = [];
  const next = (err) => calls.push({ err });
  next.calls = calls;
  return next;
}

function mockForecast(handler) {
  return async function runForecast(request) { return handler(request); };
}

const STALE_OK = {
  success: true,
  series: { commodity: 'Onion' },
  price_forecasts: [{ horizon_days: 7, predicted_value: 100 }],
  demand_pressure: { dpi_is_current: false, disclaimer: 'PROXY' },
  data_quality: { eligible: true },
  freshness: {
    model_as_of_date: '2025-10-30',
    latest_available_market_data_date: '2026-08-29',
    staleness_days: 303, forecast_is_current: false,
  },
  warnings: ['stale'],
  summary: 'Onion prices in Pune(Pimpri) are expected to remain stable over the next 7 days.',
};

//__SPLIT1__


describe('forecastController (mock runForecast)', () => {
  test('400 when a required field is missing; service not called', async () => {
    let called = 0;
    const { getForecast } = createForecastController({
      runForecast: mockForecast(() => { called += 1; return STALE_OK; }),
    });
    const res = makeRes();
    const next = makeNext();
    await getForecast({ body: { commodity: 'Onion' } }, res, next);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, 'INVALID_REQUEST');
    assert.equal(called, 0);
    assert.equal(next.calls.length, 0);
  });

  test('400 when horizons is malformed', async () => {
    const { getForecast } = createForecastController({
      runForecast: mockForecast(() => STALE_OK),
    });
    const res = makeRes();
    const body = { commodity: 'Onion', state: 'Maharashtra', district: 'Pune', market: 'Pune Pimpri', horizons: ['x', 0] };
    await getForecast({ body }, res, makeNext());
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error.code, 'INVALID_REQUEST');
  });

  test('200 success passes forecast + disclaimer + stale metadata through', async () => {
    let request;
    const { getForecast } = createForecastController({
      runForecast: mockForecast((req) => { request = req; return STALE_OK; }),
    });
    const res = makeRes();
    const body = { commodity: 'Onion', state: 'Maharashtra', district: 'Pune', market: 'Pune Pimpri', horizons: [7] };
    await getForecast({ body }, res, makeNext());
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.deepEqual(request, {
      commodity: 'Onion', state: 'Maharashtra', district: 'Pune',
      market: 'Pune Pimpri', horizons: [7],
    });
    assert.equal(res.body.freshness.forecast_is_current, false);
    assert.equal(res.body.freshness.staleness_days, 303);
    assert.equal(res.body.demand_pressure.disclaimer, 'PROXY');
    assert.deepEqual(res.body.warnings, ['stale']);
  });

  test('maps NO_DATA -> 404', async () => {
    const { getForecast } = createForecastController({
      runForecast: mockForecast(() => { const e = new Error('no rows'); e.code = 'NO_DATA'; e.statusCode = 404; throw e; }),
    });
    const res = makeRes();
    await getForecast({ body: { commodity: 'Onion', state: 'X', district: 'Y', market: 'Z' } }, res, makeNext());
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.error.code, 'NO_DATA');
  });

  test('maps MODEL_NOT_AVAILABLE -> 404', async () => {
    const { getForecast } = createForecastController({
      runForecast: mockForecast(() => { const e = new Error('no artifact'); e.code = 'MODEL_NOT_AVAILABLE'; e.statusCode = 404; throw e; }),
    });
    const res = makeRes();
    await getForecast({ body: { commodity: 'Onion', state: 'X', district: 'Y', market: 'Z' } }, res, makeNext());
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.error.code, 'MODEL_NOT_AVAILABLE');
  });

  test('maps SERIES_MISMATCH -> 409', async () => {
    const { getForecast } = createForecastController({
      runForecast: mockForecast(() => { const e = new Error('mismatch'); e.code = 'SERIES_MISMATCH'; e.statusCode = 409; throw e; }),
    });
    const res = makeRes();
    await getForecast({ body: { commodity: 'Onion', state: 'X', district: 'Y', market: 'Z' } }, res, makeNext());
    assert.equal(res.statusCode, 409);
    assert.equal(res.body.error.code, 'SERIES_MISMATCH');
  });

  test('maps PYTHON failure -> 503', async () => {
    const { getForecast } = createForecastController({
      runForecast: mockForecast(() => { const e = new Error('python missing'); e.code = 'PYTHON_UNAVAILABLE'; e.statusCode = 503; throw e; }),
    });
    const res = makeRes();
    await getForecast({ body: { commodity: 'Onion', state: 'X', district: 'Y', market: 'Z' } }, res, makeNext());
    assert.equal(res.statusCode, 503);
    assert.equal(res.body.error.code, 'PYTHON_UNAVAILABLE');
  });

  test('unknown errors are passed to next() for the global error handler', async () => {
    const { getForecast } = createForecastController({
      runForecast: mockForecast(() => { throw new Error('unexpected'); }),
    });
    const res = makeRes();
    const next = makeNext();
    await getForecast({ body: { commodity: 'Onion', state: 'X', district: 'Y', market: 'Z' } }, res, next);
    assert.equal(res.statusCode, 200); // not answered by controller
    assert.equal(next.calls.length, 1);
    assert.equal(next.calls[0].err.message, 'unexpected');
  });
});

//__SPLIT2__


describe('forecastRoutes wiring (real Express app, mock controller)', () => {
  const servers = [];
  after(() => {
    // Close every server opened during this suite so the process can exit.
    while (servers.length) {
      try { servers.pop().close(); } catch (_) { /* already closed */ }
    }
  });

  // Spin up an ephemeral Express app with a mock controller, call it, then
  // tear the server down so the event loop has no lingering handles.
  async function withServer(controller, fn) {
    const app = express();
    app.use(express.json());
    app.use('/api/forecast', createForecastRoutes({ controller }));
    const srv = app.listen(0);
    servers.push(srv);
    try {
      await fn(srv.address().port);
    } finally {
      try { srv.close(); } catch (_) { /* ignore */ }
      const idx = servers.indexOf(srv);
      if (idx !== -1) servers.splice(idx, 1);
    }
  }

  test('POST /api/forecast returns 401 without a token', async () => {
    // Real protect middleware (no mock) asserts 401 when no token is sent.
    await withServer(null, async (port) => {
      const resp = await fetch(`http://127.0.0.1:${port}/api/forecast`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          commodity: 'Onion', state: 'Maharashtra', district: 'Pune',
          market: 'Pune Pimpri',
        }),
      });
      await resp.body?.cancel?.();
      assert.equal(resp.status, 401, 'missing token must be rejected with 401');
    });
  });

  test('POST /api/forecast returns 200 with a valid token', async () => {
    // Substitute the auth middleware so the protected route is reached
    // without a real JWT. The mock stamps req.user then calls next().
    const auth = require('../middleware/authMiddleware');
    const origProtect = auth.protect;
    auth.protect = (req, _res, next) => { req.user = { id: 'test-user' }; next(); };
    try {
      const controller = {
        getForecast: async (req, res) => res.status(200).json(STALE_OK),
      };
      await withServer(controller, async (port) => {
        const resp = await fetch(`http://127.0.0.1:${port}/api/forecast`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            commodity: 'Onion', state: 'Maharashtra', district: 'Pune',
            market: 'Pune Pimpri',
          }),
        });
        const body = await resp.json();
        assert.equal(resp.status, 200);
        assert.equal(body.freshness.forecast_is_current, false);
        assert.equal(body.demand_pressure.disclaimer, 'PROXY');
        // Summary passes through from the forecasting backend.
        assert.equal(typeof body.summary, 'string');
        assert.ok(body.summary.length > 0);
      });
    } finally {
      auth.protect = origProtect;
    }
  });

  test('POST /api/forecast succeeds even when summary is null', async () => {
    // Simulates a summarizer failure in the Python backend: the forecast
    // result still returns with summary set to null instead of a 5xx.
    const auth = require('../middleware/authMiddleware');
    const origProtect = auth.protect;
    auth.protect = (req, _res, next) => { req.user = { id: 'test-user' }; next(); };
    try {
      const NO_SUMMARY = { ...STALE_OK, summary: null };
      const controller = {
        getForecast: async (req, res) => res.status(200).json(NO_SUMMARY),
      };
      await withServer(controller, async (port) => {
        const resp = await fetch(`http://127.0.0.1:${port}/api/forecast`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            commodity: 'Onion', state: 'Maharashtra', district: 'Pune',
            market: 'Pune Pimpri',
          }),
        });
        const body = await resp.json();
        assert.equal(resp.status, 200);
        assert.equal(body.summary, null);
        // Structured forecast data is still present.
        assert.equal(body.freshness.forecast_is_current, false);
      });
    } finally {
      auth.protect = origProtect;
    }
  });
});