const prisma = require('../config/database');
const ApiError = require('../utils/ApiError');
const { objectiveDTO, indicatorDTO } = require('../utils/serializers');
const { toDateOnly, formatDateOnly } = require('../utils/dates');

const list = async () => {
  const objectives = await prisma.environmentalObjective.findMany({
    include: { indicators: { orderBy: { id: 'asc' } } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  return objectives.map(objectiveDTO);
};

const getById = async (id) => {
  const objective = await prisma.environmentalObjective.findUnique({
    where: { id },
    include: { indicators: { orderBy: { id: 'asc' } } },
  });
  if (!objective) throw new ApiError(404, 'Environmental objective not found');
  return objectiveDTO(objective);
};

const mapIndicatorCreate = (indicator, objectiveId, defaultPeriod) => ({
  objectiveId,
  name: indicator.name,
  description: indicator.description ?? null,
  unit: indicator.unit ?? null,
  targetValue: indicator.targetValue,
  currentValue: indicator.currentValue ?? 0,
  period: indicator.period ?? defaultPeriod ?? null,
});

const create = async (data, adminId) => {
  const objective = await prisma.environmentalObjective.create({
    data: {
      title: data.title,
      description: data.description ?? null,
      period: data.period,
      startDate: data.startDate ? toDateOnly(data.startDate) : null,
      endDate: data.endDate ? toDateOnly(data.endDate) : null,
      createdById: adminId,
      indicators: data.indicators?.length
        ? { create: data.indicators.map((indicator) => mapIndicatorCreate(indicator, undefined, data.period)) }
        : undefined,
    },
    include: { indicators: { orderBy: { id: 'asc' } } },
  });
  return objectiveDTO(objective);
};

const update = async (id, data) => {
  const existing = await prisma.environmentalObjective.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Environmental objective not found');

  const startDate = data.startDate ?? formatDateOnly(existing.startDate);
  const endDate = data.endDate ?? formatDateOnly(existing.endDate);
  if (startDate && endDate && startDate > endDate) {
    throw new ApiError(422, 'Validation failed', [
      { field: 'endDate', message: 'endDate must be on or after startDate' },
    ]);
  }

  const updateData = {};
  if (data.title !== undefined) updateData.title = data.title;
  if (data.description !== undefined) updateData.description = data.description ?? null;
  if (data.period !== undefined) updateData.period = data.period;
  if (data.startDate !== undefined) updateData.startDate = toDateOnly(data.startDate);
  if (data.endDate !== undefined) updateData.endDate = toDateOnly(data.endDate);

  const objective = await prisma.environmentalObjective.update({
    where: { id },
    data: updateData,
    include: { indicators: { orderBy: { id: 'asc' } } },
  });
  return objectiveDTO(objective);
};

const remove = async (id) => {
  const existing = await prisma.environmentalObjective.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Environmental objective not found');
  await prisma.environmentalObjective.delete({ where: { id } }); // indicators cascade
  return { deleted: true };
};

const addIndicator = async (objectiveId, data) => {
  const objective = await prisma.environmentalObjective.findUnique({ where: { id: objectiveId } });
  if (!objective) throw new ApiError(404, 'Environmental objective not found');

  const indicator = await prisma.environmentalIndicator.create({
    data: mapIndicatorCreate(data, objectiveId, objective.period),
  });
  return indicatorDTO(indicator);
};

const updateIndicator = async (id, data) => {
  const existing = await prisma.environmentalIndicator.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Environmental indicator not found');

  const updateData = {};
  if (data.name !== undefined) updateData.name = data.name;
  if (data.description !== undefined) updateData.description = data.description ?? null;
  if (data.unit !== undefined) updateData.unit = data.unit ?? null;
  if (data.targetValue !== undefined) updateData.targetValue = data.targetValue;
  if (data.currentValue !== undefined) updateData.currentValue = data.currentValue;
  if (data.period !== undefined) updateData.period = data.period ?? null;

  const indicator = await prisma.environmentalIndicator.update({ where: { id }, data: updateData });
  return indicatorDTO(indicator);
};

const removeIndicator = async (id) => {
  const existing = await prisma.environmentalIndicator.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Environmental indicator not found');
  await prisma.environmentalIndicator.delete({ where: { id } });
  return { deleted: true };
};

module.exports = { list, getById, create, update, remove, addIndicator, updateIndicator, removeIndicator };
