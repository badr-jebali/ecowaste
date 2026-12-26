const schedulesService = require('../services/schedules.service');
const { sendSuccess } = require('../utils/response');

const list = async (req, res) => {
  const { items, meta } = await schedulesService.list(req.validated.query);
  return sendSuccess(res, items, 'OK', 200, meta);
};

const get = async (req, res) => {
  const schedule = await schedulesService.getById(req.validated.params.id);
  return sendSuccess(res, { schedule }, 'OK');
};

const create = async (req, res) => {
  const schedule = await schedulesService.create(req.validated.body, req.user.id);
  return sendSuccess(res, { schedule }, 'Collection schedule created successfully', 201);
};

const update = async (req, res) => {
  const schedule = await schedulesService.update(req.validated.params.id, req.validated.body);
  return sendSuccess(res, { schedule }, 'Collection schedule updated successfully');
};

const cancel = async (req, res) => {
  const schedule = await schedulesService.cancel(req.validated.params.id);
  return sendSuccess(res, { schedule }, 'Collection schedule cancelled');
};

module.exports = { list, get, create, update, cancel };
