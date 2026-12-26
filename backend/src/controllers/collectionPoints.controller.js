const collectionPointsService = require('../services/collectionPoints.service');
const { sendSuccess } = require('../utils/response');

const isAdmin = (req) => req.user.role.name === 'ADMIN';

const list = async (req, res) => {
  const { items, meta } = await collectionPointsService.list(req.validated.query, isAdmin(req));
  return sendSuccess(res, items, 'OK', 200, meta);
};

const get = async (req, res) => {
  const collectionPoint = await collectionPointsService.getById(req.validated.params.id, isAdmin(req));
  return sendSuccess(res, { collectionPoint }, 'OK');
};

const create = async (req, res) => {
  const collectionPoint = await collectionPointsService.create(req.validated.body);
  return sendSuccess(res, { collectionPoint }, 'Collection point created successfully', 201);
};

const update = async (req, res) => {
  const collectionPoint = await collectionPointsService.update(req.validated.params.id, req.validated.body);
  return sendSuccess(res, { collectionPoint }, 'Collection point updated successfully');
};

const remove = async (req, res) => {
  const result = await collectionPointsService.remove(req.validated.params.id);
  return sendSuccess(res, result, 'Collection point deleted');
};

module.exports = { list, get, create, update, remove };
