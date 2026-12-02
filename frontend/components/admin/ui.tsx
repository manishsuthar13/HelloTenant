import React from 'react';
import { Download, Loader2, X, Info } from 'lucide-react';

/* ================= formatters ================= */

export const inr = (n: number) => `₹${Math.round(Number(n || 0)).toLocaleString('en-IN')}`;

/** Compact rupees for chart labels: ₹1.2L, ₹3.4Cr, ₹12K */
export const inrShort = (n: number) => {
  const v = Math.round(Number(n || 0));
  if (Math.abs(v) >= 1e7) return `₹${(v / 1e7).toFixed(1).replace(/\.0$/, '')}Cr`;
  if (Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(1).replace(/\.0$/, '')}L`;
  if (Math.abs(v) >= 1e3) return `₹${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
  return `₹${v}`;
};

export const num = (n: number) => Number(n || 0).toLocaleString('en-IN');

export const timeAgo = (iso?: string | null) => {
  if (!iso) return 'Never';
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const dateTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

export const date = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

/** "+12% vs last month" style change; returns null when there is nothing to compare. */
export const change = (current: number, previous: number) => {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 100);
};

/* ================= CSV export ================= */

export function downloadCSV(filename: string, rows: Record<string, any>[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const esc = (v: any) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const ExportButton: React.FC<{ filename: string; rows: Record<string, any>[] }> = ({ filename, rows }) => (
  <button
    type="button"
    disabled={!rows.length}
    onClick={() => downloadCSV(filename, rows)}
    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40"
  >
    <Download className="h-3.5 w-3.5" />
    Export CSV
  </button>
);

/* ================= layout ================= */

export const PageHeader: React.FC<{ title: string; subtitle?: string; actions?: React.ReactNode }> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
    <div>
      <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
      {subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const Card: React.FC<{
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}> = ({ title, subtitle, actions, children, className = '', bodyClassName = 'p-5' }) => (
  <div className={`bg-white rounded-xl border border-slate-200 shadow-sm min-w-0 ${className}`}>
    {(title || actions) && (
      <div className="flex items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          {title && <h2 className="text-sm font-semibold text-slate-900">{title}</h2>}
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {actions && <div className="shrink-0">{actions}</div>}
      </div>
    )}
    <div className={bodyClassName}>{children}</div>
  </div>
);

type Tone = 'default' | 'good' | 'warn' | 'bad' | 'brand';
const toneText: Record<Tone, string> = {
  default: 'text-slate-900',
  good: 'text-emerald-700',
  warn: 'text-amber-700',
  bad: 'text-rose-700',
  brand: 'text-primary-700',
};
const toneIcon: Record<Tone, string> = {
  default: 'bg-slate-100 text-slate-600',
  good: 'bg-emerald-50 text-emerald-600',
  warn: 'bg-amber-50 text-amber-600',
  bad: 'bg-rose-50 text-rose-600',
  brand: 'bg-primary-50 text-primary-600',
};

export const Stat: React.FC<{
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ElementType;
  tone?: Tone;
  delta?: number | null;
  deltaLabel?: string;
  help?: string;
}> = ({ label, value, hint, icon: Icon, tone = 'default', delta, deltaLabel = 'vs last month', help }) => (
  <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 min-w-0">
    <div className="flex items-start justify-between gap-2">
      <p className="text-xs font-medium text-slate-500 flex items-center gap-1 min-w-0">
        <span className="truncate">{label}</span>
        {help && (
          <span title={help} className="shrink-0 cursor-help">
            <Info className="h-3 w-3 text-slate-400" />
          </span>
        )}
      </p>
      {Icon && (
        <span className={`rounded-lg p-1.5 shrink-0 ${toneIcon[tone]}`}>
          <Icon className="h-4 w-4" />
        </span>
      )}
    </div>
    <p className={`mt-1.5 text-2xl font-semibold tabular-nums ${toneText[tone]}`}>{value}</p>
    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
      {delta !== undefined && delta !== null && (
        <span className={`font-medium ${delta >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
          {delta >= 0 ? '▲' : '▼'} {Math.abs(delta)}% <span className="font-normal text-slate-500">{deltaLabel}</span>
        </span>
      )}
      {hint && <span>{hint}</span>}
    </div>
  </div>
);

export const Loading: React.FC = () => (
  <div className="flex justify-center py-20 text-slate-400">
    <Loader2 className="h-8 w-8 animate-spin" />
  </div>
);

export const ErrorBox: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex items-center justify-between gap-3">
    <span>{message}</span>
    {onRetry && (
      <button onClick={onRetry} className="font-medium underline">
        Try again
      </button>
    )}
  </div>
);

export const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="py-8 text-center text-sm text-slate-500">{children}</p>
);

export type BadgeTone = 'green' | 'red' | 'amber' | 'blue' | 'slate' | 'violet';
export const Badge: React.FC<{ tone?: BadgeTone; children: React.ReactNode }> = ({ tone = 'slate', children }) => {
  const cls = {
    green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    red: 'bg-rose-50 text-rose-700 ring-rose-600/20',
    amber: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    blue: 'bg-primary-50 text-primary-700 ring-primary-600/20',
    violet: 'bg-violet-50 text-violet-700 ring-violet-600/20',
    slate: 'bg-slate-50 text-slate-700 ring-slate-500/20',
  }[tone];
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium ring-1 ring-inset whitespace-nowrap ${cls}`}>{children}</span>;
};

const SUB_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  active: { label: 'Active', tone: 'green' },
  trial: { label: 'Trial', tone: 'violet' },
  expired: { label: 'Expired', tone: 'red' },
  cancelled: { label: 'Cancelled', tone: 'slate' },
  none: { label: 'No plan', tone: 'slate' },
};
export const SubStatus: React.FC<{ status?: string | null }> = ({ status }) => {
  const s = SUB_STATUS[status || 'none'] || SUB_STATUS.none;
  return <Badge tone={s.tone}>{s.label}</Badge>;
};

export const Tabs: React.FC<{
  tabs: { id: string; label: string; icon?: React.ElementType; count?: number }[];
  active: string;
  onChange: (id: string) => void;
}> = ({ tabs, active, onChange }) => (
  <div className="flex gap-1 border-b border-slate-200 overflow-x-auto">
    {tabs.map((t) => {
      const Icon = t.icon;
      return (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${
            active === t.id ? 'border-primary-600 text-primary-700' : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          {Icon && <Icon className="h-4 w-4" />}
          {t.label}
          {t.count !== undefined && (
            <span className="ml-0.5 rounded-full bg-slate-100 px-1.5 text-xs text-slate-600">{t.count}</span>
          )}
        </button>
      );
    })}
  </div>
);

/* ================= forms ================= */

export const inputCls =
  'w-full rounded-md border border-slate-300 bg-white shadow-sm px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500';

export const Field: React.FC<{ label: string; hint?: string; children: React.ReactNode }> = ({ label, hint, children }) => (
  <label className="block">
    <span className="block text-xs font-medium text-slate-700 mb-1">{label}</span>
    {children}
    {hint && <span className="block text-xs text-slate-500 mt-1">{hint}</span>}
  </label>
);

export const Segmented: React.FC<{ options: { value: string; label: string }[]; value: string; onChange: (v: string) => void }> = ({
  options,
  value,
  onChange,
}) => (
  <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
    {options.map((o) => (
      <button
        key={o.value}
        type="button"
        onClick={() => onChange(o.value)}
        className={`px-3 py-1.5 text-sm rounded-md whitespace-nowrap ${
          value === o.value ? 'bg-white shadow-sm text-slate-900 font-medium' : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        {o.label}
      </button>
    ))}
  </div>
);

export const Modal: React.FC<{ title: string; subtitle?: string; onClose: () => void; children: React.ReactNode; wide?: boolean }> = ({
  title,
  subtitle,
  onClose,
  children,
  wide,
}) => (
  <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-900/40" onClick={onClose}>
    <div
      className={`bg-white rounded-xl shadow-xl w-full ${wide ? 'max-w-3xl' : 'max-w-md'} max-h-[90vh] overflow-y-auto p-6 relative`}
      onClick={(e) => e.stopPropagation()}
    >
      <button type="button" className="absolute top-4 right-4 text-slate-400 hover:text-slate-600" onClick={onClose} aria-label="Close">
        <X className="h-5 w-5" />
      </button>
      <h2 className="text-lg font-semibold text-slate-900 pr-8">{title}</h2>
      {subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}
      <div className="mt-5">{children}</div>
    </div>
  </div>
);

export const ModalActions: React.FC<{ onCancel: () => void; saving?: boolean; submitLabel: string; danger?: boolean }> = ({
  onCancel,
  saving,
  submitLabel,
  danger,
}) => (
  <div className="flex justify-end gap-2 pt-3">
    <button type="button" onClick={onCancel} className="px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 rounded-md">
      Cancel
    </button>
    <button
      type="submit"
      disabled={saving}
      className={`inline-flex items-center px-4 py-2 rounded-md text-sm font-medium text-white disabled:opacity-50 ${
        danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-primary-600 hover:bg-primary-700'
      }`}
    >
      {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
      {submitLabel}
    </button>
  </div>
);

export const SearchInput: React.FC<{ value: string; onChange: (v: string) => void; placeholder?: string }> = ({ value, onChange, placeholder }) => (
  <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder || 'Search'} className={`${inputCls} sm:max-w-xs`} />
);

/* ================= tables ================= */

export type Column<T> = {
  key: string;
  label: string;
  align?: 'left' | 'right';
  render?: (row: T) => React.ReactNode;
};

export function DataTable<T extends Record<string, any>>({
  columns,
  rows,
  empty = 'Nothing to show yet',
  rowKey,
  onRowClick,
}: {
  columns: Column<T>[];
  rows: T[];
  empty?: string;
  rowKey?: (row: T, i: number) => string;
  onRowClick?: (row: T) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200">
        <thead className="bg-slate-50/80">
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                className={`px-4 py-2.5 text-xs font-medium text-slate-500 whitespace-nowrap ${c.align === 'right' ? 'text-right' : 'text-left'}`}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {!rows.length ? (
            <tr>
              <td colSpan={columns.length}>
                <Empty>{empty}</Empty>
              </td>
            </tr>
          ) : (
            rows.map((r, i) => (
              <tr
                key={rowKey ? rowKey(r, i) : r._id || i}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                className={`hover:bg-slate-50/70 ${onRowClick ? 'cursor-pointer' : ''}`}
              >
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={`px-4 py-2.5 text-sm text-slate-700 whitespace-nowrap ${c.align === 'right' ? 'text-right tabular-nums' : ''}`}
                  >
                    {c.render ? c.render(r) : r[c.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export const UserCell: React.FC<{ name: string; email?: string }> = ({ name, email }) => (
  <div className="flex items-center gap-2.5 min-w-0">
    <span className="h-8 w-8 rounded-full bg-primary-50 text-primary-700 text-xs font-semibold flex items-center justify-center shrink-0">
      {name
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()}
    </span>
    <div className="min-w-0">
      <div className="font-medium text-slate-900 truncate">{name}</div>
      {email && <div className="text-xs text-slate-500 truncate">{email}</div>}
    </div>
  </div>
);

/* ================= charts (dependency-free) ================= */

export const COLORS = {
  blue: '#2563eb',
  sky: '#38bdf8',
  green: '#10b981',
  amber: '#f59e0b',
  rose: '#e11d48',
  violet: '#8b5cf6',
  slate: '#94a3b8',
};
export const SERIES_COLORS = [COLORS.blue, COLORS.amber, COLORS.green, COLORS.violet, COLORS.rose, COLORS.sky];

const Legend: React.FC<{ items: { label: string; color: string }[] }> = ({ items }) => (
  <div className="flex flex-wrap gap-x-4 gap-y-1 mb-3">
    {items.map((s) => (
      <span key={s.label} className="inline-flex items-center gap-1.5 text-xs text-slate-600">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
        {s.label}
      </span>
    ))}
  </div>
);

/** Vertical bars. Series are grouped side by side, or stacked with `stacked`. */
export function BarChart<T extends Record<string, any>>({
  data,
  xKey,
  series,
  height = 200,
  format = num,
  axisFormat,
  stacked = false,
}: {
  data: T[];
  xKey: keyof T;
  series: { key: keyof T; label: string; color?: string }[];
  height?: number;
  format?: (n: number) => string;
  axisFormat?: (n: number) => string;
  stacked?: boolean;
}) {
  const colorOf = (i: number) => series[i].color || SERIES_COLORS[i];
  const totals = data.map((d) => series.reduce((s, x) => s + (Number(d[x.key]) || 0), 0));
  const rawMax = stacked ? Math.max(0, ...totals) : Math.max(0, ...data.flatMap((d) => series.map((s) => Number(d[s.key]) || 0)));
  const max = rawMax || 1;
  const fmtAxis = axisFormat || format;
  const ticks = [1, 0.5, 0];
  return (
    <div>
      {series.length > 1 && <Legend items={series.map((s, i) => ({ label: s.label, color: colorOf(i) }))} />}
      <div className="flex gap-2">
        <div className="flex flex-col justify-between text-[10px] text-slate-400 text-right tabular-nums pb-5" style={{ height }}>
          {ticks.map((t) => (
            <span key={t}>{rawMax ? fmtAxis(max * t) : t === 0 ? '0' : ''}</span>
          ))}
        </div>
        <div className="flex-1 min-w-0">
          <div className="relative flex items-end gap-1.5 border-b border-slate-200" style={{ height: height - 20 }}>
            {ticks.slice(0, 2).map((t) => (
              <div key={t} className="absolute left-0 right-0 border-t border-dashed border-slate-100" style={{ bottom: `${t * 100}%` }} />
            ))}
            {data.map((d, i) => (
              <div key={i} className={`relative flex-1 h-full flex ${stacked ? 'flex-col-reverse' : 'items-end'} justify-start gap-px min-w-0`}>
                {series.map((s, si) => {
                  const v = Number(d[s.key]) || 0;
                  const h = `${(v / max) * 100}%`;
                  return (
                    <div
                      key={String(s.key)}
                      title={`${d[xKey]} · ${s.label}: ${format(v)}`}
                      className={`${stacked ? 'w-full mx-auto' : 'flex-1'} ${stacked && si === series.length - 1 ? 'rounded-t' : !stacked ? 'rounded-t' : ''} hover:opacity-80`}
                      style={{ height: h, minHeight: v > 0 ? 2 : 0, background: colorOf(si), maxWidth: stacked ? 36 : 22 }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
          <div className="flex gap-1.5 mt-1">
            {data.map((d, i) => (
              <div key={i} className="flex-1 text-center text-[10px] text-slate-500 truncate min-w-0">
                {String(d[xKey])}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Donut with a centred total and a legend showing value and share. */
export const DonutChart: React.FC<{
  items: { label: string; value: number; color?: string }[];
  centerLabel?: string;
  format?: (n: number) => string;
  size?: number;
}> = ({ items, centerLabel = 'Total', format = num, size = 150 }) => {
  const total = items.reduce((s, i) => s + i.value, 0);
  const r = 15.915; // circumference = 100
  let offset = 25;
  if (!total) return <Empty>No data yet</Empty>;
  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 42 42" className="w-full h-full -rotate-0">
          <circle cx="21" cy="21" r={r} fill="none" stroke="#f1f5f9" strokeWidth="6" />
          {items.map((it, i) => {
            const len = (it.value / total) * 100;
            const el = (
              <circle
                key={it.label}
                cx="21"
                cy="21"
                r={r}
                fill="none"
                stroke={it.color || SERIES_COLORS[i % SERIES_COLORS.length]}
                strokeWidth="6"
                strokeDasharray={`${len} ${100 - len}`}
                strokeDashoffset={offset}
              >
                <title>{`${it.label}: ${format(it.value)}`}</title>
              </circle>
            );
            offset -= len;
            return el;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-semibold text-slate-900 tabular-nums">{format(total)}</span>
          <span className="text-[11px] text-slate-500">{centerLabel}</span>
        </div>
      </div>
      <ul className="space-y-2 w-full min-w-0">
        {items.map((it, i) => (
          <li key={it.label} className="flex items-center justify-between gap-3 text-sm">
            <span className="inline-flex items-center gap-2 min-w-0">
              <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ background: it.color || SERIES_COLORS[i % SERIES_COLORS.length] }} />
              <span className="text-slate-700 truncate">{it.label}</span>
            </span>
            <span className="text-slate-900 font-medium tabular-nums whitespace-nowrap">
              {format(it.value)} <span className="text-slate-400 font-normal">· {Math.round((it.value / total) * 100)}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** Ranked horizontal bars. `max` defaults to the largest value; pass 100 for percentages. */
export const BreakdownBars: React.FC<{
  items: { label: string; value: number; sub?: string }[];
  format?: (n: number) => string;
  color?: string;
  max?: number;
  showShare?: boolean;
}> = ({ items, format = num, color = COLORS.blue, max, showShare = false }) => {
  const m = max ?? Math.max(1, ...items.map((i) => i.value));
  const total = items.reduce((a, b) => a + b.value, 0);
  if (!items.length) return <Empty>No data yet</Empty>;
  return (
    <div className="space-y-3">
      {items.map((i) => (
        <div key={i.label}>
          <div className="flex justify-between text-sm mb-1 gap-2">
            <span className="text-slate-700 capitalize truncate">{i.label}</span>
            <span className="text-slate-900 font-medium tabular-nums whitespace-nowrap">
              {format(i.value)}
              {showShare && total > 0 && <span className="text-slate-400 font-normal"> · {Math.round((i.value / total) * 100)}%</span>}
              {i.sub && <span className="text-slate-400 font-normal"> · {i.sub}</span>}
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-100">
            <div className="h-2 rounded-full" style={{ width: `${Math.min(100, (i.value / m) * 100)}%`, background: color }} />
          </div>
        </div>
      ))}
    </div>
  );
};

/** Step funnel: each bar shows how many reached the step and the drop from the previous one. */
export const Funnel: React.FC<{ steps: { step: string; value: number }[] }> = ({ steps }) => {
  const top = steps[0]?.value || 0;
  return (
    <div className="space-y-3">
      {steps.map((s, i) => {
        const prev = i ? steps[i - 1].value : null;
        const share = top ? Math.round((s.value / top) * 100) : 0;
        return (
          <div key={s.step}>
            <div className="flex justify-between text-sm mb-1 gap-2">
              <span className="text-slate-700">
                <span className="text-slate-400 mr-1.5">{i + 1}.</span>
                {s.step}
              </span>
              <span className="tabular-nums whitespace-nowrap">
                <span className="font-medium text-slate-900">{num(s.value)}</span>
                <span className="text-slate-400"> · {share}%</span>
                {prev !== null && prev > s.value && <span className="text-rose-600 text-xs ml-2">−{num(prev - s.value)}</span>}
              </span>
            </div>
            <div className="h-7 rounded-md bg-slate-100 overflow-hidden">
              <div className="h-full rounded-md bg-gradient-to-r from-primary-600 to-primary-400" style={{ width: `${Math.max(share, s.value ? 2 : 0)}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const Progress: React.FC<{ value: number; max: number | null; label?: string }> = ({ value, max, label }) => {
  if (!max) return <span className="text-sm text-slate-700 tabular-nums">{num(value)} <span className="text-slate-400">/ ∞</span></span>;
  const p = Math.min(100, (value / max) * 100);
  const color = p >= 100 ? 'bg-rose-500' : p >= 80 ? 'bg-amber-500' : 'bg-primary-500';
  return (
    <div className="min-w-[90px]">
      <div className="flex justify-between text-xs mb-1">
        <span className="text-slate-600">{label}</span>
        <span className="tabular-nums text-slate-700">
          {num(value)} / {num(max)}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-100">
        <div className={`h-1.5 rounded-full ${color}`} style={{ width: `${p}%` }} />
      </div>
    </div>
  );
};

/* ================= activity ================= */

const who = (u: any) => (u ? u.name || u.email : 'Someone');

export function describeActivity(a: any): string {
  const actor = who(a.user);
  const target = who(a.target);
  const m = a.meta || {};
  switch (a.action) {
    case 'login':
      return `${actor} signed in`;
    case 'login_failed':
      return `Failed sign-in attempt for ${a.email || actor}`;
    case 'impersonate_start':
      return `${actor} started viewing as ${target}`;
    case 'impersonate_stop':
      return `${actor} stopped viewing as ${target}`;
    case 'user_create':
      return `${actor} created ${m.role === 'admin' ? 'admin' : 'owner'} ${target}${m.plan ? ` on the ${m.plan} plan` : ''}`;
    case 'user_update':
      return `${actor} updated ${target}'s ${m.changes ? m.changes.join(', ') : 'account'}`;
    case 'user_status':
      return `${actor} ${m.isActive ? 'activated' : 'deactivated'} ${target}`;
    case 'user_trash':
      return `${actor} moved ${target} to the recycle bin`;
    case 'user_restore':
      return `${actor} restored ${target} from the recycle bin`;
    case 'tenant_restore':
      return `${actor} restored tenant ${m.name || ''}`.trim();
    case 'password_change':
      return `${actor} changed their password`;
    case 'plan_change':
      return `${actor} moved ${target} ${m.from ? `from ${m.from} ` : ''}to the ${m.to} plan${m.status === 'trial' ? ' (trial)' : ''}`;
    case 'subscription_payment':
      return `${actor} recorded a ₹${Number(m.amount || 0).toLocaleString('en-IN')} ${m.plan || ''} payment from ${target}`;
    case 'subscription_cancel':
      return `${actor} cancelled ${target}'s ${m.plan || ''} subscription`;
    case 'plan_create':
      return `${actor} created the ${m.plan} plan`;
    case 'plan_update':
      return `${actor} updated the ${m.plan} plan`;
    default:
      return `${actor}: ${a.action.replace(/_/g, ' ')}`;
  }
}

const ACTION_LABEL: Record<string, [string, BadgeTone]> = {
  login: ['Sign-in', 'green'],
  login_failed: ['Failed sign-in', 'red'],
  impersonate_start: ['Viewed as user', 'amber'],
  impersonate_stop: ['Viewed as user', 'amber'],
  subscription_payment: ['Payment', 'green'],
  subscription_cancel: ['Cancellation', 'red'],
  plan_change: ['Plan', 'violet'],
  plan_create: ['Plan', 'violet'],
  plan_update: ['Plan', 'violet'],
  user_trash: ['Account', 'red'],
};

export const ActivityList: React.FC<{ items: any[]; compact?: boolean }> = ({ items, compact }) =>
  !items.length ? (
    <Empty>No activity yet</Empty>
  ) : (
    <ul className="divide-y divide-slate-100">
      {items.map((a) => {
        const [label, tone] = ACTION_LABEL[a.action] || ['Account', 'blue'];
        return (
          <li key={a._id} className="py-2.5 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-slate-800">{describeActivity(a)}</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {compact ? timeAgo(a.createdAt) : dateTime(a.createdAt)}
                {a.impersonatedBy && <> · while viewing as this user ({who(a.impersonatedBy)})</>}
              </p>
            </div>
            <Badge tone={tone}>{label}</Badge>
          </li>
        );
      })}
    </ul>
  );
