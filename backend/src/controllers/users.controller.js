const usersService = require('../services/users.service');
const { sendSuccess } = require('../utils/response');

const list = async (req, res) => {
  const { items, meta } = await usersService.list(req.validated.query);
  return sendSuccess(res, items, 'OK', 200, meta);
};

const get = async (req, res) => {
  const user = await usersService.getById(req.validated.params.id);
  return sendSuccess(res, { user }, 'OK');
};

const create = async (req, res) => {
  const user = await usersService.createUser(req.validated.body);
  return sendSuccess(res, { user }, 'User created successfully', 201);
};

const update = async (req, res) => {
  const user = await usersService.updateUser(req.validated.params.id, req.validated.body, req.user);
  return sendSuccess(res, { user }, 'User updated successfully');
};

const deactivate = async (req, res) => {
  const user = await usersService.deactivateUser(req.validated.params.id, req.user);
  return sendSuccess(res, { user }, 'User deactivated successfully');
};

const getMe = async (req, res) => {
  const user = await usersService.getById(req.user.id);
  return sendSuccess(res, { user }, 'OK');
};

const updateMe = async (req, res) => {
  const user = await usersService.updateMe(req.user.id, req.validated.body);
  return sendSuccess(res, { user }, 'Profile updated successfully');
};

module.exports = { list, get, create, update, deactivate, getMe, updateMe };
