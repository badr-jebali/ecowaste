'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { apiFetch, apiList, errorDetails, errorMessage } from '@/lib/api';
import { CAMPAIGN_STATUS, addDaysISO, formatDate, formatDateTime, fullName, todayISO } from '@/lib/format';
import type { Campaign, CampaignParticipant, CampaignStatus, PaginationMeta } from '@/lib/types';
import { RoleGuard } from '@/components/RoleGuard';
import { AuthorizedImage } from '@/components/AuthorizedImage';
import { Icon } from '@/components/Icon';
import {
  Alert,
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
  Skeleton,
  StatusBadge,
  TableWrap,
  Td,
  Textarea,
  Th,
} from '@/components/ui';

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const PAGE_LIMIT = 6;
const DEFAULT_META: PaginationMeta = { page: 1, limit: PAGE_LIMIT, total: 0, totalPages: 1 };
const CAMPAIGN_STATUSES: CampaignStatus[] = ['DRAFT', 'PUBLISHED', 'DEACTIVATED'];

function CampaignFormModal({
  open,
  initial,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial: Campaign | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState(todayISO());
  const [endDate, setEndDate] = useState(addDaysISO(14));
  const [status, setStatus] = useState<CampaignStatus>('DRAFT');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ title?: string; description?: string; startDate?: string; endDate?: string; image?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setSubmitError(null);
    setDetails([]);
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (initial) {
      setTitle(initial.title);
      setDescription(initial.description ?? '');
      setStartDate(initial.startDate);
      setEndDate(initial.endDate);
      setStatus(initial.status);
    } else {
      setTitle('');
      setDescription('');
      setStartDate(todayISO());
      setEndDate(addDaysISO(14));
      setStatus('DRAFT');
    }
  }, [open, initial]);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0] ?? null;
    if (!chosen) {
      setFile(null);
      return;
    }
    if (!ACCEPTED_TYPES.includes(chosen.type)) {
      setErrors((p) => ({ ...p, image: 'Only JPEG, PNG or WEBP images are accepted.' }));
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (chosen.size > MAX_FILE_BYTES) {
      setErrors((p) => ({ ...p, image: 'The image must be 5 MB or smaller.' }));
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setErrors((p) => ({ ...p, image: undefined }));
    setFile(chosen);
  };

  const validate = (): boolean => {
    const next: typeof errors = {};
    if (!title.trim()) next.title = 'Title is required.';
    if (!description.trim()) next.description = 'Description is required.';
    if (!startDate) next.startDate = 'Start date is required.';
    if (!endDate) next.endDate = 'End date is required.';
    if (startDate && endDate && startDate > endDate) next.endDate = 'End date must be on or after the start date.';
    setErrors((prev) => ({ ...next, image: prev.image }));
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitError(null);
    setDetails([]);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const fields = { title: title.trim(), description: description.trim(), startDate, endDate, status };
      let res;
      if (file) {
        const fd = new FormData();
        fd.append('title', fields.title);
        fd.append('description', fields.description);
        fd.append('startDate', fields.startDate);
        fd.append('endDate', fields.endDate);
        fd.append('status', fields.status);
        fd.append('image', file);
        res = initial
          ? await apiFetch<{ campaign: Campaign }>(`/campaigns/${initial.id}`, { method: 'PATCH', body: fd })
          : await apiFetch<{ campaign: Campaign }>('/campaigns', { method: 'POST', body: fd });
      } else {
        res = initial
          ? await apiFetch<{ campaign: Campaign }>(`/campaigns/${initial.id}`, { method: 'PATCH', body: fields })
          : await apiFetch<{ campaign: Campaign }>('/campaigns', { method: 'POST', body: fields });
      }
      onSaved(res.message || (initial ? 'Campaign updated.' : 'Campaign created.'));
    } catch (err) {
      setSubmitError(errorMessage(err));
      setDetails(errorDetails(err));
    } finally {
      setSubmitting(false);
    }
  };

  const existingImage = initial?.imageUrl ?? null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? `Edit campaign · ${initial.title}` : 'New awareness campaign'}
      description="Published campaigns are visible to citizens in the mobile app."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="campaign-form" icon="check" loading={submitting}>
            {initial ? 'Save changes' : 'Create campaign'}
          </Button>
        </>
      }
    >
      <form id="campaign-form" onSubmit={handleSubmit} noValidate className="space-y-4">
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

        <Field label="Title" htmlFor="camp-title" required error={errors.title}>
          <Input
            id="camp-title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (errors.title) setErrors((p) => ({ ...p, title: undefined }));
            }}
            placeholder="e.g. Clean Beach Day"
            maxLength={150}
            aria-invalid={errors.title ? true : undefined}
            disabled={submitting}
          />
        </Field>

        <Field label="Description" htmlFor="camp-description" required error={errors.description}>
          <Textarea
            id="camp-description"
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              if (errors.description) setErrors((p) => ({ ...p, description: undefined }));
            }}
            placeholder="What is the campaign about, where does it take place and how can citizens join?"
            maxLength={2000}
            rows={4}
            aria-invalid={errors.description ? true : undefined}
            disabled={submitting}
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Start date" htmlFor="camp-start" required error={errors.startDate}>
            <Input
              id="camp-start"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (errors.startDate || errors.endDate) setErrors((p) => ({ ...p, startDate: undefined, endDate: undefined }));
              }}
              aria-invalid={errors.startDate ? true : undefined}
              disabled={submitting}
            />
          </Field>
          <Field label="End date" htmlFor="camp-end" required error={errors.endDate}>
            <Input
              id="camp-end"
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => {
                setEndDate(e.target.value);
                if (errors.endDate) setErrors((p) => ({ ...p, endDate: undefined }));
              }}
              aria-invalid={errors.endDate ? true : undefined}
              disabled={submitting}
            />
          </Field>
          <Field label="Status" htmlFor="camp-status" required>
            <Select
              id="camp-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as CampaignStatus)}
              disabled={submitting}
            >
              {CAMPAIGN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {CAMPAIGN_STATUS[s].label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field
          label="Cover image"
          htmlFor="camp-image"
          error={errors.image}
          hint="Optional JPEG, PNG or WEBP image, up to 5 MB. Leave empty to keep the current image."
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="h-24 w-36 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
              {previewUrl ? (
                <img src={previewUrl} alt="Preview of the selected image" className="h-full w-full object-cover" />
              ) : existingImage ? (
                <AuthorizedImage src={existingImage} alt={`Current image for ${initial?.title ?? 'campaign'}`} className="h-full w-full" />
              ) : (
                <span className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-400">
                  <Icon name="image" size={22} />
                  <span className="text-[10px] font-medium">No image</span>
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <input
                ref={fileInputRef}
                id="camp-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                disabled={submitting}
                className="block w-full cursor-pointer text-sm text-slate-500 file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-emerald-700 hover:file:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
              />
              {file && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="truncate">
                    {file.name} · {(file.size / 1024).toFixed(0)} KB
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="font-semibold text-rose-600 hover:underline"
                    disabled={submitting}
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>
          </div>
        </Field>
      </form>
    </Modal>
  );
}

function CampaignsContent() {
  const [items, setItems] = useState<Campaign[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>(DEFAULT_META);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<CampaignStatus | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Campaign | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<Campaign | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Participants modal
  const [participantsFor, setParticipantsFor] = useState<Campaign | null>(null);
  const [participants, setParticipants] = useState<CampaignParticipant[]>([]);
  const [participantsMeta, setParticipantsMeta] = useState<PaginationMeta>(DEFAULT_META);
  const [participantsPage, setParticipantsPage] = useState(1);
  const [participantsLoading, setParticipantsLoading] = useState(false);
  const [participantsError, setParticipantsError] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    setDetails([]);
    apiList<Campaign>('/campaigns', {
      status: statusFilter || undefined,
      search: search || undefined,
      page,
      limit: PAGE_LIMIT,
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

  // Load participants when the modal is open.
  useEffect(() => {
    if (!participantsFor) return;
    let active = true;
    setParticipantsLoading(true);
    setParticipantsError(null);
    apiList<CampaignParticipant>(`/campaigns/${participantsFor.id}/participants`, { page: participantsPage, limit: 10 })
      .then((res) => {
        if (!active) return;
        setParticipants(res.items);
        setParticipantsMeta(res.meta);
      })
      .catch((err) => {
        if (!active) return;
        setParticipants([]);
        setParticipantsError(errorMessage(err));
      })
      .finally(() => {
        if (active) setParticipantsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [participantsFor, participantsPage]);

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

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (c: Campaign) => {
    setEditing(c);
    setFormOpen(true);
  };

  const handleSaved = (message: string) => {
    setFormOpen(false);
    setEditing(null);
    setNotice({ tone: 'success', text: message });
    reload();
  };

  const changeStatus = async (c: Campaign, status: CampaignStatus) => {
    setBusyId(c.id);
    setNotice(null);
    try {
      const res = await apiFetch<{ campaign: Campaign }>(`/campaigns/${c.id}`, { method: 'PATCH', body: { status } });
      setNotice({
        tone: 'success',
        text: res.message || `"${c.title}" is now ${CAMPAIGN_STATUS[status].label.toLowerCase()}.`,
      });
      reload();
    } catch (err) {
      setNotice({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const res = await apiFetch<{ campaign: Campaign }>(`/campaigns/${deleting.id}`, { method: 'DELETE' });
      setNotice({
        tone: 'success',
        text: res.message || `"${deleting.title}" was deactivated and is no longer visible to citizens.`,
      });
      setDeleting(null);
      reload();
    } catch (err) {
      setDeleteError(errorMessage(err));
    } finally {
      setDeleteBusy(false);
    }
  };

  const openParticipants = (c: Campaign) => {
    setParticipants([]);
    setParticipantsMeta(DEFAULT_META);
    setParticipantsPage(1);
    setParticipantsError(null);
    setParticipantsFor(c);
  };

  return (
    <div>
      <PageHeader
        icon="megaphone"
        title="Awareness campaigns"
        description="Create and publish environmental awareness campaigns for citizens, and follow who joined."
        actions={
          <>
            <Button variant="secondary" icon="refresh" onClick={reload} loading={loading}>
              Refresh
            </Button>
            <Button icon="plus" onClick={openCreate}>
              New campaign
            </Button>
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
          <Field label="Status" htmlFor="camp-filter-status">
            <Select
              id="camp-filter-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as CampaignStatus | '');
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {CAMPAIGN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {CAMPAIGN_STATUS[s].label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Search" htmlFor="camp-filter-search">
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                <Icon name="search" size={16} />
              </span>
              <Input
                id="camp-filter-search"
                type="search"
                placeholder="Title or description…"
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

      {loading && items.length === 0 ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="overflow-hidden">
              <Skeleton className="h-44 w-full rounded-none" />
              <div className="space-y-3 p-5">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-5/6" />
                <Skeleton className="h-9 w-full" />
              </div>
            </Card>
          ))}
        </div>
      ) : error ? (
        <Card>
          <ErrorState message={error} details={details} onRetry={reload} />
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon="megaphone"
            title="No campaigns found"
            description={
              hasFilters
                ? 'No campaigns match the current filters.'
                : 'Create your first awareness campaign to engage citizens in sustainable waste practices.'
            }
            action={
              hasFilters ? (
                <Button variant="secondary" icon="refresh" onClick={resetFilters}>
                  Reset filters
                </Button>
              ) : (
                <Button icon="plus" onClick={openCreate}>
                  New campaign
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className={loading ? 'grid grid-cols-1 gap-5 p-5 opacity-60 transition md:grid-cols-2 xl:grid-cols-3' : 'grid grid-cols-1 gap-5 p-5 transition md:grid-cols-2 xl:grid-cols-3'}>
            {items.map((c) => {
              const busy = busyId === c.id;
              const editable = c.status !== 'DEACTIVATED';
              return (
                <div key={c.id} className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                  <div className="relative h-44 w-full bg-slate-100">
                    {c.imageUrl ? (
                      <AuthorizedImage src={c.imageUrl} alt={`Cover image for ${c.title}`} className="h-full w-full" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-50 via-emerald-50 to-teal-100 text-emerald-500">
                        <Icon name="megaphone" size={40} />
                      </span>
                    )}
                    <span className="absolute left-3 top-3">
                      <StatusBadge meta={CAMPAIGN_STATUS[c.status]} />
                    </span>
                    <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-sm">
                      <Icon name="users" size={13} className="text-emerald-600" />
                      {c.participantsCount} participant{c.participantsCount === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-semibold leading-snug text-slate-900">{c.title}</h3>
                      <span className="shrink-0 text-[11px] font-medium text-slate-400">#{c.id}</span>
                    </div>
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                      <Icon name="calendar" size={13} className="text-slate-400" />
                      {formatDate(c.startDate)} → {formatDate(c.endDate)}
                    </p>
                    <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600">{c.description}</p>
                    {c.createdBy && (
                      <p className="mt-2 text-[11px] text-slate-400">Created by {fullName(c.createdBy)}</p>
                    )}

                    <div className="mt-5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4">
                      <Button variant="secondary" size="sm" icon="users" onClick={() => openParticipants(c)}>
                        Participants
                      </Button>
                      <Button variant="secondary" size="sm" icon="edit" onClick={() => openEdit(c)}>
                        Edit
                      </Button>
                      {c.status !== 'PUBLISHED' && (
                        <Button
                          variant="primary"
                          size="sm"
                          icon="send"
                          loading={busy}
                          disabled={busyId !== null && busyId !== c.id}
                          onClick={() => void changeStatus(c, 'PUBLISHED')}
                        >
                          Publish
                        </Button>
                      )}
                      {c.status !== 'DEACTIVATED' ? (
                        <>
                          <Button
                            variant="secondary"
                            size="sm"
                            icon="power"
                            loading={busy}
                            disabled={busyId !== null && busyId !== c.id}
                            onClick={() => void changeStatus(c, 'DEACTIVATED')}
                          >
                            Deactivate
                          </Button>
                          <Button
                            variant="dangerSoft"
                            size="sm"
                            icon="trash"
                            className="col-span-2"
                            disabled={busyId !== null && busyId !== c.id}
                            onClick={() => {
                              setDeleteError(null);
                              setDeleting(c);
                            }}
                          >
                            Delete
                          </Button>
                        </>
                      ) : (
                        <div className="col-span-2 flex items-center justify-center rounded-lg bg-slate-50 px-2 py-1.5 text-[11px] text-slate-400">
                          {editable ? 'Deactivated campaigns are hidden from citizens' : ''}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <Pagination meta={meta} onPageChange={setPage} disabled={loading} />
        </Card>
      )}

      <CampaignFormModal
        open={formOpen}
        initial={editing}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={handleSaved}
      />

      {/* Participants modal */}
      <Modal
        open={participantsFor !== null}
        onClose={() => setParticipantsFor(null)}
        title={participantsFor ? `Participants · ${participantsFor.title}` : 'Participants'}
        description={
          participantsFor
            ? `${participantsFor.participantsCount} citizen${participantsFor.participantsCount === 1 ? '' : 's'} joined this campaign.`
            : undefined
        }
        size="lg"
      >
        {participantsLoading && participants.length === 0 ? (
          <LoadingBlock label="Loading participants…" />
        ) : participantsError ? (
          <ErrorState message={participantsError} onRetry={() => setParticipantsPage((p) => p)} />
        ) : participants.length === 0 ? (
          <EmptyState
            icon="users"
            title="No participants yet"
            description="Citizens who join this campaign from the mobile app will appear here."
            className="py-10"
          />
        ) : (
          <div className={participantsLoading ? 'opacity-60 transition' : 'transition'}>
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <TableWrap className="[&>table]:min-w-[560px]">
                <thead className="bg-slate-50/80">
                  <tr>
                    <Th>Citizen</Th>
                    <Th>Email</Th>
                    <Th>Joined at</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {participants.map((p) => (
                    <tr key={`${p.userId}-${p.joinedAt}`}>
                      <Td>
                        <span className="flex items-center gap-2.5">
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-700">
                            {`${p.firstName?.[0] ?? ''}${p.lastName?.[0] ?? ''}`.toUpperCase() || '?'}
                          </span>
                          <span className="font-medium text-slate-800">{fullName(p)}</span>
                        </span>
                      </Td>
                      <Td className="text-slate-600">{p.email}</Td>
                      <Td className="whitespace-nowrap text-xs text-slate-500">{formatDateTime(p.joinedAt)}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </div>
            <Pagination meta={participantsMeta} onPageChange={setParticipantsPage} disabled={participantsLoading} />
          </div>
        )}
      </Modal>

      {/* Delete confirmation */}
      <Modal
        open={deleting !== null}
        onClose={() => {
          if (!deleteBusy) {
            setDeleting(null);
            setDeleteError(null);
          }
        }}
        title="Delete campaign"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={deleteBusy}
              onClick={() => {
                setDeleting(null);
                setDeleteError(null);
              }}
            >
              Cancel
            </Button>
            <Button variant="danger" icon="trash" loading={deleteBusy} onClick={() => void confirmDelete()}>
              Delete campaign
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-slate-600">
          Delete <span className="font-semibold text-slate-900">{deleting?.title}</span>? The campaign is set to{' '}
          <span className="font-semibold">Deactivated</span>: it disappears from the mobile app for citizens but stays in this list
          with its participants for reporting.
        </p>
        {deleteError && (
          <Alert tone="error" className="mt-4">
            {deleteError}
          </Alert>
        )}
      </Modal>
    </div>
  );
}

export default function CampaignsPage() {
  return (
    <RoleGuard allow={['ADMIN']}>
      <CampaignsContent />
    </RoleGuard>
  );
}
