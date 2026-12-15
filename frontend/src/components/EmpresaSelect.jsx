import { useEffect, useRef, useState } from 'react';
import { Briefcase } from 'lucide-react';
import { api } from '../lib/api.js';

// Selector de la empresa cliente de una capacitación. Muestra las empresas activas y, si la
// capacitación ya tenía una que luego se desactivó, también esa (para no perderla al guardar).
// onEmpresa (opcional) recibe la empresa elegida completa (con su formato) o null.
export default function EmpresaSelect({ id = 'empresa', value, onChange, onEmpresa }) {
  const [empresas, setEmpresas] = useState(null);
  const [error, setError] = useState(false);
  const onEmpresaRef = useRef(onEmpresa);
  onEmpresaRef.current = onEmpresa;

  useEffect(() => {
    if (empresas) onEmpresaRef.current?.(empresas.find((e) => e.id === value) ?? null);
  }, [empresas, value]);

  useEffect(() => {
    api
      .listEmpresas()
      .then(setEmpresas)
      .catch(() => setError(true));
  }, []);

  const opciones = (empresas ?? []).filter((e) => e.activo || e.id === value);

  return (
    <div>
      <label htmlFor={id} className="label">
        Empresa cliente <span className="font-normal text-slate-400">(opcional)</span>
      </label>
      <div className="relative">
        <Briefcase className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <select
          id={id}
          className="input pl-10"
          value={value ?? ''}
          disabled={!empresas}
          onChange={(e) => onChange(e.target.value || null)}
        >
          <option value="">{empresas ? 'Sin empresa asignada' : 'Cargando empresas…'}</option>
          {opciones.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nombre}
              {!e.activo ? ' (inactiva)' : ''}
            </option>
          ))}
        </select>
      </div>
      {error && <p className="mt-1 text-xs text-rose-600">No se pudo cargar la lista de empresas.</p>}
      {empresas && empresas.length === 0 && (
        <p className="hint mt-1">Un administrador puede registrar empresas en el menú Empresas.</p>
      )}
    </div>
  );
}
