'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { apiFetch, apiList, errorDetails, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  INTERVENTION_STATUS,
  INTERVENTION_STATUSES,
  REPORT_STATUS,
  addDaysISO,
  formatCoordinates,
  formatDate,
  formatDateTime,
  fullName,
  todayISO,
  truncate,
} from '@/lib/format';
import type {
  Intervention,
  InterventionStatus,
  PaginationMeta,
  Report,
  ReportDetail,
  User,
} from '@/lib/types';
import { AuthorizedImage } from '@/components/AuthorizedImage';
import { Icon } from '@/components/Icon';
import {
  ActiveBadge,
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  Pagination,
  Select,
  StatusBadge,
  TableSkeleton,
  TableWrap,
  Td,
  Textarea,
  Th,
} from '@/components/ui';

const DEFAULT_META: PaginationMeta = { page: 1, limit: 10, total: 0, totalPages: 1 };

interface StatusTarget {
  intervention: Intervention;
  next: InterventionStatus;
}

const STATUS_ACTION_COPY: Record<'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED', { title: string; description: string; confirm: string }> = {
  IN_PROGRESS: {
    title: 'Start intervention',
    description:
      'The linked report moves to “In progress” and the citizen is notified that work has started. You can add an optional note below.',
    confirm: 'Start intervention',
  },
  COMPLETED: {
    title: 'Complete intervention',
    description:
      'The completion date is recorded now and the citizen is notified that the intervention is complete. The report stays “In progress” until an administrator marks it resolved.',
    confirm: 'Complete intervention',
  },
  CANCELLED: {
    title: 'Cancel intervention',
    description:
      'The report returns to “Validated” and is unassigned from the operator. Both the citizen and the operator are notified. You can add an optional note below.',
    confirm: 'Cancel intervention',
  },
};

