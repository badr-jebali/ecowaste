const categoriesService = require('../services/categories.service');
const { sendSuccess } = require('../utils/response');

const isAdmin = (req) => req.user.role.name === 'ADMIN';

const list = async (req, res) => {
  const { items, meta } = await categoriesService.list(req.validated.query, isAdmin(req));
  return sendSuccess(res, items, 'OK', 200, meta);
};

const get = async (req, res) => {
  const category = await categoriesService.getById(req.validated.params.id, isAdmin(req));
  return sendSuccess(res, { category }, 'OK');
};

const create = async (req, res) => {
  const category = await categoriesService.create(req.validated.body, req.file?.filename);
  return sendSuccess(res, { category }, 'Category created successfully', 201);
};

const update = async (req, res) => {
  const category = await categoriesService.update(req.validated.params.id, req.validated.body, req.file?.filename);
  return sendSuccess(res, { category }, 'Category updated successfully');
};

const remove = async (req, res) => {
  const result = await categoriesService.remove(req.validated.params.id);
  return sendSuccess(res, result, result.deactivated ? 'Category deactivated (referenced by reports)' : 'Category deleted');
};

module.exports = { list, get, create, update, remove };
