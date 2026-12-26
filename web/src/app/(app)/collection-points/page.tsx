'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import dynamic from 'next/dynamic';
import { apiFetch, apiList, errorDetails, errorMessage } from '@/lib/api';
import {
  COLLECTION_POINT_TYPE,
  COLLECTION_POINT_TYPES,
  escapeHtml,
  formatCoordinates,
} from '@/lib/format';
import type { CollectionPoint, CollectionPointDeleteResult, CollectionPointType, PaginationMeta } from '@/lib/types';
import type { MapMarker } from '@/components/MapView';
import { RoleGuard } from '@/components/RoleGuard';
import { Icon } from '@/components/Icon';
import {
  ActiveBadge,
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
  SectionCard,
  Select,
  StatusBadge,
  TableSkeleton,
  TableWrap,
  Td,
  Textarea,
  Th,
} from '@/components/ui';

const MapView = dynamic(() => import('@/components/MapView'), {
  ssr: false,
  loading: () => <div className="h-[300px] w-full animate-pulse rounded-xl border border-slate-200 bg-slate-100" />,
});

const DEFAULT_META: PaginationMeta = { page: 1, limit: 10, total: 0, totalPages: 1 };
const DEFAULT_CENTER: [number, number] = [36.8065, 10.1815];

function toMarkers(points: CollectionPoint[]): MapMarker[] {
  return points
    .filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude))
    .map((p) => ({
      id: `point-${p.id}`,
      lat: p.latitude,
      lng: p.longitude,
      kind: 'point' as const,
      color: '#0d9488',
      glyph: 'P',
      tooltip: p.name,
      popupTitle: p.name,
      popupHtml:
        `Type: <strong>${escapeHtml(COLLECTION_POINT_TYPE[p.type].label)}</strong><br/>` +
        `Address: ${escapeHtml(p.address)}` +
        (p.description ? `<br/>${escapeHtml(p.description)}` : ''),
    }));
}

/* ------------------------------------------------------------------ */
/* Create / edit modal                                                  */
/* ------------------------------------------------------------------ */

interface PointFormState {
  name: string;
  type: CollectionPointType;
  address: string;
  description: string;
  latitude: string;
  longitude: string;
  isActive: boolean;
}

type PointFormErrors = Partial<Record<keyof PointFormState, string>>;

