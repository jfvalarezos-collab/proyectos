import { useEffect, useMemo, useState } from 'react';
import { UserPlus, Search, KeyRound, Pencil, UserX, UserCheck, Check, Minus } from 'lucide-react';
import { api } from '../../lib/api.js';
import { ROLES, RoleBadge, useAuth } from '../../lib/auth.jsx';
import AdminLayout from '../../components/AdminLayout.jsx';
import { Alert, Avatar, Modal, Spinner } from '../../components/ui.jsx';

const PASSWORD_MIN = 10;

// Qué puede hacer cada rol: es la misma regla que aplica el backend.
const MATRIZ = [
  { accion: 'Ver capacitaciones y asistentes', administrador: 'Todas', facilitador: 'Las suyas', consulta: 'Todas' },
  { accion: 'Exportar Excel', administrador: true, facilitador: true, consulta: true },
  { accion: 'Crear y editar capacitaciones', administrador: true, facilitador: true, consulta: false },
  { accion: 'Gestionar usuarios', administrador: true, facilitador: false, consulta: false },
  { accion: 'Descargar respaldo de datos', administrador: true, facilitador: false, consulta: false },
];

function Celda({ valor }) {
  if (valor === true) return <Check className="mx-auto h-5 w-5 text-emerald-600" aria-label="Sí" />;
  if (valor === false) return <Minus className="mx-auto h-5 w-5 text-slate-300" aria-label="No" />;
  return <span className="text-sm font-semibold text-slate-700">{valor}</span>;
}

