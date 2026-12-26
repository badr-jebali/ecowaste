const prisma = require('../config/database');
const ApiError = require('../utils/ApiError');
const { notificationDTO } = require('../utils/serializers');
const { buildMeta } = require('../utils/response');

/** Create one notification for a user. */
const createNotification = (userId, { title, message, type = 'SYSTEM' }) =>
  prisma.notification.create({ data: { userId, title, message, type } });

/** Create the same notification for many users at once. */
const createNotificationsForUsers = async (userIds, { title, message, type = 'SYSTEM' }) => {
  if (!userIds.length) return 0;
  const result = await prisma.notification.createMany({
    data: userIds.map((userId) => ({ userId, title, message, type })),
  });
  return result.count;
};

/** Notify every active user holding the given role. */
const notifyRole = async (roleName, payload) => {
  const users = await prisma.user.findMany({
    where: { isActive: true, role: { name: roleName } },
    select: { id: true },
  });
  return createNotificationsForUsers(
    users.map((u) => u.id),
    payload
  );
};

/** Notify every active citizen (e.g. schedule changes). */
const notifyCitizens = (payload) => notifyRole('CITIZEN', payload);

const list = async (userId, { page, limit, unread }) => {
  const where = { userId, ...(unread ? { isRead: false } : {}) };
  const [total, items, unreadCount] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.notification.count({ where: { userId, isRead: false } }),
  ]);
  return {
    items: items.map(notificationDTO),
    meta: { ...buildMeta(total, page, limit), unreadCount },
  };
};

const markRead = async (id, userId) => {
  const notification = await prisma.notification.findFirst({ where: { id, userId } });
  if (!notification) throw new ApiError(404, 'Notification not found');
  const updated = notification.isRead
    ? notification
    : await prisma.notification.update({ where: { id }, data: { isRead: true } });
  return notificationDTO(updated);
};

const markAllRead = async (userId) => {
  const result = await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });
  return { updated: result.count };
};

const remove = async (id, userId) => {
  const notification = await prisma.notification.findFirst({ where: { id, userId } });
  if (!notification) throw new ApiError(404, 'Notification not found');
  await prisma.notification.delete({ where: { id } });
  return { deleted: true };
};

module.exports = {
  createNotification,
  createNotificationsForUsers,
  notifyRole,
  notifyCitizens,
  list,
  markRead,
  markAllRead,
  remove,
};
