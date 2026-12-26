const prisma = require('../config/database');
const ApiError = require('../utils/ApiError');
const { campaignDTO, participantDTO } = require('../utils/serializers');
const { buildMeta } = require('../utils/response');
const { toDateOnly, formatDateOnly, todayDateOnly } = require('../utils/dates');
const { deleteUploadByFilename, imagePathFromUrl } = require('../middleware/upload');

const includeForUser = (userId) => ({
  createdBy: true,
  _count: { select: { participants: true } },
  participants: { where: { userId }, select: { userId: true } },
});

const list = async ({ page, limit, status, search }, currentUser) => {
  const isAdmin = currentUser.role.name === 'ADMIN';
  const where = {};
  if (isAdmin) {
    if (status) where.status = status;
  } else {
    where.status = 'PUBLISHED';
  }
  if (search) {
    where.OR = [{ title: { contains: search } }, { description: { contains: search } }];
  }

  const [total, campaigns] = await Promise.all([
    prisma.campaign.count({ where }),
    prisma.campaign.findMany({
      where,
      include: includeForUser(currentUser.id),
      orderBy: [{ startDate: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items: campaigns.map((c) => campaignDTO(c, currentUser.id)), meta: buildMeta(total, page, limit) };
};

const getById = async (id, currentUser) => {
  const isAdmin = currentUser.role.name === 'ADMIN';
  const campaign = await prisma.campaign.findUnique({
    where: { id },
    include: {
      createdBy: true,
      _count: { select: { participants: true } },
      participants: isAdmin
        ? { include: { user: true }, orderBy: { joinedAt: 'desc' } }
        : { where: { userId: currentUser.id }, select: { userId: true } },
    },
  });
  if (!campaign || (!isAdmin && campaign.status !== 'PUBLISHED')) {
    throw new ApiError(404, 'Campaign not found');
  }
  const dto = campaignDTO(campaign, currentUser.id);
  if (isAdmin) dto.participants = campaign.participants.map(participantDTO);
  return dto;
};

const create = async (data, uploadedFilename, adminId) => {
  const imagePath = uploadedFilename ?? imagePathFromUrl(data.imageUrl) ?? null;
  const campaign = await prisma.campaign.create({
    data: {
      title: data.title,
      description: data.description,
      startDate: toDateOnly(data.startDate),
      endDate: toDateOnly(data.endDate),
      imagePath,
      status: data.status ?? 'DRAFT',
      createdById: adminId,
    },
    include: includeForUser(adminId),
  });
  return campaignDTO(campaign, adminId);
};

const update = async (id, data, uploadedFilename, adminId) => {
  const existing = await prisma.campaign.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Campaign not found');

  const startDate = data.startDate ?? formatDateOnly(existing.startDate);
  const endDate = data.endDate ?? formatDateOnly(existing.endDate);
  if (startDate > endDate) {
    throw new ApiError(422, 'Validation failed', [
      { field: 'endDate', message: 'endDate must be on or after startDate' },
    ]);
  }

  const updateData = {};
  if (data.title !== undefined) updateData.title = data.title;
  if (data.description !== undefined) updateData.description = data.description;
  if (data.startDate !== undefined) updateData.startDate = toDateOnly(data.startDate);
  if (data.endDate !== undefined) updateData.endDate = toDateOnly(data.endDate);
  if (data.status !== undefined) updateData.status = data.status;

  let newImagePath;
  if (uploadedFilename) newImagePath = uploadedFilename;
  else if (data.imageUrl !== undefined) newImagePath = imagePathFromUrl(data.imageUrl);
  if (newImagePath !== undefined) updateData.imagePath = newImagePath;

  const campaign = await prisma.campaign.update({
    where: { id },
    data: updateData,
    include: includeForUser(adminId),
  });

  if (newImagePath && existing.imagePath && existing.imagePath !== newImagePath) {
    deleteUploadByFilename(existing.imagePath);
  }

  return campaignDTO(campaign, adminId);
};

/** DELETE deactivates a campaign (soft) to preserve participation data. */
const deactivate = async (id, adminId) => {
  const existing = await prisma.campaign.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Campaign not found');
  const campaign = await prisma.campaign.update({
    where: { id },
    data: { status: 'DEACTIVATED' },
    include: includeForUser(adminId),
  });
  return campaignDTO(campaign, adminId);
};

const join = async (id, currentUser) => {
  const campaign = await prisma.campaign.findUnique({
    where: { id },
    include: { _count: { select: { participants: true } } },
  });
  if (!campaign || campaign.status !== 'PUBLISHED') throw new ApiError(404, 'Campaign not found');

  const today = todayDateOnly();
  if (today < formatDateOnly(campaign.startDate) || today > formatDateOnly(campaign.endDate)) {
    throw new ApiError(400, 'Campaign is not active');
  }

  const existing = await prisma.campaignParticipant.findUnique({
    where: { campaignId_userId: { campaignId: id, userId: currentUser.id } },
  });
  if (existing) {
    return { joined: true, alreadyJoined: true, participantsCount: campaign._count.participants };
  }

  await prisma.campaignParticipant.create({ data: { campaignId: id, userId: currentUser.id } });
  return { joined: true, alreadyJoined: false, participantsCount: campaign._count.participants + 1 };
};

const listParticipants = async (id, { page, limit }) => {
  const campaign = await prisma.campaign.findUnique({ where: { id } });
  if (!campaign) throw new ApiError(404, 'Campaign not found');

  const [total, participants] = await Promise.all([
    prisma.campaignParticipant.count({ where: { campaignId: id } }),
    prisma.campaignParticipant.findMany({
      where: { campaignId: id },
      include: { user: true },
      orderBy: [{ joinedAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items: participants.map(participantDTO), meta: buildMeta(total, page, limit) };
};

module.exports = { list, getById, create, update, deactivate, join, listParticipants };
