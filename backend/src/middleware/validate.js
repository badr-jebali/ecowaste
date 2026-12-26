const { ZodError } = require('zod');
const ApiError = require('../utils/ApiError');
const { cleanupUploaded } = require('./upload');

const formatIssues = (issues) =>
  issues.map((issue) => ({
    field: issue.path.length ? issue.path.join('.') : 'body',
    message: issue.message,
  }));

/**
 * Validate request parts against Zod schemas and expose the parsed values on `req.validated`.
 * On failure, any files already written by multer are removed.
 *
 * @param {{ params?: import('zod').ZodTypeAny, query?: import('zod').ZodTypeAny, body?: import('zod').ZodTypeAny }} schemas
 */
const validate = (schemas) => (req, res, next) => {
  try {
    const validated = {};
    if (schemas.params) validated.params = schemas.params.parse(req.params);
    if (schemas.query) validated.query = schemas.query.parse(req.query);
    if (schemas.body) validated.body = schemas.body.parse(req.body ?? {});
    req.validated = validated;
    return next();
  } catch (err) {
    cleanupUploaded(req);
    if (err instanceof ZodError) {
      return next(new ApiError(422, 'Validation failed', formatIssues(err.issues)));
    }
    return next(err);
  }
};

module.exports = validate;
