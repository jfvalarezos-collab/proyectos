import { ShieldAlert, RefreshCcw } from 'lucide-react';

export default function Blocked({ totalPreguntas }) {
  const umbralPct = totalPreguntas === 10 ? 70 : 60;
  return (
    <div className="text-center space-y-4 py-4">
      <div className="mx-auto h-20 w-20 rounded-3xl bg-rose-50 ring-1 ring-rose-200 grid place-items-center animate-pop">
        <ShieldAlert className="h-10 w-10 text-rose-500" />
      </div>
      <div>
        <span className="badge bg-rose-100 text-rose-700">NO ACEPTABLE</span>
        <p className="mt-3 text-lg font-extrabold text-slate-900">Esta vez no se pudo</p>
      </div>
      <p className="text-sm text-slate-600">
        Usaste los 3 intentos permitidos sin alcanzar el {umbralPct}% requerido en la evaluación.
      </p>
      <div className="flex items-start gap-3 rounded-2xl bg-slate-50 p-4 text-left ring-1 ring-slate-200">
        <RefreshCcw className="h-5 w-5 shrink-0 text-brand-600 mt-0.5" />
        <p className="text-sm text-slate-600">
          Debes repetir la capacitación completa. <strong>Contacta al facilitador</strong> para coordinar una nueva
          sesión. ¡Seguro la próxima lo logras! 💪
        </p>
      </div>
    </div>
  );
}
