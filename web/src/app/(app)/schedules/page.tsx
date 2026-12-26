'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { apiFetch, apiList, errorDetails, errorMessage } from '@/lib/api';
import { SCHEDULE_STATUS, formatDate, formatTime, todayISO, truncate } from '@/lib/format';
import type { Category, PaginationMeta, Schedule, ScheduleStatus } from '@/lib/types';
import { RoleGuard } from '@/components/RoleGuard';
import { Icon } from '@/components/Icon';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  EmptyState,
  ErrorState,
  Field,
  Input,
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

interface ScheduleFormState {
  title: string;
  area: string;
  collectionDate: string;
  startTime: string;
  endTime: string;
  categoryId: string;
  notes: string;
}

type ScheduleFormErrors = Partial<Record<keyof ScheduleFormState, string>>;

function ScheduleFormModal({
  open,
  initial,
  categories,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial: Schedule | null;
  categories: Category[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [form, setForm] = useState<ScheduleFormState>({
    title: '',
    area: '',
    collectionDate: todayISO(),
    startTime: '08:00',
    endTime: '12:00',
    categoryId: '',
    notes: '',
  });
  const [errors, setErrors] = useState<ScheduleFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setSubmitError(null);
    setDetails([]);
    if (initial) {
      setForm({
        title: initial.title,
        area: initial.area,
        collectionDate: initial.collectionDate,
        startTime: formatTime(initial.startTime, '08:00'),
        endTime: formatTime(initial.endTime, '12:00'),
        categoryId: initial.wasteCategoryId ? String(initial.wasteCategoryId) : '',
        notes: initial.notes ?? '',
      });
    } else {
      setForm({
        title: '',
        area: '',
        collectionDate: todayISO(),
        startTime: '08:00',
        endTime: '12:00',
        categoryId: '',
        notes: '',
      });
    }
  }, [open, initial]);

  const setField = <K extends keyof ScheduleFormState>(key: K, value: ScheduleFormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  // Active categories, plus the schedule's current category when editing a schedule whose category is inactive.
  const categoryOptions = categories.filter(
    (c) => c.isActive || (initial?.wasteCategoryId != null && c.id === initial.wasteCategoryId),
  );

  const validate = (): boolean => {
    const next: ScheduleFormErrors = {};
    if (!form.title.trim()) next.title = 'Title is required.';
    if (!form.area.trim()) next.area = 'Area is required.';
    if (!form.collectionDate) next.collectionDate = 'Collection date is required.';
    if (!form.startTime) next.startTime = 'Start time is required.';
    if (!form.endTime) next.endTime = 'End time is required.';
    else if (form.startTime && form.endTime && form.endTime <= form.startTime) {
      next.endTime = 'End time must be after the start time.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitError(null);
    setDetails([]);
    if (!validate()) return;
    setSubmitting(true);
    try {
      const trimmedNotes = form.notes.trim();
      const base = {
        title: form.title.trim(),
        area: form.area.trim(),
        collectionDate: form.collectionDate,
        startTime: form.startTime,
        endTime: form.endTime,
      };
      let res;
      if (initial) {
        res = await apiFetch<{ schedule: Schedule }>(`/schedules/${initial.id}`, {
          method: 'PATCH',
          body: {
            ...base,
            wasteCategoryId: form.categoryId ? Number(form.categoryId) : null,
            notes: trimmedNotes,
          },
        });
      } else {
        res = await apiFetch<{ schedule: Schedule }>('/schedules', {
          method: 'POST',
          body: {
            ...base,
            ...(form.categoryId ? { wasteCategoryId: Number(form.categoryId) } : {}),
            ...(trimmedNotes ? { notes: trimmedNotes } : {}),
          },
        });
      }
      onSaved(
        res.message ||
          (initial
            ? 'Schedule updated. Citizens have been notified of the change.'
            : 'Schedule created. Citizens have been notified of the new collection.'),
      );
    } catch (err) {
      setSubmitError(errorMessage(err));
      setDetails(errorDetails(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? `Edit schedule #${initial.id}` : 'New collection schedule'}
      description="Citizens receive a notification when a schedule is created, updated or cancelled."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="schedule-form" icon="check" loading={submitting}>
            {initial ? 'Save changes' : 'Create schedule'}
          </Button>
        </>
      }
    >
      <form id="schedule-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {submitError && (
          <Alert tone="error" onDismiss={() => setSubmitError(null)}>
            <p>{submitError}</p>
            {details.length > 0 && (
              <ul className="mt-1 list-inside list-disc text-xs">
                {details.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            )}
          </Alert>
        )}

        <Field label="Title" htmlFor="sch-title" required error={errors.title}>
          <Input
            id="sch-title"
            value={form.title}
            onChange={(e) => setField('title', e.target.value)}
            placeholder="e.g. Organic waste collection — Centre Ville"
            maxLength={150}
            aria-invalid={errors.title ? true : undefined}
            disabled={submitting}
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Area" htmlFor="sch-area" required error={errors.area}>
            <Input
              id="sch-area"
              value={form.area}
              onChange={(e) => setField('area', e.target.value)}
              placeholder="e.g. Centre Ville"
              maxLength={100}
              aria-invalid={errors.area ? true : undefined}
              disabled={submitting}
            />
          </Field>
          <Field label="Waste category" htmlFor="sch-category" hint="Optional — leave empty for mixed or general waste.">
            <Select
              id="sch-category"
              value={form.categoryId}
              onChange={(e) => setField('categoryId', e.target.value)}
              disabled={submitting}
            >
              <option value="">No specific category</option>
              {categoryOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.isActive ? '' : ' (inactive)'}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Collection date" htmlFor="sch-date" required error={errors.collectionDate}>
            <Input
              id="sch-date"
              type="date"
              value={form.collectionDate}
              onChange={(e) => setField('collectionDate', e.target.value)}
              aria-invalid={errors.collectionDate ? true : undefined}
              disabled={submitting}
            />
          </Field>
          <Field label="Start time" htmlFor="sch-start" required error={errors.startTime}>
            <Input
              id="sch-start"
              type="time"
              value={form.startTime}
              onChange={(e) => setField('startTime', e.target.value)}
              aria-invalid={errors.startTime ? true : undefined}
              disabled={submitting}
            />
          </Field>
          <Field label="End time" htmlFor="sch-end" required error={errors.endTime}>
            <Input
              id="sch-end"
              type="time"
              value={form.endTime}
              onChange={(e) => setField('endTime', e.target.value)}
              aria-invalid={errors.endTime ? true : undefined}
              disabled={submitting}
            />
          </Field>
        </div>

        <Field label="Notes" htmlFor="sch-notes" hint="Optional instructions shown to citizens (e.g. bin placement, exceptions).">
          <Textarea
            id="sch-notes"
            value={form.notes}
            onChange={(e) => setField('notes', e.target.value)}
            placeholder="e.g. Leave bins outside before 07:00"
            maxLength={1000}
            rows={3}
            disabled={submitting}
          />
        </Field>

        <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs leading-relaxed text-sky-800">
          <Icon name="info" size={15} className="mt-0.5 shrink-0 text-sky-600" />
          <span>
            Saving {initial ? 'changes to a scheduled collection' : 'a new schedule'} sends a notification to every active citizen.
          </span>
        </div>
      </form>
    </Modal>
  );
}

function SchedulesContent() {
  const [items, setItems] = useState<Schedule[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>(DEFAULT_META);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);

  const [statusFilter, setStatusFilter] = useState<ScheduleStatus | ''>('');
  const [upcoming, setUpcoming] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [categories, setCategories] = useState<Category[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Schedule | null>(null);
  const [cancelling, setCancelling] = useState<Schedule | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const requestIdRef = useRef(0);

  useEffect(() => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    setDetails([]);
    apiList<Schedule>('/schedules', {
      status: statusFilter || undefined,
      upcoming: upcoming ? 'true' : undefined,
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
  }, [statusFilter, upcoming, search, page, reloadKey]);

  useEffect(() => {
    let active = true;
    apiList<Category>('/categories', { limit: 100, includeInactive: true, page: 1 })
      .then((res) => {
        if (active) setCategories(res.items);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const applySearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const resetFilters = () => {
    setStatusFilter('');
    setUpcoming(false);
    setSearchInput('');
    setSearch('');
    setPage(1);
  };

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (s: Schedule) => {
    if (s.status !== 'SCHEDULED') return;
    setEditing(s);
    setFormOpen(true);
  };

  const handleSaved = (message: string) => {
    setFormOpen(false);
    setEditing(null);
    setNotice({ tone: 'success', text: message });
    reload();
  };

  const confirmCancel = async () => {
    if (!cancelling) return;
    setCancelBusy(true);
    setCancelError(null);
    try {
      const res = await apiFetch<{ schedule: Schedule }>(`/schedules/${cancelling.id}`, { method: 'DELETE' });
      setNotice({
        tone: 'success',
        text: res.message || `"${cancelling.title}" was cancelled. Citizens have been notified.`,
      });
      setCancelling(null);
      reload();
    } catch (err) {
      setCancelError(errorMessage(err));
    } finally {
      setCancelBusy(false);
    }
  };

  const hasFilters = Boolean(statusFilter || upcoming || search || searchInput);

  return (
    <div>
      <PageHeader
        icon="calendar"
        title="Collection schedules"
        description="Plan waste collection rounds by area and date. Citizens are notified automatically when a schedule is created, updated or cancelled."
        actions={
          <>
            <Button variant="secondary" icon="refresh" onClick={reload} loading={loading}>
              Refresh
            </Button>
            <Button icon="plus" onClick={openCreate}>
              New schedule
            </Button>
          </>
        }
      />

      <Alert tone="info" className="mb-5" title="Citizens are notified automatically">
        Creating a schedule sends a &ldquo;New collection schedule&rdquo; notification to every active citizen. Editing or
        cancelling a scheduled collection notifies them of the update or cancellation.
      </Alert>

      {notice && (
        <Alert tone={notice.tone} className="mb-5" onDismiss={() => setNotice(null)}>
          {notice.text}
        </Alert>
      )}

      <Card className="mb-5 p-4 sm:p-5">
        <form onSubmit={applySearch} className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-[170px_minmax(0,1fr)_auto] xl:items-end">
          <Field label="Status" htmlFor="sch-filter-status">
            <Select
              id="sch-filter-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as ScheduleStatus | '');
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="CANCELLED">Cancelled</option>
            </Select>
          </Field>
          <Field label="Search" htmlFor="sch-filter-search">
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                <Icon name="search" size={16} />
              </span>
              <Input
                id="sch-filter-search"
                type="search"
                placeholder="Title, area or notes…"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-9"
              />
            </div>
          </Field>
          <div className="flex flex-wrap items-center gap-3 xl:pb-1">
            <Button type="submit" icon="search">
              Search
            </Button>
            <Button type="button" variant="secondary" icon="refresh" onClick={resetFilters} disabled={!hasFilters}>
              Reset
            </Button>
            <Checkbox
              id="sch-upcoming"
              label="Upcoming only"
              checked={upcoming}
              onChange={(v) => {
                setUpcoming(v);
                setPage(1);
              }}
            />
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
            icon="calendar"
            title="No collection schedules found"
            description={
              hasFilters
                ? 'No schedules match the current filters.'
                : 'Create the first collection schedule to inform citizens about upcoming pickups.'
            }
            action={
              hasFilters ? (
                <Button variant="secondary" icon="refresh" onClick={resetFilters}>
                  Reset filters
                </Button>
              ) : (
                <Button icon="plus" onClick={openCreate}>
                  New schedule
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className={loading ? 'opacity-60 transition' : 'transition'}>
              <TableWrap>
                <thead className="bg-slate-50/80">
                  <tr>
                    <Th>Title</Th>
                    <Th>Area</Th>
                    <Th>Date</Th>
                    <Th>Time</Th>
                    <Th>Category</Th>
                    <Th>Status</Th>
                    <Th>Notes</Th>
                    <Th className="text-right">Actions</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((s) => {
                    const editable = s.status === 'SCHEDULED';
                    return (
                      <tr key={s.id} className="transition hover:bg-slate-50/70">
                        <Td>
                          <span className="block max-w-[240px] font-semibold text-slate-900" title={s.title}>
                            {s.title}
                          </span>
                          <span className="text-[11px] text-slate-400">#{s.id}</span>
                        </Td>
                        <Td className="whitespace-nowrap">{s.area}</Td>
                        <Td className="whitespace-nowrap">{formatDate(s.collectionDate)}</Td>
                        <Td className="whitespace-nowrap font-mono text-xs text-slate-600">
                          {formatTime(s.startTime)} – {formatTime(s.endTime)}
                        </Td>
                        <Td className="whitespace-nowrap">{s.wasteCategory?.name ?? '—'}</Td>
                        <Td>
                          <StatusBadge meta={SCHEDULE_STATUS[s.status]} />
                        </Td>
                        <Td className="max-w-[220px]">
                          <span className="block text-xs text-slate-500" title={s.notes ?? ''}>
                            {truncate(s.notes, 60)}
                          </span>
                        </Td>
                        <Td>
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              icon="edit"
                              disabled={!editable}
                              title={editable ? 'Edit schedule' : 'Cancelled schedules cannot be edited'}
                              onClick={() => openEdit(s)}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="dangerSoft"
                              size="sm"
                              icon="ban"
                              disabled={!editable}
                              title={editable ? 'Cancel schedule' : 'Already cancelled'}
                              onClick={() => {
                                setCancelError(null);
                                setCancelling(s);
                              }}
                            >
                              Cancel
                            </Button>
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

      <ScheduleFormModal
        open={formOpen}
        initial={editing}
        categories={categories}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={handleSaved}
      />

      <Modal
        open={cancelling !== null}
        onClose={() => {
          if (!cancelBusy) {
            setCancelling(null);
            setCancelError(null);
          }
        }}
        title="Cancel collection schedule"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={cancelBusy}
              onClick={() => {
                setCancelling(null);
                setCancelError(null);
              }}
            >
              Keep schedule
            </Button>
            <Button variant="danger" icon="ban" loading={cancelBusy} onClick={() => void confirmCancel()}>
              Cancel schedule
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-slate-600">
          Cancel <span className="font-semibold text-slate-900">{cancelling?.title}</span> ({cancelling ? formatDate(cancelling.collectionDate) : ''},{' '}
          {cancelling ? `${formatTime(cancelling.startTime)} – ${formatTime(cancelling.endTime)}` : ''})?
        </p>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          The schedule keeps its place in the history with a <span className="font-semibold">Cancelled</span> badge, and every
          active citizen receives a cancellation notification. This cannot be undone.
        </p>
        {cancelError && (
          <Alert tone="error" className="mt-4">
            {cancelError}
          </Alert>
        )}
      </Modal>
    </div>
  );
}

export default function SchedulesPage() {
  return (
    <RoleGuard allow={['ADMIN']}>
      <SchedulesContent />
    </RoleGuard>
  );
}
