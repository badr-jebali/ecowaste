const objectivesService = require('../services/objectives.service');
const { sendSuccess } = require('../utils/response');

const list = async (req, res) => {
  const objectives = await objectivesService.list();
  return sendSuccess(res, objectives, 'OK');
};

const get = async (req, res) => {
  const objective = await objectivesService.getById(req.validated.params.id);
  return sendSuccess(res, { objective }, 'OK');
};

const create = async (req, res) => {
  const objective = await objectivesService.create(req.validated.body, req.user.id);
  return sendSuccess(res, { objective }, 'Environmental objective created successfully', 201);
};

const update = async (req, res) => {
  const objective = await objectivesService.update(req.validated.params.id, req.validated.body);
  return sendSuccess(res, { objective }, 'Environmental objective updated successfully');
};

const remove = async (req, res) => {
  const result = await objectivesService.remove(req.validated.params.id);
  return sendSuccess(res, result, 'Environmental objective deleted');
};

const addIndicator = async (req, res) => {
  const indicator = await objectivesService.addIndicator(req.validated.params.objectiveId, req.validated.body);
  return sendSuccess(res, { indicator }, 'Indicator created successfully', 201);
};

const updateIndicator = async (req, res) => {
  const indicator = await objectivesService.updateIndicator(req.validated.params.id, req.validated.body);
  return sendSuccess(res, { indicator }, 'Indicator updated successfully');
};

const removeIndicator = async (req, res) => {
  const result = await objectivesService.removeIndicator(req.validated.params.id);
  return sendSuccess(res, result, 'Indicator deleted');
};

module.exports = { list, get, create, update, remove, addIndicator, updateIndicator, removeIndicator };
