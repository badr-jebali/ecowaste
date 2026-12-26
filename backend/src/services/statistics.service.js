const prisma = require('../config/database');
const { addDays, todayDateOnly, formatDateOnly, startOfDay } = require('../utils/dates');

const countByStatus = (rows) => {
  const map = {};
  rows.forEach((row) => {
    map[row.status] = row._count._all;
  });
  return map;
};

/**
 * Aggregated statistics for the administrative dashboard.
 * Only counts factual records; never claims recycled quantities or pollution reductions.
 */
const dashboard = async () => {
  const today = todayDateOnly();

  const [
    reportGroups,
    categoryGroups,
    categories,
    pointsTotal,
    pointsActive,
    interventionGroups,
    campaigns,
    participations,
    roles,
    categoriesTotal,
    categoriesActive,
    indicators,
    reportsForTrend,
  ] = await Promise.all([
    prisma.report.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.report.groupBy({ by: ['categoryId'], _count: { _all: true } }),
    prisma.wasteCategory.findMany({ select: { id: true, name: true } }),
    prisma.collectionPoint.count(),
    prisma.collectionPoint.count({ where: { isActive: true } }),
    prisma.intervention.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.campaign.findMany({ select: { status: true, startDate: true, endDate: true } }),
    prisma.campaignParticipant.count(),
    prisma.role.findMany({ select: { name: true, _count: { select: { users: true } } } }),
    prisma.wasteCategory.count(),
    prisma.wasteCategory.count({ where: { isActive: true } }),
    prisma.environmentalIndicator.findMany({
      include: { objective: { select: { id: true, title: true } } },
      orderBy: [{ objectiveId: 'asc' }, { id: 'asc' }],
    }),
    prisma.report.findMany({
      where: { createdAt: { gte: startOfDay(addDays(today, -6)) } },
      select: { createdAt: true },
    }),
  ]);

  // --- Reports ---
  const reportCounts = countByStatus(reportGroups);
  const reports = {
    total: reportGroups.reduce((sum, row) => sum + row._count._all, 0),
    pending: reportCounts.PENDING || 0,
    underReview: reportCounts.UNDER_REVIEW || 0,
    validated: reportCounts.VALIDATED || 0,
    assigned: reportCounts.ASSIGNED || 0,
    inProgress: reportCounts.IN_PROGRESS || 0,
    resolved: reportCounts.RESOLVED || 0,
    rejected: reportCounts.REJECTED || 0,
  };
  const statusOrder = ['PENDING', 'UNDER_REVIEW', 'VALIDATED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'REJECTED'];
  const reportsByStatus = statusOrder
    .filter((status) => reportCounts[status])
    .map((status) => ({ status, count: reportCounts[status] }));

  const categoryCountMap = {};
  categoryGroups.forEach((row) => {
    categoryCountMap[row.categoryId] = row._count._all;
  });
  const reportsByCategory = categories
    .map((category) => ({
      categoryId: category.id,
      categoryName: category.name,
      count: categoryCountMap[category.id] || 0,
    }))
    .sort((a, b) => b.count - a.count || a.categoryName.localeCompare(b.categoryName));

  // --- Last 7 days (zero filled) ---
  const trendCounts = {};
  reportsForTrend.forEach((report) => {
    const day = new Date(report.createdAt).toISOString().slice(0, 10);
    trendCounts[day] = (trendCounts[day] || 0) + 1;
  });
  const reportsLast7Days = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const date = addDays(today, offset);
    reportsLast7Days.push({ date, count: trendCounts[date] || 0 });
  }

  // --- Interventions ---
  const interventionCounts = countByStatus(interventionGroups);
  const interventions = {
    total: interventionGroups.reduce((sum, row) => sum + row._count._all, 0),
    planned: interventionCounts.PLANNED || 0,
    inProgress: interventionCounts.IN_PROGRESS || 0,
    completed: interventionCounts.COMPLETED || 0,
    cancelled: interventionCounts.CANCELLED || 0,
  };

  // --- Campaigns ---
  const campaignStats = {
    total: campaigns.length,
    active: campaigns.filter(
      (c) => c.status === 'PUBLISHED' && formatDateOnly(c.startDate) <= today && today <= formatDateOnly(c.endDate)
    ).length,
    published: campaigns.filter((c) => c.status === 'PUBLISHED').length,
    draft: campaigns.filter((c) => c.status === 'DRAFT').length,
    deactivated: campaigns.filter((c) => c.status === 'DEACTIVATED').length,
    participations,
  };

  // --- Users ---
  const roleCounts = {};
  roles.forEach((role) => {
    roleCounts[role.name] = role._count.users;
  });
  const users = {
    citizens: roleCounts.CITIZEN || 0,
    operators: roleCounts.OPERATOR || 0,
    admins: roleCounts.ADMIN || 0,
  };

  // --- Indicators ---
  const indicatorStats = indicators.map((indicator) => {
    const target = Number(indicator.targetValue);
    const current = Number(indicator.currentValue);
    const progressPercent = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
    return {
      id: indicator.id,
      name: indicator.name,
      unit: indicator.unit ?? null,
      targetValue: target,
      currentValue: current,
      progressPercent,
      period: indicator.period ?? null,
      objectiveId: indicator.objectiveId,
      objectiveTitle: indicator.objective?.title ?? null,
    };
  });

  return {
    reports,
    collectionPoints: { total: pointsTotal, active: pointsActive },
    interventions,
    campaigns: campaignStats,
    users,
    categories: { total: categoriesTotal, active: categoriesActive },
    reportsByCategory,
    reportsByStatus,
    reportsLast7Days,
    indicators: indicatorStats,
  };
};

/**
 * Personal contribution statistics for the authenticated user.
 * Definitions:
 *  - reportsPending    = PENDING + UNDER_REVIEW
 *  - reportsInProgress = ASSIGNED + IN_PROGRESS
 *  - validatedReports  = VALIDATED + ASSIGNED + IN_PROGRESS + RESOLVED
 */
const citizen = async (userId) => {
  const [reportGroups, campaignsJoined, notificationsUnread] = await Promise.all([
    prisma.report.groupBy({ by: ['status'], where: { citizenId: userId }, _count: { _all: true } }),
    prisma.campaignParticipant.count({ where: { userId } }),
    prisma.notification.count({ where: { userId, isRead: false } }),
  ]);

  const counts = countByStatus(reportGroups);
  const reportsSubmitted = reportGroups.reduce((sum, row) => sum + row._count._all, 0);
  const reportsResolved = counts.RESOLVED || 0;
  const reportsRejected = counts.REJECTED || 0;
  const reportsPending = (counts.PENDING || 0) + (counts.UNDER_REVIEW || 0);
  const reportsInProgress = (counts.ASSIGNED || 0) + (counts.IN_PROGRESS || 0);
  const validatedReports =
    (counts.VALIDATED || 0) + (counts.ASSIGNED || 0) + (counts.IN_PROGRESS || 0) + (counts.RESOLVED || 0);

  return {
    reportsSubmitted,
    reportsResolved,
    reportsPending,
    reportsInProgress,
    reportsRejected,
    validatedReports,
    campaignsJoined,
    notificationsUnread,
    contributions: [
      { label: 'Reports submitted', value: reportsSubmitted },
      { label: 'Reports validated', value: validatedReports },
      { label: 'Reports resolved', value: reportsResolved },
      { label: 'Campaigns joined', value: campaignsJoined },
    ],
  };
};

module.exports = { dashboard, citizen };
