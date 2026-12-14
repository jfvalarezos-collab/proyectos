import { ShieldCheck } from 'lucide-react';

export function Logo({ light = false, compact = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-9 w-9 shrink-0 rounded-xl bg-gradient-to-br from-safety-400 to-safety-600 grid place-items-center shadow-md">
        <ShieldCheck className="h-5 w-5 text-white" strokeWidth={2.4} />
      </div>
      {!compact && (
        <div className="leading-tight">
          <p className={`text-sm font-extrabold tracking-tight ${light ? 'text-white' : 'text-slate-900'}`}>
            Capacitaciones SST
          </p>
          <p className={`text-[11px] font-medium ${light ? 'text-brand-200' : 'text-slate-500'}`}>
            Seguridad y Salud en el Trabajo
          </p>
        </div>
      )}
    </div>
  );
}

const STAT_TONES = {
  brand: 'from-brand-500 to-brand-700',
  emerald: 'from-emerald-400 to-emerald-600',
  safety: 'from-safety-400 to-safety-600',
  violet: 'from-violet-400 to-violet-600',
};

export function StatCard({ icon: Icon, label, value, hint, tone = 'brand' }) {
  return (
    <div className="card p-5 flex items-start gap-4 animate-fade-up">
      <div
        className={`h-12 w-12 shrink-0 rounded-2xl bg-gradient-to-br ${STAT_TONES[tone]} grid place-items-center shadow-md`}
      >
        <Icon className="h-6 w-6 text-white" />
      </div>
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <p className="text-2xl font-extrabold text-slate-900 tracking-tight">{value}</p>
        {hint && <p className="text-xs text-slate-400 mt-0.5">{hint}</p>}
      </div>
    </div>
  );
}

const AVATAR_COLORS = [
  'bg-brand-100 text-brand-700',
  'bg-emerald-100 text-emerald-700',
  'bg-safety-100 text-safety-600',
  'bg-violet-100 text-violet-700',
  'bg-sky-100 text-sky-700',
  'bg-rose-100 text-rose-700',
];

export function Avatar({ name = '', size = 'h-9 w-9 text-xs' }) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '?';
  const color = AVATAR_COLORS[[...name].reduce((acc, c) => acc + c.charCodeAt(0), 0) % AVATAR_COLORS.length];
  return <div className={`${size} ${color} shrink-0 rounded-full grid place-items-center font-bold`}>{initials}</div>;
}

export function SectionTitle({ icon: Icon, step, title, subtitle }) {
  return (
    <div className="flex items-start gap-3 mb-5">
      <div className="h-10 w-10 shrink-0 rounded-xl bg-brand-50 text-brand-600 grid place-items-center ring-1 ring-brand-100">
        {Icon ? <Icon className="h-5 w-5" /> : <span className="font-bold">{step}</span>}
      </div>
      <div>
        <h2 className="text-base font-bold text-slate-900">
          {step && <span className="text-brand-600 mr-1">{step}.</span>}
          {title}
        </h2>
        {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
      </div>
    </div>
  );
}

export function Alert({ tone = 'error', children }) {
  const tones = {
    error: 'bg-rose-50 text-rose-700 border-rose-200',
    success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    info: 'bg-brand-50 text-brand-700 border-brand-200',
    warning: 'bg-amber-50 text-amber-800 border-amber-200',
  };
  return (
    <div className={`rounded-xl border px-4 py-3 text-sm font-medium animate-fade-up ${tones[tone]}`}>{children}</div>
  );
}

export function IconInput({ icon: Icon, ...props }) {
  return (
    <div className="relative">
      <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input className="input pl-10" {...props} />
    </div>
  );
}

export function Spinner({ className = 'h-5 w-5' }) {
  return (
    <span
      className={`${className} inline-block animate-spin rounded-full border-2 border-current border-t-transparent`}
      aria-hidden
    />
  );
}
