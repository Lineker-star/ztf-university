'use client';
/** Small, consistent building blocks for admin pages. */
import { useId } from 'react';
import { Loader2, AlertTriangle } from 'lucide-react';

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0A1628] font-heading">{title}</h1>
        {description && <p className="text-gray-600 text-sm mt-1 max-w-3xl">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`bg-white rounded-2xl border border-gray-200 shadow-sm ${className}`}>{children}</div>;
}

type BtnVariant = 'primary' | 'gold' | 'secondary' | 'danger' | 'ghost';
const BTN: Record<BtnVariant, string> = {
  primary: 'bg-[#0A1628] text-white hover:bg-[#162845]',
  gold: 'bg-[#C9A84C] text-[#0A1628] hover:bg-[#E8C96A]',
  secondary: 'bg-white text-[#0A1628] border border-gray-300 hover:bg-gray-50',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  ghost: 'text-gray-700 hover:bg-gray-100',
};

export function Button({ variant = 'primary', loading, children, className = '', ...rest }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; loading?: boolean }) {
  return (
    <button type="button" {...rest} disabled={rest.disabled || loading}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed ${BTN[variant]} ${className}`}>
      {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

const inputCls = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:border-[#C9A84C] focus:ring-2 focus:ring-[#C9A84C]/20 outline-none';

export function TextField({ label, hint, value, onChange, type = 'text', ...rest }:
  Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { label: string; hint?: string; value: string | number | null | undefined; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-gray-700 mb-1">{label}</label>
      <input id={id} type={type} value={value ?? ''} onChange={e => onChange(e.target.value)} className={inputCls} {...rest} />
      {hint && <p className="text-xs text-gray-500 mt-1">{hint}</p>}
    </div>
  );
}

export function TextArea({ label, hint, value, onChange, rows = 3, ...rest }:
  Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'> & { label: string; hint?: string; value: string | null | undefined; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-gray-700 mb-1">{label}</label>
      <textarea id={id} rows={rows} value={value ?? ''} onChange={e => onChange(e.target.value)} className={`${inputCls} resize-y`} {...rest} />
      {hint && <p className="text-xs text-gray-500 mt-1">{hint}</p>}
    </div>
  );
}

export function SelectField({ label, value, onChange, options, hint }: {
  label: string; value: string | null | undefined; onChange: (v: string) => void; options: { value: string; label: string }[]; hint?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-gray-700 mb-1">{label}</label>
      <select id={id} value={value ?? ''} onChange={e => onChange(e.target.value)} className={inputCls}>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {hint && <p className="text-xs text-gray-500 mt-1">{hint}</p>}
    </div>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <button id={id} type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 flex-shrink-0 rounded-full transition ${checked ? 'bg-green-600' : 'bg-gray-300'}`}>
        <span className={`inline-block h-5 w-5 mt-0.5 rounded-full bg-white shadow transition ${checked ? 'translate-x-5' : 'translate-x-0.5'}`} />
      </button>
      <label htmlFor={id} className="text-sm text-gray-800 cursor-pointer">
        {label}{hint && <span className="block text-xs text-gray-500">{hint}</span>}
      </label>
    </div>
  );
}

export function Badge({ children, tone = 'gray' }: { children: React.ReactNode; tone?: 'gray' | 'green' | 'red' | 'amber' | 'blue' | 'gold' }) {
  const t = { gray: 'bg-gray-100 text-gray-700', green: 'bg-green-100 text-green-800', red: 'bg-red-100 text-red-800', amber: 'bg-amber-100 text-amber-800', blue: 'bg-blue-100 text-blue-800', gold: 'bg-[#C9A84C]/20 text-[#7a6228]' }[tone];
  return <span className={`inline-flex items-center text-[11px] font-bold px-2 py-0.5 rounded-full ${t}`}>{children}</span>;
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="text-center py-14 px-4">
      <p className="font-semibold text-gray-800">{title}</p>
      {description && <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function MigrationNotice({ what }: { what: string }) {
  return (
    <div role="alert" className="flex gap-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 mb-6 text-sm">
      <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
      <div>
        <p className="font-bold">Database update required</p>
        <p className="mt-1">{what} needs the latest database migration. Open Supabase → SQL Editor, paste the contents of <code className="bg-amber-100 px-1 rounded">supabase/RUN_IN_SQL_EDITOR.sql</code> and click Run. It is safe to run more than once.</p>
      </div>
    </div>
  );
}

export const fmtXaf = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${new Intl.NumberFormat('fr-FR').format(n)} XAF`);
