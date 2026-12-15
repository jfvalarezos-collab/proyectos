import { ListPlus } from 'lucide-react';
import { camposCapacitacion } from '../lib/formato.js';

// Campos adicionales que la empresa pide llenar en cada capacitación (salen en el registro).
export default function CamposFormato({ campos, valores, onChange, empresa, idPrefijo = 'campo' }) {
  const lista = camposCapacitacion(campos);
  if (!lista.length) return null;
  return (
    <fieldset className="min-w-0 rounded-xl border border-slate-200 p-4">
      <legend className="flex items-center gap-2 px-1 text-sm font-bold text-slate-900">
        <ListPlus className="h-4 w-4 text-brand-600" aria-hidden />
        Datos que pide {empresa || 'la empresa'} en su registro
      </legend>
      <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {lista.map((c) => (
          <div key={c.id}>
            <label htmlFor={`${idPrefijo}-${c.id}`} className="label">
              {c.etiqueta}
              {c.obligatorio ? <span className="text-rose-700"> *</span> : <span className="font-normal text-slate-500"> (opcional)</span>}
            </label>
            <input
              id={`${idPrefijo}-${c.id}`}
              className="input"
              maxLength={200}
              required={c.obligatorio}
              aria-required={c.obligatorio || undefined}
              value={valores?.[c.id] ?? ''}
              onChange={(e) => onChange({ ...valores, [c.id]: e.target.value })}
            />
          </div>
        ))}
      </div>
      {lista.some((c) => c.obligatorio) && <p className="hint mt-3">Los campos con * son obligatorios.</p>}
    </fieldset>
  );
}
