'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch, apiList, errorDetails, errorMessage } from '@/lib/api';
import {
  REPORT_STATUS,
  REPORT_STATUSES,
  TONE_HEX,
  formatDate,
  formatNumber,
  fullName,
  progressColor,
  relativeDayLabel,
} from '@/lib/format';
import type { DashboardStatistics, Report } from '@/lib/types';
import { RoleGuard } from '@/components/RoleGuard';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  SectionCard,
  Skeleton,
  StatusBadge,
  TableWrap,
  Td,
  Th,
  cn,
} from '@/components/ui';
import { Icon } from '@/components/Icon';
import type { IconName } from '@/components/Icon';
import { ColumnChart, DonutChart, HBarChart, ProgressBar } from '@/components/Charts';

interface DashboardData {
  stats: DashboardStatistics;
  recent: Report[];
}

const QUICK_LINKS: { href: string; label: string; description: string; icon: IconName; tint: string }[] = [
  { href: '/reports?status=PENDING', label: 'Review pending reports', description: 'Validate or reject citizen reports', icon: 'reports', tint: 'bg-amber-50 text-amber-700' },
  { href: '/interventions', label: 'Interventions', description: 'Assign operators and track field work', icon: 'truck', tint: 'bg-sky-50 text-sky-700' },
  { href: '/map', label: 'Live map', description: 'Reports and collection points on OpenStreetMap', icon: 'map', tint: 'bg-emerald-50 text-emerald-700' },
  { href: '/schedules', label: 'Collection schedules', description: 'Plan pickups and notify citizens', icon: 'calendar', tint: 'bg-indigo-50 text-indigo-700' },
  { href: '/campaigns', label: 'Awareness campaigns', description: 'Publish campaigns and view participants', icon: 'megaphone', tint: 'bg-violet-50 text-violet-700' },
  { href: '/objectives', label: 'Objectives & indicators', description: 'Track environmental progress', icon: 'target', tint: 'bg-teal-50 text-teal-700' },
];

function StatCard({
  label,
  value,
  icon,
  tint,
  sub,
}: {
  label: string;
  value: number;
  icon: IconName;
  tint: string;
  sub?: string;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
          <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight text-slate-900">{formatNumber(value)}</p>
        </div>
        <span className={cn('inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', tint)}>
          <Icon name={icon} size={20} />
        </span>
      </div>
      {sub && <p className="mt-3 truncate text-xs text-slate-500">{sub}</p>}
    </Card>
  );
}

function MiniStat({ label, items }: { label: string; items: { label: string; value: number }[] }) {
  return (
    <Card className="p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <dl className="mt-2.5 space-y-1.5">
        {items.map((item) => (
          <div key={item.label} className="flex items-center justify-between gap-3 text-sm">
            <dt className="truncate text-slate-600">{item.label}</dt>
            <dd className="shrink-0 font-semibold tabular-nums text-slate-900">{formatNumber(item.value)}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 7 }).map((_, i) => (
          <Card key={i} className="p-5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-3 h-8 w-16" />
            <Skeleton className="mt-3 h-3 w-32" />
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="p-5">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="mt-5 h-48 w-full" />
          </Card>
        ))}
      </div>
    </div>
  );
}

