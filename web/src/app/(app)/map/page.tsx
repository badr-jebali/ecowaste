'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ApiError, apiList, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  COLLECTION_POINT_TYPE,
  REPORT_STATUS,
  REPORT_STATUSES,
  TONE_HEX,
  escapeHtml,
  formatDate,
  fullName,
} from '@/lib/format';
import type { CollectionPoint, Report, ReportStatus } from '@/lib/types';
import type { MapMarker } from '@/components/MapView';
import { Icon } from '@/components/Icon';
import {
  Button,
  Card,
  Checkbox,
  ErrorState,
  Field,
  LoadingBlock,
  PageHeader,
  Select,
  StatusBadge,
  cn,
} from '@/components/ui';

const MapView = dynamic(() => import('@/components/MapView'), {
  ssr: false,
  loading: () => <div className="h-[520px] w-full animate-pulse rounded-xl border border-slate-200 bg-slate-100" />,
});

async function fetchAllReports(): Promise<Report[]> {
  const all: Report[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const res = await apiList<Report>('/reports', { limit: 100, page });
    all.push(...res.items);
    totalPages = Math.max(1, res.meta.totalPages ?? 1);
    if (res.items.length === 0) break;
    page += 1;
  } while (page <= totalPages && page <= 20);
  return all;
}

async function fetchAllPoints(): Promise<CollectionPoint[]> {
  const load = async (active: string) => {
    const all: CollectionPoint[] = [];
    let page = 1;
    let totalPages = 1;
    do {
      const res = await apiList<CollectionPoint>('/collection-points', { limit: 100, page, active });
      all.push(...res.items);
      totalPages = Math.max(1, res.meta.totalPages ?? 1);
      if (res.items.length === 0) break;
      page += 1;
    } while (page <= totalPages && page <= 20);
    return all;
  };
  try {
    return await load('all');
  } catch (err) {
    // Some deployments only allow `active=all` for administrators.
    if (err instanceof ApiError && (err.status === 400 || err.status === 403)) {
      return load('true');
    }
    throw err;
  }
}

