const multer = require('multer');
const { Prisma } = require('@prisma/client');
const ApiError = require('../utils/ApiError');
const env = require('../config/environment');
const { cleanupUploaded } = require('./upload');

const notFound = (req, res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  // Remove any files uploaded as part of a failed request.
  cleanupUploaded(req);

  let status = 500;
  let message = 'Internal server error';
  let errors;

  if (err instanceof ApiError) {
    status = err.statusCode;
    message = err.message;
    errors = err.errors;
  } else if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      status = 413;
      message = `Image too large (max ${env.MAX_FILE_SIZE_MB} MB)`;
    } else if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
      status = 422;
      message = 'Too many files or unexpected file field';
      errors = [{ field: err.field || 'image', message }];
    } else {
      status = 400;
      message = err.message;
    }
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      status = 409;
      message = 'A record with this value already exists';
    } else if (err.code === 'P2025') {
      status = 404;
      message = 'Resource not found';
    } else if (err.code === 'P2003') {
      status = 400;
      message = 'Invalid reference to a related resource';
    } else if (err.code === 'P2000') {
      status = 422;
      message = 'A value is too long for its field';
    } else {
      status = 400;
      message = 'Database request could not be processed';
    }
  } else if (err instanceof Prisma.PrismaClientValidationError) {
    status = 400;
    message = 'Invalid data supplied';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Request body is too large';
  } else if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    status = 400;
    message = 'Invalid JSON body';
  } else {
    console.error('Unhandled error:', err);
  }

  const body = { success: false, message };
  if (errors && errors.length) body.errors = errors;
  return res.status(status).json(body);
};

module.exports = { notFound, errorHandler };
