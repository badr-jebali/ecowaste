'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { apiFetch, apiList, errorDetails, errorMessage } from '@/lib/api';
import type { Category, CategoryDeleteResult } from '@/lib/types';
import { RoleGuard } from '@/components/RoleGuard';
import { AuthorizedImage } from '@/components/AuthorizedImage';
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
  Skeleton,
  Textarea,
} from '@/components/ui';

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_BYTES = 5 * 1024 * 1024;

interface CategoryFormState {
  name: string;
  description: string;
  sortingInstructions: string;
  isActive: boolean;
}

type CategoryFormErrors = Partial<Record<'name' | 'description' | 'sortingInstructions' | 'image', string>>;

function CategoryFormModal({
  open,
  initial,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial: Category | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [form, setForm] = useState<CategoryFormState>({
    name: '',
    description: '',
    sortingInstructions: '',
    isActive: true,
  });
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errors, setErrors] = useState<CategoryFormErrors>({});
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
      setForm({
        name: initial.name,
        description: initial.description ?? '',
        sortingInstructions: initial.sortingInstructions ?? '',
        isActive: initial.isActive,
      });
    } else {
      setForm({ name: '', description: '', sortingInstructions: '', isActive: true });
    }
  }, [open, initial]);

  // Local preview for the newly chosen file (object URL revoked on change/unmount).
  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const setField = <K extends keyof CategoryFormState>(key: K, value: CategoryFormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    const errorKey = key as keyof CategoryFormErrors;
    if (errors[errorKey]) setErrors((e) => ({ ...e, [errorKey]: undefined }));
  };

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

  const clearFile = () => {
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const validate = (): boolean => {
    const next: CategoryFormErrors = {};
    if (!form.name.trim()) next.name = 'Name is required.';
    else if (form.name.trim().length < 2) next.name = 'Name must be at least 2 characters.';
    if (!form.description.trim()) next.description = 'Description is required.';
    if (!form.sortingInstructions.trim()) next.sortingInstructions = 'Sorting instructions are required.';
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
      const text = {
        name: form.name.trim(),
        description: form.description.trim(),
        sortingInstructions: form.sortingInstructions.trim(),
        isActive: form.isActive,
      };
      let res;
      if (file) {
        // Multipart only when a new image file was chosen.
        const fd = new FormData();
        fd.append('name', text.name);
        fd.append('description', text.description);
        fd.append('sortingInstructions', text.sortingInstructions);
        fd.append('isActive', String(text.isActive));
        fd.append('image', file);
        res = initial
          ? await apiFetch<{ category: Category }>(`/categories/${initial.id}`, { method: 'PATCH', body: fd })
          : await apiFetch<{ category: Category }>('/categories', { method: 'POST', body: fd });
      } else {
        res = initial
          ? await apiFetch<{ category: Category }>(`/categories/${initial.id}`, { method: 'PATCH', body: text })
          : await apiFetch<{ category: Category }>('/categories', { method: 'POST', body: text });
      }
      onSaved(res.message || (initial ? 'Category updated.' : 'Category created.'));
    } catch (err) {
      setSubmitError(errorMessage(err));
      setDetails(errorDetails(err));
    } finally {
      setSubmitting(false);
    }
  };

  const existingImage = initial?.imageUrl ?? null;
  const hasImage = Boolean(file) || Boolean(existingImage);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? `Edit category · ${initial.name}` : 'New waste category'}
      description="Categories help citizens sort their reports and find the right sorting instructions."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="category-form" icon="check" loading={submitting}>
            {initial ? 'Save changes' : 'Create category'}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={handleSubmit} noValidate className="space-y-4">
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

        <Field label="Name" htmlFor="cat-name" required error={errors.name}>
          <Input
            id="cat-name"
            value={form.name}
            onChange={(e) => setField('name', e.target.value)}
            placeholder="e.g. Plastic"
            maxLength={80}
            aria-invalid={errors.name ? true : undefined}
            disabled={submitting}
          />
        </Field>

        <Field label="Description" htmlFor="cat-description" required error={errors.description}>
          <Textarea
            id="cat-description"
            value={form.description}
            onChange={(e) => setField('description', e.target.value)}
            placeholder="What belongs to this category…"
            maxLength={1000}
            rows={2}
            aria-invalid={errors.description ? true : undefined}
            disabled={submitting}
          />
        </Field>

        <Field
          label="Sorting instructions"
          htmlFor="cat-instructions"
          required
          error={errors.sortingInstructions}
          hint="Practical steps shown to citizens, e.g. how to clean, fold or separate the waste."
        >
          <Textarea
            id="cat-instructions"
            value={form.sortingInstructions}
            onChange={(e) => setField('sortingInstructions', e.target.value)}
            placeholder="e.g. Rinse, empty and flatten bottles before dropping them off."
            maxLength={2000}
            rows={3}
            aria-invalid={errors.sortingInstructions ? true : undefined}
            disabled={submitting}
          />
        </Field>

        <Field
          label="Image"
          htmlFor="cat-image"
          error={errors.image}
          hint="Optional JPEG, PNG or WEBP image, up to 5 MB. Leave empty to keep the current image."
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="h-24 w-36 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
              {previewUrl ? (
                <img src={previewUrl} alt="Preview of the selected image" className="h-full w-full object-cover" />
              ) : existingImage ? (
                <AuthorizedImage src={existingImage} alt={`Current image for ${initial?.name ?? 'category'}`} className="h-full w-full" />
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
                id="cat-image"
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
                  <button type="button" onClick={clearFile} className="font-semibold text-rose-600 hover:underline" disabled={submitting}>
                    Remove
                  </button>
                </div>
              )}
              {!hasImage && <p className="text-[11px] text-slate-400">A fallback icon is shown when no image is uploaded.</p>}
            </div>
          </div>
        </Field>

        <Checkbox
          id="cat-active"
          label="Active — citizens can select this category in the mobile app"
          checked={form.isActive}
          onChange={(v) => setField('isActive', v)}
          disabled={submitting}
        />
      </form>
    </Modal>
  );
}

