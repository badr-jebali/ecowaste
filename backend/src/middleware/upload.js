const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/environment');
const ApiError = require('../utils/ApiError');

// Ensure the upload directory exists.
fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });

// Allowed image types and their canonical extension.
const ALLOWED_MIME = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const FILE_NAME_RE = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, env.UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}${ALLOWED_MIME[file.mimetype]}`),
});

const fileFilter = (req, file, cb) => {
  if (!ALLOWED_MIME[file.mimetype]) {
    cb(
      new ApiError(422, 'Unsupported image type. Allowed types: JPEG, PNG, WEBP', [
        { field: file.fieldname, message: 'Unsupported image type. Allowed types: JPEG, PNG, WEBP' },
      ])
    );
    return;
  }
  cb(null, true);
};

/** Single image in field `image` (categories, campaigns). Works for JSON requests too. */
const uploadSingleImage = multer({
  storage,
  fileFilter,
  limits: { fileSize: env.MAX_FILE_SIZE, files: 1 },
}).single('image');

/** Report photos: 1-3 files in field `images`. */
const uploadReportImages = multer({
  storage,
  fileFilter,
  limits: { fileSize: env.MAX_FILE_SIZE, files: 3 },
}).fields([{ name: 'images', maxCount: 3 }]);

/** Collect all files multer stored on the request. */
const getUploadedFiles = (req) => {
  const files = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) {
    files.push(...req.files);
  } else if (req.files && typeof req.files === 'object') {
    Object.values(req.files).forEach((list) => files.push(...list));
  }
  return files;
};

const safeUnlink = (filePath) => {
  try {
    fs.unlinkSync(filePath);
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('Failed to delete upload:', err.message);
  }
};

/** Delete every file uploaded with this request (used when a request fails). */
const cleanupUploaded = (req) => {
  getUploadedFiles(req).forEach((file) => safeUnlink(file.path));
};

/** Delete a stored upload by filename (used when an image is replaced/removed). */
const deleteUploadByFilename = (filename) => {
  if (!filename || !FILE_NAME_RE.test(filename)) return;
  safeUnlink(path.join(env.UPLOAD_DIR, filename));
};

/** Resolve an API `imageUrl` value (e.g. `/api/v1/files/<uuid>.png`) to the stored filename. */
const imagePathFromUrl = (value) => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const match = /^\/api\/v1\/files\/([0-9a-f-]{36}\.(?:jpg|png|webp))$/.exec(String(value).trim());
  if (!match) {
    throw new ApiError(422, 'imageUrl must be a file path returned by the upload endpoint', [
      { field: 'imageUrl', message: 'Invalid imageUrl' },
    ]);
  }
  return match[1];
};

module.exports = {
  ALLOWED_MIME,
  FILE_NAME_RE,
  uploadSingleImage,
  uploadReportImages,
  getUploadedFiles,
  cleanupUploaded,
  deleteUploadByFilename,
  imagePathFromUrl,
};
