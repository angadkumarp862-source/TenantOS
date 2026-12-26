const env = require('../config/env');

const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let code = err.code || 'INTERNAL_ERROR';
  let message = err.message || 'Internal server error';
  let details = err.details || null;

  // Mongoose invalid ObjectId
  if (err.name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_ID';
    message = `Invalid value for ${err.path}`;
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    statusCode = 409;
    code = 'DUPLICATE_RESOURCE';
    const fields = Object.keys(err.keyPattern || {});
    message = fields.length
      ? `A record with that ${fields.join(', ')} already exists`
      : 'Duplicate resource already exists';
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    details = Object.values(err.errors || {}).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    message = details[0]?.message || 'Validation failed';
  }

  // JWT errors
  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    code = 'TOKEN_EXPIRED';
    message = 'Access token has expired. Please refresh your session.';
  } else if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    code = 'INVALID_TOKEN';
    message = 'Invalid authentication token.';
  }

  // CORS errors
  if (message.startsWith('CORS policy blocked origin')) {
    statusCode = 403;
    code = 'CORS_BLOCKED';
  }

  // Hide unexpected internal details in production
  if (statusCode === 500 && env.isProduction) {
    message = 'Internal server error';
    details = null;
  }

  if (!env.isTest && statusCode >= 500) {
    console.error(`[Error ${statusCode}] ${req.method} ${req.originalUrl} ->`, err.message);
  }

  const payload = {
    success: false,
    error: {
      code,
      message,
    },
  };
  if (details) {
    payload.error.details = details;
  }

  res.status(statusCode).json(payload);
};

module.exports = errorHandler;
