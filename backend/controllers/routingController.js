const path = require('path');
const { spawn } = require('child_process');

const ROUTING_DIR = path.join(__dirname, '..', 'routing');
const PYTHON_SCRIPT = 'pickup_route_optimizer.py';

const PYTHON_COMMAND =
  process.env.PYTHON_BIN
  || (process.platform === 'win32' ? 'python' : 'python3');

function runRoutingOptimizer(mode, scenario = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      PYTHON_COMMAND,
      [
        PYTHON_SCRIPT,
        '--mode',
        mode,
        '--json',
        '--stdin',
      ],
      {
        cwd: ROUTING_DIR,
        windowsHide: true,
      },
    );

    let stdout = '';
    let stderr = '';

    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error('Routing optimizer timed out.'));
    }, 120000);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });

    child.on('close', (code) => {
      clearTimeout(timeout);

      if (code !== 0) {
        return reject(
          new Error(
            stderr.trim()
              || `Routing optimizer exited with code ${code}`,
          ),
        );
      }

      try {
        const result = JSON.parse(stdout);
        resolve(result);
      } catch (err) {
        reject(
          new Error(
            `Routing optimizer returned invalid JSON. ${err.message}`,
          ),
        );
      }
    });

    child.stdin.write(JSON.stringify(scenario));
    child.stdin.end();
  });
}

async function optimizePickup(req, res, next) {
  try {
    const scenario =
      req.body && typeof req.body === 'object'
        ? req.body
        : {};

    const result = await runRoutingOptimizer(
      'pickup',
      scenario,
    );

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function optimizeDelivery(req, res, next) {
  try {
    const scenario =
      req.body && typeof req.body === 'object'
        ? req.body
        : {};

    const result = await runRoutingOptimizer(
      'delivery',
      scenario,
    );

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  runRoutingOptimizer,
  optimizePickup,
  optimizeDelivery,
};