'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { apiList, errorDetails, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  REPORT_STATUS,
  REPORT_STATUSES,
  formatDate,
  formatDateTime,
  fullName,
  truncate,
} from '@/lib/format';
import type { Category, PaginationMeta, Report, ReportStatus } from '@/lib/types';
import { AuthorizedImage } from '@/components/AuthorizedImage';
import { Icon } from '@/components/Icon';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Pagination,
  Select,
  StatusBadge,
  TableSkeleton,
  TableWrap,
  Td,
  Th,
} from '@/components/ui';

const DEFAULT_META: PaginationMeta = { page: 1, limit: 10, total: 0, totalPages: 1 };

export default function ReportsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [status, setStatus] = useState<ReportStatus | ''>('');
  const [categoryId, setCategoryId] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [categories, setCategories] = useState<Category[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>(DEFAULT_META);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  const requestIdRef = useRef(0);
  const initialisedRef = useRef(false);

  // Read an optional ?status= filter from the URL (e.g. dashboard quick link) on first mount.
  useEffect(() => {
    if (initialisedRef.current) return;
    initialisedRef.current = true;
    try {
      const params = new URLSearchParams(window.location.search);
      const s = params.get('status');
      if (s && (REPORT_STATUSES as string[]).includes(s)) setStatus(s as ReportStatus);
      const c = params.get('categoryId');
      if (c && /^\d+$/.test(c)) setCategoryId(c);
    } catch {
      /* ignore */
    }
  }, []);

  // Load categories for the filter once.
  useEffect(() => {
    let active = true;
    apiList<Category>('/categories', { limit: 100, includeInactive: true, page: 1 })
      .then((res) => {
        if (active) setCategories(res.items);
      })
      .catch(() => {
        /* the filter simply stays empty; the report list still works */
      });
    return () => {
      active = false;
    };
  }, []);

  // Load reports whenever filters, page or reload key change.
  useEffect(() => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    setDetails([]);
    apiList<Report>('/reports', {
      status: status || undefined,
      categoryId: categoryId || undefined,
      search: search || undefined,
      page,
      limit: 10,
    })
      .then((res) => {
        if (reqId !== requestIdRef.current) return;
        setReports(res.items);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (reqId !== requestIdRef.current) return;
        setReports([]);
        setError(errorMessage(err));
        setDetails(errorDetails(err));
      })
      .finally(() => {
        if (reqId === requestIdRef.current) setLoading(false);
      });
  }, [status, categoryId, search, page, reloadKey]);

  const applySearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const resetFilters = useCallback(() => {
    setStatus('');
    setCategoryId('');
    setSearchInput('');
    setSearch('');
    setPage(1);
  }, []);

  const hasFilters = Boolean(status || categoryId || search || searchInput);
  const reload = () => setReloadKey((k) => k + 1);

  return (
    <div>
      <PageHeader
        icon="reports"
        title="Waste reports"
        description={
          isAdmin
            ? 'Review citizen reports with photos and GPS coordinates, then validate, reject or track their resolution.'
            : 'Reports assigned to you by the operations team.'
        }
        actions={
          <Button variant="secondary" icon="refresh" onClick={reload} loading={loading}>
            Refresh
          </Button>
        }
      />

      <Card className="mb-5 p-4 sm:p-5">
        <form onSubmit={applySearch} className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-[200px_220px_minmax(0,1fr)_auto] xl:items-end">
          <Field label="Status" htmlFor="filter-status">
            <Select
              id="filter-status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as ReportStatus | '');
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {REPORT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {REPORT_STATUS[s].label}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Category" htmlFor="filter-category">
            <Select
              id="filter-category"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.isActive ? '' : ' (inactive)'}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Search" htmlFor="filter-search">
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                <Icon name="search" size={16} />
              </span>
              <Input
                id="filter-search"
                type="search"
                placeholder="Description, report ID, citizen name or email…"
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
        {loading && reports.length === 0 ? (
          <TableSkeleton rows={6} cols={8} />
        ) : error ? (
          <ErrorState message={error} details={details} onRetry={reload} />
        ) : reports.length === 0 ? (
          <EmptyState
            icon="reports"
            title="No reports found"
            description={
              hasFilters
                ? 'No reports match the current filters. Try widening your search or resetting the filters.'
                : isAdmin
                  ? 'Citizen reports submitted from the mobile app will appear here.'
                  : 'No reports are assigned to you yet.'
            }
            action={
              hasFilters ? (
                <Button variant="secondary" icon="refresh" onClick={resetFilters}>
                  Reset filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className={loading ? 'opacity-60 transition' : 'transition'}>
              <TableWrap>
                <thead className="bg-slate-50/80">
                  <tr>
                    <Th>ID</Th>
                    <Th>Photo</Th>
                    <Th>Category</Th>
                    <Th>Citizen</Th>
                    <Th>Description</Th>
                    <Th>Status</Th>
                    <Th>Created</Th>
                    <Th className="text-right">Action</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reports.map((r) => {
                    const firstImage = r.images?.[0]?.url;
                    return (
                      <tr key={r.id} className="align-middle transition hover:bg-slate-50/70">
                        <Td className="font-semibold text-slate-900">#{r.id}</Td>
                        <Td>
                          <AuthorizedImage
                            src={firstImage}
                            alt={`Photo of report #${r.id}`}
                            className="h-11 w-11 rounded-lg ring-1 ring-slate-200"
                          />
                        </Td>
                        <Td className="whitespace-nowrap">{r.category?.name ?? '—'}</Td>
                        <Td>
                          <span className="block font-medium text-slate-800">{fullName(r.citizen)}</span>
                          <span className="block text-xs text-slate-400">{r.citizen?.email ?? ''}</span>
                        </Td>
                        <Td className="max-w-[260px]">
                          <span className="block text-sm text-slate-600" title={r.description ?? ''}>
                            {truncate(r.description, 72)}
                          </span>
                        </Td>
                        <Td>
                          <StatusBadge meta={REPORT_STATUS[r.status]} />
                        </Td>
                        <Td className="whitespace-nowrap">
                          <span className="block text-sm text-slate-700">{formatDate(r.createdAt)}</span>
                          <span className="block text-[11px] text-slate-400">{formatDateTime(r.createdAt).split('·')[1]?.trim()}</span>
                        </Td>
                        <Td className="text-right">
                          <Link
                            href={`/reports/${r.id}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-emerald-300 hover:text-emerald-700"
                          >
                            <Icon name="eye" size={14} />
                            View
                          </Link>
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
    </div>
  );
}
