'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { apiFetch, apiList, errorDetails, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ROLE_META, formatDate, fullName, initials, isValidEmail } from '@/lib/format';
import type { PaginationMeta, Role, User } from '@/lib/types';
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
  Select,
  StatusBadge,
  TableSkeleton,
  TableWrap,
  Td,
  Th,
} from '@/components/ui';

const DEFAULT_META: PaginationMeta = { page: 1, limit: 10, total: 0, totalPages: 1 };
const ROLES: Role[] = ['CITIZEN', 'OPERATOR', 'ADMIN'];

interface UserFormState {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  phone: string;
  role: Role;
  isActive: boolean;
}

type UserFormErrors = Partial<Record<keyof UserFormState, string>>;

function UserFormModal({
  open,
  initial,
  isSelf,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial: User | null;
  isSelf: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [form, setForm] = useState<UserFormState>({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    phone: '',
    role: 'CITIZEN',
    isActive: true,
  });
  const [errors, setErrors] = useState<UserFormErrors>({});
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
        firstName: initial.firstName,
        lastName: initial.lastName,
        email: initial.email,
        password: '',
        phone: initial.phone ?? '',
        role: initial.role,
        isActive: initial.isActive,
      });
    } else {
      setForm({ firstName: '', lastName: '', email: '', password: '', phone: '', role: 'CITIZEN', isActive: true });
    }
  }, [open, initial]);

  const setField = <K extends keyof UserFormState>(key: K, value: UserFormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const validate = (): boolean => {
    const next: UserFormErrors = {};
    if (!form.firstName.trim()) next.firstName = 'First name is required.';
    else if (form.firstName.trim().length < 2) next.firstName = 'First name must be at least 2 characters.';
    if (!form.lastName.trim()) next.lastName = 'Last name is required.';
    else if (form.lastName.trim().length < 2) next.lastName = 'Last name must be at least 2 characters.';
    if (!form.email.trim()) next.email = 'Email is required.';
    else if (!isValidEmail(form.email)) next.email = 'Enter a valid email address.';
    if (!initial) {
      if (!form.password) next.password = 'Password is required.';
      else if (form.password.length < 8) next.password = 'Password must be at least 8 characters.';
    }
    if (!ROLES.includes(form.role)) next.role = 'Choose a valid role.';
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
      const common = {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        role: form.role,
        isActive: form.isActive,
      };
      const res = initial
        ? await apiFetch<{ user: User }>(`/users/${initial.id}`, { method: 'PATCH', body: common })
        : await apiFetch<{ user: User }>('/users', {
            method: 'POST',
            body: {
              ...common,
              ...(common.phone ? { phone: common.phone } : {}),
              password: form.password,
            },
          });
      onSaved(res.message || (initial ? 'User updated.' : 'User created.'));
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
      title={initial ? `Edit user · ${fullName(initial)}` : 'Create user'}
      description={
        initial
          ? 'Update profile details, role and account status.'
          : 'Create a staff or citizen account. The user can sign in immediately with this email and password.'
      }
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="user-form" icon="check" loading={submitting}>
            {initial ? 'Save changes' : 'Create user'}
          </Button>
        </>
      }
    >
      <form id="user-form" onSubmit={handleSubmit} noValidate className="space-y-4">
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
          <Field label="First name" htmlFor="user-firstname" required error={errors.firstName}>
            <Input
              id="user-firstname"
              value={form.firstName}
              onChange={(e) => setField('firstName', e.target.value)}
              placeholder="e.g. Karim"
              maxLength={60}
              autoComplete="off"
              aria-invalid={errors.firstName ? true : undefined}
              disabled={submitting}
            />
          </Field>
          <Field label="Last name" htmlFor="user-lastname" required error={errors.lastName}>
            <Input
              id="user-lastname"
              value={form.lastName}
              onChange={(e) => setField('lastName', e.target.value)}
              placeholder="e.g. Mansour"
              maxLength={60}
              autoComplete="off"
              aria-invalid={errors.lastName ? true : undefined}
              disabled={submitting}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Email" htmlFor="user-email" required error={errors.email}>
            <Input
              id="user-email"
              type="email"
              value={form.email}
              onChange={(e) => setField('email', e.target.value)}
              placeholder="name@waste.local"
              autoComplete="off"
              aria-invalid={errors.email ? true : undefined}
              disabled={submitting}
            />
          </Field>
          <Field label="Phone" htmlFor="user-phone" hint="Optional.">
            <Input
              id="user-phone"
              type="tel"
              value={form.phone}
              onChange={(e) => setField('phone', e.target.value)}
              placeholder="+216 20 000 000"
              maxLength={30}
              autoComplete="off"
              disabled={submitting}
            />
          </Field>
        </div>

        {!initial && (
          <Field label="Password" htmlFor="user-password" required error={errors.password} hint="At least 8 characters.">
            <Input
              id="user-password"
              type="password"
              value={form.password}
              onChange={(e) => setField('password', e.target.value)}
              placeholder="Choose a strong password"
              autoComplete="new-password"
              aria-invalid={errors.password ? true : undefined}
              disabled={submitting}
            />
          </Field>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="Role"
            htmlFor="user-role"
            required
            error={errors.role}
            hint={
              form.role === 'ADMIN'
                ? 'Administrators can access every module of this dashboard.'
                : form.role === 'OPERATOR'
                  ? 'Operators use the web dashboard for their assigned interventions, reports and the map.'
                  : 'Citizens use the Android app to submit and follow reports.'
            }
          >
            <Select id="user-role" value={form.role} onChange={(e) => setField('role', e.target.value as Role)} disabled={submitting}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_META[r].label}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex flex-col justify-center gap-1.5 sm:pt-5">
            <Checkbox
              id="user-active"
              label="Active account"
              checked={form.isActive}
              onChange={(v) => setField('isActive', v)}
              disabled={submitting || (isSelf && initial != null)}
            />
            {isSelf && initial != null ? (
              <p className="text-xs text-slate-500">You cannot deactivate your own account.</p>
            ) : (
              <p className="text-xs text-slate-500">Inactive accounts cannot sign in to the platform.</p>
            )}
          </div>
        </div>
      </form>
    </Modal>
  );
}