function CategoriesContent() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState<{ tone: 'success' | 'info' | 'error'; text: string } | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [toggleBusyId, setToggleBusyId] = useState<number | null>(null);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setDetails([]);
    apiList<Category>('/categories', { limit: 100, includeInactive: true, page: 1 })
      .then((res) => {
        if (active) setCategories(res.items);
      })
      .catch((err) => {
        if (!active) return;
        setCategories([]);
        setError(errorMessage(err));
        setDetails(errorDetails(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (c: Category) => {
    setEditing(c);
    setFormOpen(true);
  };

  const handleSaved = (message: string) => {
    setFormOpen(false);
    setEditing(null);
    setNotice({ tone: 'success', text: message });
    reload();
  };

  const toggleActive = async (c: Category) => {
    setToggleBusyId(c.id);
    setNotice(null);
    try {
      const res = await apiFetch<{ category: Category }>(`/categories/${c.id}`, {
        method: 'PATCH',
        body: { isActive: !c.isActive },
      });
      setNotice({ tone: 'success', text: res.message || `"${c.name}" is now ${!c.isActive ? 'active' : 'inactive'}.` });
      reload();
    } catch (err) {
      setNotice({ tone: 'error', text: errorMessage(err) });
    } finally {
      setToggleBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const res = await apiFetch<CategoryDeleteResult>(`/categories/${deleting.id}`, { method: 'DELETE' });
      if (res.data?.deactivated) {
        setNotice({
          tone: 'info',
          text:
            res.message ||
            `"${deleting.name}" was deactivated instead of deleted because existing reports reference it. It stays visible in this list with an Inactive badge.`,
        });
      } else {
        setNotice({ tone: 'success', text: res.message || `"${deleting.name}" was deleted.` });
      }
      setDeleting(null);
      reload();
    } catch (err) {
      setDeleteError(errorMessage(err));
    } finally {
      setDeleteBusy(false);
    }
  };

  const activeCount = categories.filter((c) => c.isActive).length;

  return (
    <div>
      <PageHeader
        icon="tag"
        title="Waste categories"
        description="Define waste categories, their descriptions and sorting instructions for citizens."
        actions={
          <>
            <Button variant="secondary" icon="refresh" onClick={reload} loading={loading}>
              Refresh
            </Button>
            <Button icon="plus" onClick={openCreate}>
              New category
            </Button>
          </>
        }
      />

      {notice && (
        <Alert tone={notice.tone} className="mb-5" onDismiss={() => setNotice(null)}>
          {notice.text}
        </Alert>
      )}

      {loading && categories.length === 0 ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="overflow-hidden">
              <Skeleton className="h-40 w-full rounded-none" />
              <div className="space-y-3 p-5">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
                <Skeleton className="h-16 w-full" />
              </div>
            </Card>
          ))}
        </div>
      ) : error ? (
        <Card>
          <ErrorState message={error} details={details} onRetry={reload} />
        </Card>
      ) : categories.length === 0 ? (
        <Card>
          <EmptyState
            icon="tag"
            title="No waste categories yet"
            description="Create categories such as Plastic, Paper, Glass or Organic waste so citizens can classify their reports."
            action={
              <Button icon="plus" onClick={openCreate}>
                New category
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <p className="mb-4 text-xs text-slate-500">
            {categories.length} categor{categories.length === 1 ? 'y' : 'ies'} · {activeCount} active
          </p>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {categories.map((c) => (
              <Card key={c.id} className="flex flex-col overflow-hidden">
                <div className="relative h-40 w-full bg-slate-100">
                  {c.imageUrl ? (
                    <AuthorizedImage src={c.imageUrl} alt={`Illustration for ${c.name}`} className="h-full w-full" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-50 to-teal-100 text-emerald-500">
                      <Icon name="tag" size={38} />
                    </span>
                  )}
                  <span className="absolute right-3 top-3">
                    <ActiveBadge active={c.isActive} />
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-slate-900">{c.name}</h3>
                    <span className="text-[11px] font-medium text-slate-400">#{c.id}</span>
                  </div>
                  <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-slate-600">{c.description || 'No description.'}</p>

                  <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50/60 px-3.5 py-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
                      <Icon name="leaf" size={13} />
                      Sorting instructions
                    </p>
                    <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-emerald-900/80">
                      {c.sortingInstructions || 'No sorting instructions provided.'}
                    </p>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                    <Button variant="secondary" size="sm" icon="edit" onClick={() => openEdit(c)}>
                      Edit
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon="power"
                      loading={toggleBusyId === c.id}
                      disabled={toggleBusyId !== null && toggleBusyId !== c.id}
                      onClick={() => void toggleActive(c)}
                    >
                      {c.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                    <Button
                      variant="dangerSoft"
                      size="sm"
                      icon="trash"
                      className="ml-auto"
                      onClick={() => {
                        setDeleteError(null);
                        setDeleting(c);
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      <CategoryFormModal
        open={formOpen}
        initial={editing}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={handleSaved}
      />

      <Modal
        open={deleting !== null}
        onClose={() => {
          if (!deleteBusy) {
            setDeleting(null);
            setDeleteError(null);
          }
        }}
        title="Delete waste category"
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
              Delete category
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-slate-600">
          Delete <span className="font-semibold text-slate-900">{deleting?.name}</span>? If any waste report references this
          category, it cannot be removed and will be <span className="font-semibold">deactivated</span> instead (hidden from the
          mobile app but kept for history). Otherwise it is permanently deleted.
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

export default function CategoriesPage() {
  return (
    <RoleGuard allow={['ADMIN']}>
      <CategoriesContent />
    </RoleGuard>
  );
}
