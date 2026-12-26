const { sendSuccess } = require('../utils/response');

/** GET /health and GET /api/v1/health */
const check = (req, res) =>
  sendSuccess(res, { status: 'ok', timestamp: new Date().toISOString() }, 'OK');

module.exports = { check };