function DashboardContent() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError(null);
    setDetails([]);
    try {
      const [statsRes, reportsPage] = await Promise.all([
        apiFetch<DashboardStatistics>('/statistics/dashboard', { method: 'GET' }),
        apiList<Report>('/reports', { limit: 5, page: 1 }),
      ]);
      setData({ stats: statsRes.data, recent: reportsPage.items });
    } catch (err) {
      setError(errorMessage(err));
      setDetails(errorDetails(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = data?.stats;

  const statusData =
    stats?.reportsByStatus.map((s) => ({
      label: REPORT_STATUS[s.status]?.label ?? s.status,
      value: s.count,
      color: TONE_HEX[REPORT_STATUS[s.status]?.tone ?? 'slate'],
    })) ?? [];

  // Make sure every status appears in the legend, even when the API omits zero counts.
  const fullStatusData = REPORT_STATUSES.map((status) => {
    const found = statusData.find((d) => d.label === REPORT_STATUS[status].label);
    return found ?? { label: REPORT_STATUS[status].label, value: 0, color: TONE_HEX[REPORT_STATUS[status].tone] };
  });

  const categoryData =
    stats?.reportsByCategory.map((c) => ({
      label: c.categoryName,
      value: c.count,
      color: TONE_HEX.teal,
    })) ?? [];

  const trendData =
    stats?.reportsLast7Days.map((d) => {
      const parsed = new Date(`${d.date}T00:00:00`);
      const weekday = Number.isNaN(parsed.getTime()) ? d.date : parsed.toLocaleDateString('en-US', { weekday: 'short' });
      return { label: weekday, value: d.count };
    }) ?? [];

  return (
    <div>
      <PageHeader
        icon="dashboard"
        title="Dashboard"
        description="Overview of waste reports, field interventions, collection points and awareness campaigns."
        actions={
          <>
            <Link href="/reports">
              <Button variant="secondary" icon="reports">
                View reports
              </Button>
            </Link>
            <Button variant="primary" icon="refresh" loading={refreshing} onClick={() => void load(true)}>
              Refresh
            </Button>
          </>
        }
      />

      {loading && <DashboardSkeleton />}

      {!loading && error && (
        <Card>
          <ErrorState message={error} details={details} onRetry={() => void load()} />
        </Card>
      )}

      {!loading && !error && data && stats && (
        <div className="space-y-6">
          {/* Primary statistics */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total reports"
              value={stats.reports.total}
              icon="reports"
              tint="bg-slate-100 text-slate-700"
              sub={`${formatNumber(stats.reports.underReview)} under review`}
            />
            <StatCard
              label="Pending reports"
              value={stats.reports.pending}
              icon="clock"
              tint="bg-amber-50 text-amber-700"
              sub="Waiting for a first review"
            />
            <StatCard
              label="Validated reports"
              value={stats.reports.validated}
              icon="checkCircle"
              tint="bg-teal-50 text-teal-700"
              sub={`${formatNumber(stats.reports.assigned)} assigned · ${formatNumber(stats.reports.inProgress)} in progress`}
            />
            <StatCard
              label="Resolved reports"
              value={stats.reports.resolved}
              icon="leaf"
              tint="bg-emerald-50 text-emerald-700"
              sub={`${formatNumber(stats.reports.rejected)} rejected`}
            />
            <StatCard
              label="Total collection points"
              value={stats.collectionPoints.total}
              icon="pin"
              tint="bg-sky-50 text-sky-700"
              sub={`${formatNumber(stats.collectionPoints.active)} active`}
            />
            <StatCard
              label="Total interventions"
              value={stats.interventions.total}
              icon="truck"
              tint="bg-indigo-50 text-indigo-700"
              sub={`${formatNumber(stats.interventions.completed)} completed · ${formatNumber(stats.interventions.inProgress)} in progress`}
            />
            <StatCard
              label="Active campaigns"
              value={stats.campaigns.active}
              icon="megaphone"
              tint="bg-violet-50 text-violet-700"
              sub={`${formatNumber(stats.campaigns.total)} total · ${formatNumber(stats.campaigns.participations)} participations`}
            />
            <Card className="flex flex-col justify-between bg-gradient-to-br from-emerald-600 to-teal-700 p-5 text-white">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-100/80">Open map</p>
                <p className="mt-2 text-sm leading-relaxed text-emerald-50/90">
                  See reports and collection points across the city on OpenStreetMap.
                </p>
              </div>
              <Link
                href="/map"
                className="mt-4 inline-flex h-9 w-fit items-center gap-2 rounded-lg bg-white/15 px-3.5 text-sm font-semibold text-white ring-1 ring-inset ring-white/25 transition hover:bg-white/25"
              >
                <Icon name="map" size={16} />
                Open the map
                <Icon name="arrowRight" size={15} />
              </Link>
            </Card>
          </div>

          {/* Secondary statistics */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MiniStat
              label="Users"
              items={[
                { label: 'Citizens', value: stats.users.citizens },
                { label: 'Operators', value: stats.users.operators },
                { label: 'Administrators', value: stats.users.admins },
              ]}
            />
            <MiniStat
              label="Waste categories"
              items={[
                { label: 'Active', value: stats.categories.active },
                { label: 'Total', value: stats.categories.total },
                { label: 'Inactive', value: Math.max(0, stats.categories.total - stats.categories.active) },
              ]}
            />
            <MiniStat
              label="Interventions"
              items={[
                { label: 'Planned', value: stats.interventions.planned },
                { label: 'In progress', value: stats.interventions.inProgress },
                { label: 'Completed', value: stats.interventions.completed },
                { label: 'Cancelled', value: stats.interventions.cancelled },
              ]}
            />
            <MiniStat
              label="Campaigns"
              items={[
                { label: 'Published', value: stats.campaigns.published },
                { label: 'Draft', value: stats.campaigns.draft },
                { label: 'Deactivated', value: stats.campaigns.deactivated },
                { label: 'Participations', value: stats.campaigns.participations },
              ]}
            />
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <SectionCard icon="reports" title="Reports by status" description="Distribution of all waste reports by current status">
              <DonutChart data={fullStatusData} centerLabel="Reports" />
            </SectionCard>

            <SectionCard icon="tag" title="Reports by category" description="Number of reports per waste category">
              <HBarChart data={categoryData} emptyLabel="No reports have been submitted yet." />
            </SectionCard>

            <SectionCard icon="calendar" title="Last 7 days" description="Reports submitted per day over the last week">
              <ColumnChart data={trendData} emptyLabel="No trend data available." />
            </SectionCard>

            <SectionCard
              icon="target"
              title="Environmental indicators"
              description="Progress of measured indicators toward their targets"
              actions={
                <Link href="/objectives" className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline">
                  Manage
                </Link>
              }
            >
              {stats.indicators.length === 0 ? (
                <EmptyState
                  icon="target"
                  title="No indicators yet"
                  description="Create an objective and add indicators to track progress."
                  className="py-8"
                  action={
                    <Link href="/objectives">
                      <Button variant="secondary" size="sm" icon="plus">
                        Add indicators
                      </Button>
                    </Link>
                  }
                />
              ) : (
                <ul className="space-y-4">
                  {stats.indicators.map((ind) => (
                    <li key={ind.id}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <p className="text-sm font-semibold text-slate-800">{ind.name}</p>
                        <p className="text-xs tabular-nums text-slate-500">
                          <span className="font-semibold text-slate-800">{formatNumber(ind.currentValue)}</span> /{' '}
                          {formatNumber(ind.targetValue)} {ind.unit ?? ''}
                          <span className="ml-2 font-semibold text-emerald-700">{ind.progressPercent}%</span>
                        </p>
                      </div>
                      <ProgressBar percent={ind.progressPercent} className="mt-2" barClassName={progressColor(ind.progressPercent)} />
                      <p className="mt-1 text-[11px] text-slate-400">
                        {ind.objectiveTitle}
                        {ind.period ? ` · ${ind.period}` : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>

          {/* Recent reports */}
          <SectionCard
            icon="clock"
            title="Recent reports"
            description="The five latest citizen submissions"
            bodyClassName="p-0"
            actions={
              <Link href="/reports" className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline">
                View all reports
              </Link>
            }
          >
            {data.recent.length === 0 ? (
              <EmptyState icon="reports" title="No reports yet" description="New citizen reports will appear here." />
            ) : (
              <TableWrap>
                <thead className="bg-slate-50/80">
                  <tr>
                    <Th>ID</Th>
                    <Th>Category</Th>
                    <Th>Citizen</Th>
                    <Th>Status</Th>
                    <Th>Date</Th>
                    <Th className="text-right">Action</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recent.map((r) => (
                    <tr key={r.id} className="transition hover:bg-slate-50/70">
                      <Td className="font-semibold text-slate-900">#{r.id}</Td>
                      <Td>{r.category?.name ?? '—'}</Td>
                      <Td>
                        <span className="block font-medium text-slate-800">{fullName(r.citizen)}</span>
                        <span className="block text-xs text-slate-400">{r.citizen?.email ?? ''}</span>
                      </Td>
                      <Td>
                        <StatusBadge meta={REPORT_STATUS[r.status]} />
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-slate-500">{formatDate(r.createdAt)}</Td>
                      <Td className="text-right">
                        <Link
                          href={`/reports/${r.id}`}
                          className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                        >
                          View
                          <Icon name="arrowRight" size={14} />
                        </Link>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </SectionCard>

          {/* Quick links */}
          <div>
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Quick links</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {QUICK_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="group flex items-center gap-4 rounded-xl border border-slate-200/80 bg-white p-4 shadow-card transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg"
                >
                  <span className={cn('inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', link.tint)}>
                    <Icon name={link.icon} size={19} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900 group-hover:text-emerald-800">{link.label}</span>
                    <span className="block truncate text-xs text-slate-500">{link.description}</span>
                  </span>
                  <Icon name="arrowRight" size={16} className="shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-600" />
                </Link>
              ))}
            </div>
          </div>

          <Alert tone="info" title="About these statistics">
            Figures come directly from validated platform records. No recycled quantities or pollution reductions are estimated
            automatically — environmental indicators only reflect the values entered by administrators.
          </Alert>
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <RoleGuard allow={['ADMIN']}>
      <DashboardContent />
    </RoleGuard>
  );
}
