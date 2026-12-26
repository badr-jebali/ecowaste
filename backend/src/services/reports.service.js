const prisma = require('../config/database');
const ApiError = require('../utils/ApiError');
const { reportListDTO, reportDetailDTO } = require('../utils/serializers');
const { buildMeta } = require('../utils/response');
const { startOfDay, endOfDay } = require('../utils/dates');
const notificationsService = require('./notifications.service');

const reportInclude = {
  category: true,
  citizen: true,
  assignedOperator: true,
  images: { orderBy: { id: 'asc' } },
};

/** Allowed admin status transitions for a report (see docs/API.md). */
const REPORT_TRANSITIONS = {
  PENDING: ['UNDER_REVIEW', 'VALIDATED', 'REJECTED'],
  UNDER_REVIEW: ['VALIDATED', 'REJECTED'],
  VALIDATED: ['ASSIGNED', 'REJECTED'],
  ASSIGNED: ['IN_PROGRESS'],
  IN_PROGRESS: ['RESOLVED'],
  RESOLVED: [],
  REJECTED: [],
};

const STATUS_NOTIFICATIONS = {
  UNDER_REVIEW: ['Report under review', (id) => `Your report #${id} is being reviewed.`],
  VALIDATED: ['Report validated', (id) => `Your report #${id} has been validated.`],
  IN_PROGRESS: ['Intervention started', (id) => `Work on report #${id} has started.`],
  RESOLVED: ['Report resolved', (id) => `Your report #${id} has been resolved. Thank you for your contribution.`],
};

/** Latest non-cancelled intervention of a report, or null. */
const pickIntervention = (interventions = []) => interventions.find((i) => i.status !== 'CANCELLED') || null;

const create = async (data, files, user) => {
  if (!files || files.length === 0) {
    throw new ApiError(422, 'Validation failed', [
      { field: 'images', message: 'At least one image is required (1 to 3 images)' },
    ]);
  }
  if (files.length > 3) {
    throw new ApiError(422, 'Validation failed', [
      { field: 'images', message: 'At most 3 images are allowed' },
    ]);
  }

  const category = await prisma.wasteCategory.findUnique({ where: { id: data.categoryId } });
  if (!category || !category.isActive) {
    throw new ApiError(400, 'Selected waste category does not exist or is inactive');
  }

  const report = await prisma.report.create({
    data: {
      description: data.description ?? null,
      categoryId: category.id,
      citizenId: user.id,
      latitude: data.latitude,
      longitude: data.longitude,
      status: 'PENDING',
      images: {
        create: files.map((file) => ({
          filePath: file.filename,
          originalName: (file.originalname || 'photo').slice(0, 255),
          mimeType: file.mimetype,
          sizeBytes: file.size,
        })),
      },
    },
    include: reportInclude,
  });

  await notificationsService.notifyRole('ADMIN', {
    title: `New waste report #${report.id}`,
    message: `${user.firstName} ${user.lastName} reported ${category.name} waste.`,
    type: 'REPORT',
  });

  return reportDetailDTO(report, null);
};

