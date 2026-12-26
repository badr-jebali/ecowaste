const prisma = require('../config/database');
const ApiError = require('../utils/ApiError');
const { interventionDTO } = require('../utils/serializers');
const { buildMeta } = require('../utils/response');
const { toDateOnly, formatDateOnly } = require('../utils/dates');
const notificationsService = require('./notifications.service');

const interventionInclude = {
  operator: true,
  report: {
    include: {
      category: true,
      citizen: true,
      images: { orderBy: { id: 'asc' } },
    },
  },
};

/** Allowed intervention status transitions (see docs/API.md). */
const INTERVENTION_TRANSITIONS = {
  PLANNED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

const ACTIVE_STATUSES = ['PLANNED', 'IN_PROGRESS'];

const appendNote = (existing, note) => {
  const text = note ? note.trim() : '';
  if (!text) return existing ?? null;
  return existing ? `${existing}\n${text}` : text;
};

const validateOperator = async (operatorId) => {
  const operator = await prisma.user.findUnique({ where: { id: operatorId }, include: { role: true } });
  if (!operator || !operator.isActive || operator.role.name !== 'OPERATOR') {
    throw new ApiError(400, 'Assigned user is not an active field operator');
  }
  return operator;
};

const list = async ({ page, limit, status, operatorId, reportId, search }, currentUser) => {
  const where = {};
  if (status) where.status = status;
  if (reportId) where.reportId = reportId;
  if (currentUser.role.name === 'OPERATOR') {
    where.operatorId = currentUser.id; // operators only see their own interventions
  } else if (operatorId) {
    where.operatorId = operatorId;
  }
  if (search) {
    const OR = [
      { notes: { contains: search } },
      { operator: { firstName: { contains: search } } },
      { operator: { lastName: { contains: search } } },
    ];
    if (/^\d+$/.test(search)) {
      const numeric = Number(search);
      OR.push({ id: numeric }, { reportId: numeric });
    }
    where.OR = OR;
  }

  const [total, interventions] = await Promise.all([
    prisma.intervention.count({ where }),
    prisma.intervention.findMany({
      where,
      include: interventionInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items: interventions.map(interventionDTO), meta: buildMeta(total, page, limit) };
};

const getById = async (id, currentUser) => {
  const intervention = await prisma.intervention.findUnique({ where: { id }, include: interventionInclude });
  if (!intervention) throw new ApiError(404, 'Intervention not found');
  if (currentUser.role.name === 'OPERATOR' && intervention.operatorId !== currentUser.id) {
    throw new ApiError(403, 'You can only view interventions assigned to you');
  }
  return interventionDTO(intervention);
};

const create = async ({ reportId, operatorId, plannedDate, notes }, adminUser) => {
  const report = await prisma.report.findUnique({ where: { id: reportId } });
  if (!report) throw new ApiError(404, 'Report not found');
  if (report.status !== 'VALIDATED') {
    throw new ApiError(400, 'Report must be VALIDATED before assigning an intervention');
  }

  const operator = await validateOperator(operatorId);

  const existingActive = await prisma.intervention.findFirst({
    where: { reportId, status: { in: ACTIVE_STATUSES } },
  });
  if (existingActive) throw new ApiError(409, 'Report already has an active intervention');

  const intervention = await prisma.$transaction(async (tx) => {
    const created = await tx.intervention.create({
      data: {
        reportId,
        operatorId: operator.id,
        plannedDate: toDateOnly(plannedDate),
        status: 'PLANNED',
        notes: notes ?? null,
      },
    });
    await tx.report.update({
      where: { id: reportId },
      data: { status: 'ASSIGNED', assignedOperatorId: operator.id },
    });
    return tx.intervention.findUnique({ where: { id: created.id }, include: interventionInclude });
  });

  await notificationsService.createNotification(operator.id, {
    title: 'New intervention assigned',
    message: `Report #${reportId} — planned for ${plannedDate}`,
    type: 'INTERVENTION',
  });
  await notificationsService.createNotification(report.citizenId, {
    title: 'Operator assigned',
    message: `A field operator has been assigned to report #${reportId}.`,
    type: 'REPORT',
  });

  return interventionDTO(intervention);
};

const update = async (id, data, adminUser) => {
  const existing = await prisma.intervention.findUnique({
    where: { id },
    include: { report: true, operator: true },
  });
  if (!existing) throw new ApiError(404, 'Intervention not found');
  if (['COMPLETED', 'CANCELLED'].includes(existing.status)) {
    throw new ApiError(400, 'Cannot modify a completed or cancelled intervention');
  }

  const updateData = {};
  let newOperator = null;
  if (data.operatorId !== undefined && data.operatorId !== existing.operatorId) {
    newOperator = await validateOperator(data.operatorId);
    updateData.operatorId = newOperator.id;
  }
  if (data.plannedDate !== undefined) updateData.plannedDate = toDateOnly(data.plannedDate);
  if (data.notes !== undefined) updateData.notes = data.notes ?? null;

  await prisma.$transaction(async (tx) => {
    await tx.intervention.update({ where: { id }, data: updateData });
    if (newOperator) {
      await tx.report.update({
        where: { id: existing.reportId },
        data: { assignedOperatorId: newOperator.id },
      });
    }
  });

  const updated = await prisma.intervention.findUnique({ where: { id }, include: interventionInclude });
  const planned = formatDateOnly(updated.plannedDate);

  if (newOperator) {
    await notificationsService.createNotification(newOperator.id, {
      title: 'Intervention reassigned',
      message: `Report #${existing.reportId} — planned for ${planned}`,
      type: 'INTERVENTION',
    });
  }
  if (newOperator || data.plannedDate !== undefined) {
    await notificationsService.createNotification(existing.report.citizenId, {
      title: 'Intervention updated',
      message: `The intervention for report #${existing.reportId} is now planned for ${planned} with ${updated.operator.firstName} ${updated.operator.lastName}.`,
      type: 'REPORT',
    });
  }

  return interventionDTO(updated);
};

const updateStatus = async (id, { status, notes }, currentUser) => {
  const existing = await prisma.intervention.findUnique({ where: { id }, include: { report: true } });
  if (!existing) throw new ApiError(404, 'Intervention not found');

  const role = currentUser.role.name;
  if (role === 'OPERATOR' && existing.operatorId !== currentUser.id) {
    throw new ApiError(403, 'You can only update interventions assigned to you');
  }
  if (status === 'CANCELLED' && role !== 'ADMIN') {
    throw new ApiError(403, 'Only administrators can cancel an intervention');
  }

  const allowed = INTERVENTION_TRANSITIONS[existing.status] || [];
  if (!allowed.includes(status)) {
    throw new ApiError(400, `Invalid status transition from ${existing.status} to ${status}`);
  }

  const updateData = { status, notes: appendNote(existing.notes, notes) };
  let reportUpdate = null;

  if (status === 'IN_PROGRESS') {
    reportUpdate = { status: 'IN_PROGRESS' };
  } else if (status === 'COMPLETED') {
    updateData.completionDate = new Date();
  } else if (status === 'CANCELLED') {
    reportUpdate = { status: 'VALIDATED', assignedOperatorId: null };
  }

  await prisma.$transaction(async (tx) => {
    await tx.intervention.update({ where: { id }, data: updateData });
    if (reportUpdate) {
      await tx.report.update({ where: { id: existing.reportId }, data: reportUpdate });
    }
  });

  const updated = await prisma.intervention.findUnique({ where: { id }, include: interventionInclude });

  if (status === 'IN_PROGRESS') {
    await notificationsService.createNotification(existing.report.citizenId, {
      title: 'Intervention started',
      message: `Work on report #${existing.reportId} has started.`,
      type: 'REPORT',
    });
  } else if (status === 'COMPLETED') {
    await notificationsService.createNotification(existing.report.citizenId, {
      title: 'Intervention completed',
      message: `The intervention for report #${existing.reportId} is complete and awaiting final validation.`,
      type: 'INTERVENTION',
    });
  } else if (status === 'CANCELLED') {
    await notificationsService.createNotification(existing.report.citizenId, {
      title: 'Intervention cancelled',
      message: `The intervention for report #${existing.reportId} has been cancelled. The report is awaiting reassignment.`,
      type: 'INTERVENTION',
    });
    await notificationsService.createNotification(existing.operatorId, {
      title: 'Intervention cancelled',
      message: `Intervention #${id} for report #${existing.reportId} has been cancelled.`,
      type: 'INTERVENTION',
    });
  }

  return interventionDTO(updated);
};

const addNote = async (id, notes, currentUser) => {
  const existing = await prisma.intervention.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Intervention not found');
  if (currentUser.role.name === 'OPERATOR' && existing.operatorId !== currentUser.id) {
    throw new ApiError(403, 'You can only update interventions assigned to you');
  }
  if (existing.status === 'CANCELLED') {
    throw new ApiError(400, 'Cannot add notes to a cancelled intervention');
  }

  await prisma.intervention.update({ where: { id }, data: { notes: appendNote(existing.notes, notes) } });
  const updated = await prisma.intervention.findUnique({ where: { id }, include: interventionInclude });
  return interventionDTO(updated);
};

const cancel = async (id, adminUser) => {
  const existing = await prisma.intervention.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Intervention not found');
  if (!ACTIVE_STATUSES.includes(existing.status)) {
    throw new ApiError(400, `Cannot cancel an intervention that is ${existing.status}`);
  }
  return updateStatus(id, { status: 'CANCELLED' }, adminUser);
};

module.exports = { list, getById, create, update, updateStatus, addNote, cancel, ACTIVE_STATUSES };
