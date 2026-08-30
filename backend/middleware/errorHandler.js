const path = require('path');

const errorHandler = (err, req, res, next) => {
  let statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  let message = err.message || 'Internal Server Error';

  // Detect Database / Network / Connection Failures
  const isDatabaseError =
    err.name === 'MongoServerError' ||
    err.name === 'MongoNetworkError' ||
    err.name === 'MongoServerSelectionError' ||
    err.name === 'MongoTimeoutError' ||
    err.name === 'MongooseError' ||
    (err.message && (
      err.message.toLowerCase().includes('connect') ||
      err.message.toLowerCase().includes('mongo') ||
      err.message.toLowerCase().includes('econnrefused')
    ));

  if (isDatabaseError) {
    statusCode = 503; // Service Unavailable
    message = 'Database or Network connection error. Unable to reach database.';
  }

  // Handle Mongoose Validation Error (e.g. invalid format or missing required field)
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(err.errors).map(val => val.message).join(', ');
  }

  // Handle Duplicate Key Error (E11000)
  if (err.code === 11000) {
    statusCode = 400;
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    const val = err.keyValue ? err.keyValue[field] : '';

    if (field === 'registrationNumber') {
      message = `FPO / Company Registration Number ("${val}") is already in use. Please enter a unique Registration Number.`;
    } else if (field === 'hubCode') {
      message = `Hub Code ("${val}") is already in use. Please enter a unique Hub Code.`;
    } else if (field === 'drivingLicenseNumber') {
      message = `Driving License Number ("${val}") is already registered.`;
    } else if (field === 'phone') {
      message = `Phone number ("${val}") is already registered.`;
    } else {
      message = `A record with this ${field} ("${val}") already exists in the database. Please enter a unique value.`;
    }
  }

  // If direct browser HTML request, redirect to error page
  if (req.accepts && req.accepts('html') && !req.path.startsWith('/api/')) {
    return res.status(statusCode).redirect('/error');
  }

  // Return clean JSON for API calls
  res.status(statusCode).json({
    success: false,
    isDatabaseError,
    message,
    redirectUrl: (isDatabaseError || statusCode >= 500) ? '/error' : undefined,
    stack: process.env.NODE_ENV === 'production' ? null : err.stack,
  });
};

module.exports = errorHandler;