function InterventionsContent() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  // Table state
  const [items, setItems] = useState<Intervention[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>(DEFAULT_META);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<InterventionStatus | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Shared lookups (admin)
  const [operators, setOperators] = useState<User[]>([]);
  const [validatedReports, setValidatedReports] = useState<Report[]>([]);
  const [lookupsLoaded, setLookupsLoaded] = useState(false);

  // New intervention modal
  const [newOpen, setNewOpen] = useState(false);
  const [newReportId, setNewReportId] = useState('');
  const [newOperatorId, setNewOperatorId] = useState('');
  const [newPlannedDate, setNewPlannedDate] = useState(addDaysISO(1));
  const [newNotes, setNewNotes] = useState('');
  const [newErrors, setNewErrors] = useState<{ reportId?: string; operatorId?: string; plannedDate?: string }>({});
  const [newError, setNewError] = useState<string | null>(null);
  const [newDetails, setNewDetails] = useState<string[]>([]);
  const [newBusy, setNewBusy] = useState(false);
  const [newLookupsLoading, setNewLookupsLoading] = useState(false);

  // Edit modal (admin)
  const [editTarget, setEditTarget] = useState<Intervention | null>(null);
  const [editOperatorId, setEditOperatorId] = useState('');
  const [editPlannedDate, setEditPlannedDate] = useState('');
  const [editErrors, setEditErrors] = useState<{ operatorId?: string; plannedDate?: string }>({});
  const [editError, setEditError] = useState<string | null>(null);
  const [editBusy, setEditBusy] = useState(false);

  // Status change modal (start / complete / cancel)
  const [statusTarget, setStatusTarget] = useState<StatusTarget | null>(null);
  const [statusNotes, setStatusNotes] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);

  // Details modal
  const [detail, setDetail] = useState<Intervention | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [noteSuccess, setNoteSuccess] = useState<string | null>(null);
  const [noteErrorDetails, setNoteErrorDetails] = useState<string[]>([]);
  const [noteBusy, setNoteBusy] = useState(false);
  const [detailStatusBusy, setDetailStatusBusy] = useState<InterventionStatus | null>(null);
  const [detailActionError, setDetailActionError] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const detailIdRef = useRef<number | null>(null);
  detailIdRef.current = detail?.id ?? null;

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  // Table data
  useEffect(() => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    setDetails([]);
    apiList<Intervention>('/interventions', {
      status: statusFilter || undefined,
      search: search || undefined,
      page,
      limit: 10,
    })
      .then((res) => {
        if (reqId !== requestIdRef.current) return;
        setItems(res.items);
        setMeta(res.meta);
        if (res.items.length === 0 && page > 1) setPage(1);
      })
      .catch((err) => {
        if (reqId !== requestIdRef.current) return;
        setItems([]);
        setError(errorMessage(err));
        setDetails(errorDetails(err));
      })
      .finally(() => {
        if (reqId === requestIdRef.current) setLoading(false);
      });
  }, [statusFilter, search, page, reloadKey]);

  const loadOperators = useCallback(async (): Promise<User[]> => {
    const res = await apiList<User>('/users', { role: 'OPERATOR', isActive: 'true', limit: 100, page: 1 });
    setOperators(res.items);
    return res.items;
  }, []);

  // Lookups for the "New intervention" modal (admin only).
  useEffect(() => {
    if (!isAdmin || !newOpen) return;
    let active = true;
    setNewLookupsLoading(true);
    setLookupsLoaded(false);
    Promise.all([
      apiList<Report>('/reports', { status: 'VALIDATED', limit: 100, page: 1 }),
      apiList<User>('/users', { role: 'OPERATOR', isActive: 'true', limit: 100, page: 1 }),
    ])
      .then(([reportsRes, opsRes]) => {
        if (!active) return;
        setValidatedReports(reportsRes.items);
        setOperators(opsRes.items);
        setLookupsLoaded(true);
      })
      .catch((err) => {
        if (!active) return;
        setNewError(errorMessage(err));
      })
      .finally(() => {
        if (active) setNewLookupsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin, newOpen, reloadKey]);

  const applySearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const resetFilters = () => {
    setStatusFilter('');
    setSearchInput('');
    setSearch('');
    setPage(1);
  };

  const hasFilters = Boolean(statusFilter || search || searchInput);

  /* ----------------------------- details ----------------------------- */

  const refreshDetail = useCallback(async (id: number) => {
    try {
      const res = await apiFetch<{ intervention: Intervention }>(`/interventions/${id}`, { method: 'GET' });
      if (detailIdRef.current === id) setDetail(res.data.intervention);
    } catch {
      /* keep the currently displayed copy */
    }
  }, []);

  const openDetails = (row: Intervention) => {
    setDetail(row);
    setDetailError(null);
    setDetailActionError(null);
    setNoteText('');
    setNoteError(null);
    setNoteErrorDetails([]);
    setNoteSuccess(null);
    setDetailLoading(true);
    apiFetch<{ intervention: Intervention }>(`/interventions/${row.id}`, { method: 'GET' })
      .then((res) => {
        if (detailIdRef.current === row.id) setDetail(res.data.intervention);
      })
      .catch((err) => {
        if (detailIdRef.current === row.id) setDetailError(errorMessage(err));
      })
      .finally(() => {
        if (detailIdRef.current === row.id) setDetailLoading(false);
      });
  };

  const closeDetails = () => {
    setDetail(null);
    detailIdRef.current = null;
    setDetailLoading(false);
  };

  const submitNote = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!detail) return;
    setNoteSuccess(null);
    setNoteError(null);
    setNoteErrorDetails([]);
    const trimmed = noteText.trim();
    if (!trimmed) {
      setNoteError('Write a note before saving.');
      return;
    }
    setNoteBusy(true);
    try {
      const res = await apiFetch<{ intervention: Intervention }>(`/interventions/${detail.id}/notes`, {
        method: 'PATCH',
        body: { notes: trimmed },
      });
      setDetail(res.data.intervention);
      setNoteText('');
      setNoteSuccess(res.message || 'Note added to the intervention.');
      reload();
    } catch (err) {
      setNoteError(errorMessage(err));
      setNoteErrorDetails(errorDetails(err));
    } finally {
      setNoteBusy(false);
    }
  };

  const detailStatusAction = async (next: 'IN_PROGRESS' | 'COMPLETED') => {
    if (!detail) return;
    setDetailActionError(null);
    setNoteSuccess(null);
    setNoteError(null);
    setNoteErrorDetails([]);
    setDetailStatusBusy(next);
    try {
      const trimmed = noteText.trim();
      const res = await apiFetch<{ intervention: Intervention }>(`/interventions/${detail.id}/status`, {
        method: 'PATCH',
        body: trimmed ? { status: next, notes: trimmed } : { status: next },
      });
      setDetail(res.data.intervention);
      setNoteText('');
      setNoteSuccess(res.message || `Intervention marked as ${INTERVENTION_STATUS[next].label.toLowerCase()}.`);
      setNotice({ tone: 'success', text: res.message || `Intervention #${detail.id} is now ${INTERVENTION_STATUS[next].label.toLowerCase()}.` });
      reload();
    } catch (err) {
      setDetailActionError(errorMessage(err));
    } finally {
      setDetailStatusBusy(null);
    }
  };

  /* --------------------------- create / edit --------------------------- */

  const openNew = () => {
    setNewReportId('');
    setNewOperatorId('');
    setNewPlannedDate(addDaysISO(1));
    setNewNotes('');
    setNewErrors({});
    setNewError(null);
    setNewDetails([]);
    setNewOpen(true);
  };

  const submitNew = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setNewError(null);
    setNewDetails([]);
    const errs: { reportId?: string; operatorId?: string; plannedDate?: string } = {};
    if (!newReportId) errs.reportId = 'Select a validated report.';
    if (!newOperatorId) errs.operatorId = 'Select a field operator.';
    if (!newPlannedDate) errs.plannedDate = 'Choose a planned date.';
    setNewErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setNewBusy(true);
    try {
      const res = await apiFetch<{ intervention: Intervention }>('/interventions', {
        method: 'POST',
        body: {
          reportId: Number(newReportId),
          operatorId: Number(newOperatorId),
          plannedDate: newPlannedDate,
          notes: newNotes.trim() || undefined,
        },
      });
      setNewOpen(false);
      setNotice({
        tone: 'success',
        text: res.message || `Intervention #${res.data.intervention.id} created. The operator and the citizen have been notified.`,
      });
      reload();
    } catch (err) {
      setNewError(errorMessage(err));
      setNewDetails(errorDetails(err));
    } finally {
      setNewBusy(false);
    }
  };

  const openEdit = async (row: Intervention) => {
    setEditTarget(row);
    setEditOperatorId(row.operatorId ? String(row.operatorId) : '');
    setEditPlannedDate(row.plannedDate);
    setEditErrors({});
    setEditError(null);
    if (operators.length === 0) {
      try {
        await loadOperators();
      } catch {
        /* the select stays empty; the API error is shown on submit */
      }
    }
  };

  const submitEdit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditError(null);
    const errs: { operatorId?: string; plannedDate?: string } = {};
    if (!editOperatorId) errs.operatorId = 'Select a field operator.';
    if (!editPlannedDate) errs.plannedDate = 'Choose a planned date.';
    setEditErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setEditBusy(true);
    try {
      const res = await apiFetch<{ intervention: Intervention }>(`/interventions/${editTarget.id}`, {
        method: 'PATCH',
        body: { operatorId: Number(editOperatorId), plannedDate: editPlannedDate },
      });
      setEditTarget(null);
      setNotice({ tone: 'success', text: res.message || `Intervention #${editTarget.id} updated.` });
      reload();
      if (detailIdRef.current === editTarget.id) void refreshDetail(editTarget.id);
    } catch (err) {
      setEditError(errorMessage(err));
    } finally {
      setEditBusy(false);
    }
  };

  /* --------------------------- status change --------------------------- */

  const openStatus = (intervention: Intervention, next: InterventionStatus) => {
    setStatusTarget({ intervention, next });
    setStatusNotes('');
    setStatusError(null);
  };

  const submitStatus = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!statusTarget) return;
    const { intervention, next } = statusTarget;
    setStatusError(null);
    setStatusBusy(true);
    try {
      const trimmed = statusNotes.trim();
      const res = await apiFetch<{ intervention: Intervention }>(`/interventions/${intervention.id}/status`, {
        method: 'PATCH',
        body: trimmed ? { status: next, notes: trimmed } : { status: next },
      });
      setStatusTarget(null);
      setNotice({
        tone: 'success',
        text: res.message || `Intervention #${intervention.id} is now ${INTERVENTION_STATUS[next].label.toLowerCase()}.`,
      });
      reload();
      if (detailIdRef.current === intervention.id) void refreshDetail(intervention.id);
    } catch (err) {
      setStatusError(errorMessage(err));
    } finally {
      setStatusBusy(false);
    }
  };

  const canOperate = (it: Intervention): boolean => isAdmin || (user != null && it.operatorId === user.id);
  const isActiveStatus = (s: InterventionStatus): boolean => s === 'PLANNED' || s === 'IN_PROGRESS';

  const statusCopy = statusTarget ? STATUS_ACTION_COPY[statusTarget.next as 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'] : null;

  return (
    <div>
      <PageHeader
        icon="truck"
        title="Interventions"
        description={
          isAdmin
            ? 'Assign field operators to validated reports and follow every intervention from planned to completed.'
            : 'Your assigned interventions. Start work when you arrive on site and complete it when the waste has been collected.'
        }
        actions={
          <>
            <Button variant="secondary" icon="refresh" onClick={reload} loading={loading}>
              Refresh
            </Button>
            {isAdmin && (
              <Button icon="plus" onClick={openNew}>
                New intervention
              </Button>
            )}
          </>
        }
      />

      {notice && (
        <Alert tone={notice.tone} className="mb-5" onDismiss={() => setNotice(null)}>
          {notice.text}
        </Alert>
      )}

      <Card className="mb-5 p-4 sm:p-5">
        <form onSubmit={applySearch} className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-[200px_minmax(0,1fr)_auto] xl:items-end">
          <Field label="Status" htmlFor="int-filter-status">
            <Select
              id="int-filter-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as InterventionStatus | '');
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {INTERVENTION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {INTERVENTION_STATUS[s].label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Search" htmlFor="int-filter-search">
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                <Icon name="search" size={16} />
              </span>
              <Input
                id="int-filter-search"
                type="search"
                placeholder="Report ID, operator name or notes…"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-9"
              />
            </div>
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" icon="search">
              Search
            </Button>
            <Button type="button" variant="secondary" icon="refresh" onClick={resetFilters} disabled={!hasFilters}>
              Reset
            </Button>
          </div>
        </form>
      </Card>

      <Card className="overflow-hidden">
        {loading && items.length === 0 ? (
          <TableSkeleton rows={6} cols={8} />
        ) : error ? (
          <ErrorState message={error} details={details} onRetry={reload} />
        ) : items.length === 0 ? (
          <EmptyState
            icon="truck"
            title="No interventions found"
            description={
              hasFilters
                ? 'No interventions match the current filters.'
                : isAdmin
                  ? 'Validate a report, then create an intervention to assign it to a field operator.'
                  : 'You have no assigned interventions yet. Your administrator will assign work to you here.'
            }
            action={
              hasFilters ? (
                <Button variant="secondary" icon="refresh" onClick={resetFilters}>
                  Reset filters
                </Button>
              ) : isAdmin ? (
                <Button icon="plus" onClick={openNew}>
                  New intervention
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className={loading ? 'opacity-60 transition' : 'transition'}>
              <TableWrap className="[&>table]:min-w-[1080px]">
                <thead className="bg-slate-50/80">
                  <tr>
                    <Th>ID</Th>
                    <Th>Report</Th>
                    <Th>Operator</Th>
                    <Th>Planned date</Th>
                    <Th>Status</Th>
                    <Th>Completed</Th>
                    <Th>Notes</Th>
                    <Th className="text-right">Actions</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it) => {
                    const allowed = canOperate(it);
                    const canStart = it.status === 'PLANNED' && allowed;
                    const canComplete = it.status === 'IN_PROGRESS' && allowed;
                    const canCancel = isAdmin && isActiveStatus(it.status);
                    const canEdit = isAdmin && isActiveStatus(it.status);
                    return (
                      <tr key={it.id} className="transition hover:bg-slate-50/70">
                        <Td className="font-semibold text-slate-900">#{it.id}</Td>
                        <Td>
                          <Link
                            href={`/reports/${it.reportId}`}
                            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                          >
                            Report #{it.reportId}
                            <Icon name="arrowUpRight" size={13} />
                          </Link>
                          {it.report?.category?.name && (
                            <span className="block text-xs text-slate-400">{it.report.category.name}</span>
                          )}
                        </Td>
                        <Td>
                          <span className="block font-medium text-slate-800">{fullName(it.operator)}</span>
                          {it.operator?.email && <span className="block text-xs text-slate-400">{it.operator.email}</span>}
                        </Td>
                        <Td className="whitespace-nowrap">{formatDate(it.plannedDate)}</Td>
                        <Td>
                          <StatusBadge meta={INTERVENTION_STATUS[it.status]} />
                        </Td>
                        <Td className="whitespace-nowrap text-xs text-slate-500">
                          {it.completionDate ? formatDateTime(it.completionDate) : '—'}
                        </Td>
                        <Td className="max-w-[200px]">
                          <span className="block text-xs text-slate-500" title={it.notes ?? ''}>
                            {truncate(it.notes, 60)}
                          </span>
                        </Td>
                        <Td>
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <Button variant="secondary" size="sm" icon="eye" onClick={() => openDetails(it)}>
                              Details
                            </Button>
                            {canStart && (
                              <Button variant="primary" size="sm" icon="play" onClick={() => openStatus(it, 'IN_PROGRESS')}>
                                Start
                              </Button>
                            )}
                            {canComplete && (
                              <Button variant="primary" size="sm" icon="checkCircle" onClick={() => openStatus(it, 'COMPLETED')}>
                                Complete
                              </Button>
                            )}
                            {canEdit && (
                              <Button variant="secondary" size="sm" icon="edit" onClick={() => void openEdit(it)}>
                                Edit
                              </Button>
                            )}
                            {canCancel && (
                              <Button variant="dangerSoft" size="sm" icon="ban" onClick={() => openStatus(it, 'CANCELLED')}>
                                Cancel
                              </Button>
                            )}
                          </div>
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </TableWrap>
            </div>
            <Pagination meta={meta} onPageChange={setPage} disabled={loading} />
          </>
        )}
      </Card>

      {/* ------------------------- New intervention ------------------------- */}
      <Modal
        open={newOpen}
        onClose={() => {
          if (!newBusy) setNewOpen(false);
        }}
        title="New intervention"
        description="Assign a validated report to an active field operator."
        size="lg"
        footer={
          <>
            <Button variant="secondary" disabled={newBusy} onClick={() => setNewOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="new-intervention-form" icon="send" loading={newBusy} disabled={newLookupsLoading}>
              Create intervention
            </Button>
          </>
        }
      >
        {newLookupsLoading ? (
          <LoadingBlock label="Loading validated reports and operators…" />
        ) : (
          <form id="new-intervention-form" onSubmit={submitNew} noValidate className="space-y-4">
            {newError && (
              <Alert tone="error" onDismiss={() => setNewError(null)}>
                <p>{newError}</p>
                {newDetails.length > 0 && (
                  <ul className="mt-1 list-inside list-disc text-xs">
                    {newDetails.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                )}
              </Alert>
            )}

            {lookupsLoaded && validatedReports.length === 0 && (
              <Alert tone="warning" title="No validated reports are waiting">
                Validate a pending report first, then come back to assign it.{' '}
                <Link href="/reports?status=PENDING" className="font-semibold underline">
                  Review pending reports
                </Link>
              </Alert>
            )}

            <Field
              label="Validated report"
              htmlFor="new-report"
              required
              error={newErrors.reportId}
              hint="Only reports with the VALIDATED status can receive a new intervention."
            >
              <Select
                id="new-report"
                value={newReportId}
                onChange={(e) => {
                  setNewReportId(e.target.value);
                  if (newErrors.reportId) setNewErrors((p) => ({ ...p, reportId: undefined }));
                }}
                aria-invalid={newErrors.reportId ? true : undefined}
                disabled={newBusy}
              >
                <option value="">
                  {validatedReports.length === 0 ? 'No validated reports available' : 'Select a validated report…'}
                </option>
                {validatedReports.map((r) => (
                  <option key={r.id} value={r.id}>
                    #{r.id} — {r.category?.name ?? 'Uncategorised'} — {fullName(r.citizen)} ({formatDate(r.createdAt)})
                  </option>
                ))}
              </Select>
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Field operator" htmlFor="new-operator" required error={newErrors.operatorId}>
                <Select
                  id="new-operator"
                  value={newOperatorId}
                  onChange={(e) => {
                    setNewOperatorId(e.target.value);
                    if (newErrors.operatorId) setNewErrors((p) => ({ ...p, operatorId: undefined }));
                  }}
                  aria-invalid={newErrors.operatorId ? true : undefined}
                  disabled={newBusy}
                >
                  <option value="">{operators.length === 0 ? 'No active operators' : 'Select an operator…'}</option>
                  {operators.map((op) => (
                    <option key={op.id} value={op.id}>
                      {fullName(op)} — {op.email}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Planned date" htmlFor="new-date" required error={newErrors.plannedDate}>
                <Input
                  id="new-date"
                  type="date"
                  value={newPlannedDate}
                  onChange={(e) => {
                    setNewPlannedDate(e.target.value);
                    if (newErrors.plannedDate) setNewErrors((p) => ({ ...p, plannedDate: undefined }));
                  }}
                  aria-invalid={newErrors.plannedDate ? true : undefined}
                  disabled={newBusy}
                />
              </Field>
            </div>

            <Field label="Notes" htmlFor="new-notes" hint="Optional instructions for the operator.">
              <Textarea
                id="new-notes"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="e.g. Collect the overflowing bins near the school entrance…"
                maxLength={2000}
                rows={3}
                disabled={newBusy}
              />
            </Field>

            <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs leading-relaxed text-sky-800">
              <Icon name="info" size={15} className="mt-0.5 shrink-0 text-sky-600" />
              <span>
                Creating the intervention moves the report to <span className="font-semibold">Assigned</span> and notifies both the
                operator and the citizen.
              </span>
            </div>
          </form>
        )}
      </Modal>

      {/* ------------------------- Edit intervention ------------------------- */}
      <Modal
        open={editTarget !== null}
        onClose={() => {
          if (!editBusy) setEditTarget(null);
        }}
        title={editTarget ? `Edit intervention #${editTarget.id}` : 'Edit intervention'}
        description="Change the assigned operator or the planned date. The new operator and the citizen are notified."
        size="md"
        footer={
          <>
            <Button variant="secondary" disabled={editBusy} onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" form="edit-intervention-form" icon="check" loading={editBusy}>
              Save changes
            </Button>
          </>
        }
      >
        {editTarget && (
          <form id="edit-intervention-form" onSubmit={submitEdit} noValidate className="space-y-4">
            {editError && (
              <Alert tone="error" onDismiss={() => setEditError(null)}>
                {editError}
              </Alert>
            )}
            <Field label="Field operator" htmlFor="edit-operator" required error={editErrors.operatorId}>
              <Select
                id="edit-operator"
                value={editOperatorId}
                onChange={(e) => {
                  setEditOperatorId(e.target.value);
                  if (editErrors.operatorId) setEditErrors((p) => ({ ...p, operatorId: undefined }));
                }}
                aria-invalid={editErrors.operatorId ? true : undefined}
                disabled={editBusy}
              >
                <option value="">Select an operator…</option>
                {operators.map((op) => (
                  <option key={op.id} value={op.id}>
                    {fullName(op)} — {op.email}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Planned date" htmlFor="edit-date" required error={editErrors.plannedDate}>
              <Input
                id="edit-date"
                type="date"
                value={editPlannedDate}
                onChange={(e) => {
                  setEditPlannedDate(e.target.value);
                  if (editErrors.plannedDate) setEditErrors((p) => ({ ...p, plannedDate: undefined }));
                }}
                aria-invalid={editErrors.plannedDate ? true : undefined}
                disabled={editBusy}
              />
            </Field>
            <p className="text-xs leading-relaxed text-slate-500">
              Notes are managed from the intervention details: every note is appended to the history so nothing is lost.
            </p>
          </form>
        )}
      </Modal>

      {/* ------------------------- Status change ------------------------- */}
      <Modal
        open={statusTarget !== null}
        onClose={() => {
          if (!statusBusy) setStatusTarget(null);
        }}
        title={statusTarget && statusCopy ? `${statusCopy.title} #${statusTarget.intervention.id}` : 'Update status'}
        description={statusCopy?.description}
        size="md"
        footer={
          <>
            <Button variant="secondary" disabled={statusBusy} onClick={() => setStatusTarget(null)}>
              Close
            </Button>
            <Button
              type="submit"
              form="status-change-form"
              variant={statusTarget?.next === 'CANCELLED' ? 'danger' : 'primary'}
              icon={statusTarget?.next === 'CANCELLED' ? 'ban' : statusTarget?.next === 'COMPLETED' ? 'checkCircle' : 'play'}
              loading={statusBusy}
            >
              {statusCopy?.confirm ?? 'Confirm'}
            </Button>
          </>
        }
      >
        {statusTarget && (
          <form id="status-change-form" onSubmit={submitStatus} className="space-y-4">
            {statusError && (
              <Alert tone="error" onDismiss={() => setStatusError(null)}>
                {statusError}
              </Alert>
            )}
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-4 py-3 text-sm">
              <span className="text-slate-500">Status:</span>
              <StatusBadge meta={INTERVENTION_STATUS[statusTarget.intervention.status]} />
              <Icon name="arrowRight" size={14} className="text-slate-400" />
              <StatusBadge meta={INTERVENTION_STATUS[statusTarget.next]} />
            </div>
            <Field
              label="Note (optional)"
              htmlFor="status-notes"
              hint="Appended to the intervention's notes history and shared with the citizen where relevant."
            >
              <Textarea
                id="status-notes"
                value={statusNotes}
                onChange={(e) => setStatusNotes(e.target.value)}
                placeholder="e.g. On site, bins blocked by parked cars — returning tomorrow."
                maxLength={2000}
                rows={3}
                disabled={statusBusy}
              />
            </Field>
          </form>
        )}
      </Modal>

      {/* ------------------------- Details ------------------------- */}
      <Modal
        open={detail !== null}
        onClose={closeDetails}
        title={detail ? `Intervention #${detail.id}` : 'Intervention details'}
        description={detail ? `Planned for ${formatDate(detail.plannedDate)}` : undefined}
        size="xl"
        footer={
          <>
            {detail && (detail.status === 'PLANNED' || detail.status === 'IN_PROGRESS') && canOperate(detail) && (
              <Button
                variant="primary"
                icon={detail.status === 'PLANNED' ? 'play' : 'checkCircle'}
                loading={detailStatusBusy === (detail.status === 'PLANNED' ? 'IN_PROGRESS' : 'COMPLETED')}
                disabled={detailStatusBusy !== null || noteBusy}
                onClick={() => void detailStatusAction(detail.status === 'PLANNED' ? 'IN_PROGRESS' : 'COMPLETED')}
              >
                {detail.status === 'PLANNED' ? 'Start intervention' : 'Complete intervention'}
              </Button>
            )}
            <Button variant="secondary" onClick={closeDetails}>
              Close
            </Button>
          </>
        }
      >
        {detail && (
          <div className="space-y-5">
            {detailError && <Alert tone="warning">{detailError}</Alert>}

            {/* Summary row */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge meta={INTERVENTION_STATUS[detail.status]} />
                <Badge tone="indigo">Operator: {fullName(detail.operator)}</Badge>
                <Badge tone="slate">Planned: {formatDate(detail.plannedDate)}</Badge>
                {detail.completionDate && <Badge tone="emerald">Completed: {formatDateTime(detail.completionDate)}</Badge>}
              </div>
              <Link
                href={`/reports/${detail.reportId}`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
              >
                Open report #{detail.reportId}
                <Icon name="arrowUpRight" size={13} />
              </Link>
            </div>

            {detailLoading && (
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="block h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-emerald-500" />
                Refreshing details…
              </div>
            )}

            {detailActionError && (
              <Alert tone="error" onDismiss={() => setDetailActionError(null)}>
                {detailActionError}
              </Alert>
            )}

            {/* Report summary */}
            <div>
              <h3 className="mb-2.5 text-sm font-semibold text-slate-900">Report summary</h3>
              {detail.report ? (
                <div className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {detail.report.category?.name && <Badge tone="teal">{detail.report.category.name}</Badge>}
                    <StatusBadge meta={REPORT_STATUS[detail.report.status]} />
                    <span className="text-xs text-slate-500">Reported by {fullName(detail.report.citizen)}</span>
                  </div>
                  <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                    {detail.report.description?.trim() ? detail.report.description : 'No description was provided.'}
                  </p>
                  <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <Icon name="pin" size={14} className="text-slate-400" />
                    <span className="font-mono">{formatCoordinates(detail.report.latitude, detail.report.longitude)}</span>
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${detail.report.latitude}&mlon=${detail.report.longitude}#map=17/${detail.report.latitude}/${detail.report.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                    >
                      OpenStreetMap
                      <Icon name="arrowUpRight" size={12} />
                    </a>
                  </p>
                  {(detail.report.images ?? []).length > 0 && (
                    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {detail.report.images.map((img, idx) => (
                        <AuthorizedImage
                          key={img.id}
                          src={img.url}
                          alt={`Photo ${idx + 1} of report #${detail.reportId}`}
                          className="aspect-[4/3] w-full rounded-lg ring-1 ring-slate-200"
                        />
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-slate-200 px-4 py-3 text-sm text-slate-500">
                  Report details are not included in this response.{' '}
                  <Link href={`/reports/${detail.reportId}`} className="font-semibold text-emerald-700 hover:underline">
                    Open report #{detail.reportId}
                  </Link>
                </p>
              )}
            </div>

            {/* Notes history */}
            <div>
              <h3 className="mb-2.5 text-sm font-semibold text-slate-900">Notes history</h3>
              {(() => {
                const lines = (detail.notes ?? '')
                  .split('\n')
                  .map((l) => l.trim())
                  .filter(Boolean);
                if (lines.length === 0) {
                  return (
                    <p className="rounded-xl border border-dashed border-slate-200 px-4 py-3 text-sm text-slate-500">
                      No notes have been added to this intervention yet.
                    </p>
                  );
                }
                return (
                  <ol className="space-y-2">
                    {lines.map((line, i) => (
                      <li key={i} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
                        <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[10px] font-bold text-emerald-700">
                          {i + 1}
                        </span>
                        <span className="min-w-0 flex-1 whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">{line}</span>
                      </li>
                    ))}
                  </ol>
                );
              })()}
            </div>

            {/* Add note / optional status note */}
            {detail.status !== 'CANCELLED' && (
              <form onSubmit={submitNote} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <Field
                  label="Add a note"
                  htmlFor="detail-note"
                  error={noteError ?? undefined}
                  hint={
                    detail.status === 'PLANNED' || detail.status === 'IN_PROGRESS'
                      ? 'Saved to the history with “Add note”, or attached to the status change when you use the status button below.'
                      : 'Saved to the history with “Add note”.'
                  }
                >
                  <Textarea
                    id="detail-note"
                    value={noteText}
                    onChange={(e) => {
                      setNoteText(e.target.value);
                      if (noteError) setNoteError(null);
                    }}
                    placeholder="Write an update about this intervention…"
                    maxLength={2000}
                    rows={3}
                    aria-invalid={noteError ? true : undefined}
                    disabled={noteBusy || detailStatusBusy !== null}
                  />
                </Field>
                {noteErrorDetails.length > 0 && (
                  <ul className="mt-2 list-inside list-disc text-xs text-rose-600">
                    {noteErrorDetails.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                )}
                {noteSuccess && (
                  <Alert tone="success" className="mt-3" onDismiss={() => setNoteSuccess(null)}>
                    {noteSuccess}
                  </Alert>
                )}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">{noteText.length}/2000 characters</span>
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    icon="plus"
                    loading={noteBusy}
                    disabled={detailStatusBusy !== null || !noteText.trim()}
                  >
                    Add note
                  </Button>
                </div>
              </form>
            )}

            {detail.status === 'CANCELLED' && (
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-500">
                This intervention was cancelled. Notes can no longer be added, and the linked report returned to the validated
                queue.
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function InterventionsPage() {
  return (
    <InterventionsContent />
  );
}