function fechaCorta(sqliteUtc) {
  if (!sqliteUtc) return null;
  const d = new Date(sqliteUtc.replace(' ', 'T') + 'Z');
  return Number.isNaN(d.getTime())
    ? null
    : d.toLocaleString('es-EC', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function RolSelector({ value, onChange, disabled }) {
  return (
    <fieldset disabled={disabled}>
      <legend className="label">Rol</legend>
      <div className="space-y-2">
        {Object.entries(ROLES).map(([key, r]) => {
          const Icon = r.icon;
          const activo = value === key;
          return (
            <label
              key={key}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 transition has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-brand-100 ${
                activo ? 'border-brand-500 bg-brand-50' : 'border-slate-200 hover:border-slate-300'
              } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
            >
              <input
                type="radio"
                name="rol"
                value={key}
                checked={activo}
                onChange={() => onChange(key)}
                className="sr-only"
              />
              <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${r.badge}`}>
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <span>
                <span className="block text-sm font-bold text-slate-900">{r.label}</span>
                <span className="block text-xs text-slate-500">{r.descripcion}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function PasswordField({ id, label, value, onChange, autoComplete = 'new-password' }) {
  const corta = value.length > 0 && value.length < PASSWORD_MIN;
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        type="password"
        className="input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        maxLength={128}
        aria-describedby={`${id}-ayuda`}
      />
      <p id={`${id}-ayuda`} className={`mt-1 text-xs ${corta ? 'text-rose-600' : 'text-slate-500'}`}>
        Mínimo {PASSWORD_MIN} caracteres{corta ? ` (llevas ${value.length})` : ''}.
      </p>
    </div>
  );
}

const VACIO = { usuario: '', nombre: '', rol: 'facilitador', password: '' };

export default function Users() {
  const { user: yo } = useAuth();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [query, setQuery] = useState('');
  const [filtroRol, setFiltroRol] = useState('todos');

  const [modal, setModal] = useState(null); // 'crear' | 'editar' | 'clave'
  const [seleccionado, setSeleccionado] = useState(null);
  const [form, setForm] = useState(VACIO);
  const [modalError, setModalError] = useState('');
  const [guardando, setGuardando] = useState(false);

  function cargar() {
    return api
      .listUsers()
      .then(setUsers)
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    cargar();
  }, []);

  const visibles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (users ?? []).filter(
      (u) =>
        (filtroRol === 'todos' || u.rol === filtroRol) &&
        (!q || u.nombre.toLowerCase().includes(q) || u.usuario.toLowerCase().includes(q))
    );
  }, [users, query, filtroRol]);

  function abrir(tipo, u = null) {
    setSeleccionado(u);
    setForm(u ? { usuario: u.usuario, nombre: u.nombre, rol: u.rol, password: '' } : VACIO);
    setModalError('');
    setModal(tipo);
  }

  function cerrar() {
    if (!guardando) setModal(null);
  }

  async function ejecutar(accion, exito) {
    setGuardando(true);
    setModalError('');
    try {
      await accion();
      await cargar();
      setModal(null);
      setAviso(exito);
    } catch (err) {
      setModalError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  function onCrear(e) {
    e.preventDefault();
    ejecutar(
      () => api.createUser({ ...form, usuario: form.usuario.trim(), nombre: form.nombre.trim() }),
      `Usuario ${form.usuario.trim()} creado.`
    );
  }

  function onEditar(e) {
    e.preventDefault();
    ejecutar(
      () => api.updateUser(seleccionado.id, { nombre: form.nombre.trim(), rol: form.rol }),
      `Cambios de ${form.nombre.trim()} guardados.`
    );
  }

  function onClave(e) {
    e.preventDefault();
    ejecutar(
      () => api.resetUserPassword(seleccionado.id, form.password),
      `Contraseña de ${seleccionado.nombre} restablecida. Compártela por un medio seguro.`
    );
  }

  async function toggleActivo(u) {
    setError('');
    setAviso('');
    try {
      await api.updateUser(u.id, { activo: !u.activo });
      await cargar();
      setAviso(u.activo ? `${u.nombre} ya no puede ingresar al panel.` : `${u.nombre} puede ingresar de nuevo.`);
    } catch (err) {
      setError(err.message);
    }
  }

  const activos = (users ?? []).filter((u) => u.activo).length;

  return (
    <AdminLayout
      title="Usuarios"
      subtitle={users ? `${activos} activo${activos === 1 ? '' : 's'} de ${users.length}` : 'Quién puede ingresar al panel'}
      actions={
        <button onClick={() => abrir('crear')} className="btn-primary">
          <UserPlus className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">Crear usuario</span>
        </button>
      }
    >
      {/* Qué puede hacer cada rol */}
      <section className="card overflow-hidden" aria-labelledby="titulo-roles">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 id="titulo-roles" className="font-bold text-slate-900">
            Qué puede hacer cada rol
          </h2>
          <p className="text-sm text-slate-500">El sistema aplica estas reglas en cada acción, no solo en pantalla.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left">
            <thead>
              <tr className="bg-slate-50 text-sm">
                <th scope="col" className="px-5 py-3 font-semibold text-slate-600">
                  Acción
                </th>
                {Object.keys(ROLES).map((rol) => (
                  <th key={rol} scope="col" className="px-3 py-3 text-center">
                    <RoleBadge rol={rol} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {MATRIZ.map((fila) => (
                <tr key={fila.accion}>
                  <th scope="row" className="px-5 py-3 text-sm font-medium text-slate-700">
                    {fila.accion}
                  </th>
                  {Object.keys(ROLES).map((rol) => (
                    <td key={rol} className="px-3 py-3 text-center">
                      <Celda valor={fila[rol]} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Listado */}
      <section className="mt-6" aria-labelledby="titulo-usuarios">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 id="titulo-usuarios" className="text-lg font-extrabold text-slate-900">
            Personas con acceso
          </h2>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <label htmlFor="buscar-usuario" className="sr-only">
                Buscar usuario
              </label>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
              <input
                id="buscar-usuario"
                className="input pl-10 sm:w-64"
                placeholder="Buscar por nombre o usuario"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <label htmlFor="filtro-rol" className="sr-only">
              Filtrar por rol
            </label>
            <select id="filtro-rol" className="input sm:w-44" value={filtroRol} onChange={(e) => setFiltroRol(e.target.value)}>
              <option value="todos">Todos los roles</option>
              {Object.entries(ROLES).map(([key, r]) => (
                <option key={key} value={key}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {error && <Alert>{error}</Alert>}
          {aviso && !error && <Alert tone="success">{aviso}</Alert>}
        </div>

        <div className="card mt-4 overflow-hidden">
          {!users && !error && (
            <div className="flex items-center gap-3 px-5 py-10 text-slate-500" role="status">
              <Spinner className="h-5 w-5 text-brand-600" /> Cargando usuarios…
            </div>
          )}

          {users && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-sm text-slate-600">
                    <th scope="col" className="px-5 py-3 font-semibold">Persona</th>
                    <th scope="col" className="px-3 py-3 font-semibold">Rol</th>
                    <th scope="col" className="px-3 py-3 font-semibold">Estado</th>
                    <th scope="col" className="px-3 py-3 font-semibold">Capacitaciones</th>
                    <th scope="col" className="px-3 py-3 font-semibold">Último ingreso</th>
                    <th scope="col" className="px-5 py-3 text-right font-semibold">
                      <span className="sr-only">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibles.map((u) => {
                    const esYo = u.id === yo?.id;
                    return (
                      <tr key={u.id} className={u.activo ? '' : 'bg-slate-50/70'}>
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <Avatar name={u.nombre} />
                            <div className="min-w-0">
                              <p className={`truncate text-sm font-semibold ${u.activo ? 'text-slate-900' : 'text-slate-500'}`}>
                                {u.nombre}
                                {esYo && <span className="ml-2 text-xs font-medium text-brand-600">(tú)</span>}
                              </p>
                              <p className="truncate text-xs text-slate-500">@{u.usuario}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <RoleBadge rol={u.rol} />
                        </td>
                        <td className="px-3 py-3">
                          {u.activo ? (
                            <span className="badge bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">Activo</span>
                          ) : (
                            <span className="badge bg-slate-100 text-slate-600 ring-1 ring-slate-200">Inactivo</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-sm text-slate-700">{u.total_capacitaciones}</td>
                        <td className="px-3 py-3 text-sm text-slate-500">{fechaCorta(u.last_login_at) ?? 'Nunca'}</td>
                        <td className="px-5 py-3">
                          <div className="flex justify-end gap-1">
                            <button
                              onClick={() => abrir('editar', u)}
                              className="btn-ghost px-2.5 py-2"
                              aria-label={`Editar a ${u.nombre}`}
                              title="Editar nombre y rol"
                            >
                              <Pencil className="h-4 w-4" aria-hidden />
                            </button>
                            <button
                              onClick={() => abrir('clave', u)}
                              className="btn-ghost px-2.5 py-2"
                              aria-label={`Restablecer contraseña de ${u.nombre}`}
                              title="Restablecer contraseña"
                            >
                              <KeyRound className="h-4 w-4" aria-hidden />
                            </button>
                            {!esYo && (
                              <button
                                onClick={() => toggleActivo(u)}
                                className={`btn px-2.5 py-2 ${
                                  u.activo ? 'text-rose-600 hover:bg-rose-50' : 'text-emerald-700 hover:bg-emerald-50'
                                }`}
                                aria-label={u.activo ? `Desactivar a ${u.nombre}` : `Activar a ${u.nombre}`}
                                title={u.activo ? 'Desactivar' : 'Activar'}
                              >
                                {u.activo ? <UserX className="h-4 w-4" aria-hidden /> : <UserCheck className="h-4 w-4" aria-hidden />}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {visibles.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                        {users.length <= 1
                          ? 'Solo estás tú. Crea usuarios para tus facilitadores o para quien necesite consultar los registros.'
                          : 'Ningún usuario coincide con la búsqueda.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Crear */}
      <Modal
        open={modal === 'crear'}
        onClose={cerrar}
        title="Crear usuario"
        description="La persona ingresará con este usuario y contraseña."
      >
        <form onSubmit={onCrear} className="space-y-4">
          <div>
            <label htmlFor="u-nombre" className="label">Nombre completo</label>
            <input id="u-nombre" className="input" maxLength={120} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} required />
          </div>
          <div>
            <label htmlFor="u-usuario" className="label">Usuario</label>
            <input
              id="u-usuario"
              className="input"
              maxLength={40}
              autoComplete="off"
              value={form.usuario}
              onChange={(e) => setForm({ ...form, usuario: e.target.value.replace(/\s/g, '') })}
              aria-describedby="u-usuario-ayuda"
              required
            />
            <p id="u-usuario-ayuda" className="hint mt-1">Letras, números, punto o guion. Ej.: maria.lopez</p>
          </div>
          <RolSelector value={form.rol} onChange={(rol) => setForm({ ...form, rol })} />
          <PasswordField id="u-clave" label="Contraseña inicial" value={form.password} onChange={(password) => setForm({ ...form, password })} />
          {modalError && <Alert>{modalError}</Alert>}
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={cerrar} className="btn-secondary">Cancelar</button>
            <button type="submit" disabled={guardando} className="btn-primary">
              {guardando && <Spinner className="h-4 w-4" />} Crear usuario
            </button>
          </div>
        </form>
      </Modal>

      {/* Editar */}
      <Modal open={modal === 'editar'} onClose={cerrar} title={`Editar a ${seleccionado?.nombre ?? ''}`} description={`@${seleccionado?.usuario ?? ''}`}>
        <form onSubmit={onEditar} className="space-y-4">
          <div>
            <label htmlFor="e-nombre" className="label">Nombre completo</label>
            <input id="e-nombre" className="input" maxLength={120} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} required />
          </div>
          <RolSelector value={form.rol} onChange={(rol) => setForm({ ...form, rol })} disabled={seleccionado?.id === yo?.id} />
          {seleccionado?.id === yo?.id && <p className="hint">No puedes cambiar tu propio rol.</p>}
          {modalError && <Alert>{modalError}</Alert>}
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={cerrar} className="btn-secondary">Cancelar</button>
            <button type="submit" disabled={guardando} className="btn-primary">
              {guardando && <Spinner className="h-4 w-4" />} Guardar cambios
            </button>
          </div>
        </form>
      </Modal>

      {/* Restablecer contraseña */}
      <Modal
        open={modal === 'clave'}
        onClose={cerrar}
        title="Restablecer contraseña"
        description={`Nueva contraseña para ${seleccionado?.nombre ?? ''}. Compártela por un medio seguro.`}
      >
        <form onSubmit={onClave} className="space-y-4">
          <PasswordField id="r-clave" label="Nueva contraseña" value={form.password} onChange={(password) => setForm({ ...form, password })} />
          {modalError && <Alert>{modalError}</Alert>}
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={cerrar} className="btn-secondary">Cancelar</button>
            <button type="submit" disabled={guardando || form.password.length < PASSWORD_MIN} className="btn-primary">
              {guardando && <Spinner className="h-4 w-4" />} Restablecer contraseña
            </button>
          </div>
        </form>
      </Modal>
    </AdminLayout>
  );
}
