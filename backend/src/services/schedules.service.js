const prisma = require('../config/database');
const ApiError = require('../utils/ApiError');
const { scheduleDTO } = require('../utils/serializers');
const { buildMeta } = require('../utils/response');
const { toDateOnly, formatDateOnly, todayDateOnly } = require('../utils/dates');
const notificationsService = require('./notifications.service');

const scheduleInclude = { wasteCategory: true };

const assertCategoryActive = async (wasteCategoryId) => {
  if (wasteCategoryId === undefined || wasteCategoryId === null) return;
  const category = await prisma.wasteCategory.findUnique({ where: { id: wasteCategoryId } });
  if (!category || !category.isActive) throw new ApiError(400, 'Waste category not found or inactive');
};

const assertTimes = (startTime, endTime) => {
  if (startTime >= endTime) {
    throw new ApiError(422, 'Validation failed', [{ field: 'endTime', message: 'endTime must be after startTime' }]);
  }
};

const list = async ({ page, limit, from, to, area, categoryId, status, upcoming, search }) => {
  const where = {};
  if (from || to) {
    where.collectionDate = {};
    if (from) where.collectionDate.gte = toDateOnly(from);
    if (to) where.collectionDate.lte = toDateOnly(to);
  }
  if (area) where.area = { contains: area };
  if (categoryId) where.wasteCategoryId = categoryId;
  if (status) where.status = status;
  if (upcoming === true) {
    where.collectionDate = { ...(where.collectionDate || {}), gte: toDateOnly(todayDateOnly()) };
    where.status = 'SCHEDULED';
  }
  if (search) {
    where.OR = [
      { title: { contains: search } },
      { area: { contains: search } },
      { notes: { contains: search } },
    ];
  }

  const [total, schedules] = await Promise.all([
    prisma.collectionSchedule.count({ where }),
    prisma.collectionSchedule.findMany({
      where,
      include: scheduleInclude,
      orderBy: [{ collectionDate: 'asc' }, { startTime: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
  return { items: schedules.map(scheduleDTO), meta: buildMeta(total, page, limit) };
};

const getById = async (id) => {
  const schedule = await prisma.collectionSchedule.findUnique({ where: { id }, include: scheduleInclude });
  if (!schedule) throw new ApiError(404, 'Collection schedule not found');
  return scheduleDTO(schedule);
};

const notifyCitizens = (action, schedule) => {
  const date = formatDateOnly(schedule.collectionDate);
  if (action === 'cancelled') {
    return notificationsService.notifyCitizens({
      title: 'Collection schedule cancelled',
      message: `${schedule.title} (${schedule.area}) on ${date} has been cancelled.`,
      type: 'SCHEDULE',
    });
  }
  if (action === 'created') {
    return notificationsService.notifyCitizens({
      title: 'New collection schedule',
      message: `${schedule.title} — ${schedule.area} on ${date} from ${schedule.startTime} to ${schedule.endTime}`,
      type: 'SCHEDULE',
    });
  }
  return notificationsService.notifyCitizens({
    title: 'Collection schedule updated',
    message: `${schedule.title} — ${schedule.area} on ${date} from ${schedule.startTime} to ${schedule.endTime}`,
    type: 'SCHEDULE',
  });
};

const create = async (data, userId) => {
  await assertCategoryActive(data.wasteCategoryId);
  const schedule = await prisma.collectionSchedule.create({
    data: {
      title: data.title,
      area: data.area,
      collectionDate: toDateOnly(data.collectionDate),
      startTime: data.startTime,
      endTime: data.endTime,
      wasteCategoryId: data.wasteCategoryId ?? null,
      notes: data.notes ?? null,
      status: 'SCHEDULED',
      createdById: userId,
    },
    include: scheduleInclude,
  });
  await notifyCitizens('created', schedule);
  return scheduleDTO(schedule);
};

const update = async (id, data) => {
  const existing = await prisma.collectionSchedule.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Collection schedule not found');

  if (data.wasteCategoryId !== undefined && data.wasteCategoryId !== existing.wasteCategoryId) {
    await assertCategoryActive(data.wasteCategoryId);
  }

  const startTime = data.startTime ?? existing.startTime;
  const endTime = data.endTime ?? existing.endTime;
  assertTimes(startTime, endTime);

  const updateData = {};
  if (data.title !== undefined) updateData.title = data.title;
  if (data.area !== undefined) updateData.area = data.area;
  if (data.collectionDate !== undefined) updateData.collectionDate = toDateOnly(data.collectionDate);
  if (data.startTime !== undefined) updateData.startTime = data.startTime;
  if (data.endTime !== undefined) updateData.endTime = data.endTime;
  if (data.wasteCategoryId !== undefined) updateData.wasteCategoryId = data.wasteCategoryId ?? null;
  if (data.notes !== undefined) updateData.notes = data.notes ?? null;
  if (data.status !== undefined) updateData.status = data.status;

  const schedule = await prisma.collectionSchedule.update({ where: { id }, data: updateData, include: scheduleInclude });

  if (schedule.status === 'CANCELLED') {
    await notifyCitizens('cancelled', schedule);
  } else {
    await notifyCitizens('updated', schedule);
  }
  return scheduleDTO(schedule);
};

/** DELETE cancels the schedule (keeps history) and informs citizens. */
const cancel = async (id) => {
  const existing = await prisma.collectionSchedule.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Collection schedule not found');
  if (existing.status === 'CANCELLED') {
    const schedule = await prisma.collectionSchedule.findUnique({ where: { id }, include: scheduleInclude });
    return scheduleDTO(schedule);
  }
  const schedule = await prisma.collectionSchedule.update({
    where: { id },
    data: { status: 'CANCELLED' },
    include: scheduleInclude,
  });
  await notifyCitizens('cancelled', schedule);
  return scheduleDTO(schedule);
};

module.exports = { list, getById, create, update, cancel };
