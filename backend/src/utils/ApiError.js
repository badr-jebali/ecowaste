class ApiError extends Error {
  /**
   * @param {number} statusCode HTTP status code
   * @param {string} message human readable message
   * @param {Array<{field?: string, message: string}>} [errors] optional field errors
   */
  constructor(statusCode, message, errors) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = true;
    Error.captureStackTrace?.(this, ApiError);
  }
}

module.exports = ApiError;
