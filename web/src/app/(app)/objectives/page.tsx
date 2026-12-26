'use client';

import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { apiFetch, errorDetails, errorMessage } from '@/lib/api';
import { formatDate, formatNumber, indicatorProgress, progressColor } from '@/lib/format';
import type { Indicator, Objective } from '@/lib/types';
import { RoleGuard } from '@/components/RoleGuard';
import { Icon } from '@/components/Icon';
import { ProgressBar } from '@/components/Charts';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Modal,
  PageHeader,
  SectionCard,
  Skeleton,
  Textarea,
} from '@/components/ui';

/* ------------------------------------------------------------------ */
/* Objective create / edit modal                                        */
/* ------------------------------------------------------------------ */

function ObjectiveFormModal({
  open,
  initial,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial: Objective | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [period, setPeriod] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [errors, setErrors] = useState<{ title?: string; period?: string; endDate?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setSubmitError(null);
    setDetails([]);
    if (initial) {
      setTitle(initial.title);
      setDescription(initial.description ?? '');
      setPeriod(initial.period ?? '');
      setStartDate(initial.startDate ?? '');
      setEndDate(initial.endDate ?? '');
    } else {
      const year = String(new Date().getFullYear());
      setTitle('');
      setDescription('');
      setPeriod(year);
      setStartDate(`${year}-01-01`);
      setEndDate(`${year}-12-31`);
    }
  }, [open, initial]);

  const validate = (): boolean => {
    const next: { title?: string; period?: string; endDate?: string } = {};
    if (!title.trim()) next.title = 'Title is required.';
    if (!period.trim()) next.period = 'Period is required (e.g. 2026).';
    if (startDate && endDate && endDate < startDate) next.endDate = 'End date must be on or after the start date.';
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
      const base = {
        title: title.trim(),
        description: description.trim(),
        period: period.trim(),
      };
      let res;
      if (initial) {
        res = await apiFetch<{ objective: Objective }>(`/objectives/${initial.id}`, {
          method: 'PATCH',
          body: { ...base, startDate: startDate || null, endDate: endDate || null },
        });
      } else {
        res = await apiFetch<{ objective: Objective }>('/objectives', {
          method: 'POST',
          body: {
            ...base,
            ...(description.trim() ? { description: description.trim() } : {}),
            ...(startDate ? { startDate } : {}),
            ...(endDate ? { endDate } : {}),
          },
        });
      }
      onSaved(res.message || (initial ? 'Objective updated.' : 'Objective created. Add indicators to track progress.'));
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
      title={initial ? `Edit objective · ${initial.title}` : 'New environmental objective'}
      description="Objectives group measurable indicators, e.g. an ODD (Sustainable Development Goal) target for a given period."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="objective-form" icon="check" loading={submitting}>
            {initial ? 'Save changes' : 'Create objective'}
          </Button>
        </>
      }
    >
      <form id="objective-form" onSubmit={handleSubmit} noValidate className="space-y-4">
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

        <Field label="Title" htmlFor="obj-title" required error={errors.title}>
          <Input
            id="obj-title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (errors.title) setErrors((p) => ({ ...p, title: undefined }));
            }}
            placeholder="e.g. Improve waste collection — ODD 11"
            maxLength={200}
            aria-invalid={errors.title ? true : undefined}
            disabled={submitting}
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Period" htmlFor="obj-period" required error={errors.period} hint="e.g. 2026 or 2026-2027">
            <Input
              id="obj-period"
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value);
                if (errors.period) setErrors((p) => ({ ...p, period: undefined }));
              }}
              placeholder="2026"
              maxLength={40}
              aria-invalid={errors.period ? true : undefined}
              disabled={submitting}
            />
          </Field>
          <Field label="Start date" htmlFor="obj-start" hint="Optional">
            <Input
              id="obj-start"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (errors.endDate) setErrors((p) => ({ ...p, endDate: undefined }));
              }}
              disabled={submitting}
            />
          </Field>
          <Field label="End date" htmlFor="obj-end" error={errors.endDate} hint="Optional">
            <Input
              id="obj-end"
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
        </div>

        <Field label="Description" htmlFor="obj-description" hint="Optional context: which sustainability goal does this objective support?">
          <Textarea
            id="obj-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. ODD 11 — sustainable cities and communities"
            maxLength={1000}
            rows={3}
            disabled={submitting}
          />
        </Field>

        <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs leading-relaxed text-sky-800">
          <Icon name="info" size={15} className="mt-0.5 shrink-0 text-sky-600" />
          <span>After creating the objective you can add its indicators and record their measured values.</span>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Indicator create / edit modal                                        */
