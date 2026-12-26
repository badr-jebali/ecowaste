import type {
  CampaignStatus,
  CollectionPointType,
  InterventionStatus,
  ReportStatus,
  Role,
  ScheduleStatus,
} from './types';

export type Tone = 'slate' | 'amber' | 'sky' | 'indigo' | 'blue' | 'emerald' | 'teal' | 'rose' | 'violet';

/** Tailwind classes for soft badge tones. */
export const TONE_BADGE: Record<Tone, string> = {
  slate: 'bg-slate-100 text-slate-700 ring-slate-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  sky: 'bg-sky-50 text-sky-700 ring-sky-200',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  blue: 'bg-blue-50 text-blue-700 ring-blue-200',
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  teal: 'bg-teal-50 text-teal-700 ring-teal-200',
  rose: 'bg-rose-50 text-rose-700 ring-rose-200',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200',
};

/** Solid hex colors (used for charts and Leaflet markers). */
export const TONE_HEX: Record<Tone, string> = {
  slate: '#64748b',
  amber: '#d97706',
  sky: '#0284c7',
  indigo: '#4f46e5',
  blue: '#2563eb',
  emerald: '#059669',
  teal: '#0d9488',
  rose: '#e11d48',
  violet: '#7c3aed',
};

export interface StatusMeta {
  label: string;
  tone: Tone;
}

export const REPORT_STATUS: Record<ReportStatus, StatusMeta> = {
  PENDING: { label: 'Pending', tone: 'amber' },
  UNDER_REVIEW: { label: 'Under review', tone: 'sky' },
  VALIDATED: { label: 'Validated', tone: 'teal' },
  ASSIGNED: { label: 'Assigned', tone: 'indigo' },
  IN_PROGRESS: { label: 'In progress', tone: 'blue' },
  RESOLVED: { label: 'Resolved', tone: 'emerald' },
  REJECTED: { label: 'Rejected', tone: 'rose' },
};

export const REPORT_STATUSES: ReportStatus[] = [
  'PENDING',
  'UNDER_REVIEW',
  'VALIDATED',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'REJECTED',
];

export const INTERVENTION_STATUS: Record<InterventionStatus, StatusMeta> = {
  PLANNED: { label: 'Planned', tone: 'sky' },
  IN_PROGRESS: { label: 'In progress', tone: 'blue' },
  COMPLETED: { label: 'Completed', tone: 'emerald' },
  CANCELLED: { label: 'Cancelled', tone: 'slate' },
};

export const INTERVENTION_STATUSES: InterventionStatus[] = ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];

export const CAMPAIGN_STATUS: Record<CampaignStatus, StatusMeta> = {
  DRAFT: { label: 'Draft', tone: 'slate' },
  PUBLISHED: { label: 'Published', tone: 'emerald' },
  DEACTIVATED: { label: 'Deactivated', tone: 'rose' },
};

export const SCHEDULE_STATUS: Record<ScheduleStatus, StatusMeta> = {
  SCHEDULED: { label: 'Scheduled', tone: 'emerald' },
  CANCELLED: { label: 'Cancelled', tone: 'slate' },
};

export const ROLE_META: Record<Role, StatusMeta> = {
  ADMIN: { label: 'Administrator', tone: 'violet' },
  OPERATOR: { label: 'Field operator', tone: 'sky' },
  CITIZEN: { label: 'Citizen', tone: 'slate' },
};

export const COLLECTION_POINT_TYPE: Record<CollectionPointType, StatusMeta> = {
  RECYCLING_CENTER: { label: 'Recycling center', tone: 'emerald' },
  COLLECTION_POINT: { label: 'Collection point', tone: 'teal' },
  DROP_OFF: { label: 'Drop-off', tone: 'sky' },
  WASTE_BIN: { label: 'Waste bin', tone: 'slate' },
};

export const COLLECTION_POINT_TYPES: CollectionPointType[] = [
  'RECYCLING_CENTER',
  'COLLECTION_POINT',
  'DROP_OFF',
  'WASTE_BIN',
];

/** Allowed admin status transitions for reports (docs/API.md §8). */
export const REPORT_TRANSITIONS: Record<ReportStatus, ReportStatus[]> = {
  PENDING: ['UNDER_REVIEW', 'VALIDATED', 'REJECTED'],
  UNDER_REVIEW: ['VALIDATED', 'REJECTED'],
  VALIDATED: ['REJECTED'],
  ASSIGNED: ['IN_PROGRESS'],
  IN_PROGRESS: ['RESOLVED'],
  RESOLVED: [],
  REJECTED: [],
};

export const TERMINAL_REPORT_STATUSES: ReportStatus[] = ['RESOLVED', 'REJECTED'];

// ---------- formatting helpers ----------

export function fullName(person: { firstName?: string | null; lastName?: string | null } | null | undefined): string {
  if (!person) return '—';
  const name = `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim();
  return name || '—';
}

export function initials(person: { firstName?: string | null; lastName?: string | null } | null | undefined): string {
  if (!person) return '?';
  return `${person.firstName?.[0] ?? ''}${person.lastName?.[0] ?? ''}`.toUpperCase() || '?';
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Formats a calendar date (YYYY-MM-DD) or ISO timestamp as "Dec 30, 2026". */
export function formatDate(value: string | null | undefined, fallback = '—'): string {
  if (!value) return fallback;
  let d: Date;
  if (DATE_ONLY.test(value)) {
    const [y, m, day] = value.split('-').map(Number);
    d = new Date(y, m - 1, day);
  } else {
    d = new Date(value);
  }
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Formats an ISO timestamp as "Dec 30, 2026 · 14:05". */
export function formatDateTime(value: string | null | undefined, fallback = '—'): string {
  if (!value) return fallback;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  const date = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const time = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${date} · ${time}`;
}

/** Formats an HH:mm 24h time string as "07:00". Returns fallback if missing. */
export function formatTime(value: string | null | undefined, fallback = '—'): string {
  if (!value) return fallback;
  return value.slice(0, 5);
}

export function formatCoordinates(lat: number | null | undefined, lng: number | null | undefined): string {
  if (typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) return '—';
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

export function formatNumber(value: number | null | undefined): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return '0';
  return value.toLocaleString('en-US');
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function truncate(text: string | null | undefined, max = 80): string {
  if (!text) return '—';
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** Local calendar date as YYYY-MM-DD (not UTC, so "today" matches the user's day). */
export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function addDaysISO(days: number, from: Date = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  return toISODate(d);
}

/** Human label for a date-only string relative to today. */
export function relativeDayLabel(isoDate: string): string {
  const today = todayISO();
  if (isoDate === today) return 'Today';
  const t = new Date();
  const yesterday = addDaysISO(-1, t);
  if (isoDate === yesterday) return 'Yesterday';
  return formatDate(isoDate);
}

export function indicatorProgress(current: number, target: number): number {
  if (!target || target <= 0) return 0;
  return Math.min(100, Math.round((current / target) * 100));
}

/** Progress bar color by percentage. */
export function progressColor(percent: number): string {
  if (percent >= 100) return 'bg-emerald-500';
  if (percent >= 60) return 'bg-teal-500';
  if (percent >= 30) return 'bg-sky-500';
  return 'bg-amber-500';
}

/** Simple email validation for client-side forms. */
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/** Escapes text for safe interpolation in Leaflet popup HTML strings. */
export function escapeHtml(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
