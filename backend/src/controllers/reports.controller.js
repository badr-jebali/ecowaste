const reportsService = require('../services/reports.service');
const { sendSuccess } = require('../utils/response');

const create = async (req, res) => {
  const files = req.files && Array.isArray(req.files.images) ? req.files.images : [];
  const report = await reportsService.create(req.validated.body, files, req.user);
  return sendSuccess(res, { report }, 'Report submitted successfully', 201);
};

const list = async (req, res) => {
  const { items, meta } = await reportsService.list(req.validated.query, req.user);
  return sendSuccess(res, items, 'OK', 200, meta);
};

const get = async (req, res) => {
  const report = await reportsService.getById(req.validated.params.id, req.user);
  return sendSuccess(res, { report }, 'OK');
};

const updateStatus = async (req, res) => {
  const report = await reportsService.updateStatus(req.validated.params.id, req.validated.body, req.user);
  return sendSuccess(res, { report }, 'Report status updated successfully');
};

module.exports = { create, list, get, updateStatus };
