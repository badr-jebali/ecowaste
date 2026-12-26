const interventionsService = require('../services/interventions.service');
const { sendSuccess } = require('../utils/response');

const list = async (req, res) => {
  const { items, meta } = await interventionsService.list(req.validated.query, req.user);
  return sendSuccess(res, items, 'OK', 200, meta);
};

const get = async (req, res) => {
  const intervention = await interventionsService.getById(req.validated.params.id, req.user);
  return sendSuccess(res, { intervention }, 'OK');
};

const create = async (req, res) => {
  const intervention = await interventionsService.create(req.validated.body, req.user);
  return sendSuccess(res, { intervention }, 'Intervention created and operator assigned', 201);
};

const update = async (req, res) => {
  const intervention = await interventionsService.update(req.validated.params.id, req.validated.body, req.user);
  return sendSuccess(res, { intervention }, 'Intervention updated successfully');
};

const updateStatus = async (req, res) => {
  const intervention = await interventionsService.updateStatus(req.validated.params.id, req.validated.body, req.user);
  return sendSuccess(res, { intervention }, 'Intervention status updated successfully');
};

const addNote = async (req, res) => {
  const intervention = await interventionsService.addNote(req.validated.params.id, req.validated.body.notes, req.user);
  return sendSuccess(res, { intervention }, 'Note added to intervention');
};

const cancel = async (req, res) => {
  const intervention = await interventionsService.cancel(req.validated.params.id, req.user);
  return sendSuccess(res, { intervention }, 'Intervention cancelled');
};

module.exports = { list, get, create, update, updateStatus, addNote, cancel };
