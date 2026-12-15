import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  PlusCircle,
  DatabaseBackup,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  Users,
  KeyRound,
  Building2,
  ShieldCheck,
} from 'lucide-react';
import { api, clearAdminToken } from '../lib/api.js';
import { ROLES, useAuth } from '../lib/auth.jsx';
import { Logo, Spinner, Avatar, Modal, Alert } from './ui.jsx';

function CambiarClaveModal({ open, onClose }) {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetir, setRepetir] = useState('');
  const [error, setError] = useState('');
  const [listo, setListo] = useState(false);
  const [guardando, setGuardando] = useState(false);

  function cerrar() {
    if (guardando) return;
    setActual('');
    setNueva('');
    setRepetir('');
    setError('');
    setListo(false);
    onClose();
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    if (nueva.length < 10) return setError('La nueva contraseña debe tener al menos 10 caracteres.');
    if (nueva !== repetir) return setError('Las dos contraseñas nuevas no coinciden.');
    setGuardando(true);
    try {
      await api.changeMyPassword(actual, nueva);
      setListo(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal open={open} onClose={cerrar} title="Cambiar mi contraseña" description="Usa al menos 10 caracteres.">
      {listo ? (
        <div className="space-y-4">
          <Alert tone="success">Contraseña actualizada. Úsala la próxima vez que ingreses.</Alert>
          <div className="flex justify-end">
            <button onClick={cerrar} className="btn-primary">Listo</button>
          </div>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label htmlFor="clave-actual" className="label">Contraseña actual</label>
            <input id="clave-actual" type="password" className="input" autoComplete="current-password" value={actual} onChange={(e) => setActual(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="clave-nueva" className="label">Nueva contraseña</label>
            <input id="clave-nueva" type="password" className="input" autoComplete="new-password" maxLength={128} value={nueva} onChange={(e) => setNueva(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="clave-repetir" className="label">Repite la nueva contraseña</label>
            <input id="clave-repetir" type="password" className="input" autoComplete="new-password" maxLength={128} value={repetir} onChange={(e) => setRepetir(e.target.value)} required />
          </div>
          {error && <Alert>{error}</Alert>}
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={cerrar} className="btn-secondary">Cancelar</button>
            <button type="submit" disabled={guardando} className="btn-primary">
              {guardando && <Spinner className="h-4 w-4" />} Cambiar contraseña
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

// Estructura común de todas las pantallas del administrador: menú lateral fijo en escritorio,
// menú desplegable en celular, y una barra superior con título y acciones de la página.
export default function AdminLayout({ title, subtitle, backTo, actions, children }) {
  const [open, setOpen] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [backupError, setBackupError] = useState('');
  const [claveOpen, setClaveOpen] = useState(false);
  const navigate = useNavigate();
  const { user, can, setUser } = useAuth();
  const rol = ROLES[user?.rol];

  function logout() {
    clearAdminToken();
    setUser(null);
    navigate('/admin/login');
  }

  async function handleBackup() {
    setBackingUp(true);
    setBackupError('');
    try {
      const { blob, filename } = await api.downloadDatabaseBackup();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setBackupError(err.message);
    } finally {
      setBackingUp(false);
    }
  }

  const navItem = ({ isActive }) =>
    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
      isActive ? 'bg-white/15 text-white shadow-inner' : 'text-brand-100 hover:bg-white/10 hover:text-white'
    }`;

  const sidebar = (
    <div className="flex h-full flex-col bg-brand-950 px-4 py-6">
      <div className="px-2">
        <Logo light />
      </div>

      <nav className="mt-10 space-y-1.5">
        <p className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-brand-300/70">Gestión</p>
        <NavLink to="/admin" end className={navItem} onClick={() => setOpen(false)}>
          <LayoutDashboard className="h-5 w-5" /> Panel principal
        </NavLink>
        {can.editarCapacitaciones && (
          <NavLink to="/admin/sessions/new" className={navItem} onClick={() => setOpen(false)}>
            <PlusCircle className="h-5 w-5" /> Nueva capacitación
          </NavLink>
        )}
        {(can.gestionarUsuarios || can.respaldo) && (
          <p className="px-3 pt-5 mb-2 text-[11px] font-bold uppercase tracking-wider text-brand-300/70">Administración</p>
        )}
        {can.gestionarUsuarios && (
          <NavLink to="/admin/users" className={navItem} onClick={() => setOpen(false)}>
            <Users className="h-5 w-5" /> Usuarios
          </NavLink>
        )}
        {can.gestionarUsuarios && (
          <NavLink to="/admin/empresas" className={navItem} onClick={() => setOpen(false)}>
            <Building2 className="h-5 w-5" /> Empresas
          </NavLink>
        )}
        {can.gestionarUsuarios && (
          <NavLink to="/admin/privacidad" className={navItem} onClick={() => setOpen(false)}>
            <ShieldCheck className="h-5 w-5" /> Protección de datos
          </NavLink>
        )}
        {can.respaldo && (
          <button onClick={handleBackup} disabled={backingUp} className={navItem({ isActive: false }) + ' w-full'}>
            {backingUp ? <Spinner className="h-5 w-5" /> : <DatabaseBackup className="h-5 w-5" />}
            {backingUp ? 'Descargando…' : 'Respaldo de datos'}
          </button>
        )}
        {backupError && <p className="px-3 text-xs text-rose-300">{backupError}</p>}
      </nav>

      <div className="mt-auto space-y-4">
        {can.editarCapacitaciones && (
          <div className="rounded-2xl bg-white/10 p-4 text-brand-100">
            <p className="text-sm font-bold text-white">Consejo</p>
            <p className="mt-1 text-xs leading-relaxed">
              Proyecta el QR al inicio de la charla: los asistentes se registran mientras tú presentas.
            </p>
          </div>
        )}

        {user && (
          <div className="rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
            <div className="flex items-center gap-3">
              <Avatar name={user.nombre || user.usuario} />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">{user.nombre || user.usuario}</p>
                {rol && (
                  <p className="flex items-center gap-1 text-xs text-brand-200">
                    <rol.icon className="h-3.5 w-3.5" aria-hidden /> {rol.label}
                  </p>
                )}
              </div>
            </div>
            <button
              onClick={() => {
                setOpen(false);
                setClaveOpen(true);
              }}
              className="mt-3 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold text-brand-200 hover:bg-white/10 hover:text-white transition"
            >
              <KeyRound className="h-4 w-4" aria-hidden /> Cambiar mi contraseña
            </button>
          </div>
        )}

        <button
          onClick={logout}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-brand-200 hover:bg-white/10 hover:text-white transition"
        >
          <LogOut className="h-5 w-5" /> Cerrar sesión
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 print:min-h-0 print:bg-white">
      {/* Menú lateral fijo (escritorio) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block print:!hidden">{sidebar}</aside>

      {/* Menú desplegable (celular / tablet) */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden print:hidden">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72">
            {sidebar}
            <button
              onClick={() => setOpen(false)}
              className="absolute right-3 top-5 rounded-lg p-1.5 text-white/80 hover:bg-white/10"
              aria-label="Cerrar menú"
            >
              <X className="h-5 w-5" />
            </button>
          </aside>
        </div>
      )}

      <div className="lg:pl-64 print:pl-0">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white print:hidden">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-4 sm:px-6">
            <button
              onClick={() => setOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Abrir menú"
            >
              <Menu className="h-5 w-5" />
            </button>
            {backTo && (
              <Link
                to={backTo}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                aria-label="Volver"
              >
                <ChevronLeft className="h-5 w-5" />
              </Link>
            )}
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">{title}</h1>
              {subtitle && <p className="truncate text-sm text-slate-500">{subtitle}</p>}
            </div>
            {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 print:max-w-none print:p-0">{children}</main>
      </div>

      <CambiarClaveModal open={claveOpen} onClose={() => setClaveOpen(false)} />
    </div>
  );
}
