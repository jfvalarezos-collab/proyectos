import { useMemo } from 'react';
import { PartyPopper, Award } from 'lucide-react';

const COLORS = ['#3370fc', '#f97316', '#10b981', '#facc15', '#8b5cf6', '#ef4444'];

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 40 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.8,
        duration: 2.2 + Math.random() * 1.4,
        color: COLORS[i % COLORS.length],
        size: 6 + Math.random() * 6,
        round: Math.random() > 0.5,
      })),
    []
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden motion-reduce:hidden" aria-hidden>
      {pieces.map((p, i) => (
        <span
          key={i}
          className="absolute top-0 animate-confetti"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size * (p.round ? 1 : 1.6),
            background: p.color,
            borderRadius: p.round ? '9999px' : '2px',
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
          }}
        />
      ))}
    </div>
  );
}

export default function Success({ resultado }) {
  const pct = resultado ? Math.round((resultado.aciertos / resultado.totalPreguntas) * 100) : null;
  return (
    <div className="text-center space-y-4 py-4">
      <Confetti />
      <div className="mx-auto h-20 w-20 rounded-3xl bg-gradient-to-br from-emerald-400 to-emerald-600 grid place-items-center shadow-lg animate-pop">
        <PartyPopper className="h-10 w-10 text-white" />
      </div>
      <div>
        <p className="text-2xl font-extrabold text-slate-900">¡Lo lograste! 🎉</p>
        <p className="mt-1 text-sm text-slate-500">Tu registro fue enviado correctamente.</p>
      </div>

      {resultado && (
        <div className="mx-auto flex max-w-xs items-center gap-3 rounded-2xl bg-emerald-50 p-4 text-left ring-1 ring-emerald-200">
          <Award className="h-10 w-10 shrink-0 text-emerald-600" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Tu calificación</p>
            <p className="text-xl font-extrabold text-emerald-800">
              {resultado.aciertos}/{resultado.totalPreguntas}
              <span className="ml-1 text-sm font-bold">({pct}%)</span>
            </p>
          </div>
        </div>
      )}

      <p className="text-sm text-slate-600">
        Gracias por completar la capacitación. <br />
        <span className="font-semibold text-slate-800">¡Tu seguridad es lo primero! 🦺</span>
      </p>
      <p className="text-xs text-slate-400">Ya puedes cerrar esta página.</p>
    </div>
  );
}
