import { useEffect, useId, useRef } from 'react';
import { ShieldCheck, X } from 'lucide-react';

// Diálogo modal accesible: role="dialog", título enlazado, cierra con Escape o clic fuera,
// lleva el foco al primer campo al abrir y lo devuelve al elemento anterior al cerrar.
export function Modal({ open, title, description, onClose, children, footer, ancho = 'max-w-md' }) {
  const titleId = useId();
  const panelRef = useRef(null);
  // onClose suele ser una función nueva en cada render; guardarla en una ref evita que el
  // efecto de abajo se repita (y robe el foco del campo) cada vez que el usuario escribe.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const previo = document.activeElement;
    const primerCampo = panelRef.current?.querySelector('input, select, textarea, button:not([data-cerrar])');
    primerCampo?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onCloseRef.current();
      if (e.key === 'Tab' && panelRef.current) {
        // Mantiene el foco dentro del diálogo mientras está abierto.
        const focusables = panelRef.current.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
        );
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previo?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <div className="absolute inset-0 bg-slate-900/50" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`card relative max-h-[calc(100vh-2rem)] w-full overflow-y-auto p-6 animate-fade-up ${ancho}`}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="text-lg font-extrabold text-slate-900">
              {title}
            </h2>
            {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
          </div>
          <button
            type="button"
            data-cerrar
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
        {footer && <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </div>
  );
}

export function Logo({ light = false, compact = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-9 w-9 shrink-0 rounded-xl bg-safety-500 grid place-items-center">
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
  brand: 'bg-brand-50 text-brand-700 ring-1 ring-brand-100',
  emerald: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100',
  safety: 'bg-safety-50 text-safety-600 ring-1 ring-safety-100',
  violet: 'bg-violet-50 text-violet-700 ring-1 ring-violet-100',
};

export function StatCard({ icon: Icon, label, value, hint, tone = 'brand' }) {
  return (
    <div className="card p-5 flex items-start gap-4">
      <div
        className={`h-12 w-12 shrink-0 rounded-xl ${STAT_TONES[tone]} grid place-items-center`}
      >
        <Icon className="h-6 w-6" aria-hidden />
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
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-xl border px-4 py-3 text-sm font-medium animate-fade-up ${tones[tone]}`}
    >
      {children}
    </div>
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
