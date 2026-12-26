const statisticsService = require('../services/statistics.service');
const { sendSuccess } = require('../utils/response');

const dashboard = async (req, res) => {
  const stats = await statisticsService.dashboard();
  return sendSuccess(res, stats, 'OK');
};

const citizen = async (req, res) => {
  const stats = await statisticsService.citizen(req.user.id);
  return sendSuccess(res, stats, 'OK');
};

module.exports = { dashboard, citizen };
