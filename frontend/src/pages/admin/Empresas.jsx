import { useEffect, useMemo, useState } from 'react';
import { Building2, Plus, Search, Pencil, Power, FileCog, CheckCircle2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import AdminLayout from '../../components/AdminLayout.jsx';
import { Alert, Modal, Spinner } from '../../components/ui.jsx';
import FormatoEmpresa from '../../components/FormatoEmpresa.jsx';
import { tieneFormato } from '../../lib/formato.js';

const VACIA = { nombre: '', ruc: '', contactoPrivacidad: '' };

function EmpresaForm({ inicial, onGuardar, onCancelar }) {
  const [f, setF] = useState(inicial);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    if (f.nombre.trim().length < 2) return setError('Escribe el nombre de la empresa.');
    if (f.ruc.trim() && !/^\d{13}$/.test(f.ruc.trim())) return setError('El RUC debe tener 13 dígitos.');
    setGuardando(true);
    try {
      await onGuardar({ nombre: f.nombre.trim(), ruc: f.ruc.trim(), contactoPrivacidad: f.contactoPrivacidad.trim() });
    } catch (err) {
      setError(err.message);
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label htmlFor="emp-nombre" className="label">Razón social</label>
        <input id="emp-nombre" className="input" maxLength={150} value={f.nombre} onChange={set('nombre')} required />
      </div>
      <div>
        <label htmlFor="emp-ruc" className="label">RUC <span className="font-normal text-slate-400">(opcional)</span></label>
        <input
          id="emp-ruc"
          className="input tracking-wider"
          inputMode="numeric"
          maxLength={13}
          value={f.ruc}
          onChange={(e) => setF((p) => ({ ...p, ruc: e.target.value.replace(/\D/g, '') }))}
        />
      </div>
      <div>
        <label htmlFor="emp-contacto" className="label">
          Contacto para datos personales <span className="font-normal text-slate-400">(opcional)</span>
        </label>
        <input
          id="emp-contacto"
          className="input"
          maxLength={200}
          placeholder="Correo o teléfono"
          value={f.contactoPrivacidad}
          onChange={set('contactoPrivacidad')}
        />
        <p className="hint mt-1">
          Aparece en el aviso de privacidad del asistente para pedir acceso, corrección o eliminación de sus datos.
        </p>
      </div>
      {error && <Alert>{error}</Alert>}
      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancelar} className="btn-secondary">Cancelar</button>
        <button type="submit" disabled={guardando} className="btn-primary">
          {guardando && <Spinner className="h-4 w-4" />} Guardar empresa
        </button>
      </div>
    </form>
  );
}

