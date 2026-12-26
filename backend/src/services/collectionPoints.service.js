const prisma = require('../config/database');
const ApiError = require('../utils/ApiError');
const { collectionPointDTO } = require('../utils/serializers');
const { buildMeta } = require('../utils/response');
const { haversineKm, roundKm } = require('../utils/geo');

const list = async ({ page, limit, search, type, active, nearLat, nearLng, radiusKm }, isAdmin) => {
  const where = {};
  if (search) {
    where.OR = [
      { name: { contains: search } },
      { address: { contains: search } },
      { description: { contains: search } },
    ];
  }
  if (type) where.type = type;

  if (!isAdmin) {
    where.isActive = true; // citizens only ever see active points
  } else if (active === 'false') {
    where.isActive = false;
  } else if (active === 'all') {
    // no isActive filter
  } else {
    where.isActive = true;
  }

  const hasNear = nearLat !== undefined && nearLng !== undefined;
  if (hasNear) {
    const radius = radiusKm ?? 10;
    const points = await prisma.collectionPoint.findMany({ where });
    const withDistance = points
      .map((point) => ({
        point,
        distanceKm: haversineKm(nearLat, nearLng, Number(point.latitude), Number(point.longitude)),
      }))
      .filter((entry) => entry.distanceKm <= radius)
      .sort((a, b) => a.distanceKm - b.distanceKm || a.point.name.localeCompare(b.point.name));

    const total = withDistance.length;
    const pageItems = withDistance.slice((page - 1) * limit, (page - 1) * limit + limit);
    return {
      items: pageItems.map((entry) => collectionPointDTO(entry.point, roundKm(entry.distanceKm))),
      meta: buildMeta(total, page, limit),
    };
  }

  const [total, points] = await Promise.all([
    prisma.collectionPoint.count({ where }),
    prisma.collectionPoint.findMany({
      where,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
  return { items: points.map((p) => collectionPointDTO(p)), meta: buildMeta(total, page, limit) };
};

const getById = async (id, isAdmin) => {
  const point = await prisma.collectionPoint.findUnique({ where: { id } });
  if (!point || (!point.isActive && !isAdmin)) throw new ApiError(404, 'Collection point not found');
  return collectionPointDTO(point);
};

const create = async (data) => {
  const point = await prisma.collectionPoint.create({
    data: {
      name: data.name,
      description: data.description ?? null,
      address: data.address,
      latitude: data.latitude,
      longitude: data.longitude,
      type: data.type,
      isActive: data.isActive ?? true,
    },
  });
  return collectionPointDTO(point);
};

const update = async (id, data) => {
  const existing = await prisma.collectionPoint.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Collection point not found');

  if (data.name !== undefined && data.name !== existing.name) {
    const duplicate = await prisma.collectionPoint.findUnique({ where: { name: data.name } });
    if (duplicate && duplicate.id !== id) {
      throw new ApiError(409, 'A collection point with this name already exists');
    }
  }

  const updateData = {};
  for (const key of ['name', 'description', 'address', 'latitude', 'longitude', 'type', 'isActive']) {
    if (data[key] !== undefined) updateData[key] = data[key];
  }

  const point = await prisma.collectionPoint.update({ where: { id }, data: updateData });
  return collectionPointDTO(point);
};

const remove = async (id) => {
  const existing = await prisma.collectionPoint.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Collection point not found');
  await prisma.collectionPoint.delete({ where: { id } });
  return { deleted: true };
};

module.exports = { list, getById, create, update, remove };
