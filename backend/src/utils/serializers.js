const { formatDateOnly, iso } = require('./dates');

const fileUrl = (filename) => (filename ? `/api/v1/files/${filename}` : null);
const num = (value) => (value === null || value === undefined ? null : Number(value));

const userDTO = (user) => {
  if (!user) return null;
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone ?? null,
    role: user.role?.name ?? user.role,
    isActive: user.isActive,
    createdAt: iso(user.createdAt),
    updatedAt: iso(user.updatedAt),
  };
};

const userBrief = (user, { email = false } = {}) => {
  if (!user) return null;
  const brief = { id: user.id, firstName: user.firstName, lastName: user.lastName };
  if (email) brief.email = user.email;
  return brief;
};

const categoryDTO = (category) => ({
  id: category.id,
  name: category.name,
  description: category.description,
  sortingInstructions: category.sortingInstructions,
  imageUrl: fileUrl(category.imagePath),
  isActive: category.isActive,
  createdAt: iso(category.createdAt),
  updatedAt: iso(category.updatedAt),
});

const categoryBrief = (category) => (category ? { id: category.id, name: category.name } : null);

const collectionPointDTO = (point, distanceKm) => {
  const dto = {
    id: point.id,
    name: point.name,
    description: point.description ?? null,
    address: point.address,
    latitude: num(point.latitude),
    longitude: num(point.longitude),
    type: point.type,
    isActive: point.isActive,
    createdAt: iso(point.createdAt),
    updatedAt: iso(point.updatedAt),
  };
  if (distanceKm !== undefined) dto.distanceKm = distanceKm;
  return dto;
};

const scheduleDTO = (schedule) => ({
  id: schedule.id,
  title: schedule.title,
  area: schedule.area,
  collectionDate: formatDateOnly(schedule.collectionDate),
  startTime: schedule.startTime,
  endTime: schedule.endTime,
  wasteCategoryId: schedule.wasteCategoryId ?? null,
  wasteCategory: schedule.wasteCategory ? categoryBrief(schedule.wasteCategory) : null,
  notes: schedule.notes ?? null,
  status: schedule.status,
  createdAt: iso(schedule.createdAt),
  updatedAt: iso(schedule.updatedAt),
});

const reportImageDTO = (image) => ({
  id: image.id,
  url: fileUrl(image.filePath),
  mimeType: image.mimeType,
  sizeBytes: image.sizeBytes,
});

const reportListDTO = (report) => ({
  id: report.id,
  description: report.description ?? null,
  latitude: num(report.latitude),
  longitude: num(report.longitude),
  status: report.status,
  adminNote: report.adminNote ?? null,
  categoryId: report.categoryId,
  category: categoryBrief(report.category),
  citizenId: report.citizenId,
  citizen: userBrief(report.citizen, { email: true }),
  assignedOperatorId: report.assignedOperatorId ?? null,
  assignedOperator: report.assignedOperator ? userBrief(report.assignedOperator) : null,
  images: (report.images || []).map(reportImageDTO),
  createdAt: iso(report.createdAt),
  updatedAt: iso(report.updatedAt),
});

const interventionReportDTO = (report) => ({
  id: report.id,
  status: report.status,
  description: report.description ?? null,
  latitude: num(report.latitude),
  longitude: num(report.longitude),
  category: categoryBrief(report.category),
  citizen: report.citizen ? userBrief(report.citizen) : null,
  images: (report.images || []).map(reportImageDTO),
});

const interventionDTO = (intervention) => ({
  id: intervention.id,
  reportId: intervention.reportId,
  operatorId: intervention.operatorId,
  operator: userBrief(intervention.operator, { email: true }),
  report: intervention.report ? interventionReportDTO(intervention.report) : undefined,
  plannedDate: formatDateOnly(intervention.plannedDate),
  status: intervention.status,
  notes: intervention.notes ?? null,
  completionDate: iso(intervention.completionDate),
  createdAt: iso(intervention.createdAt),
  updatedAt: iso(intervention.updatedAt),
});

const interventionSummaryDTO = (intervention) => {
  if (!intervention) return null;
  return {
    id: intervention.id,
    status: intervention.status,
    plannedDate: formatDateOnly(intervention.plannedDate),
    operator: userBrief(intervention.operator),
    notes: intervention.notes ?? null,
    completionDate: iso(intervention.completionDate),
  };
};

const reportDetailDTO = (report, intervention = null) => ({
  ...reportListDTO(report),
  intervention: interventionSummaryDTO(intervention),
});

const campaignDTO = (campaign, currentUserId) => ({
  id: campaign.id,
  title: campaign.title,
  description: campaign.description,
  startDate: formatDateOnly(campaign.startDate),
  endDate: formatDateOnly(campaign.endDate),
  imageUrl: fileUrl(campaign.imagePath),
  status: campaign.status,
  participantsCount: campaign._count?.participants ?? campaign.participants?.length ?? 0,
  joined: (campaign.participants || []).some((p) => p.userId === currentUserId),
  createdBy: campaign.createdBy ? userBrief(campaign.createdBy) : null,
  createdAt: iso(campaign.createdAt),
  updatedAt: iso(campaign.updatedAt),
});

const participantDTO = (participant) => ({
  userId: participant.userId,
  firstName: participant.user?.firstName,
  lastName: participant.user?.lastName,
  email: participant.user?.email,
  joinedAt: iso(participant.joinedAt),
});

const indicatorDTO = (indicator) => ({
  id: indicator.id,
  objectiveId: indicator.objectiveId,
  name: indicator.name,
  description: indicator.description ?? null,
  unit: indicator.unit ?? null,
  targetValue: num(indicator.targetValue),
  currentValue: num(indicator.currentValue),
  period: indicator.period ?? null,
  createdAt: iso(indicator.createdAt),
  updatedAt: iso(indicator.updatedAt),
});

const objectiveDTO = (objective) => ({
  id: objective.id,
  title: objective.title,
  description: objective.description ?? null,
  period: objective.period,
  startDate: formatDateOnly(objective.startDate),
  endDate: formatDateOnly(objective.endDate),
  indicators: (objective.indicators || [])
    .slice()
    .sort((a, b) => a.id - b.id)
    .map(indicatorDTO),
  createdAt: iso(objective.createdAt),
  updatedAt: iso(objective.updatedAt),
});

const notificationDTO = (notification) => ({
  id: notification.id,
  title: notification.title,
  message: notification.message,
  type: notification.type,
  isRead: notification.isRead,
  createdAt: iso(notification.createdAt),
});

module.exports = {
  fileUrl,
  userDTO,
  userBrief,
  categoryDTO,
  categoryBrief,
  collectionPointDTO,
  scheduleDTO,
  reportImageDTO,
  reportListDTO,
  reportDetailDTO,
  interventionDTO,
  interventionSummaryDTO,
  campaignDTO,
  participantDTO,
  indicatorDTO,
  objectiveDTO,
  notificationDTO,
};
