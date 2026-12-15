import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ClipboardList,
  BookOpen,
  ListChecks,
  Save,
  QrCode,
  Copy,
  Check,
  MessageCircle,
  Lock,
  Unlock,
  FileSpreadsheet,
  BarChart3,
  Users,
  Trophy,
  MapPin,
  Building2,
  CalendarDays,
  UserRound,
  Radio,
  Pencil,
} from 'lucide-react';
import { api } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { getActividad } from '../../lib/actividades.js';
import AdminLayout from '../../components/AdminLayout.jsx';
import MaterialEditor, { materialTieneContenido } from '../../components/MaterialEditor.jsx';
import QuestionEditor from '../../components/QuestionEditor.jsx';
import GenerarPreguntasIA from '../../components/GenerarPreguntasIA.jsx';
import EmpresaSelect from '../../components/EmpresaSelect.jsx';
import CamposFormato from '../../components/CamposFormato.jsx';
import { campoObligatorioVacio } from '../../lib/formato.js';
import AsistenteModal from '../../components/AsistenteModal.jsx';
import { SectionTitle, Alert, Spinner, Avatar, StatCard, IconInput } from '../../components/ui.jsx';

function horaRegistro(createdAt) {
  if (!createdAt) return '';
  // SQLite guarda datetime('now') en UTC sin zona: lo marcamos como UTC para mostrar hora local.
  const d = new Date(createdAt.replace(' ', 'T') + 'Z');
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });
}