const list = async ({ page, limit, status, categoryId, search, from, to }, currentUser) => {
  const AND = [];
  if (status) AND.push({ status });
  if (categoryId) AND.push({ categoryId });
  if (from || to) {
    const createdAt = {};
    if (from) createdAt.gte = startOfDay(from);
    if (to) createdAt.lte = endOfDay(to);
    AND.push({ createdAt });
  }
  if (search) {
    const OR = [
      { description: { contains: search } },
      { citizen: { firstName: { contains: search } } },
      { citizen: { lastName: { contains: search } } },
      { citizen: { email: { contains: search } } },
    ];
    if (/^\d+$/.test(search)) OR.push({ id: Number(search) });
    AND.push({ OR });
  }

  const role = currentUser.role.name;
  if (role === 'CITIZEN') {
    AND.push({ citizenId: currentUser.id });
  } else if (role === 'OPERATOR') {
    AND.push({
      OR: [
        { assignedOperatorId: currentUser.id },
        { interventions: { some: { operatorId: currentUser.id } } },
      ],
    });
  }

  const where = AND.length ? { AND } : {};
  const [total, reports] = await Promise.all([
    prisma.report.count({ where }),
    prisma.report.findMany({
      where,
      include: reportInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items: reports.map(reportListDTO), meta: buildMeta(total, page, limit) };
};

const findDetail = async (id) => {
  const report = await prisma.report.findUnique({
    where: { id },
    include: {
      ...reportInclude,
      interventions: {
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: { operator: true },
      },
    },
  });
  if (!report) throw new ApiError(404, 'Report not found');
  return report;
};

const canAccess = (report, user) => {
  const role = user.role.name;
  if (role === 'ADMIN') return true;
  if (role === 'CITIZEN') return report.citizenId === user.id;
  if (role === 'OPERATOR') {
    return (
      report.assignedOperatorId === user.id ||
      report.interventions.some((intervention) => intervention.operatorId === user.id)
    );
  }
  return false;
};

const getById = async (id, currentUser) => {
  const report = await findDetail(id);
  if (!canAccess(report, currentUser)) throw new ApiError(404, 'Report not found');
  return reportDetailDTO(report, pickIntervention(report.interventions));
};

const updateStatus = async (id, { status, note }, adminUser) => {
  const report = await findDetail(id);
  const allowed = REPORT_TRANSITIONS[report.status] || [];
  if (!allowed.includes(status)) {
    throw new ApiError(400, `Invalid status transition from ${report.status} to ${status}`);
  }

  const trimmedNote = note ? note.trim() : '';
  if (status === 'REJECTED' && !trimmedNote) {
    throw new ApiError(422, 'Validation failed', [
      { field: 'note', message: 'A rejection note is required' },
    ]);
  }

  const activeInterventions = report.interventions.filter((i) => ['PLANNED', 'IN_PROGRESS'].includes(i.status));
  const latestNonCancelled = pickIntervention(report.interventions);
  const updateData = { status };
  let syncInterventionId = null;

  if (status === 'ASSIGNED') {
    if (!activeInterventions.length) {
      throw new ApiError(400, 'Assign an intervention to the report before marking it as assigned');
    }
    updateData.assignedOperatorId = activeInterventions[0].operatorId;
  }
  if (status === 'IN_PROGRESS') {
    if (!activeInterventions.length) throw new ApiError(400, 'No active intervention found for this report');
    if (latestNonCancelled && latestNonCancelled.status === 'PLANNED') syncInterventionId = latestNonCancelled.id;
  }
  if (status === 'RESOLVED') {
    if (!latestNonCancelled || latestNonCancelled.status !== 'COMPLETED') {
      throw new ApiError(400, 'The intervention must be completed before resolving the report');
    }
  }
  if (trimmedNote) updateData.adminNote = trimmedNote;

  const operations = [];
  if (syncInterventionId) {
    operations.push(
      prisma.intervention.update({ where: { id: syncInterventionId }, data: { status: 'IN_PROGRESS' } })
    );
  }
  operations.push(prisma.report.update({ where: { id }, data: updateData }));
  await prisma.$transaction(operations);

  if (status === 'REJECTED') {
    await notificationsService.createNotification(report.citizenId, {
      title: 'Report rejected',
      message: `Your report #${id} was rejected: ${trimmedNote}`,
      type: 'REPORT',
    });
  } else if (STATUS_NOTIFICATIONS[status]) {
    const [title, buildMessage] = STATUS_NOTIFICATIONS[status];
    await notificationsService.createNotification(report.citizenId, {
      title,
      message: buildMessage(id),
      type: 'REPORT',
    });
  }

  return getById(id, adminUser);
};

module.exports = { create, list, getById, updateStatus, REPORT_TRANSITIONS };
