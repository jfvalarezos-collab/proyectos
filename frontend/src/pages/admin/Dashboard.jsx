import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Search,
  CalendarDays,
  Users,
  Radio,
  BookOpenCheck,
  MapPin,
  ChevronRight,
  Lock,
  Sparkles,
  UserRound,
  HardHat,
  Briefcase,
} from 'lucide-react';
import { api } from '../../lib/api.js';
import { getActividad, parseFecha } from '../../lib/actividades.js';
import AdminLayout from '../../components/AdminLayout.jsx';
import { StatCard, Alert } from '../../components/ui.jsx';
import { useAuth } from '../../lib/auth.jsx';

const FILTROS = [
  { value: 'todas', label: 'Todas' },
  { value: 'abiertas', label: 'Abiertas' },
  { value: 'cerradas', label: 'Cerradas' },
];

function saludo() {
  const h = new Date().getHours();
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

export default function Dashboard() {
  const { user, can } = useAuth();
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filtro, setFiltro] = useState('todas');
  const [empresa, setEmpresa] = useState('');

  useEffect(() => {
    api
      .listSessions()
      .then(setSessions)
      .catch((err) => setError(err.message));
  }, []);

  const stats = useMemo(() => {
    const list = sessions ?? [];
    const now = new Date();
    const delMes = list.filter((s) => {
      const d = parseFecha(s.fecha);
      return d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    });
    return {
      total: list.length,
      abiertas: list.filter((s) => s.published).length,
      asistentes: list.reduce((acc, s) => acc + (s.total_asistentes || 0), 0),
      delMes: delMes.length,
    };
  }, [sessions]);

  const visibles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (sessions ?? []).filter((s) => {
      if (filtro === 'abiertas' && !s.published) return false;
      if (filtro === 'cerradas' && s.published) return false;
      if (empresa === '__sin' && s.empresa_id) return false;
      if (empresa && empresa !== '__sin' && s.empresa_id !== empresa) return false;
      if (!q) return true;
      return [s.temas_tratados, s.ciudad, s.lugar, s.facilitador_nombre, s.fecha, s.creado_por_nombre, s.empresa_nombre]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q));
    });
  }, [sessions, query, filtro, empresa]);

  // Empresas presentes en las capacitaciones visibles para este usuario (para el filtro).
  const empresasEnUso = useMemo(() => {
    const m = new Map();
    for (const s of sessions ?? []) if (s.empresa_id) m.set(s.empresa_id, s.empresa_nombre);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [sessions]);

  const hoy = new Date().toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <AdminLayout
      title="Panel principal"
      subtitle={hoy.charAt(0).toUpperCase() + hoy.slice(1)}
      actions={
        can.editarCapacitaciones && (
          <Link to="/admin/sessions/new" className="btn-primary">
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Nueva capacitación</span>
          </Link>
        )
      }
    >
      {/* Bienvenida */}
      <div className="relative overflow-hidden rounded-2xl bg-brand-900 p-6 sm:p-8 text-white">
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-brand-100 font-medium">
              {saludo()}
              {user?.nombre ? `, ${user.nombre.split(' ')[0]}` : ''}
            </p>
            <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight">
              Tu equipo seguro empieza aquí
            </h2>
            <p className="mt-2 max-w-lg text-sm text-brand-100">
              {stats.abiertas > 0
                ? `Tienes ${stats.abiertas} capacitación${stats.abiertas === 1 ? '' : 'es'} abierta${
                    stats.abiertas === 1 ? '' : 's'
                  } recibiendo registros.`
                : can.editarCapacitaciones
                ? 'Crea una capacitación, comparte el QR y recibe los registros en tiempo real.'
                : 'Consulta las capacitaciones, sus asistentes y exporta los registros en Excel.'}
            </p>
          </div>
          {can.editarCapacitaciones && (
            <Link
              to="/admin/sessions/new"
              className="btn bg-white text-brand-700 hover:bg-brand-50 shadow-md self-start sm:self-auto"
            >
              <Sparkles className="h-4 w-4" /> Crear capacitación
            </Link>
          )}
        </div>
      </div>

      {/* Indicadores */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={BookOpenCheck} label="Capacitaciones" value={stats.total} hint="Registradas en total" />
        <StatCard icon={Radio} label="Abiertas ahora" value={stats.abiertas} hint="Recibiendo registros" tone="emerald" />
        <StatCard icon={Users} label="Personas capacitadas" value={stats.asistentes} hint="Con evaluación aprobada" tone="safety" />
        <StatCard icon={CalendarDays} label="Este mes" value={stats.delMes} hint="Capacitaciones del mes" tone="violet" />
      </div>

      {/* Listado */}
      <section className="mt-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-lg font-extrabold text-slate-900">
            {user?.rol === 'facilitador' ? 'Mis capacitaciones' : 'Capacitaciones'}
          </h3>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                className="input pl-10 sm:w-64"
                placeholder="Buscar por tema, lugar, facilitador…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Buscar capacitaciones"
              />
            </div>
            {empresasEnUso.length > 0 && (
              <select
                className="input sm:w-52"
                aria-label="Filtrar por empresa"
                value={empresa}
                onChange={(e) => setEmpresa(e.target.value)}
              >
                <option value="">Todas las empresas</option>
                {empresasEnUso.map(([id, nombre]) => (
                  <option key={id} value={id}>{nombre}</option>
                ))}
                <option value="__sin">Sin empresa asignada</option>
              </select>
            )}
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              {FILTROS.map((f) => (
                <button
                  key={f.value}
                  onClick={() => setFiltro(f.value)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                    filtro === f.value ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4">
          {error && <Alert>{error}</Alert>}

          {!sessions && !error && (
            <div className="grid gap-4 md:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="card h-36 animate-pulse bg-slate-100/60" />
              ))}
            </div>
          )}

          {sessions?.length === 0 && (
            <div className="card flex flex-col items-center px-6 py-16 text-center">
              <div className="h-16 w-16 rounded-2xl bg-brand-50 text-brand-600 grid place-items-center"><HardHat className="h-8 w-8" aria-hidden /></div>
              <h4 className="mt-5 text-lg font-bold text-slate-900">
                {can.editarCapacitaciones ? 'Aún no tienes capacitaciones' : 'Todavía no hay capacitaciones'}
              </h4>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                {can.editarCapacitaciones
                  ? 'Crea la primera en menos de 5 minutos: datos generales, material y evaluación.'
                  : 'Aparecerán aquí cuando un facilitador cree la primera.'}
              </p>
              {can.editarCapacitaciones && (
                <Link to="/admin/sessions/new" className="btn-primary mt-6">
                  <Plus className="h-4 w-4" /> Crear mi primera capacitación
                </Link>
              )}
            </div>
          )}

          {sessions?.length > 0 && visibles.length === 0 && (
            <div className="card px-6 py-10 text-center text-sm text-slate-500">
              No hay capacitaciones que coincidan con tu búsqueda.
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {visibles.map((s, i) => {
              const act = getActividad(s.actividad_tipo);
              const Icon = act.icon;
              return (
                <Link
                  key={s.id}
                  to={`/admin/sessions/${s.id}`}
                  className="card group p-5 transition-colors hover:border-brand-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
                >
                  <div className="flex items-start gap-4">
                    <div className={`h-12 w-12 shrink-0 rounded-2xl ring-1 grid place-items-center ${act.tone}`}>
                      <Icon className="h-6 w-6" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 truncate">
                          {act.label}
                        </p>
                        {s.published ? (
                          <span className="badge bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> Abierta
                          </span>
                        ) : (
                          <span className="badge bg-slate-100 text-slate-500 ring-1 ring-slate-200">
                            <Lock className="h-3 w-3" /> Cerrada
                          </span>
                        )}
                      </div>
                      <p className="mt-1 font-bold text-slate-900 line-clamp-2">
                        {s.temas_tratados || '(Sin tema definido)'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-4 w-4 text-slate-400" /> {s.fecha}
                    </span>
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                      <span className="truncate">
                        {s.ciudad} · {s.lugar}
                      </span>
                    </span>
                    {s.empresa_nombre && (
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <Briefcase className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                        <span className="truncate font-medium text-slate-700">{s.empresa_nombre}</span>
                      </span>
                    )}
                    {can.verCreador && (
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <UserRound className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                        <span className="truncate">{s.creado_por_nombre ?? 'Antes de los usuarios'}</span>
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
                      <span className="h-8 w-8 rounded-full bg-brand-50 text-brand-600 grid place-items-center">
                        <Users className="h-4 w-4" />
                      </span>
                      {s.total_asistentes} asistente{s.total_asistentes === 1 ? '' : 's'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 opacity-70 transition group-hover:opacity-100 group-hover:translate-x-0.5">
                      Ver detalle <ChevronRight className="h-4 w-4" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </AdminLayout>
  );
}