function PointFormModal({
  open,
  initial,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial: CollectionPoint | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [form, setForm] = useState<PointFormState>({
    name: '',
    type: 'RECYCLING_CENTER',
    address: '',
    description: '',
    latitude: '',
    longitude: '',
    isActive: true,
  });
  const [errors, setErrors] = useState<PointFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Reset the form each time the modal opens (for a new or existing point).
  useEffect(() => {
    if (!open) return;
    setSubmitError(null);
    setDetails([]);
    setErrors({});
    if (initial) {
      setForm({
        name: initial.name,
        type: initial.type,
        address: initial.address,
        description: initial.description ?? '',
        latitude: String(initial.latitude),
        longitude: String(initial.longitude),
        isActive: initial.isActive,
      });
    } else {
      setForm({
        name: '',
        type: 'RECYCLING_CENTER',
        address: '',
        description: '',
        latitude: '',
        longitude: '',
        isActive: true,
      });
    }
  }, [open, initial]);

  const selected = useMemo(() => {
    const lat = Number(form.latitude);
    const lng = Number(form.longitude);
    if (form.latitude.trim() === '' || form.longitude.trim() === '' || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    return { lat, lng };
  }, [form.latitude, form.longitude]);

  const setField = <K extends keyof PointFormState>(key: K, value: PointFormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const handleMapSelect = (lat: number, lng: number) => {
    setForm((f) => ({ ...f, latitude: String(lat), longitude: String(lng) }));
    setErrors((e) => ({ ...e, latitude: undefined, longitude: undefined }));
  };

  const validate = (): boolean => {
    const next: PointFormErrors = {};
    if (!form.name.trim()) next.name = 'Name is required.';
    else if (form.name.trim().length < 2) next.name = 'Name must be at least 2 characters.';
    if (!form.address.trim()) next.address = 'Address is required.';
    if (!COLLECTION_POINT_TYPES.includes(form.type)) next.type = 'Choose a valid type.';

    const latRaw = form.latitude.trim();
    if (!latRaw) next.latitude = 'Latitude is required.';
    else {
      const lat = Number(latRaw);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) next.latitude = 'Latitude must be a number between -90 and 90.';
    }
    const lngRaw = form.longitude.trim();
    if (!lngRaw) next.longitude = 'Longitude is required.';
    else {
      const lng = Number(lngRaw);
      if (!Number.isFinite(lng) || lng < -180 || lng > 180) next.longitude = 'Longitude must be a number between -180 and 180.';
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
      const description = form.description.trim();
      const payload = {
        name: form.name.trim(),
        type: form.type,
        address: form.address.trim(),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        isActive: form.isActive,
        ...(initial ? { description } : description ? { description } : {}),
      };
      const res = initial
        ? await apiFetch<{ collectionPoint: CollectionPoint }>(`/collection-points/${initial.id}`, { method: 'PATCH', body: payload })
        : await apiFetch<{ collectionPoint: CollectionPoint }>('/collection-points', { method: 'POST', body: payload });
      onSaved(res.message || (initial ? 'Collection point updated.' : 'Collection point created.'));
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
      title={initial ? `Edit collection point #${initial.id}` : 'Add collection point'}
      description="Collection points appear on the map for citizens and operators."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="collection-point-form" icon="check" loading={submitting}>
            {initial ? 'Save changes' : 'Create collection point'}
          </Button>
        </>
      }
    >
      <form id="collection-point-form" onSubmit={handleSubmit} noValidate className="space-y-4">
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="cp-name" required error={errors.name}>
            <Input
              id="cp-name"
              value={form.name}
              onChange={(e) => setField('name', e.target.value)}
              placeholder="e.g. Centre de collecte Bab Bhar"
              maxLength={150}
              aria-invalid={errors.name ? true : undefined}
              disabled={submitting}
            />
          </Field>
          <Field label="Type" htmlFor="cp-type" required error={errors.type}>
            <Select
              id="cp-type"
              value={form.type}
              onChange={(e) => setField('type', e.target.value as CollectionPointType)}
              disabled={submitting}
            >
              {COLLECTION_POINT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {COLLECTION_POINT_TYPE[t].label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="Address" htmlFor="cp-address" required error={errors.address}>
          <Input
            id="cp-address"
            value={form.address}
            onChange={(e) => setField('address', e.target.value)}
            placeholder="Street, district, city"
            maxLength={250}
            aria-invalid={errors.address ? true : undefined}
            disabled={submitting}
          />
        </Field>

        <Field label="Description" htmlFor="cp-description" hint="Optional details such as opening hours or accepted materials.">
          <Textarea
            id="cp-description"
            value={form.description}
            onChange={(e) => setField('description', e.target.value)}
            placeholder="What citizens can drop off here…"
            maxLength={1000}
            rows={2}
            disabled={submitting}
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Latitude" htmlFor="cp-lat" required error={errors.latitude} hint="Decimal degrees, between -90 and 90.">
            <Input
              id="cp-lat"
              type="number"
              step="any"
              inputMode="decimal"
              value={form.latitude}
              onChange={(e) => setField('latitude', e.target.value)}
              placeholder="36.8002"
              aria-invalid={errors.latitude ? true : undefined}
              disabled={submitting}
            />
          </Field>
          <Field label="Longitude" htmlFor="cp-lng" required error={errors.longitude} hint="Decimal degrees, between -180 and 180.">
            <Input
              id="cp-lng"
              type="number"
              step="any"
              inputMode="decimal"
              value={form.longitude}
              onChange={(e) => setField('longitude', e.target.value)}
              placeholder="10.1815"
              aria-invalid={errors.longitude ? true : undefined}
              disabled={submitting}
            />
          </Field>
        </div>

        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">Pick coordinates on the map</span>
            <span className="text-[11px] text-slate-400">Click anywhere on the map to set latitude &amp; longitude</span>
          </div>
          <MapView
            markers={[]}
            center={initial ? [initial.latitude, initial.longitude] : selected ? [selected.lat, selected.lng] : DEFAULT_CENTER}
            zoom={initial ? 14 : selected ? 14 : 11}
            height={260}
            fitBounds={false}
            selectable
            selected={selected}
            onSelect={handleMapSelect}
          />
        </div>

        <Checkbox
          id="cp-active"
          label="Active — visible to citizens in the mobile app and on the map"
          checked={form.isActive}
          onChange={(v) => setField('isActive', v)}
          disabled={submitting}
        />
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                 */
/* ------------------------------------------------------------------ */

function CollectionPointsContent() {
  const [items, setItems] = useState<CollectionPoint[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>(DEFAULT_META);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<CollectionPointType | ''>('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'true' | 'false'>('all');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [overviewPoints, setOverviewPoints] = useState<CollectionPoint[]>([]);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewFailed, setOverviewFailed] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CollectionPoint | null>(null);
  const [deleting, setDeleting] = useState<CollectionPoint | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [toggleBusyId, setToggleBusyId] = useState<number | null>(null);

  const [notice, setNotice] = useState<{ tone: 'success' | 'info' | 'error'; text: string } | null>(null);

  const requestIdRef = useRef(0);

  // Paginated table data.
  useEffect(() => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    setDetails([]);
    apiList<CollectionPoint>('/collection-points', {
      search: search || undefined,
      type: typeFilter || undefined,
      active: activeFilter,
      page,
      limit: 10,
    })
      .then((res) => {
        if (reqId !== requestIdRef.current) return;
        setItems(res.items);
        setMeta(res.meta);
        // If the current page became empty after a mutation, step back to page 1.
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
  }, [search, typeFilter, activeFilter, page, reloadKey]);

  // Overview map: all active points (best effort, paginated up to 500).
  useEffect(() => {
    let active = true;
    setOverviewLoading(true);
    setOverviewFailed(false);
    (async () => {
      const all: CollectionPoint[] = [];
      let p = 1;
      let totalPages = 1;
      do {
        const res = await apiList<CollectionPoint>('/collection-points', { active: 'true', limit: 100, page: p });
        all.push(...res.items);
        totalPages = Math.max(1, res.meta.totalPages ?? 1);
        if (res.items.length === 0) break;
        p += 1;
      } while (p <= totalPages && p <= 5);
      return all;
    })()
      .then((all) => {
        if (!active) return;
        setOverviewPoints(all);
      })
      .catch(() => {
        if (active) setOverviewFailed(true);
      })
      .finally(() => {
        if (active) setOverviewLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const overviewMarkers = useMemo(() => toMarkers(overviewPoints), [overviewPoints]);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (p: CollectionPoint) => {
    setEditing(p);
    setFormOpen(true);
  };

  const handleSaved = (message: string) => {
    setFormOpen(false);
    setEditing(null);
    setNotice({ tone: 'success', text: message });
    reload();
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const res = await apiFetch<CollectionPointDeleteResult>(`/collection-points/${deleting.id}`, { method: 'DELETE' });
      const wasDeactivated = Boolean(res.data?.deactivated) && !res.data?.deleted;
      setNotice({
        tone: wasDeactivated ? 'info' : 'success',
        text: wasDeactivated
          ? res.message || `"${deleting.name}" was deactivated because existing records reference it.`
          : res.message || `"${deleting.name}" was deleted.`,
      });
      setDeleting(null);
      reload();
    } catch (err) {
      setDeleteError(errorMessage(err));
    } finally {
      setDeleteBusy(false);
    }
  };

  const toggleActive = async (p: CollectionPoint) => {
    setToggleBusyId(p.id);
    setNotice(null);
    try {
      const res = await apiFetch<{ collectionPoint: CollectionPoint }>(`/collection-points/${p.id}`, {
        method: 'PATCH',
        body: { isActive: !p.isActive },
      });
      setNotice({
        tone: 'success',
        text: res.message || `"${p.name}" is now ${!p.isActive ? 'active' : 'inactive'}.`,
      });
      reload();
    } catch (err) {
      setNotice({ tone: 'error', text: errorMessage(err) });
    } finally {
      setToggleBusyId(null);
    }
  };

  const applySearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const resetFilters = () => {
    setSearchInput('');
    setSearch('');
    setTypeFilter('');
    setActiveFilter('all');
    setPage(1);
  };

  const hasFilters = Boolean(search || searchInput || typeFilter || activeFilter !== 'all');

  return (
    <div>
      <PageHeader
        icon="pin"
        title="Collection points"
        description="Manage recycling centers, drop-offs, collection points and waste bins shown on the map."
        actions={
          <>
            <Button variant="secondary" icon="refresh" onClick={reload} loading={loading}>
              Refresh
            </Button>
            <Button icon="plus" onClick={openCreate}>
              Add collection point
            </Button>
          </>
        }
      />

      {notice && (
        <Alert tone={notice.tone} className="mb-5" onDismiss={() => setNotice(null)}>
          {notice.text}
        </Alert>
      )}

      {/* Overview map */}
      <SectionCard
        icon="map"
        title="Active collection points"
        description="Read-only overview of every active point. Use the table below to add, edit or deactivate points."
        className="mb-5"
      >
        {overviewLoading ? (
          <div className="h-[300px] w-full animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
        ) : overviewFailed ? (
          <div className="flex h-[180px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">
            <Icon name="alert" size={20} className="text-slate-400" />
            The overview map could not be loaded.
            <Button variant="secondary" size="sm" icon="refresh" onClick={reload}>
              Try again
            </Button>
          </div>
        ) : (
          <>
            <MapView
              markers={overviewMarkers}
              height={320}
              emptyMessage="No active collection points yet. Add one to see it on the map."
            />
            <p className="mt-2 text-[11px] text-slate-400">
              {overviewPoints.length} active point{overviewPoints.length === 1 ? '' : 's'} · Click a pin to see its name and address.
            </p>
          </>
        )}
      </SectionCard>

      {/* Filters */}
      <Card className="mb-5 p-4 sm:p-5">
        <form onSubmit={applySearch} className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_210px_170px_auto] xl:items-end">
          <Field label="Search" htmlFor="cp-search">
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                <Icon name="search" size={16} />
              </span>
              <Input
                id="cp-search"
                type="search"
                placeholder="Name, address or description…"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-9"
              />
            </div>
          </Field>
          <Field label="Type" htmlFor="cp-filter-type">
            <Select
              id="cp-filter-type"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as CollectionPointType | '');
                setPage(1);
              }}
            >
              <option value="">All types</option>
              {COLLECTION_POINT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {COLLECTION_POINT_TYPE[t].label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status" htmlFor="cp-filter-active">
            <Select
              id="cp-filter-active"
              value={activeFilter}
              onChange={(e) => {
                setActiveFilter(e.target.value as 'all' | 'true' | 'false');
                setPage(1);
              }}
            >
              <option value="all">All</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </Select>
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

      {/* Table */}
      <Card className="overflow-hidden">
        {loading && items.length === 0 ? (
          <TableSkeleton rows={6} cols={6} />
        ) : error ? (
          <ErrorState message={error} details={details} onRetry={reload} />
        ) : items.length === 0 ? (
          <EmptyState
            icon="pin"
            title="No collection points found"
            description={
              hasFilters
                ? 'No collection points match the current filters.'
                : 'Add the first collection point so citizens can find where to drop off waste.'
            }
            action={
              hasFilters ? (
                <Button variant="secondary" icon="refresh" onClick={resetFilters}>
                  Reset filters
                </Button>
              ) : (
                <Button icon="plus" onClick={openCreate}>
                  Add collection point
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
                    <Th>Name</Th>
                    <Th>Type</Th>
                    <Th>Address</Th>
                    <Th>Coordinates</Th>
                    <Th>Status</Th>
                    <Th className="text-right">Actions</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((p) => (
                    <tr key={p.id} className="transition hover:bg-slate-50/70">
                      <Td>
                        <span className="block font-semibold text-slate-900">{p.name}</span>
                        {p.description && (
                          <span className="mt-0.5 block max-w-[240px] truncate text-xs text-slate-400" title={p.description}>
                            {p.description}
                          </span>
                        )}
                      </Td>
                      <Td>
                        <StatusBadge meta={COLLECTION_POINT_TYPE[p.type]} dot={false} />
                      </Td>
                      <Td className="max-w-[240px]">
                        <span className="block text-sm text-slate-600">{p.address}</span>
                      </Td>
                      <Td className="whitespace-nowrap font-mono text-xs text-slate-500">{formatCoordinates(p.latitude, p.longitude)}</Td>
                      <Td>
                        <ActiveBadge active={p.isActive} />
                      </Td>
                      <Td>
                        <div className="flex items-center justify-end gap-1.5">
                          <Button variant="secondary" size="sm" icon="edit" onClick={() => openEdit(p)}>
                            Edit
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            icon="power"
                            loading={toggleBusyId === p.id}
                            disabled={toggleBusyId !== null && toggleBusyId !== p.id}
                            onClick={() => void toggleActive(p)}
                          >
                            {p.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                          <Button
                            variant="dangerSoft"
                            size="sm"
                            icon="trash"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleting(p);
                            }}
                            aria-label={`Delete ${p.name}`}
                          >
                            Delete
                          </Button>
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </div>
            <Pagination meta={meta} onPageChange={setPage} disabled={loading} />
          </>
        )}
      </Card>

      {/* Create / edit modal */}
      <PointFormModal
        open={formOpen}
        initial={editing}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={handleSaved}
      />

      {/* Delete confirmation */}
      <Modal
        open={deleting !== null}
        onClose={() => {
          if (!deleteBusy) {
            setDeleting(null);
            setDeleteError(null);
          }
        }}
        title="Delete collection point"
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
              Delete permanently
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-slate-600">
          Are you sure you want to delete <span className="font-semibold text-slate-900">{deleting?.name}</span>? It will be
          removed from the map for citizens and operators. If the point is referenced by existing records, it will be
          deactivated instead.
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

export default function CollectionPointsPage() {
  return (
    <RoleGuard allow={['ADMIN']}>
      <CollectionPointsContent />
    </RoleGuard>
  );
}
