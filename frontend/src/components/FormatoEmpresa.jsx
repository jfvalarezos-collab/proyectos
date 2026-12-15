import { useRef, useState } from 'react';
import { ImagePlus, Trash2, Plus, Upload } from 'lucide-react';
import { api } from '../lib/api.js';
import { Alert, Spinner } from './ui.jsx';

// Valores del formato genérico (los mismos que usa el servidor si un campo queda vacío).
const GENERICO = {
  codigo: 'FT-SST-02',
  version: '001',
  titulo: 'FORMATO DE REGISTRO DE ASISTENCIA A CAPACITACION Y ENTRENAMIENTO',
  sistema: 'Sistema de Gestión de la Seguridad Y Salud en el Trabajo',
};
const MAX_CAMPOS = 8;
const FECHA = /^(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])\/\d{4}$/;

let secuencia = 0;
const nuevoId = () => `c${Date.now().toString(36)}${(secuencia++).toString(36)}`;

// Vista previa del encabezado del registro en Excel, para ver el resultado mientras se configura.
function VistaPrevia({ f, logoUrl, empresa }) {
  return (
    <div className="overflow-x-auto" aria-label="Vista previa del encabezado del registro">
      <table className="w-full min-w-[30rem] border-collapse text-center text-[11px] text-slate-800">
        <tbody>
          <tr>
            <td rowSpan={3} className="w-1/3 border border-slate-400 p-1.5">
              {logoUrl ? (
                <img src={logoUrl} alt="" className="mx-auto max-h-12 max-w-full object-contain" />
              ) : (
                <span className="text-slate-500">{empresa || 'Logo'}</span>
              )}
            </td>
            <td colSpan={2} className="border border-slate-400 p-1 font-bold">{f.sistema || GENERICO.sistema}</td>
          </tr>
          <tr>
            <td colSpan={2} className="border border-slate-400 p-1 font-bold">Código: {f.codigo || GENERICO.codigo}</td>
          </tr>
          <tr>
            <td colSpan={2} className="border border-slate-400 p-1 font-bold">SG-SST</td>
          </tr>
          <tr>
            <td colSpan={2} rowSpan={2} className="border border-slate-400 p-1.5 text-xs font-bold">{f.titulo || GENERICO.titulo}</td>
            <td className="border border-slate-400 p-1 text-left">Fecha: {f.fecha || 'fecha de la charla'}</td>
          </tr>
          <tr>
            <td className="border border-slate-400 p-1 text-left">Versión: {f.version || GENERICO.version}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function FilaCampo({ campo, indice, onChange, onQuitar }) {
  const base = `campo-${campo.id}`;
  return (
    <li className="rounded-xl border border-slate-200 p-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <div>
          <label htmlFor={`${base}-etq`} className="label">Nombre del campo {indice + 1}</label>
          <input
            id={`${base}-etq`}
            className="input"
            maxLength={60}
            placeholder="Ej.: Área, Duración (horas), Aprobado por"
            value={campo.etiqueta}
            onChange={(e) => onChange({ etiqueta: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor={`${base}-tipo`} className="label">Quién lo llena</label>
          <select id={`${base}-tipo`} className="input" value={campo.tipo} onChange={(e) => onChange({ tipo: e.target.value })}>
            <option value="capacitacion">El facilitador, en cada capacitación</option>
            <option value="fijo">Siempre el mismo valor</option>
          </select>
        </div>
      </div>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
        {campo.tipo === 'fijo' ? (
          <div className="flex-1">
            <label htmlFor={`${base}-valor`} className="label">Valor (sale al pie del registro)</label>
            <input
              id={`${base}-valor`}
              className="input"
              maxLength={200}
              placeholder="Ej.: Ing. María Torres, Gerente General"
              value={campo.valor ?? ''}
              onChange={(e) => onChange({ valor: e.target.value })}
            />
          </div>
        ) : (
          <label className="flex flex-1 items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              checked={!!campo.obligatorio}
              onChange={(e) => onChange({ obligatorio: e.target.checked })}
            />
            Obligatorio al crear la capacitación
          </label>
        )}
        <button type="button" onClick={onQuitar} className="btn-ghost self-start px-3 py-2 text-rose-700 hover:bg-rose-50 sm:self-auto">
          <Trash2 className="h-4 w-4" aria-hidden /> Quitar
        </button>
      </div>
    </li>
  );
}

// Editor del formato del registro de asistencia de una empresa (solo administrador).
export default function FormatoEmpresa({ empresa, onGuardado, onCancelar }) {
  const [f, setF] = useState({
    codigo: empresa.formato_codigo ?? '',
    version: empresa.formato_version ?? '',
    fecha: empresa.formato_fecha ?? '',
    titulo: empresa.formato_titulo ?? '',
    sistema: empresa.formato_sistema ?? '',
  });
  const [logoUrl, setLogoUrl] = useState(empresa.logo_url ?? '');
  const [campos, setCampos] = useState(empresa.campos_extra ?? []);
  const [subiendo, setSubiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const archivo = useRef(null);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  async function subirLogo(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    if (!/\.(png|jpe?g)$/i.test(file.name)) return setError('El logo debe ser una imagen PNG o JPG.');
    if (file.size > 2 * 1024 * 1024) return setError('El logo no puede pesar más de 2 MB.');
    const fd = new FormData();
    fd.append('logo', file);
    setSubiendo(true);
    try {
      const r = await api.subirLogoEmpresa(empresa.id, fd);
      setLogoUrl(r.logoUrl);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubiendo(false);
    }
  }

  async function guardar(e) {
    e.preventDefault();
    setError('');
    if (f.fecha.trim() && !FECHA.test(f.fecha.trim())) return setError('La fecha del formato debe tener el formato DD/MM/AAAA.');
    const vacio = campos.find((c) => !c.etiqueta.trim());
    if (vacio) return setError('Escribe el nombre de cada campo adicional o quítalo.');
    const sinValor = campos.find((c) => c.tipo === 'fijo' && !String(c.valor ?? '').trim());
    if (sinValor) return setError(`Escribe el valor del campo «${sinValor.etiqueta}».`);
    setGuardando(true);
    try {
      await api.updateEmpresa(empresa.id, {
        formatoCodigo: f.codigo,
        formatoVersion: f.version,
        formatoFecha: f.fecha,
        formatoTitulo: f.titulo,
        formatoSistema: f.sistema,
        logoUrl,
        campos: campos.map((c) => ({ ...c, etiqueta: c.etiqueta.trim(), valor: c.valor?.trim() })),
      });
      onGuardado();
    } catch (err) {
      setError(err.message);
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-6">
      <p className="text-sm text-slate-600">
        Así sale el encabezado del registro de asistencia en Excel de esta empresa. Los campos vacíos usan el texto genérico.
        Las capacitaciones ya creadas conservan el formato con que se hicieron.
      </p>

      <VistaPrevia f={f} logoUrl={logoUrl} empresa={empresa.nombre} />

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-bold text-slate-900">Logo</legend>
        <div className="flex flex-wrap items-center gap-3">
          <div className="grid h-16 w-32 place-items-center rounded-xl border border-dashed border-slate-300 bg-slate-50">
            {logoUrl ? <img src={logoUrl} alt={`Logo de ${empresa.nombre}`} className="max-h-14 max-w-[7.5rem] object-contain" /> : <ImagePlus className="h-6 w-6 text-slate-400" aria-hidden />}
          </div>
          <input ref={archivo} type="file" accept=".png,.jpg,.jpeg,image/png,image/jpeg" className="sr-only" onChange={subirLogo} aria-label="Elegir logo de la empresa" />
          <button type="button" className="btn-secondary" onClick={() => archivo.current?.click()} disabled={subiendo}>
            {subiendo ? <Spinner className="h-4 w-4" /> : <Upload className="h-4 w-4" />} {logoUrl ? 'Cambiar logo' : 'Subir logo'}
          </button>
          {logoUrl && (
            <button type="button" className="btn-ghost text-rose-700 hover:bg-rose-50" onClick={() => setLogoUrl('')}>
              <Trash2 className="h-4 w-4" /> Quitar
            </button>
          )}
        </div>
        <p className="hint">PNG o JPG de hasta 2 MB. Se ajusta al recuadro manteniendo su proporción.</p>
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-sm font-bold text-slate-900">Datos del formato</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="fmt-codigo" className="label">Código</label>
            <input id="fmt-codigo" className="input" maxLength={30} placeholder={GENERICO.codigo} value={f.codigo} onChange={set('codigo')} />
          </div>
          <div>
            <label htmlFor="fmt-version" className="label">Versión</label>
            <input id="fmt-version" className="input" maxLength={10} placeholder={GENERICO.version} value={f.version} onChange={set('version')} />
          </div>
          <div>
            <label htmlFor="fmt-fecha" className="label">Fecha del formato</label>
            <input id="fmt-fecha" className="input" maxLength={10} inputMode="numeric" placeholder="DD/MM/AAAA" value={f.fecha} onChange={set('fecha')} aria-describedby="fmt-fecha-ayuda" />
          </div>
        </div>
        <p id="fmt-fecha-ayuda" className="hint mt-1">Fecha de emisión o aprobación del formato. Si la dejas vacía, se muestra la fecha de la charla.</p>
        <div className="mt-4 grid gap-4">
          <div>
            <label htmlFor="fmt-titulo" className="label">Título del formato</label>
            <input id="fmt-titulo" className="input" maxLength={150} placeholder={GENERICO.titulo} value={f.titulo} onChange={set('titulo')} />
          </div>
          <div>
            <label htmlFor="fmt-sistema" className="label">Sistema de gestión</label>
            <input id="fmt-sistema" className="input" maxLength={150} placeholder={GENERICO.sistema} value={f.sistema} onChange={set('sistema')} />
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-sm font-bold text-slate-900">Campos adicionales</legend>
        <p className="mb-3 text-sm text-slate-600">
          Los que llena el facilitador aparecen al crear la capacitación y salen antes de la lista de asistentes. Los de valor fijo salen al pie del registro.
        </p>
        {campos.length > 0 && (
          <ul className="mb-3 space-y-3">
            {campos.map((c, i) => (
              <FilaCampo
                key={c.id}
                campo={c}
                indice={i}
                onChange={(patch) => setCampos((l) => l.map((x) => (x.id === c.id ? { ...x, ...patch } : x)))}
                onQuitar={() => setCampos((l) => l.filter((x) => x.id !== c.id))}
              />
            ))}
          </ul>
        )}
        <button
          type="button"
          className="btn-secondary"
          disabled={campos.length >= MAX_CAMPOS}
          onClick={() => setCampos((l) => [...l, { id: nuevoId(), etiqueta: '', tipo: 'capacitacion', obligatorio: false }])}
        >
          <Plus className="h-4 w-4" /> Agregar campo
        </button>
        {campos.length >= MAX_CAMPOS && <p className="hint mt-1">Máximo {MAX_CAMPOS} campos.</p>}
      </fieldset>

      {error && <Alert>{error}</Alert>}
      <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancelar} className="btn-secondary">Cancelar</button>
        <button type="submit" disabled={guardando || subiendo} className="btn-primary">
          {guardando && <Spinner className="h-4 w-4" />} Guardar formato
        </button>
      </div>
    </form>
  );
}