export default function SessionDetail() {
  const { id } = useParams();
  const [session, setSession] = useState(null);
  const [preguntas, setPreguntas] = useState(null);
  const [qr, setQr] = useState(null);
  const [attendees, setAttendees] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [exporting, setExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [asistenteSel, setAsistenteSel] = useState(null);
  const [empresaOriginal, setEmpresaOriginal] = useState(null);
  const [empresaSel, setEmpresaSel] = useState(null);
  const [actualizarFormato, setActualizarFormato] = useState(false);
  const { can } = useAuth();
  // Rol de consulta: ve todo, pero no puede modificar (el backend también lo bloquea).
  const soloLectura = !can.editarCapacitaciones;

  const load = useCallback(async () => {
    try {
      const s = await api.getSession(id);
      setSession(s);
      setEmpresaOriginal(s.empresa_id ?? null);
      setActualizarFormato(false);
      setPreguntas(
        s.questions.map((q) => ({ texto: q.texto, opciones: q.opciones, respuestaCorrecta: q.respuesta_correcta }))
      );
      const qrData = await api.getSessionQr(id);
      setQr(qrData);
    } catch (err) {
      setError(err.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const refreshAttendees = useCallback(
    () => api.getSessionAttendees(id).then(setAttendees).catch(() => {}),
    [id]
  );

  useEffect(() => {
    refreshAttendees();
    const interval = setInterval(refreshAttendees, 5000);
    return () => clearInterval(interval);
  }, [refreshAttendees]);

  const promedio = useMemo(() => {
    if (!attendees.length || !session?.num_preguntas) return null;
    const total = attendees.reduce((acc, a) => acc + (a.aciertos_aprobados || 0), 0);
    return Math.round((total / (attendees.length * session.num_preguntas)) * 100);
  }, [attendees, session?.num_preguntas]);

  function setField(field, value) {
    setSession((s) => ({ ...s, [field]: value }));
  }

  async function saveHeader() {
    setSaving(true);
    setSavedMsg('');
    setError('');
    if (!materialTieneContenido(session.material_tipo, session.material_payload)) {
      setError(
        'Falta cargar el material de capacitación (enlace, archivo o texto) — sin esto el trabajador ve una pantalla vacía y nunca puede continuar'
      );
      setSaving(false);
      return;
    }
    const faltante = campoObligatorioVacio(camposVigentes, session.campos_extra_valores);
    if (faltante) {
      setError(`Completa el campo «${faltante.etiqueta}» que pide la empresa`);
      setSaving(false);
      return;
    }
    try {
      await api.updateSession(id, {
        formatoCodigo: session.formato_codigo,
        camposExtra: session.campos_extra_valores ?? {},
        actualizarFormato,
        ciudad: session.ciudad,
        lugar: session.lugar,
        fecha: session.fecha,
        actividadTipo: session.actividad_tipo,
        actividadOtraDetalle: session.actividad_otra_detalle,
        temasTratados: session.temas_tratados,
        materialTipo: session.material_tipo,
        materialPayload: session.material_payload,
        facilitadorNombre: session.facilitador_nombre,
        empresaId: session.empresa_id ?? null,
      });
      await api.setQuestions(id, preguntas);
      setSavedMsg('¡Cambios guardados correctamente!');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function whatsappShareUrl() {
    const tema = session.temas_tratados?.trim() || 'tu capacitación de SST';
    const mensaje =
      `Hola! Te comparto el link para completar "${tema}". ` +
      `Ábrelo desde tu celular, sigue los pasos y firma al final:\n${qr.url}`;
    // wa.me exige un número en la ruta (wa.me/<numero>) para funcionar de forma confiable;
    // sin número no está documentado y falla en algunos navegadores/plataformas. El formato
    // que sí soporta oficialmente "sin destinatario fijo" (abre el selector de contacto) tanto
    // en la app móvil como en WhatsApp Web/Desktop es api.whatsapp.com/send?text=.
    return `https://api.whatsapp.com/send?text=${encodeURIComponent(mensaje)}`;
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(qr.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* el navegador puede bloquear el portapapeles; el link sigue visible para copiarlo a mano */
    }
  }

  async function handleExport() {
    setExporting(true);
    setError('');
    try {
      const { blob, filename } = await api.exportSession(id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  }

  async function togglePublished() {
    try {
      const updated = await api.updateSession(id, { published: !session.published });
      setSession((s) => ({ ...s, published: updated.published }));
    } catch (err) {
      setError(err.message);
    }
  }

  if (!session || !preguntas) {
    return (
      <AdminLayout title="Capacitación" backTo="/admin">
        {error ? (
          <Alert>{error}</Alert>
        ) : (
          <div className="flex items-center gap-3 text-slate-500">
            <Spinner /> Cargando capacitación…
          </div>
        )}
      </AdminLayout>
    );
  }

  // Campos que se muestran: los de la copia guardada, o los vigentes de la empresa si se cambió de
  // empresa o se pidió usar su formato actual (se aplican al guardar).
  const usaVigente = (session.empresa_id ?? null) !== empresaOriginal || actualizarFormato;
  const camposVigentes = usaVigente ? empresaSel?.campos_extra ?? [] : session.formato?.campos ?? [];
  const act = getActividad(session.actividad_tipo);
  const ActIcon = act.icon;

  return (
    <AdminLayout
      title={session.temas_tratados || 'Capacitación'}
      subtitle={`${act.label} · ${session.fecha}`}
      backTo="/admin"
      actions={
        <>
          <Link to={`/admin/sessions/${id}/informe`} className="btn-secondary" aria-label="Ver informe de resultados">
            <BarChart3 className="h-4 w-4" />
            <span className="hidden sm:inline">Informe</span>
          </Link>
          <button onClick={handleExport} disabled={exporting} className="btn-success">
            {exporting ? <Spinner className="h-4 w-4" /> : <FileSpreadsheet className="h-4 w-4" />}
            <span className="hidden sm:inline">{exporting ? 'Generando…' : 'Exportar Excel'}</span>
          </button>
        </>
      }
    >
      {/* Indicadores */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard icon={Users} label="Asistentes registrados" value={attendees.length} hint="Se actualiza cada 5 segundos" />
        <StatCard
          icon={Trophy}
          label="Promedio de evaluación"
          value={promedio === null ? '—' : `${promedio}%`}
          hint={`${session.num_preguntas} preguntas por evaluación`}
          tone="safety"
        />
        <StatCard
          icon={session.published ? Radio : Lock}
          label="Estado del registro"
          value={session.published ? 'Abierto' : 'Cerrado'}
          hint={session.published ? 'Recibiendo registros' : 'No acepta nuevos registros'}
          tone={session.published ? 'emerald' : 'violet'}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Edición (deshabilitada completa con fieldset en modo solo lectura) */}
        <div className="min-w-0 space-y-6 lg:col-span-2">
          {soloLectura && (
            <Alert tone="info">Estás en modo consulta: puedes revisar la capacitación y exportar el Excel, pero no modificarla.</Alert>
          )}
          <fieldset disabled={soloLectura} className="min-w-0 space-y-6">
          <section className="card p-5 sm:p-7">
            <SectionTitle icon={ClipboardList} title="Datos generales" subtitle="Encabezado del registro de asistencia" />
            <div className="mb-5 flex items-center gap-3 rounded-xl bg-slate-50 p-3">
              <span className={`h-10 w-10 shrink-0 rounded-xl ring-1 grid place-items-center ${act.tone}`}>
                <ActIcon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Actividad</p>
                <p className="text-sm font-bold text-slate-800">
                  {act.label}
                  {session.actividad_tipo === 'otra' && session.actividad_otra_detalle
                    ? `: ${session.actividad_otra_detalle}`
                    : ''}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Ciudad</label>
                <IconInput icon={MapPin} value={session.ciudad} onChange={(e) => setField('ciudad', e.target.value)} />
              </div>
              <div>
                <label className="label">Lugar</label>
                <IconInput icon={Building2} value={session.lugar} onChange={(e) => setField('lugar', e.target.value)} />
              </div>
              <div>
                <label className="label">Fecha</label>
                <IconInput icon={CalendarDays} value={session.fecha} onChange={(e) => setField('fecha', e.target.value)} />
              </div>
              <div>
                <label className="label">Facilitador</label>
                <IconInput
                  icon={UserRound}
                  value={session.facilitador_nombre ?? ''}
                  onChange={(e) => setField('facilitador_nombre', e.target.value)}
                />
              </div>
            </div>
            <div className="mt-4">
              <EmpresaSelect id="empresa-detalle" value={session.empresa_id} onChange={(v) => setField('empresa_id', v)} onEmpresa={setEmpresaSel} />
            </div>
            <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-700">
              {usaVigente ? (
                <p>
                  {empresaSel ? <>Al guardar, el registro usará el formato vigente de <strong>{empresaSel.nombre}</strong>{empresaSel.nombre.endsWith('.') ? '' : '.'}</> : 'Al guardar, el registro usará el formato genérico.'}
                </p>
              ) : session.formato?.personalizado ? (
                <p>
                  Registro con el formato <strong>{session.formato.codigo}</strong>, versión <strong>{session.formato.version}</strong>
                  {session.formato.empresa ? <> de {session.formato.empresa}</> : null}
                  {String(session.formato.empresa ?? '').endsWith('.') ? '' : '.'}
                </p>
              ) : (
                <p>Registro con el formato genérico (código {session.formato_codigo}).</p>
              )}
              {session.formatoNuevoDisponible && !usaVigente && !soloLectura && (
                <p className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-amber-800">La empresa tiene un formato más reciente.</span>
                  <button type="button" className="font-semibold text-brand-700 underline hover:text-brand-800" onClick={() => setActualizarFormato(true)}>
                    Usar el formato vigente
                  </button>
                </p>
              )}
            </div>
            {camposVigentes.length > 0 && (
              <div className="mt-4">
                <CamposFormato
                  idPrefijo="campo-detalle"
                  campos={camposVigentes}
                  valores={session.campos_extra_valores ?? {}}
                  onChange={(v) => setField('campos_extra_valores', v)}
                  empresa={usaVigente ? empresaSel?.nombre : session.formato?.empresa}
                />
              </div>
            )}
            <div className="mt-4">
              <label className="label">Temas tratados</label>
              <textarea
                className="input h-24"
                value={session.temas_tratados ?? ''}
                onChange={(e) => setField('temas_tratados', e.target.value)}
              />
            </div>
          </section>

          <section className="card p-5 sm:p-7">
            <SectionTitle icon={BookOpen} title="Material de la capacitación" />
            <MaterialEditor
              materialTipo={session.material_tipo}
              materialPayload={session.material_payload}
              onChange={(tipo, payload) => {
                setField('material_tipo', tipo);
                setField('material_payload', payload);
              }}
            />
          </section>

          <section className="card p-5 sm:p-7">
            <SectionTitle
              icon={ListChecks}
              title="Evaluación"
              subtitle={`${session.num_preguntas} preguntas · mínimo ${session.num_preguntas === 10 ? '70%' : '60%'} para aprobar`}
            />
            {!soloLectura && (
              <GenerarPreguntasIA
                sessionId={id}
                materialTipo={session.material_tipo}
                materialPayload={session.material_payload}
                temasTratados={session.temas_tratados}
                preguntas={preguntas}
                onGeneradas={setPreguntas}
              />
            )}
            <QuestionEditor preguntas={preguntas} onChange={setPreguntas} />
          </section>
          </fieldset>

          {soloLectura && error && <Alert>{error}</Alert>}
          {!soloLectura && (
          <div className="sticky bottom-4 z-10">
            <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex-1">
                {error && <Alert>{error}</Alert>}
                {!error && savedMsg && <Alert tone="success">{savedMsg}</Alert>}
                {!error && !savedMsg && <p className="text-sm text-slate-500">Recuerda guardar después de editar.</p>}
              </div>
              <button onClick={saveHeader} disabled={saving} className="btn-primary px-6 py-3">
                {saving ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" />}
                {saving ? 'Guardando…' : 'Guardar cambios'}
              </button>
            </div>
          </div>
          )}
        </div>

        {/* Lateral */}
        <aside className="min-w-0 space-y-6">
          <div className="card overflow-hidden">
            <div className="bg-brand-900 px-5 py-4 text-white">
              <p className="flex items-center gap-2 font-bold">
                <QrCode className="h-5 w-5" /> Acceso para asistentes
              </p>
              <p className="text-xs text-brand-100">Proyecta o comparte este código</p>
            </div>
            <div className="p-5 text-center">
              {qr ? (
                <div className="mx-auto w-fit rounded-2xl bg-white p-3 shadow-soft ring-1 ring-slate-200">
                  <img src={qr.dataUrl} alt="QR de la sesión" className="h-48 w-48" />
                </div>
              ) : (
                <div className="mx-auto h-52 w-52 animate-pulse rounded-2xl bg-slate-100" />
              )}

              {qr && (
                <div className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 p-2 ring-1 ring-slate-200">
                  <p className="min-w-0 flex-1 truncate px-1 text-left text-xs text-slate-600">{qr.url}</p>
                  <button onClick={copyLink} className="btn-secondary px-2.5 py-1.5 text-xs">
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
              )}

              {qr && (
                <a href={whatsappShareUrl()} target="_blank" rel="noreferrer" className="btn-success mt-3 w-full py-3">
                  <MessageCircle className="h-4 w-4" /> Compartir por WhatsApp
                </a>
              )}

              {!soloLectura && (
              <button
                onClick={togglePublished}
                className={`btn mt-3 w-full ${
                  session.published
                    ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200 hover:bg-amber-100'
                    : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100'
                }`}
              >
                {session.published ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                {session.published ? 'Cerrar registro' : 'Reabrir registro'}
              </button>
              )}

              <p className="hint mt-4 text-left">
                Si el celular no muestra vista previa al escanear, es normal: toca “Abrir” o “Visitar sitio” y la
                página carga bien.
              </p>
            </div>
          </div>

          <div className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <p className="flex items-center gap-2 font-bold text-slate-900">
                <Users className="h-5 w-5 text-brand-600" /> Asistentes
                <span className="badge bg-brand-50 text-brand-700">{attendees.length}</span>
              </p>
              {session.published && (
                <span className="badge bg-emerald-50 text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> En vivo
                </span>
              )}
            </div>
            <ul className="max-h-[28rem] space-y-2 overflow-y-auto pr-1">
              {attendees.map((a) => {
                const pct = Math.round((a.aciertos_aprobados / session.num_preguntas) * 100);
                return (
                  <li key={a.id} className="flex items-center gap-3 rounded-xl p-2 hover:bg-slate-50">
                    <Avatar name={a.nombre} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-800">{a.nombre}</p>
                      <p className="truncate text-xs text-slate-500">
                        {a.cargo} · {a.cedula}
                        {horaRegistro(a.created_at) && ` · ${horaRegistro(a.created_at)}`}
                      </p>
                    </div>
                    <span
                      className={`badge ${
                        pct >= 80 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                      }`}
                      title={`${pct}%`}
                    >
                      {a.aciertos_aprobados}/{session.num_preguntas}
                    </span>
                    {!soloLectura && (
                      <button
                        onClick={() => setAsistenteSel(a)}
                        className="btn-ghost p-2"
                        title="Corregir o eliminar"
                        aria-label={`Corregir o eliminar el registro de ${a.nombre}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                );
              })}
              {attendees.length === 0 && (
                <li className="flex flex-col items-center py-8 text-center">
                  <Users className="h-8 w-8 text-slate-300" aria-hidden />
                  <p className="mt-2 text-sm font-semibold text-slate-700">Esperando asistentes</p>
                  <p className="text-xs text-slate-500">Aparecerán aquí apenas firmen.</p>
                </li>
              )}
            </ul>
          </div>
        </aside>
      </div>

      {asistenteSel && (
        <AsistenteModal
          sessionId={id}
          asistente={asistenteSel}
          onClose={() => setAsistenteSel(null)}
          onCambio={refreshAttendees}
        />
      )}
    </AdminLayout>
  );
}
