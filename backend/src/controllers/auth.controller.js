const authService = require('../services/auth.service');
const { sendSuccess } = require('../utils/response');

const register = async (req, res) => {
  const result = await authService.register(req.validated.body);
  return sendSuccess(res, result, 'Account created successfully', 201);
};

const login = async (req, res) => {
  const result = await authService.login(req.validated.body);
  return sendSuccess(res, result, 'Logged in successfully');
};

const me = async (req, res) => {
  const user = await authService.me(req.user.id);
  return sendSuccess(res, { user }, 'OK');
};

// Stateless JWT: the client discards the token.
const logout = async (req, res) => sendSuccess(res, {}, 'Logged out successfully');

module.exports = { register, login, me, logout };
