const path = require('path');
const env = require('../config/environment');
const ApiError = require('../utils/ApiError');
const { FILE_NAME_RE } = require('../middleware/upload');

/** GET /api/v1/files/:filename — authenticated access to uploaded images. */
const serve = (req, res, next) => {
  const { filename } = req.params;
  if (!FILE_NAME_RE.test(filename)) return next(new ApiError(404, 'File not found'));

  res.setHeader('Cache-Control', 'private, max-age=3600');
  return res.sendFile(path.join(env.UPLOAD_DIR, filename), (err) => {
    if (!err) return;
    if (err.code === 'ENOENT' || err.status === 404) return next(new ApiError(404, 'File not found'));
    return next(err);
  });
};

module.exports = { serve };