export default function MapPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [reports, setReports] = useState<Report[]>([]);
  const [points, setPoints] = useState<CollectionPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [showReports, setShowReports] = useState(true);
  const [showPoints, setShowPoints] = useState(true);
  const [statusFilter, setStatusFilter] = useState<ReportStatus | 'ALL'>('ALL');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([fetchAllReports(), fetchAllPoints()])
      .then(([r, p]) => {
        if (!active) return;
        setReports(r);
        setPoints(p);
      })
      .catch((err) => {
        if (!active) return;
        setError(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const visibleReports = useMemo(
    () => (statusFilter === 'ALL' ? reports : reports.filter((r) => r.status === statusFilter)),
    [reports, statusFilter],
  );

  const markers = useMemo<MapMarker[]>(() => {
    const list: MapMarker[] = [];
    if (showReports) {
      for (const r of visibleReports) {
        if (!Number.isFinite(r.latitude) || !Number.isFinite(r.longitude)) continue;
        list.push({
          id: `report-${r.id}`,
          lat: r.latitude,
          lng: r.longitude,
          kind: 'report',
          color: TONE_HEX[REPORT_STATUS[r.status].tone],
          glyph: '!',
          tooltip: `Report #${r.id} — ${r.category?.name ?? 'Uncategorised'}`,
          popupTitle: `Report #${r.id} · ${r.category?.name ?? 'Uncategorised'}`,
          popupHtml:
            `Status: <strong>${escapeHtml(REPORT_STATUS[r.status].label)}</strong><br/>` +
            `Citizen: ${escapeHtml(fullName(r.citizen))}<br/>` +
            `Reported: ${escapeHtml(formatDate(r.createdAt))}`,
          href: `/reports/${r.id}`,
          hrefLabel: 'View details',
        });
      }
    }
    if (showPoints) {
      for (const p of points) {
        if (!Number.isFinite(p.latitude) || !Number.isFinite(p.longitude)) continue;
        list.push({
          id: `point-${p.id}`,
          lat: p.latitude,
          lng: p.longitude,
          kind: 'point',
          color: '#0d9488',
          glyph: 'P',
          tooltip: `${p.name}${p.isActive ? '' : ' (inactive)'}`,
          popupTitle: p.name,
          popupHtml:
            `Type: <strong>${escapeHtml(COLLECTION_POINT_TYPE[p.type].label)}</strong><br/>` +
            `Address: ${escapeHtml(p.address)}` +
            (p.isActive ? '' : '<br/><em>Inactive</em>'),
          href: isAdmin ? '/collection-points' : undefined,
          hrefLabel: 'Manage collection points',
        });
      }
    }
    return list;
  }, [showReports, showPoints, visibleReports, points, isAdmin]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  return (
    <div>
      <PageHeader
        icon="map"
        title="Map"
        description={
          isAdmin
            ? 'Citizen reports and collection points across the city on OpenStreetMap.'
            : 'Reports assigned to you and collection points on OpenStreetMap.'
        }
        actions={
          <Button variant="secondary" icon="refresh" onClick={reload} loading={loading}>
            Refresh
          </Button>
        }
      />

      {loading && reports.length === 0 && points.length === 0 ? (
        <Card>
          <LoadingBlock label="Loading map data…" className="min-h-[50vh]" />
        </Card>
      ) : error ? (
        <Card>
          <ErrorState message={error} onRetry={reload} />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
          {/* Side panel */}
          <div className="space-y-5">
            <Card className="p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Icon name="filter" size={16} className="text-emerald-600" />
                Layers &amp; filters
              </h2>

              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5">
                  <Checkbox id="layer-reports" label="Reports" checked={showReports} onChange={setShowReports} />
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-600">
                    {visibleReports.length}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5">
                  <Checkbox id="layer-points" label="Collection points" checked={showPoints} onChange={setShowPoints} />
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-600">
                    {points.length}
                  </span>
                </div>
              </div>

              <Field label="Report status" htmlFor="map-status" className="mt-4">
                <Select
                  id="map-status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as ReportStatus | 'ALL')}
                >
                  <option value="ALL">All statuses</option>
                  {REPORT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {REPORT_STATUS[s].label}
                    </option>
                  ))}
                </Select>
              </Field>

              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Legend</p>
                <ul className="mt-2.5 space-y-2">
                  {REPORT_STATUSES.map((s) => (
                    <li key={s} className="flex items-center gap-2.5 text-xs text-slate-600">
                      <span className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white" style={{ backgroundColor: TONE_HEX[REPORT_STATUS[s].tone] }} />
                      {REPORT_STATUS[s].label}
                    </li>
                  ))}
                  <li className="flex items-center gap-2.5 border-t border-slate-100 pt-2 text-xs text-slate-600">
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-teal-600 text-[8px] font-bold text-white ring-2 ring-white">
                      P
                    </span>
                    Collection point
                  </li>
                </ul>
              </div>
            </Card>

            <Card className="flex max-h-[420px] flex-col overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <h2 className="text-sm font-semibold text-slate-900">Visible reports</h2>
                <span className="text-xs tabular-nums text-slate-400">{visibleReports.length}</span>
              </div>
              {/* eslint-disable-next-line react/no-unescaped-entities */}
              <div className="ew-scroll flex-1 overflow-y-auto">
                {visibleReports.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-500">
                    {showReports ? 'No reports match this status filter.' : 'Reports layer is hidden.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {visibleReports.map((r) => (
                      <li key={r.id}>
                        <Link href={`/reports/${r.id}`} className="flex items-start gap-3 px-4 py-3 transition hover:bg-slate-50">
                          <span
                            className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: TONE_HEX[REPORT_STATUS[r.status].tone] }}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-semibold text-slate-800">
                              Report #{r.id} · {r.category?.name ?? 'Uncategorised'}
                            </span>
                            <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                              {fullName(r.citizen)} · {formatDate(r.createdAt)}
                            </span>
                          </span>
                          <span className={cn('mt-0.5 shrink-0 text-[10px] font-semibold uppercase tracking-wide')}>
                            <StatusBadge meta={REPORT_STATUS[r.status]} />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          </div>

          {/* Map */}
          <Card className="overflow-hidden p-3 sm:p-4">
            <MapView
              markers={markers}
              height="clamp(420px, 68vh, 700px)"
              emptyMessage={
                showReports || showPoints
                  ? 'No locations to display for the current layers and filters.'
                  : 'Both layers are hidden. Enable Reports or Collection points.'
              }
            />
            <p className="mt-3 px-1 text-[11px] leading-relaxed text-slate-400">
              {isAdmin
                ? 'Showing every report and all collection points (including inactive ones). Use the checkboxes to hide a layer, or filter reports by status.'
                : 'Showing reports assigned to you. Click a pin to see details and open the report.'}
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}