export default function Empresas() {
  const [empresas, setEmpresas] = useState(null);
  const [error, setError] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [modal, setModal] = useState(null); // null | 'crear' | empresa
  const [cambiando, setCambiando] = useState(null);
  const [formato, setFormato] = useState(null); // empresa cuyo formato se edita

  async function cargar() {
    try {
      setEmpresas(await api.listEmpresas());
    } catch (err) {
      setError(err.message);
    }
  }
  useEffect(() => {
    cargar();
  }, []);

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return (empresas ?? []).filter((e) => !q || e.nombre.toLowerCase().includes(q) || e.ruc.includes(q));
  }, [empresas, busqueda]);

  async function guardar(datos) {
    if (modal === 'crear') await api.createEmpresa(datos);
    else await api.updateEmpresa(modal.id, datos);
    setModal(null);
    await cargar();
  }

  async function alternarActivo(e) {
    setCambiando(e.id);
    setError('');
    try {
      await api.updateEmpresa(e.id, { activo: !e.activo });
      await cargar();
    } catch (err) {
      setError(err.message);
    } finally {
      setCambiando(null);
    }
  }

  return (
    <AdminLayout
      title="Empresas"
      subtitle="Clientes a los que se dictan las capacitaciones"
      actions={
        <button onClick={() => setModal('crear')} className="btn-primary">
          <Plus className="h-4 w-4" /> Nueva empresa
        </button>
      }
    >
      <div className="space-y-5">
        {error && <Alert>{error}</Alert>}

        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-10"
            placeholder="Buscar por nombre o RUC"
            aria-label="Buscar empresa"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>

        {!empresas ? (
          <div className="flex justify-center py-16 text-brand-600"><Spinner className="h-8 w-8" /></div>
        ) : empresas.length === 0 ? (
          <div className="card flex flex-col items-center gap-3 p-10 text-center">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-600">
              <Building2 className="h-7 w-7" aria-hidden />
            </div>
            <p className="font-bold text-slate-900">Aún no hay empresas</p>
            <p className="max-w-md text-sm text-slate-500">
              Registra a tus clientes para asignarles sus capacitaciones, filtrarlas en el panel y mostrar sus datos en
              el aviso de privacidad.
            </p>
            <button onClick={() => setModal('crear')} className="btn-primary mt-2">
              <Plus className="h-4 w-4" /> Registrar la primera
            </button>
          </div>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-5 py-3 font-semibold">Empresa</th>
                  <th className="px-5 py-3 font-semibold">RUC</th>
                  <th className="px-5 py-3 font-semibold">Contacto de privacidad</th>
                  <th className="px-5 py-3 font-semibold">Formato del registro</th>
                  <th className="px-5 py-3 font-semibold">Capacitaciones</th>
                  <th className="px-5 py-3 font-semibold">Estado</th>
                  <th className="px-5 py-3"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtradas.map((e) => (
                  <tr key={e.id} className={e.activo ? '' : 'bg-slate-50/60 text-slate-400'}>
                    <td className="px-5 py-3 font-semibold text-slate-900">{e.nombre}</td>
                    <td className="px-5 py-3 tabular-nums">{e.ruc || '—'}</td>
                    <td className="px-5 py-3">{e.contacto_privacidad || <span className="text-slate-400">Sin definir</span>}</td>
                    <td className="px-5 py-3">
                      {tieneFormato(e) ? (
                        <span className="inline-flex items-center gap-1.5 text-slate-800">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden />
                          {e.formato_codigo || 'Propio'}{e.formato_version ? ` v${e.formato_version}` : ''}
                        </span>
                      ) : (
                        <span className="text-slate-500">Genérico</span>
                      )}
                    </td>
                    <td className="px-5 py-3 tabular-nums">{e.total_capacitaciones}</td>
                    <td className="px-5 py-3">
                      <span className={`badge ${e.activo ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                        {e.activo ? 'Activa' : 'Inactiva'}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => setModal(e)}
                          className="btn-ghost p-2"
                          title="Editar"
                          aria-label={`Editar ${e.nombre}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setFormato(e)}
                          className="btn-ghost p-2"
                          title="Formato del registro"
                          aria-label={`Formato del registro de ${e.nombre}`}
                        >
                          <FileCog className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => alternarActivo(e)}
                          disabled={cambiando === e.id}
                          className="btn-ghost p-2"
                          title={e.activo ? 'Desactivar' : 'Activar'}
                          aria-label={`${e.activo ? 'Desactivar' : 'Activar'} ${e.nombre}`}
                        >
                          {cambiando === e.id ? <Spinner className="h-4 w-4" /> : <Power className="h-4 w-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtradas.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-slate-500">Ninguna empresa coincide con la búsqueda.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modal !== null}
        onClose={() => setModal(null)}
        title={modal === 'crear' ? 'Nueva empresa' : `Editar ${modal?.nombre ?? ''}`}
      >
        {modal !== null && (
          <EmpresaForm
            key={modal === 'crear' ? 'nueva' : modal.id}
            inicial={
              modal === 'crear'
                ? VACIA
                : { nombre: modal.nombre, ruc: modal.ruc, contactoPrivacidad: modal.contacto_privacidad }
            }
            onGuardar={guardar}
            onCancelar={() => setModal(null)}
          />
        )}
      </Modal>
      <Modal
        open={formato !== null}
        onClose={() => setFormato(null)}
        ancho="max-w-3xl"
        title={`Formato del registro: ${formato?.nombre ?? ''}`}
      >
        {formato !== null && (
          <FormatoEmpresa
            key={formato.id}
            empresa={formato}
            onGuardado={async () => {
              setFormato(null);
              await cargar();
            }}
            onCancelar={() => setFormato(null)}
          />
        )}
      </Modal>
    </AdminLayout>
  );
}