/* ------------------------------------------------------------------ */

function IndicatorFormModal({
  open,
  objective,
  indicator,
  onClose,
  onSaved,
}: {
  open: boolean;
  objective: Objective | null;
  indicator: Indicator | null;
  onClose: () => void;
  onSaved: (indicator: Indicator, message: string, objectiveId: number, created: boolean) => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [unit, setUnit] = useState('');
  const [targetValue, setTargetValue] = useState('');
  const [currentValue, setCurrentValue] = useState('0');
  const [period, setPeriod] = useState('');
  const [errors, setErrors] = useState<{ name?: string; targetValue?: string; currentValue?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setSubmitError(null);
    setDetails([]);
    if (indicator) {
      setName(indicator.name);
      setDescription(indicator.description ?? '');
      setUnit(indicator.unit ?? '');
      setTargetValue(String(indicator.targetValue));
      setCurrentValue(String(indicator.currentValue));
      setPeriod(indicator.period ?? '');
    } else {
      setName('');
      setDescription('');
      setUnit('');
      setTargetValue('');
      setCurrentValue('0');
      setPeriod(objective?.period ?? '');
    }
  }, [open, indicator, objective]);

  const validate = (): boolean => {
    const next: { name?: string; targetValue?: string; currentValue?: string } = {};
    if (!name.trim()) next.name = 'Name is required.';
    if (!targetValue.trim()) next.targetValue = 'Target value is required.';
    else {
      const t = Number(targetValue);
      if (!Number.isFinite(t) || t <= 0) next.targetValue = 'Target value must be a number greater than 0.';
    }
    if (currentValue.trim() !== '') {
      const c = Number(currentValue);
      if (!Number.isFinite(c) || c < 0) next.currentValue = 'Current value must be a number of 0 or more.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!objective) return;
    setSubmitError(null);
    setDetails([]);
    if (!validate()) return;
    setSubmitting(true);
    try {
      const trimmed = {
        name: name.trim(),
        description: description.trim(),
        unit: unit.trim(),
        period: period.trim(),
      };
      const numeric = {
        targetValue: Number(targetValue),
        currentValue: currentValue.trim() === '' ? 0 : Number(currentValue),
      };
      let res;
      if (indicator) {
        res = await apiFetch<{ indicator: Indicator }>(`/indicators/${indicator.id}`, {
          method: 'PATCH',
          body: { ...trimmed, ...numeric },
        });
      } else {
        res = await apiFetch<{ indicator: Indicator }>(`/objectives/${objective.id}/indicators`, {
          method: 'POST',
          body: {
            name: trimmed.name,
            ...(trimmed.description ? { description: trimmed.description } : {}),
            ...(trimmed.unit ? { unit: trimmed.unit } : {}),
            ...(trimmed.period ? { period: trimmed.period } : {}),
            ...numeric,
          },
        });
      }
      onSaved(
        res.data.indicator,
        res.message || (indicator ? 'Indicator updated.' : 'Indicator added to the objective.'),
        objective.id,
        !indicator,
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
      title={indicator ? `Edit indicator · ${indicator.name}` : 'Add indicator'}
      description={objective ? `Objective: ${objective.title}` : undefined}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="indicator-form" icon="check" loading={submitting}>
            {indicator ? 'Save changes' : 'Add indicator'}
          </Button>
        </>
      }
    >
      <form id="indicator-form" onSubmit={handleSubmit} noValidate className="space-y-4">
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

        <Field label="Name" htmlFor="ind-name" required error={errors.name}>
          <Input
            id="ind-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
            }}
            placeholder="e.g. Validated reports"
            maxLength={150}
            aria-invalid={errors.name ? true : undefined}
            disabled={submitting}
          />
        </Field>

        <Field label="Description" htmlFor="ind-description" hint="How is this indicator measured? Which validated source is used?">
          <Textarea
            id="ind-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Number of reports validated by the team, taken from the monthly operations report."
            maxLength={1000}
            rows={2}
            disabled={submitting}
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Current value" htmlFor="ind-current" error={errors.currentValue} hint="Only enter measured / validated values.">
            <Input
              id="ind-current"
              type="number"
              step="any"
              min="0"
              inputMode="decimal"
              value={currentValue}
              onChange={(e) => {
                setCurrentValue(e.target.value);
                if (errors.currentValue) setErrors((p) => ({ ...p, currentValue: undefined }));
              }}
              aria-invalid={errors.currentValue ? true : undefined}
              disabled={submitting}
            />
          </Field>
          <Field label="Target value" htmlFor="ind-target" required error={errors.targetValue}>
            <Input
              id="ind-target"
              type="number"
              step="any"
              min="0"
              inputMode="decimal"
              value={targetValue}
              onChange={(e) => {
                setTargetValue(e.target.value);
                if (errors.targetValue) setErrors((p) => ({ ...p, targetValue: undefined }));
              }}
              placeholder="e.g. 500"
              aria-invalid={errors.targetValue ? true : undefined}
              disabled={submitting}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Unit" htmlFor="ind-unit" hint="Optional, e.g. reports, kg, %, sessions.">
            <Input
              id="ind-unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="reports"
              maxLength={40}
              disabled={submitting}
            />
          </Field>
          <Field label="Period" htmlFor="ind-period" hint="Defaults to the objective period when left empty.">
            <Input
              id="ind-period"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              placeholder={objective?.period ?? '2026'}
              maxLength={40}
              disabled={submitting}
            />
          </Field>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
          <Icon name="alert" size={15} className="mt-0.5 shrink-0 text-amber-600" />
          <span>
            Indicators must be based on <span className="font-semibold">measured and validated data</span>. The platform records
            the values you enter — it never estimates or claims recycled quantities automatically.
          </span>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                 */
/* ------------------------------------------------------------------ */

function ObjectivesContent() {
  const [objectives, setObjectives] = useState<Objective[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState<{ tone: 'success' | 'info' | 'error'; text: string } | null>(null);

  // Objective modals
  const [objectiveFormOpen, setObjectiveFormOpen] = useState(false);
  const [editingObjective, setEditingObjective] = useState<Objective | null>(null);
  const [deletingObjective, setDeletingObjective] = useState<Objective | null>(null);
  const [objectiveDeleteBusy, setObjectiveDeleteBusy] = useState(false);
  const [objectiveDeleteError, setObjectiveDeleteError] = useState<string | null>(null);

  // Indicator modals
  const [indicatorObjective, setIndicatorObjective] = useState<Objective | null>(null);
  const [editingIndicator, setEditingIndicator] = useState<Indicator | null>(null);
  const [deletingIndicator, setDeletingIndicator] = useState<{ objective: Objective; indicator: Indicator } | null>(null);
  const [indicatorDeleteBusy, setIndicatorDeleteBusy] = useState(false);
  const [indicatorDeleteError, setIndicatorDeleteError] = useState<string | null>(null);

  // Inline current-value editing
  const [valueEditId, setValueEditId] = useState<number | null>(null);
  const [valueInput, setValueInput] = useState('');
  const [valueError, setValueError] = useState<string | null>(null);
  const [valueBusy, setValueBusy] = useState(false);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setDetails([]);
    apiFetch<Objective[]>('/objectives', { method: 'GET' })
      .then((res) => {
        if (active) setObjectives(Array.isArray(res.data) ? res.data : []);
      })
      .catch((err) => {
        if (!active) return;
        setObjectives([]);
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

  const replaceIndicator = (updated: Indicator) => {
    setObjectives((prev) =>
      prev.map((o) =>
        o.id === updated.objectiveId
          ? { ...o, indicators: o.indicators.map((i) => (i.id === updated.id ? updated : i)) }
          : o,
      ),
    );
  };

  const addIndicatorToObjective = (objectiveId: number, indicator: Indicator) => {
    setObjectives((prev) =>
      prev.map((o) => (o.id === objectiveId ? { ...o, indicators: [...(o.indicators ?? []), indicator] } : o)),
    );
  };

  /* ---------- objective handlers ---------- */

  const openCreateObjective = () => {
    setEditingObjective(null);
    setObjectiveFormOpen(true);
  };

  const openEditObjective = (o: Objective) => {
    setEditingObjective(o);
    setObjectiveFormOpen(true);
  };

  const handleObjectiveSaved = (message: string) => {
    setObjectiveFormOpen(false);
    setEditingObjective(null);
    setNotice({ tone: 'success', text: message });
    reload();
  };

  const confirmDeleteObjective = async () => {
    if (!deletingObjective) return;
    setObjectiveDeleteBusy(true);
    setObjectiveDeleteError(null);
    try {
      const res = await apiFetch<{ deleted: boolean }>(`/objectives/${deletingObjective.id}`, { method: 'DELETE' });
      const count = deletingObjective.indicators?.length ?? 0;
      setNotice({
        tone: 'success',
        text: res.message || `"${deletingObjective.title}" was deleted${count > 0 ? ` together with its ${count} indicator${count === 1 ? '' : 's'}` : ''}.`,
      });
      setDeletingObjective(null);
      reload();
    } catch (err) {
      setObjectiveDeleteError(errorMessage(err));
    } finally {
      setObjectiveDeleteBusy(false);
    }
  };

  /* ---------- indicator handlers ---------- */

  const openAddIndicator = (o: Objective) => {
    setIndicatorObjective(o);
    setEditingIndicator(null);
  };

  const openEditIndicator = (o: Objective, ind: Indicator) => {
    setIndicatorObjective(o);
    setEditingIndicator(ind);
  };

  const handleIndicatorSaved = (indicator: Indicator, message: string, objectiveId: number, created: boolean) => {
    if (created) addIndicatorToObjective(objectiveId, indicator);
    else replaceIndicator(indicator);
    setIndicatorObjective(null);
    setEditingIndicator(null);
    setNotice({ tone: 'success', text: message });
  };

  const confirmDeleteIndicator = async () => {
    if (!deletingIndicator) return;
    const { indicator } = deletingIndicator;
    setIndicatorDeleteBusy(true);
    setIndicatorDeleteError(null);
    try {
      const res = await apiFetch<{ deleted: boolean }>(`/indicators/${indicator.id}`, { method: 'DELETE' });
      setObjectives((prev) =>
        prev.map((o) => (o.id === indicator.objectiveId ? { ...o, indicators: o.indicators.filter((i) => i.id !== indicator.id) } : o)),
      );
      setNotice({ tone: 'success', text: res.message || `Indicator "${indicator.name}" was deleted.` });
      setDeletingIndicator(null);
    } catch (err) {
      setIndicatorDeleteError(errorMessage(err));
    } finally {
      setIndicatorDeleteBusy(false);
    }
  };

  const startValueEdit = (ind: Indicator) => {
    setValueEditId(ind.id);
    setValueInput(String(ind.currentValue));
    setValueError(null);
  };

  const cancelValueEdit = () => {
    setValueEditId(null);
    setValueInput('');
    setValueError(null);
  };

  const saveValue = async (ind: Indicator) => {
    const raw = valueInput.trim();
    if (raw === '') {
      setValueError('Enter a value.');
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setValueError('Enter a number of 0 or more.');
      return;
    }
    setValueBusy(true);
    setValueError(null);
    try {
      const res = await apiFetch<{ indicator: Indicator }>(`/indicators/${ind.id}`, {
        method: 'PATCH',
        body: { currentValue: parsed },
      });
      replaceIndicator(res.data.indicator);
      setValueEditId(null);
      setValueInput('');
      setNotice({
        tone: 'success',
        text: res.message || `"${ind.name}" updated to ${formatNumber(res.data.indicator.currentValue)}.`,
      });
    } catch (err) {
      setValueError(errorMessage(err));
    } finally {
      setValueBusy(false);
    }
  };

  const indicatorTotal = objectives.reduce((sum, o) => sum + (o.indicators?.length ?? 0), 0);

  return (
    <div>
      <PageHeader
        icon="target"
        title="Objectives & indicators"
        description="Track environmental and sustainable development objectives (ODD) with measurable indicators."
        actions={
          <>
            <Button variant="secondary" icon="refresh" onClick={reload} loading={loading}>
              Refresh
            </Button>
            <Button icon="plus" onClick={openCreateObjective}>
              New objective
            </Button>
          </>
        }
      />

      <Alert tone="info" className="mb-5" title="Indicators rely on measured, validated data only">
        Every indicator value must come from measured and validated records (field reports, weighbridge tickets, official
        statistics…). The platform does not estimate or automatically claim recycled quantities or pollution reductions — it
        only tracks the figures administrators enter here.
      </Alert>

      {notice && (
        <Alert tone={notice.tone} className="mb-5" onDismiss={() => setNotice(null)}>
          {notice.text}
        </Alert>
      )}

      {loading && objectives.length === 0 ? (
        <div className="space-y-5" aria-hidden="true">
          {Array.from({ length: 2 }).map((_, i) => (
            <Card key={i} className="p-5">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="mt-3 h-3 w-2/3" />
              <Skeleton className="mt-5 h-24 w-full" />
              <Skeleton className="mt-3 h-24 w-full" />
            </Card>
          ))}
        </div>
      ) : error ? (
        <Card>
          <ErrorState message={error} details={details} onRetry={reload} />
        </Card>
      ) : objectives.length === 0 ? (
        <Card>
          <EmptyState
            icon="target"
            title="No environmental objectives yet"
            description="Create an objective such as “Improve waste collection — ODD 11”, then add indicators with targets and measured values."
            action={
              <Button icon="plus" onClick={openCreateObjective}>
                New objective
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <p className="mb-4 text-xs text-slate-500">
            {objectives.length} objective{objectives.length === 1 ? '' : 's'} · {indicatorTotal} indicator{indicatorTotal === 1 ? '' : 's'}
          </p>

          <div className="space-y-6">
            {objectives.map((o) => {
              const indicators = o.indicators ?? [];
              return (
                <SectionCard
                  key={o.id}
                  icon="target"
                  title={
                    <span className="flex flex-wrap items-center gap-2 text-base">
                      <span className="font-bold text-slate-900">{o.title}</span>
                      <Badge tone="teal">Period {o.period}</Badge>
                    </span>
                  }
                  description={
                    <span className="mt-1 block space-y-1">
                      {o.description && <span className="block text-sm text-slate-600">{o.description}</span>}
                      <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Icon name="calendar" size={12} />
                          {o.startDate || o.endDate
                            ? `${formatDate(o.startDate, 'Open')} → ${formatDate(o.endDate, 'Open')}`
                            : 'No dates set'}
                        </span>
                        <span>Objective #{o.id}</span>
                      </span>
                    </span>
                  }
                  actions={
                    <>
                      <Button variant="primary" size="sm" icon="plus" onClick={() => openAddIndicator(o)}>
                        Add indicator
                      </Button>
                      <Button variant="secondary" size="sm" icon="edit" onClick={() => openEditObjective(o)}>
                        Edit
                      </Button>
                      <Button
                        variant="dangerSoft"
                        size="sm"
                        icon="trash"
                        onClick={() => {
                          setObjectiveDeleteError(null);
                          setDeletingObjective(o);
                        }}
                      >
                        Delete
                      </Button>
                    </>
                  }
                >
                  {indicators.length === 0 ? (
                    <EmptyState
                      icon="target"
                      title="No indicators for this objective"
                      description="Add at least one measurable indicator (for example “Validated reports”, target 500) to track progress."
                      className="py-8"
                      action={
                        <Button variant="secondary" size="sm" icon="plus" onClick={() => openAddIndicator(o)}>
                          Add indicator
                        </Button>
                      }
                    />
                  ) : (
                    <ul className="space-y-3">
                      {indicators.map((ind) => {
                        const percent = indicatorProgress(ind.currentValue, ind.targetValue);
                        const editing = valueEditId === ind.id;
                        return (
                          <li key={ind.id} className="rounded-xl border border-slate-200 bg-white p-4">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="text-sm font-semibold text-slate-900">{ind.name}</h4>
                                  {ind.unit && <Badge tone="slate">{ind.unit}</Badge>}
                                  {ind.period && <Badge tone="sky">{ind.period}</Badge>}
                                </div>
                                {ind.description && (
                                  <p className="mt-1 text-xs leading-relaxed text-slate-500">{ind.description}</p>
                                )}
                              </div>
                              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                <Button variant="secondary" size="sm" icon="edit" onClick={() => startValueEdit(ind)}>
                                  Update value
                                </Button>
                                <Button variant="secondary" size="sm" icon="edit" onClick={() => openEditIndicator(o, ind)}>
                                  Edit
                                </Button>
                                <Button
                                  variant="dangerSoft"
                                  size="sm"
                                  icon="trash"
                                  onClick={() => {
                                    setIndicatorDeleteError(null);
                                    setDeletingIndicator({ objective: o, indicator: ind });
                                  }}
                                >
                                  Delete
                                </Button>
                              </div>
                            </div>

                            <div className="mt-4">
                              <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
                                <span className="text-slate-500">
                                  Current:{' '}
                                  <span className="text-sm font-bold tabular-nums text-slate-900">{formatNumber(ind.currentValue)}</span>{' '}
                                  / Target:{' '}
                                  <span className="font-semibold tabular-nums text-slate-700">
                                    {formatNumber(ind.targetValue)} {ind.unit ?? ''}
                                  </span>
                                </span>
                                <span className="font-semibold tabular-nums text-emerald-700">{percent}%</span>
                              </div>
                              <ProgressBar percent={percent} barClassName={progressColor(percent)} />
                            </div>

                            {editing && (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  void saveValue(ind);
                                }}
                                className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3"
                              >
                                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                                  <Field
                                    label="New current value (measured)"
                                    htmlFor={`value-${ind.id}`}
                                    className="flex-1"
                                    error={valueError ?? undefined}
                                  >
                                    <Input
                                      id={`value-${ind.id}`}
                                      type="number"
                                      step="any"
                                      min="0"
                                      inputMode="decimal"
                                      value={valueInput}
                                      onChange={(e) => {
                                        setValueInput(e.target.value);
                                        if (valueError) setValueError(null);
                                      }}
                                      aria-invalid={valueError ? true : undefined}
                                      disabled={valueBusy}
                                      autoFocus
                                    />
                                  </Field>
                                  <div className="flex items-center gap-2">
                                    <Button type="submit" size="md" icon="check" loading={valueBusy}>
                                      Save
                                    </Button>
                                    <Button type="button" variant="secondary" size="md" onClick={cancelValueEdit} disabled={valueBusy}>
                                      Cancel
                                    </Button>
                                  </div>
                                </div>
                                <p className="mt-2 text-[11px] text-emerald-800/70">
                                  Only enter values that have been measured and validated.
                                </p>
                              </form>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </SectionCard>
              );
            })}
          </div>
        </>
      )}

      {/* Objective form */}
      <ObjectiveFormModal
        open={objectiveFormOpen}
        initial={editingObjective}
        onClose={() => {
          setObjectiveFormOpen(false);
          setEditingObjective(null);
        }}
        onSaved={handleObjectiveSaved}
      />

      {/* Indicator form (create or edit) */}
      <IndicatorFormModal
        open={indicatorObjective !== null}
        objective={indicatorObjective}
        indicator={editingIndicator}
        onClose={() => {
          setIndicatorObjective(null);
          setEditingIndicator(null);
        }}
        onSaved={handleIndicatorSaved}
      />

      {/* Delete objective */}
      <Modal
        open={deletingObjective !== null}
        onClose={() => {
          if (!objectiveDeleteBusy) {
            setDeletingObjective(null);
            setObjectiveDeleteError(null);
          }
        }}
        title="Delete objective"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={objectiveDeleteBusy}
              onClick={() => {
                setDeletingObjective(null);
                setObjectiveDeleteError(null);
              }}
            >
              Cancel
            </Button>
            <Button variant="danger" icon="trash" loading={objectiveDeleteBusy} onClick={() => void confirmDeleteObjective()}>
              Delete objective
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-slate-600">
          Delete <span className="font-semibold text-slate-900">{deletingObjective?.title}</span>? This also permanently deletes
          its {(deletingObjective?.indicators?.length ?? 0) > 0 ? `${deletingObjective?.indicators?.length} indicator(s)` : 'indicators'} and
          removes them from the dashboard. This cannot be undone.
        </p>
        {objectiveDeleteError && (
          <Alert tone="error" className="mt-4">
            {objectiveDeleteError}
          </Alert>
        )}
      </Modal>

      {/* Delete indicator */}
      <Modal
        open={deletingIndicator !== null}
        onClose={() => {
          if (!indicatorDeleteBusy) {
            setDeletingIndicator(null);
            setIndicatorDeleteError(null);
          }
        }}
        title="Delete indicator"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={indicatorDeleteBusy}
              onClick={() => {
                setDeletingIndicator(null);
                setIndicatorDeleteError(null);
              }}
            >
              Cancel
            </Button>
            <Button variant="danger" icon="trash" loading={indicatorDeleteBusy} onClick={() => void confirmDeleteIndicator()}>
              Delete indicator
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-slate-600">
          Delete indicator <span className="font-semibold text-slate-900">{deletingIndicator?.indicator.name}</span> from{' '}
          <span className="font-semibold text-slate-900">{deletingIndicator?.objective.title}</span>? It disappears from the
          dashboard immediately. This cannot be undone.
        </p>
        {indicatorDeleteError && (
          <Alert tone="error" className="mt-4">
            {indicatorDeleteError}
          </Alert>
        )}
      </Modal>
    </div>
  );
}

export default function ObjectivesPage() {
  return (
    <RoleGuard allow={['ADMIN']}>
      <ObjectivesContent />
    </RoleGuard>
  );
}
