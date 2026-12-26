'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ApiError, apiFetch, apiList, errorDetails, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  COLLECTION_POINT_TYPE,
  INTERVENTION_STATUS,
  REPORT_STATUS,
  REPORT_TRANSITIONS,
  TONE_HEX,
  addDaysISO,
  escapeHtml,
  formatCoordinates,
  formatDate,
  formatDateTime,
  fullName,
  todayISO,
} from '@/lib/format';
import type {
  CollectionPoint,
  Intervention,
  ReportDetail,
  ReportStatus,
  User,
} from '@/lib/types';
import type { MapMarker } from '@/components/MapView';
import { AuthorizedImage } from '@/components/AuthorizedImage';
import { Icon } from '@/components/Icon';
import {
  Alert,
  Badge,
  Button,
  Card,
  ErrorState,
  Field,
  InfoRow,
  Input,
  LoadingBlock,
  Modal,
  SectionCard,
  Select,
  StatusBadge,
  Textarea,
  cn,
} from '@/components/ui';

const MapView = dynamic(() => import('@/components/MapView'), {
  ssr: false,
  loading: () => <div className="h-[320px] w-full animate-pulse rounded-xl border border-slate-200 bg-slate-100" />,
});

const TRANSITION_HINTS: Partial<Record<ReportStatus, string>> = {
  UNDER_REVIEW: 'Let the citizen know the report is being reviewed by the team.',
  VALIDATED: 'Confirm the report describes a real waste issue that needs action.',
  REJECTED: 'Close the report with a mandatory note explaining the decision.',
  IN_PROGRESS: 'Mark field work as started (normally triggered when the operator starts the intervention).',
  RESOLVED: 'Close the report once the related intervention is completed.',
};

function isActiveIntervention(status: string | undefined | null): boolean {
  return status === 'PLANNED' || status === 'IN_PROGRESS';
}

