import type { ReactNode } from 'react';
import { cn } from './ui';

// Lightweight custom SVG/CSS charts — no chart library.

export interface ChartDatum {
  label: string;
  value: number;
  color?: string;
}

/* ------------------------------------------------------------------ */
/* Donut chart (e.g. reports by status)                                */
/* ------------------------------------------------------------------ */

export function DonutChart({
  data,
  size = 176,
  thickness = 26,
  centerLabel = 'Total',
}: {
  data: ChartDatum[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
}) {
  const total = data.reduce((sum, d) => sum + (d.value > 0 ? d.value : 0), 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-7">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${centerLabel}: ${total}`}>
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#e2e8f0" strokeWidth={thickness} />
          {total > 0 && (
            <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
              {data.map((d, i) => {
                if (d.value <= 0) return null;
                const fraction = d.value / total;
                const length = fraction * circumference;
                const dash = Math.max(length - 2, 0.5); // small gap between segments
                const el = (
                  <circle
                    key={i}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={d.color ?? '#0d9488'}
                    strokeWidth={thickness}
                    strokeDasharray={`${dash} ${circumference - dash}`}
                    strokeDashoffset={-offset}
                    strokeLinecap="butt"
                  >
                    <title>{`${d.label}: ${d.value}`}</title>
                  </circle>
                );
                offset += length;
                return el;
              })}
            </g>
          )}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold tabular-nums text-slate-900">{total}</span>
          <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{centerLabel}</span>
        </div>
      </div>
      <ul className="grid w-full grid-cols-1 gap-x-5 gap-y-2 sm:grid-cols-1">
        {data.map((d, i) => (
          <li key={i} className="flex items-center justify-between gap-4 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: d.color ?? '#0d9488' }} />
              <span className="truncate text-slate-600">{d.label}</span>
            </span>
            <span className="shrink-0 tabular-nums font-semibold text-slate-900">
              {d.value}
              {total > 0 && <span className="ml-1.5 text-xs font-normal text-slate-400">{Math.round((d.value / total) * 100)}%</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Horizontal bars (e.g. reports by category)                          */
/* ------------------------------------------------------------------ */

export function HBarChart({
  data,
  emptyLabel = 'No data yet.',
  color = '#0d9488',
}: {
  data: ChartDatum[];
  emptyLabel?: string;
  color?: string;
}) {
  const items = [...data].sort((a, b) => b.value - a.value);
  const max = Math.max(1, ...items.map((d) => d.value));
  if (items.length === 0) return <p className="py-6 text-center text-sm text-slate-500">{emptyLabel}</p>;

  return (
    <ul className="space-y-3.5">
      {items.map((d, i) => {
        const pct = Math.max(d.value > 0 ? 4 : 0, Math.round((d.value / max) * 100));
        return (
          <li key={i}>
            <div className="mb-1 flex items-center justify-between gap-3 text-sm">
              <span className="truncate font-medium text-slate-700">{d.label}</span>
              <span className="shrink-0 tabular-nums text-xs font-semibold text-slate-500">{d.value}</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${pct}%`, backgroundColor: d.color ?? color }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Column chart (e.g. last 7 days trend)                               */
/* ------------------------------------------------------------------ */

export function ColumnChart({
  data,
  height = 180,
  color = '#059669',
  emptyLabel = 'No data yet.',
}: {
  data: ChartDatum[];
  height?: number;
  color?: string;
  emptyLabel?: string;
}) {
  if (data.length === 0) return <p className="py-6 text-center text-sm text-slate-500">{emptyLabel}</p>;
  const max = Math.max(1, ...data.map((d) => d.value));
  // Use a nice rounded axis maximum so small values still read well.
  const axisMax = max <= 4 ? 4 : Math.ceil(max / 4) * 4;
  const ticks = [axisMax, Math.round(axisMax / 2), 0];

  return (
    <div className="flex gap-3">
      <div className="flex flex-col justify-between pb-6 text-right text-[10px] tabular-nums text-slate-400" style={{ height }}>
        {ticks.map((t, i) => (
          <span key={i} className="leading-none">
            {t}
          </span>
        ))}
      </div>
      <div className="relative min-w-0 flex-1">
        {/* grid lines */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col justify-between" style={{ height: height - 24 }}>
          {ticks.map((_, i) => (
            <div key={i} className="border-t border-dashed border-slate-200" />
          ))}
        </div>
        <div className="relative flex items-end justify-between gap-2 sm:gap-4" style={{ height }}>
          {data.map((d, i) => {
            const barPct = d.value > 0 ? Math.max((d.value / axisMax) * 100, 3) : 0;
            return (
              <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={`${d.label}: ${d.value}`}>
                <span className={cn('mb-1 text-xs font-semibold tabular-nums', d.value > 0 ? 'text-slate-700' : 'text-slate-300')}>{d.value}</span>
                <div className="flex w-full max-w-[44px] flex-1 items-end justify-center">
                  <div
                    className="w-full rounded-t-md transition-all duration-500"
                    style={{
                      height: `${barPct}%`,
                      backgroundColor: d.color ?? color,
                      opacity: d.value > 0 ? 1 : 0.25,
                      minHeight: d.value > 0 ? 4 : 0,
                    }}
                  />
                </div>
                <span className="mt-2 w-full truncate text-center text-[11px] font-medium text-slate-500">{d.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Progress bar (environmental indicators)                             */
/* ------------------------------------------------------------------ */

export function ProgressBar({
  percent,
  className,
  barClassName,
}: {
  percent: number;
  className?: string;
  barClassName?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div
      className={cn('h-2.5 w-full overflow-hidden rounded-full bg-slate-100', className)}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={cn('h-full rounded-full bg-emerald-500 transition-all duration-500', barClassName)} style={{ width: `${clamped}%` }} />
    </div>
  );
}

export function ChartBox({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('w-full', className)}>{children}</div>;
}
