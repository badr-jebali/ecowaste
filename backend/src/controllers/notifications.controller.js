const notificationsService = require('../services/notifications.service');
const { sendSuccess } = require('../utils/response');

const list = async (req, res) => {
  const { items, meta } = await notificationsService.list(req.user.id, req.validated.query);
  return sendSuccess(res, items, 'OK', 200, meta);
};

const markRead = async (req, res) => {
  const notification = await notificationsService.markRead(req.validated.params.id, req.user.id);
  return sendSuccess(res, { notification }, 'Notification marked as read');
};

const markAllRead = async (req, res) => {
  const result = await notificationsService.markAllRead(req.user.id);
  return sendSuccess(res, result, 'All notifications marked as read');
};

const remove = async (req, res) => {
  const result = await notificationsService.remove(req.validated.params.id, req.user.id);
  return sendSuccess(res, result, 'Notification deleted');
};

module.exports = { list, markRead, markAllRead, remove };
