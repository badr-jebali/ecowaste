const campaignsService = require('../services/campaigns.service');
const { sendSuccess } = require('../utils/response');

const list = async (req, res) => {
  const { items, meta } = await campaignsService.list(req.validated.query, req.user);
  return sendSuccess(res, items, 'OK', 200, meta);
};

const get = async (req, res) => {
  const campaign = await campaignsService.getById(req.validated.params.id, req.user);
  return sendSuccess(res, { campaign }, 'OK');
};

const create = async (req, res) => {
  const campaign = await campaignsService.create(req.validated.body, req.file?.filename, req.user.id);
  return sendSuccess(res, { campaign }, 'Campaign created successfully', 201);
};

const update = async (req, res) => {
  const campaign = await campaignsService.update(req.validated.params.id, req.validated.body, req.file?.filename, req.user.id);
  return sendSuccess(res, { campaign }, 'Campaign updated successfully');
};

const deactivate = async (req, res) => {
  const campaign = await campaignsService.deactivate(req.validated.params.id, req.user.id);
  return sendSuccess(res, { campaign }, 'Campaign deactivated');
};

const join = async (req, res) => {
  const result = await campaignsService.join(req.validated.params.id, req.user);
  return sendSuccess(res, result, result.alreadyJoined ? 'You already participate in this campaign' : 'You joined the campaign');
};

const listParticipants = async (req, res) => {
  const { items, meta } = await campaignsService.listParticipants(req.validated.params.id, req.validated.query);
  return sendSuccess(res, items, 'OK', 200, meta);
};

module.exports = { list, get, create, update, deactivate, join, listParticipants };
