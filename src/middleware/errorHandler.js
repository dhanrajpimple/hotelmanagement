const logger = require('../config/logger');

/**
 * Central error handler. Must be the last middleware registered in app.js.
 * Maps PostgreSQL error codes to meaningful HTTP status codes.
 */
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  logger.error(err.message, { code: err.code, stack: err.stack });

  // PostgreSQL-specific error codes
  const pgErrorMap = {
    '23505': { status: 409, message: err.detail || 'A record with this value already exists.' },
    '23503': { status: 404, message: err.detail || 'Referenced record does not exist.' },
    '23514': { status: 400, message: err.detail || 'Value violates a check constraint.' },
    '22P02': { status: 400, message: 'Invalid input syntax — check your request body types.' },
  };

  if (err.code && pgErrorMap[err.code]) {
    const mapped = pgErrorMap[err.code];
    return res.status(mapped.status).json({
      error: true,
      message: mapped.message,
      status: mapped.status,
    });
  }

  // Application-level errors thrown with an explicit statusCode
  if (err.statusCode) {
    return res.status(err.statusCode).json({
      error: true,
      message: err.message,
      status: err.statusCode,
    });
  }

  // Fallback: unexpected server error
  return res.status(500).json({
    error: true,
    message: 'An unexpected internal server error occurred.',
    status: 500,
  });
}

module.exports = errorHandler;