function UsersContent() {
  const { user: currentUser } = useAuth();

  const [items, setItems] = useState<User[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>(DEFAULT_META);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);

  const [roleFilter, setRoleFilter] = useState<Role | ''>('');
  const [activeFilter, setActiveFilter] = useState<'' | 'true' | 'false'>('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [deactivating, setDeactivating] = useState<User | null>(null);
  const [deactivateBusy, setDeactivateBusy] = useState(false);
  const [deactivateError, setDeactivateError] = useState<string | null>(null);
  const [activatingId, setActivatingId] = useState<number | null>(null);

  const requestIdRef = useRef(0);
  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    setDetails([]);
    apiList<User>('/users', {
      role: roleFilter || undefined,
      isActive: activeFilter || undefined,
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
  }, [roleFilter, activeFilter, search, page, reloadKey]);

  const applySearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const resetFilters = () => {
    setRoleFilter('');
    setActiveFilter('');
    setSearchInput('');
    setSearch('');
    setPage(1);
  };

  const hasFilters = Boolean(roleFilter || activeFilter || search || searchInput);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (u: User) => {
    setEditing(u);
    setFormOpen(true);
  };

  const handleSaved = (message: string) => {
    setFormOpen(false);
    setEditing(null);
    setNotice({ tone: 'success', text: message });
    reload();
  };

  const confirmDeactivate = async () => {
    if (!deactivating) return;
    setDeactivateBusy(true);
    setDeactivateError(null);
    try {
      const res = await apiFetch<{ user: User }>(`/users/${deactivating.id}`, { method: 'DELETE' });
      setNotice({
        tone: 'success',
        text: res.message || `${fullName(deactivating)} was deactivated and can no longer sign in.`,
      });
      setDeactivating(null);
      reload();
    } catch (err) {
      setDeactivateError(errorMessage(err));
    } finally {
      setDeactivateBusy(false);
    }
  };

  const activate = async (u: User) => {
    setActivatingId(u.id);
    setNotice(null);
    try {
      const res = await apiFetch<{ user: User }>(`/users/${u.id}`, { method: 'PATCH', body: { isActive: true } });
      setNotice({ tone: 'success', text: res.message || `${fullName(u)} was reactivated.` });
      reload();
    } catch (err) {
      setNotice({ tone: 'error', text: errorMessage(err) });
    } finally {
      setActivatingId(null);
    }
  };

  const isSelf = (u: User) => currentUser?.id === u.id;

  return (
    <div>
      <PageHeader
        icon="users"
        title="Users"
        description="Manage administrators, field operators and citizen accounts."
        actions={
          <>
            <Button variant="secondary" icon="refresh" onClick={reload} loading={loading}>
              Refresh
            </Button>
            <Button icon="plus" onClick={openCreate}>
              Create user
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
        <form onSubmit={applySearch} className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-[190px_170px_minmax(0,1fr)_auto] xl:items-end">
          <Field label="Role" htmlFor="user-filter-role">
            <Select
              id="user-filter-role"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as Role | '');
                setPage(1);
              }}
            >
              <option value="">All roles</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_META[r].label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status" htmlFor="user-filter-active">
            <Select
              id="user-filter-active"
              value={activeFilter}
              onChange={(e) => {
                setActiveFilter(e.target.value as '' | 'true' | 'false');
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </Select>
          </Field>
          <Field label="Search" htmlFor="user-filter-search">
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                <Icon name="search" size={16} />
              </span>
              <Input
                id="user-filter-search"
                type="search"
                placeholder="Name or email…"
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
          <TableSkeleton rows={6} cols={6} />
        ) : error ? (
          <ErrorState message={error} details={details} onRetry={reload} />
        ) : items.length === 0 ? (
          <EmptyState
            icon="users"
            title="No users found"
            description={
              hasFilters
                ? 'No users match the current filters.'
                : 'Create the first user account to get started.'
            }
            action={
              hasFilters ? (
                <Button variant="secondary" icon="refresh" onClick={resetFilters}>
                  Reset filters
                </Button>
              ) : (
                <Button icon="plus" onClick={openCreate}>
                  Create user
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className={loading ? 'opacity-60 transition' : 'transition'}>
              <TableWrap className="[&>table]:min-w-[980px]">
                <thead className="bg-slate-50/80">
                  <tr>
                    <Th>Name</Th>
                    <Th>Email</Th>
                    <Th>Phone</Th>
                    <Th>Role</Th>
                    <Th>Status</Th>
                    <Th>Created</Th>
                    <Th className="text-right">Actions</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((u) => {
                    const self = isSelf(u);
                    return (
                      <tr key={u.id} className="transition hover:bg-slate-50/70">
                        <Td>
                          <span className="flex items-center gap-3">
                            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700">
                              {initials(u)}
                            </span>
                            <span className="min-w-0">
                              <span className="flex items-center gap-2 font-semibold text-slate-900">
                                {fullName(u)}
                                {self && (
                                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                                    You
                                  </span>
                                )}
                              </span>
                              <span className="block text-[11px] text-slate-400">User #{u.id}</span>
                            </span>
                          </span>
                        </Td>
                        <Td className="text-slate-600">{u.email}</Td>
                        <Td className="whitespace-nowrap text-slate-600">{u.phone || '—'}</Td>
                        <Td>
                          <StatusBadge meta={ROLE_META[u.role]} dot={false} />
                        </Td>
                        <Td>
                          <ActiveBadge active={u.isActive} />
                        </Td>
                        <Td className="whitespace-nowrap text-xs text-slate-500">{formatDate(u.createdAt)}</Td>
                        <Td>
                          <div className="flex items-center justify-end gap-1.5">
                            <Button variant="secondary" size="sm" icon="edit" onClick={() => openEdit(u)}>
                              Edit
                            </Button>
                            {u.isActive ? (
                              <Button
                                variant="dangerSoft"
                                size="sm"
                                icon="ban"
                                disabled={self}
                                title={self ? 'You cannot deactivate your own account' : 'Deactivate user'}
                                onClick={() => {
                                  setDeactivateError(null);
                                  setDeactivating(u);
                                }}
                              >
                                Deactivate
                              </Button>
                            ) : (
                              <Button
                                variant="secondary"
                                size="sm"
                                icon="power"
                                loading={activatingId === u.id}
                                disabled={activatingId !== null && activatingId !== u.id}
                                onClick={() => void activate(u)}
                              >
                                Activate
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

      <UserFormModal
        open={formOpen}
        initial={editing}
        isSelf={editing !== null && isSelf(editing)}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={handleSaved}
      />

      <Modal
        open={deactivating !== null}
        onClose={() => {
          if (!deactivateBusy) {
            setDeactivating(null);
            setDeactivateError(null);
          }
        }}
        title="Deactivate user"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={deactivateBusy}
              onClick={() => {
                setDeactivating(null);
                setDeactivateError(null);
              }}
            >
              Cancel
            </Button>
            <Button variant="danger" icon="ban" loading={deactivateBusy} onClick={() => void confirmDeactivate()}>
              Deactivate user
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-slate-600">
          Deactivate <span className="font-semibold text-slate-900">{deactivating ? fullName(deactivating) : ''}</span> (
          {deactivating?.email})? The account keeps its data and history but can no longer sign in, and its active sessions stop
          working immediately. You can reactivate it at any time.
        </p>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          The last active administrator cannot be deactivated. You cannot deactivate your own account.
        </p>
        {deactivateError && (
          <Alert tone="error" className="mt-4">
            {deactivateError}
          </Alert>
        )}
      </Modal>
    </div>
  );
}

export default function UsersPage() {
  return (
    <RoleGuard allow={['ADMIN']}>
      <UsersContent />
    </RoleGuard>
  );
}