export default function ReportDetailPage() {
  const params = useParams<{ id: string }>();
  const reportId = params?.id ?? '';
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [report, setReport] = useState<ReportDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [accessError, setAccessError] = useState<'forbidden' | 'notfound' | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [points, setPoints] = useState<CollectionPoint[]>([]);
  const [operators, setOperators] = useState<User[]>([]);

  const [lightbox, setLightbox] = useState<number | null>(null);

  // Status management state
  const [busyStatus, setBusyStatus] = useState<ReportStatus | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionDetails, setActionDetails] = useState<string[]>([]);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectNote, setRejectNote] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  // Intervention assignment state
  const [operatorId, setOperatorId] = useState('');
  const [plannedDate, setPlannedDate] = useState(addDaysISO(1));
  const [assignNotes, setAssignNotes] = useState('');
  const [assignErrors, setAssignErrors] = useState<{ operatorId?: string; plannedDate?: string }>({});
  const [assigning, setAssigning] = useState(false);
  const [assignMessage, setAssignMessage] = useState<string | null>(null);
  const [assignError, setAssignError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const applyReport = useCallback((next: ReportDetail) => {
    setReport(next);
    const op = next.assignedOperator;
    if (op) setOperatorId((current) => current || String(op.id));
  }, []);

  // Load the report.
  useEffect(() => {
    if (!reportId) return;
    let active = true;
    setLoading(true);
    setLoadError(null);
    setAccessError(null);
    apiFetch<{ report: ReportDetail }>(`/reports/${reportId}`, { method: 'GET' })
      .then((res) => {
        if (!active) return;
        applyReport(res.data.report);
      })
      .catch((err) => {
        if (!active) return;
        setReport(null);
        if (err instanceof ApiError && err.status === 404) setAccessError('notfound');
        else if (err instanceof ApiError && err.status === 403) setAccessError('forbidden');
        else setLoadError(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reportId, reloadKey, applyReport]);

  // Collection points for the map (best effort).
  useEffect(() => {
    let active = true;
    apiList<CollectionPoint>('/collection-points', { limit: 100, page: 1 })
      .then((res) => {
        if (active) setPoints(res.items);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // Operators for the assignment form (admin only, best effort).
  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    apiList<User>('/users', { role: 'OPERATOR', isActive: 'true', limit: 100, page: 1 })
      .then((res) => {
        if (active) setOperators(res.items);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const reloadReport = useCallback(async () => {
    try {
      const res = await apiFetch<{ report: ReportDetail }>(`/reports/${reportId}`, { method: 'GET' });
      if (mountedRef.current) applyReport(res.data.report);
    } catch {
      /* keep the current report if the refresh fails */
    }
  }, [reportId, applyReport]);

  const markers = useMemo<MapMarker[]>(() => {
    if (!report) return [];
    const list: MapMarker[] = [];
    if (Number.isFinite(report.latitude) && Number.isFinite(report.longitude)) {
      list.push({
        id: `report-${report.id}`,
        lat: report.latitude,
        lng: report.longitude,
        kind: 'report',
        color: TONE_HEX[REPORT_STATUS[report.status].tone],
        glyph: '!',
        tooltip: `Report #${report.id}`,
        popupTitle: `Report #${report.id}`,
        popupHtml:
          `<strong>${escapeHtml(report.category?.name ?? 'Uncategorised')}</strong><br/>` +
          `Status: ${escapeHtml(REPORT_STATUS[report.status].label)}<br/>` +
          `Citizen: ${escapeHtml(fullName(report.citizen))}`,
      });
    }
    for (const p of points) {
      if (!Number.isFinite(p.latitude) || !Number.isFinite(p.longitude)) continue;
      list.push({
        id: `point-${p.id}`,
        lat: p.latitude,
        lng: p.longitude,
        kind: 'point',
        color: '#0d9488',
        glyph: 'P',
        tooltip: p.name,
        popupTitle: p.name,
        popupHtml: `<strong>${escapeHtml(COLLECTION_POINT_TYPE[p.type].label)}</strong><br/>${escapeHtml(p.address)}`,
      });
    }
    return list;
  }, [report, points]);

  const updateStatus = async (nextStatus: ReportStatus, note?: string) => {
    if (!report) return;
    setBusyStatus(nextStatus);
    setActionError(null);
    setActionDetails([]);
    setActionSuccess(null);
    try {
      const body: { status: ReportStatus; note?: string } = { status: nextStatus };
      if (note) body.note = note;
      const res = await apiFetch<{ report: ReportDetail }>(`/reports/${report.id}/status`, { method: 'PATCH', body });
      if (!mountedRef.current) return;
      applyReport(res.data.report);
      setActionSuccess(res.message || `Report status updated to ${REPORT_STATUS[nextStatus].label}.`);
      setRejectMode(false);
      setRejectNote('');
      setRejectError(null);
    } catch (err) {
      if (!mountedRef.current) return;
      setActionError(errorMessage(err));
      setActionDetails(errorDetails(err));
    } finally {
      if (mountedRef.current) setBusyStatus(null);
    }
  };

  const submitRejection = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = rejectNote.trim();
    if (!trimmed) {
      setRejectError('A rejection note is required to explain the decision to the citizen.');
      return;
    }
    setRejectError(null);
    void updateStatus('REJECTED', trimmed);
  };

  const submitAssignment = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!report) return;
    setAssignMessage(null);
    setAssignError(null);
    const errs: { operatorId?: string; plannedDate?: string } = {};
    if (!operatorId) errs.operatorId = 'Select a field operator.';
    if (!plannedDate) errs.plannedDate = 'Choose a planned date.';
    setAssignErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setAssigning(true);
    try {
      const res = await apiFetch<{ intervention: Intervention }>('/interventions', {
        method: 'POST',
        body: {
          reportId: report.id,
          operatorId: Number(operatorId),
          plannedDate,
          notes: assignNotes.trim() || undefined,
        },
      });
      if (!mountedRef.current) return;
      setAssignNotes('');
      setAssignMessage(res.message || 'Intervention assigned. The report is now assigned to the operator.');
      await reloadReport();
    } catch (err) {
      if (!mountedRef.current) return;
      setAssignError(errorMessage(err));
      const details = errorDetails(err);
      if (details.length > 0) setAssignErrors({ operatorId: details.join(' · ') });
    } finally {
      if (mountedRef.current) setAssigning(false);
    }
  };

  /* ----------------------------- render ----------------------------- */

  if (loading) {
    return (
      <Card>
        <LoadingBlock label="Loading report…" className="min-h-[50vh]" />
      </Card>
    );
  }

  if (accessError) {
    return (
      <Card className="mx-auto max-w-xl p-8 text-center">
        <span className="mx-auto mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
          <Icon name={accessError === 'forbidden' ? 'lock' : 'search'} size={26} />
        </span>
        <h1 className="text-xl font-bold text-slate-900">
          {accessError === 'forbidden' ? 'You cannot access this report' : 'Report not found'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          {accessError === 'forbidden'
            ? 'This report exists but is not assigned to you. Only administrators and the operator assigned to the report can view it.'
            : 'The report may have been removed, or the link is incorrect.'}
        </p>
        <Link href="/reports" className="mt-6 inline-block">
          <Button variant="secondary" icon="chevronLeft">
            Back to reports
          </Button>
        </Link>
      </Card>
    );
  }

  if (loadError || !report) {
    return (
      <Card>
        <ErrorState message={loadError ?? 'Report unavailable.'} onRetry={() => setReloadKey((k) => k + 1)} />
      </Card>
    );
  }

  const statusMeta = REPORT_STATUS[report.status];
  const images = report.images ?? [];
  const allowedNext = REPORT_TRANSITIONS[report.status] ?? [];
  const intervention = report.intervention;
  const activeIntervention = isActiveIntervention(intervention?.status);
  const interventionCompleted = intervention?.status === 'COMPLETED';
  const canResolve = report.status === 'IN_PROGRESS' && interventionCompleted;
  const busy = busyStatus !== null;
  const isTerminal = report.status === 'RESOLVED' || report.status === 'REJECTED';
  const showAssignForm = isAdmin && report.status === 'VALIDATED' && !activeIntervention;

  const resolutionBlockedReason = !intervention
    ? 'No intervention is linked to this report yet.'
    : interventionCompleted
      ? ''
      : `The linked intervention is ${INTERVENTION_STATUS[intervention.status].label.toLowerCase()} — it must be completed before the report can be resolved.`;

  return (
    <div>
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link href="/reports" className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-emerald-700">
            <Icon name="chevronLeft" size={14} />
            Back to reports
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Report #{report.id}</h1>
            <StatusBadge meta={statusMeta} />
            {report.assignedOperator && (
              <Badge tone="indigo">Operator: {fullName(report.assignedOperator)}</Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Submitted {formatDateTime(report.createdAt)} · Last updated {formatDateTime(report.updatedAt)}
          </p>
        </div>
        <Button variant="secondary" icon="refresh" onClick={() => setReloadKey((k) => k + 1)}>
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* ------------------------- LEFT COLUMN ------------------------- */}
        <div className="min-w-0 space-y-5">
          {/* Photo gallery */}
          <Card className="overflow-hidden">
            {images.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center gap-2 bg-slate-50 text-slate-400">
                <Icon name="image" size={30} />
                <span className="text-sm">No photo attached to this report</span>
              </div>
            ) : (
              <div className="p-3 sm:p-4">
                <AuthorizedImage
                  src={images[0].url}
                  alt={`Photo 1 of report #${report.id}`}
                  className="h-72 w-full rounded-xl bg-slate-100 sm:h-[380px]"
                  imgClassName="object-contain"
                  onClick={() => setLightbox(0)}
                />
                {images.length > 1 && (
                  <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {images.map((img, idx) => (
                      <AuthorizedImage
                        key={img.id}
                        src={img.url}
                        alt={`Photo ${idx + 1} of report #${report.id}`}
                        className={cn(
                          'aspect-square w-full rounded-lg ring-1 ring-slate-200 transition hover:opacity-90',
                          idx === 0 && 'ring-2 ring-emerald-500',
                        )}
                        onClick={() => setLightbox(idx)}
                      />
                    ))}
                  </div>
                )}
                <p className="mt-2 px-1 text-[11px] text-slate-400">
                  {images.length} photo{images.length > 1 ? 's' : ''} · click a photo to enlarge
                </p>
              </div>
            )}
          </Card>

          {/* Description & metadata */}
          <SectionCard icon="reports" title="Report details">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Description</p>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-800">
                {report.description?.trim() ? report.description : 'The citizen did not provide a description.'}
              </p>
            </div>

            {report.adminNote && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">Administrator note</p>
                <p className="mt-1 whitespace-pre-line text-sm text-amber-900">{report.adminNote}</p>
              </div>
            )}

            <dl className="mt-4 grid grid-cols-1 gap-x-8 border-t border-slate-100 pt-3 sm:grid-cols-2">
              <InfoRow icon="tag" label="Category">
                {report.category?.name ?? '—'}
              </InfoRow>
              <InfoRow icon="user" label="Citizen">
                <span className="block font-medium">{fullName(report.citizen)}</span>
                <span className="block text-xs text-slate-500">{report.citizen?.email ?? '—'}</span>
              </InfoRow>
              <InfoRow icon="pin" label="Coordinates">
                <span className="font-mono text-xs sm:text-sm">{formatCoordinates(report.latitude, report.longitude)}</span>
                <a
                  href={`https://www.openstreetmap.org/?mlat=${report.latitude}&mlon=${report.longitude}#map=17/${report.latitude}/${report.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  OpenStreetMap
                  <Icon name="arrowUpRight" size={12} />
                </a>
              </InfoRow>
              <InfoRow icon="truck" label="Assigned operator">
                {report.assignedOperator ? fullName(report.assignedOperator) : 'Not assigned'}
              </InfoRow>
              <InfoRow icon="clock" label="Created at">
                {formatDateTime(report.createdAt)}
              </InfoRow>
              <InfoRow icon="refresh" label="Last update">
                {formatDateTime(report.updatedAt)}
              </InfoRow>
            </dl>
          </SectionCard>

          {/* Map */}
          <SectionCard
            icon="map"
            title="Location"
            description="Report position and known collection points (OpenStreetMap)"
          >
            <MapView
              markers={markers}
              height={330}
              emptyMessage="No coordinates available"
              center={[report.latitude, report.longitude]}
              zoom={14}
            />
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: TONE_HEX[statusMeta.tone] }} />
                This report
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-full bg-teal-600" />
                Collection point{points.length === 1 ? '' : 's'} ({points.length})
              </span>
              <span className="text-slate-400">Tiles &copy; OpenStreetMap contributors</span>
            </div>
          </SectionCard>
        </div>

        {/* ------------------------- RIGHT COLUMN ------------------------- */}
        <div className="space-y-5 lg:sticky lg:top-24">
          {isAdmin ? (
            <SectionCard
              icon="checkCircle"
              title="Manage report"
              description="Change the report status, assign a field intervention and follow its progress."
            >
              <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current status</span>
                <StatusBadge meta={statusMeta} />
              </div>

              {actionSuccess && (
                <Alert tone="success" className="mb-4" onDismiss={() => setActionSuccess(null)}>
                  {actionSuccess}
                </Alert>
              )}
              {actionError && (
                <Alert tone="error" className="mb-4" onDismiss={() => setActionError(null)}>
                  <p>{actionError}</p>
                  {actionDetails.length > 0 && (
                    <ul className="mt-1 list-inside list-disc text-xs">
                      {actionDetails.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  )}
                </Alert>
              )}

              {isTerminal ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                  <p className="font-semibold text-slate-800">
                    {report.status === 'RESOLVED' ? 'This report has been resolved.' : 'This report has been rejected.'}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed">
                    {report.status === 'RESOLVED'
                      ? 'The intervention is complete and the report is closed. No further status changes are possible.'
                      : 'Rejected reports are closed. No further status changes are possible.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Available actions</p>

                  {report.status === 'PENDING' && (
                    <ActionButton
                      title="Mark under review"
                      description={TRANSITION_HINTS.UNDER_REVIEW}
                      icon="eye"
                      variant="secondary"
                      loading={busyStatus === 'UNDER_REVIEW'}
                      disabled={busy}
                      onClick={() => void updateStatus('UNDER_REVIEW')}
                    />
                  )}

                  {(report.status === 'PENDING' || report.status === 'UNDER_REVIEW') && (
                    <ActionButton
                      title="Validate report"
                      description={TRANSITION_HINTS.VALIDATED}
                      icon="checkCircle"
                      variant="primary"
                      loading={busyStatus === 'VALIDATED'}
                      disabled={busy}
                      onClick={() => void updateStatus('VALIDATED')}
                    />
                  )}

                  {allowedNext.includes('REJECTED') && (
                    <ActionButton
                      title="Reject report"
                      description={TRANSITION_HINTS.REJECTED}
                      icon="ban"
                      variant="dangerSoft"
                      disabled={busy}
                      active={rejectMode}
                      onClick={() => {
                        setRejectMode((v) => !v);
                        setRejectError(null);
                        setActionError(null);
                      }}
                    />
                  )}

                  {rejectMode && allowedNext.includes('REJECTED') && (
                    <form onSubmit={submitRejection} className="rounded-xl border border-rose-200 bg-rose-50/60 p-4">
                      <Field
                        label="Rejection note"
                        htmlFor="reject-note"
                        required
                        error={rejectError ?? undefined}
                        hint="Stored as the administrator note and sent to the citizen with the rejection notification."
                      >
                        <Textarea
                          id="reject-note"
                          value={rejectNote}
                          onChange={(e) => {
                            setRejectNote(e.target.value);
                            if (rejectError) setRejectError(null);
                          }}
                          placeholder="Explain why this report is being rejected…"
                          maxLength={1000}
                          rows={3}
                          aria-invalid={rejectError ? true : undefined}
                          disabled={busy}
                        />
                      </Field>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button type="submit" variant="danger" size="sm" icon="ban" loading={busyStatus === 'REJECTED'} disabled={busy}>
                          Confirm rejection
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            setRejectMode(false);
                            setRejectError(null);
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  )}

                  {report.status === 'VALIDATED' && !activeIntervention && (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3 text-xs leading-relaxed text-slate-500">
                      <span className="font-semibold text-slate-700">Next step:</span> assign a field operator below. Creating the
                      intervention automatically moves the report to <span className="font-semibold">Assigned</span>.
                    </div>
                  )}

                  {report.status === 'ASSIGNED' && (
                    <>
                      <ActionButton
                        title="Start intervention"
                        description={TRANSITION_HINTS.IN_PROGRESS}
                        icon="play"
                        variant="primary"
                        loading={busyStatus === 'IN_PROGRESS'}
                        disabled={busy}
                        onClick={() => void updateStatus('IN_PROGRESS')}
                      />
                      <p className="text-[11px] leading-relaxed text-slate-400">
                        Tip: this normally happens automatically when the assigned operator starts the intervention from the
                        Interventions page.
                      </p>
                    </>
                  )}

                  {report.status === 'IN_PROGRESS' && (
                    <div className="space-y-2">
                      <ActionButton
                        title="Mark resolved"
                        description={
                          canResolve
                            ? 'The intervention is completed. Close the report and thank the citizen.'
                            : 'Available once the linked intervention is completed.'
                        }
                        icon="checkCircle"
                        variant="primary"
                        loading={busyStatus === 'RESOLVED'}
                        disabled={busy || !canResolve}
                        onClick={() => void updateStatus('RESOLVED')}
                      />
                      {!canResolve && resolutionBlockedReason && (
                        <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
                          <Icon name="info" size={13} className="mt-0.5 shrink-0" />
                          <span>{resolutionBlockedReason}</span>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Existing intervention */}
              {intervention && (
                <div className="mt-5 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">Intervention #{intervention.id}</p>
                    <StatusBadge meta={INTERVENTION_STATUS[intervention.status]} />
                  </div>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Operator</dt>
                      <dd className="text-right font-medium text-slate-800">{fullName(intervention.operator)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Planned date</dt>
                      <dd className="text-right font-medium text-slate-800">{formatDate(intervention.plannedDate)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Completed on</dt>
                      <dd className="text-right font-medium text-slate-800">
                        {intervention.completionDate ? formatDateTime(intervention.completionDate) : '—'}
                      </dd>
                    </div>
                  </dl>
                  {intervention.notes && (
                    <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Notes</p>
                      <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-600">{intervention.notes}</p>
                    </div>
                  )}
                  <Link
                    href="/interventions"
                    className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Manage in Interventions
                    <Icon name="arrowRight" size={13} />
                  </Link>
                </div>
              )}
            </SectionCard>
          ) : (
            <SectionCard icon="info" title="Intervention">
              {intervention ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">Intervention #{intervention.id}</p>
                    <StatusBadge meta={INTERVENTION_STATUS[intervention.status]} />
                  </div>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Operator</dt>
                      <dd className="text-right font-medium text-slate-800">{fullName(intervention.operator)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Planned date</dt>
                      <dd className="text-right font-medium text-slate-800">{formatDate(intervention.plannedDate)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Completed on</dt>
                      <dd className="text-right font-medium text-slate-800">
                        {intervention.completionDate ? formatDateTime(intervention.completionDate) : '—'}
                      </dd>
                    </div>
                  </dl>
                  {intervention.notes && (
                    <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Notes</p>
                      <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-600">{intervention.notes}</p>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm text-slate-500">No intervention is linked to this report yet.</p>
              )}
              <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
                Only administrators can change the report status or assign interventions. Start and complete your intervention
                from the Interventions page.
              </p>
              <Link
                href="/interventions"
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
              >
                Go to Interventions
                <Icon name="arrowRight" size={13} />
              </Link>
            </SectionCard>
          )}

          {/* Assign intervention (admin) */}
          {showAssignForm && (
            <SectionCard
              icon="truck"
              title="Assign intervention"
              description="Choose a field operator and a planned date. The operator and the citizen are notified."
            >
              {assignMessage && (
                <Alert tone="success" className="mb-4" onDismiss={() => setAssignMessage(null)}>
                  {assignMessage}
                </Alert>
              )}
              {assignError && (
                <Alert tone="error" className="mb-4" onDismiss={() => setAssignError(null)}>
                  {assignError}
                </Alert>
              )}
              <form onSubmit={submitAssignment} className="space-y-4" noValidate>
                <Field label="Field operator" htmlFor="assign-operator" required error={assignErrors.operatorId}>
                  <Select
                    id="assign-operator"
                    value={operatorId}
                    onChange={(e) => {
                      setOperatorId(e.target.value);
                      if (assignErrors.operatorId) setAssignErrors((p) => ({ ...p, operatorId: undefined }));
                    }}
                    aria-invalid={assignErrors.operatorId ? true : undefined}
                    disabled={assigning}
                  >
                    <option value="">Select an operator…</option>
                    {operators.map((op) => (
                      <option key={op.id} value={op.id}>
                        {fullName(op)} — {op.email}
                      </option>
                    ))}
                  </Select>
                  {operators.length === 0 && (
                    <p className="mt-1 text-xs text-amber-700">
                      No active field operator was found. Create one from the Users page first.
                    </p>
                  )}
                </Field>

                <Field label="Planned date" htmlFor="assign-date" required error={assignErrors.plannedDate}>
                  <Input
                    id="assign-date"
                    type="date"
                    value={plannedDate}
                    min={todayISO()}
                    onChange={(e) => {
                      setPlannedDate(e.target.value);
                      if (assignErrors.plannedDate) setAssignErrors((p) => ({ ...p, plannedDate: undefined }));
                    }}
                    aria-invalid={assignErrors.plannedDate ? true : undefined}
                    disabled={assigning}
                  />
                </Field>

                <Field label="Notes" htmlFor="assign-notes" hint="Optional instructions for the operator.">
                  <Textarea
                    id="assign-notes"
                    value={assignNotes}
                    onChange={(e) => setAssignNotes(e.target.value)}
                    placeholder="e.g. Bring a large truck, access via the side street…"
                    maxLength={2000}
                    rows={3}
                    disabled={assigning}
                  />
                </Field>

                <Button type="submit" icon="send" loading={assigning} className="w-full">
                  {assigning ? 'Assigning…' : 'Assign intervention'}
                </Button>
              </form>
            </SectionCard>
          )}
        </div>
      </div>

      {/* Lightbox */}
      <Modal
        open={lightbox !== null}
        onClose={() => setLightbox(null)}
        title={lightbox !== null ? `Photo ${lightbox + 1} of ${images.length}` : 'Photo'}
        description={report.category ? `Report #${report.id} · ${report.category.name}` : `Report #${report.id}`}
        size="full"
        footer={
          <>
            {images.length > 1 && (
              <>
                <Button
                  variant="secondary"
                  icon="chevronLeft"
                  onClick={() => setLightbox((i) => (i === null ? null : (i - 1 + images.length) % images.length))}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setLightbox((i) => (i === null ? null : (i + 1) % images.length))}
                >
                  Next
                  <Icon name="chevronRight" size={16} />
                </Button>
              </>
            )}
            <Button variant="primary" onClick={() => setLightbox(null)}>
              Close
            </Button>
          </>
        }
      >
        {lightbox !== null && images[lightbox] && (
          <AuthorizedImage
            key={images[lightbox].id}
            src={images[lightbox].url}
            alt={`Photo ${lightbox + 1} of report #${report.id}`}
            className="h-[60vh] w-full rounded-xl bg-slate-100"
            imgClassName="object-contain"
          />
        )}
      </Modal>
    </div>
  );
}

function ActionButton({
  title,
  description,
  icon,
  variant,
  loading = false,
  disabled = false,
  active = false,
  onClick,
}: {
  title: string;
  description?: string;
  icon: 'eye' | 'checkCircle' | 'ban' | 'play';
  variant: 'primary' | 'secondary' | 'dangerSoft';
  loading?: boolean;
  disabled?: boolean;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className={cn(
        'flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60',
        variant === 'primary' && 'border-emerald-600 bg-emerald-600 text-white shadow-sm hover:bg-emerald-700',
        variant === 'secondary' && 'border-slate-200 bg-white text-slate-800 shadow-sm hover:border-emerald-300 hover:bg-emerald-50/50',
        variant === 'dangerSoft' && 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100',
        active && variant === 'dangerSoft' && 'ring-2 ring-rose-300',
      )}
    >
      <span
        className={cn(
          'mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
          variant === 'primary' ? 'bg-white/15 text-white' : variant === 'dangerSoft' ? 'bg-white text-rose-600' : 'bg-emerald-50 text-emerald-700',
        )}
      >
        {loading ? <span className="block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Icon name={icon} size={16} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        {description && (
          <span className={cn('mt-0.5 block text-xs leading-relaxed', variant === 'primary' ? 'text-emerald-50/90' : 'text-slate-500')}>
            {description}
          </span>
        )}
      </span>
    </button>
  );
}
