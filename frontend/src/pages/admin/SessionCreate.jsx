import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import EmpresaSelect from '../../components/EmpresaSelect.jsx';
import CamposFormato from '../../components/CamposFormato.jsx';
import { codigoDeEmpresa, campoObligatorioVacio } from '../../lib/formato.js';
import { ClipboardList, BookOpen, ListChecks, Rocket, MapPin, Building2, CalendarDays, Hash, UserRound } from 'lucide-react';
import { api } from '../../lib/api.js';
import { ACTIVIDADES } from '../../lib/actividades.js';
import AdminLayout from '../../components/AdminLayout.jsx';
import MaterialEditor, { materialTieneContenido } from '../../components/MaterialEditor.jsx';
import QuestionEditor, { emptyQuestions } from '../../components/QuestionEditor.jsx';
import GenerarPreguntasIA from '../../components/GenerarPreguntasIA.jsx';
import { SectionTitle, Alert, Spinner, IconInput } from '../../components/ui.jsx';

function todayDDMMAAAA() {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function ActividadPicker({ value, onChange }) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {ACTIVIDADES.map((a) => {
        const Icon = a.icon;
        const activo = value === a.value;
        return (
          <button
            type="button"
            key={a.value}
            onClick={() => onChange(a.value)}
            className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left text-sm font-semibold transition ${
              activo
                ? 'border-brand-500 bg-brand-50 text-brand-800 ring-4 ring-brand-100'
                : 'border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <span className={`h-9 w-9 shrink-0 rounded-lg ring-1 grid place-items-center ${a.tone}`}>
              <Icon className="h-5 w-5" />
            </span>
            {a.label}
          </button>
        );
      })}
    </div>
  );
}

export default function SessionCreate() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    formatoCodigo: 'FT-SST-02',
    ciudad: '',
    lugar: '',
    fecha: todayDDMMAAAA(),
    actividadTipo: 'induccion_reinduccion',
    actividadOtraDetalle: '',
    temasTratados: '',
    facilitadorNombre: '',
    empresaId: null,
  });
  const [materialTipo, setMaterialTipo] = useState('texto');
  const [materialPayload, setMaterialPayload] = useState({});
  const [numPreguntas, setNumPreguntas] = useState(5);
  const [preguntas, setPreguntas] = useState(emptyQuestions(5));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [empresaSel, setEmpresaSel] = useState(null);
  const [camposExtra, setCamposExtra] = useState({});
  const codigoEmpresa = codigoDeEmpresa(empresaSel);

  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function cambiarNumPreguntas(n) {
    setNumPreguntas(n);
    setPreguntas(emptyQuestions(n));
  }

  function preguntasValidas() {
    return preguntas.every(
      (p) => p.texto.trim() && p.opciones.every((o) => o.trim())
    );
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError('');

    if (!form.ciudad.trim() || !form.lugar.trim() || !form.fecha.trim()) {
      setError('Ciudad, lugar y fecha son requeridos');
      return;
    }
    const faltante = campoObligatorioVacio(empresaSel?.campos_extra, camposExtra);
    if (faltante) {
      setError(`Completa el campo «${faltante.etiqueta}» que pide ${empresaSel.nombre}`);
      return;
    }
    if (!preguntasValidas()) {
      setError(`Completa el texto y las 4 opciones de las ${numPreguntas} preguntas`);
      return;
    }
    if (!materialTieneContenido(materialTipo, materialPayload)) {
      setError(
        'Falta cargar el material de capacitación (enlace, archivo o texto) — sin esto el trabajador ve una pantalla vacía y nunca puede continuar'
      );
      return;
    }

    setSaving(true);
    try {
      const session = await api.createSession({ ...form, materialTipo, materialPayload, numPreguntas, camposExtra });
      await api.setQuestions(session.id, preguntas);
      navigate(`/admin/sessions/${session.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminLayout title="Nueva capacitación" subtitle="Completa los 3 pasos y comparte el QR" backTo="/admin">
      <form onSubmit={onSubmit} className="mx-auto max-w-4xl space-y-6">
        {/* Paso 1 */}
        <section className="card p-5 sm:p-7">
          <SectionTitle icon={ClipboardList} step={1} title="Datos generales" subtitle="Información del registro de asistencia" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="codigo-formato" className="label">Código de formato</label>
              {codigoEmpresa ? (
                <>
                  <IconInput id="codigo-formato" icon={Hash} value={codigoEmpresa} readOnly aria-describedby="codigo-formato-ayuda" className="input pl-10 bg-slate-50 text-slate-600" />
                  <p id="codigo-formato-ayuda" className="hint mt-1">Lo define el formato de {empresaSel.nombre}.</p>
                </>
              ) : (
                <IconInput id="codigo-formato" icon={Hash} value={form.formatoCodigo} onChange={(e) => set('formatoCodigo', e.target.value)} />
              )}
            </div>
            <div>
              <label className="label">Fecha (DD/MM/AAAA)</label>
              <IconInput icon={CalendarDays} value={form.fecha} onChange={(e) => set('fecha', e.target.value)} />
            </div>
            <div>
              <label className="label">Ciudad</label>
              <IconInput icon={MapPin} placeholder="Ej. Quito" value={form.ciudad} onChange={(e) => set('ciudad', e.target.value)} />
            </div>
            <div>
              <label className="label">Lugar</label>
              <IconInput icon={Building2} placeholder="Ej. Planta principal" value={form.lugar} onChange={(e) => set('lugar', e.target.value)} />
            </div>
          </div>

          <div className="mt-5">
            <label className="label">Actividad realizada</label>
            <ActividadPicker value={form.actividadTipo} onChange={(v) => set('actividadTipo', v)} />
            {form.actividadTipo === 'otra' && (
              <input
                className="input mt-2"
                placeholder="¿Cuál?"
                value={form.actividadOtraDetalle}
                onChange={(e) => set('actividadOtraDetalle', e.target.value)}
              />
            )}
          </div>

          <div className="mt-5">
            <label className="label">Temas tratados</label>
            <textarea
              className="input h-24"
              placeholder="Ej. Uso correcto de EPP, trabajo en altura…"
              value={form.temasTratados}
              onChange={(e) => set('temasTratados', e.target.value)}
            />
          </div>

          <div className="mt-5">
            <label className="label">Técnico en SST / facilitador responsable</label>
            <IconInput icon={UserRound} value={form.facilitadorNombre} onChange={(e) => set('facilitadorNombre', e.target.value)} />
          </div>

          <div className="mt-5">
            <EmpresaSelect
              value={form.empresaId}
              onChange={(v) => {
                set('empresaId', v);
                setCamposExtra({});
              }}
              onEmpresa={setEmpresaSel}
            />
          </div>
          {empresaSel?.campos_extra?.length > 0 && (
            <div className="mt-5">
              <CamposFormato campos={empresaSel.campos_extra} valores={camposExtra} onChange={setCamposExtra} empresa={empresaSel.nombre} />
            </div>
          )}
        </section>

        {/* Paso 2 */}
        <section className="card p-5 sm:p-7">
          <SectionTitle icon={BookOpen} step={2} title="Material de la capacitación" subtitle="Lo que verá el trabajador antes de la evaluación" />
          <MaterialEditor
            materialTipo={materialTipo}
            materialPayload={materialPayload}
            onChange={(tipo, payload) => {
              setMaterialTipo(tipo);
              setMaterialPayload(payload);
            }}
          />
        </section>

        {/* Paso 3 */}
        <section className="card p-5 sm:p-7">
          <SectionTitle icon={ListChecks} step={3} title="Evaluación" subtitle="Preguntas de opción múltiple para validar lo aprendido" />
          <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[5, 10].map((n) => {
              const activo = numPreguntas === n;
              return (
                <button
                  type="button"
                  key={n}
                  onClick={() => !activo && cambiarNumPreguntas(n)}
                  className={`rounded-2xl border-2 p-4 text-left transition ${
                    activo ? 'border-brand-500 bg-brand-50 ring-4 ring-brand-100' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <p className={`text-2xl font-extrabold ${activo ? 'text-brand-700' : 'text-slate-800'}`}>
                    {n} <span className="text-base font-bold">preguntas</span>
                  </p>
                  <p className="text-sm text-slate-500">
                    {n === 10 ? 'Mínimo 70% (7/10) para aprobar' : 'Mínimo 60% (3/5) para aprobar'}
                  </p>
                </button>
              );
            })}
          </div>
          <p className="hint mb-5">
            Si cambias la cantidad después de haber escrito preguntas, el formulario se reinicia en blanco.
          </p>
          <GenerarPreguntasIA
            materialTipo={materialTipo}
            materialPayload={materialPayload}
            temasTratados={form.temasTratados}
            preguntas={preguntas}
            onGeneradas={setPreguntas}
          />
          <QuestionEditor preguntas={preguntas} onChange={setPreguntas} />
        </section>

        {/* Barra de acción */}
        <div className="sticky bottom-4 z-10">
          <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex-1">{error ? <Alert>{error}</Alert> : <p className="text-sm text-slate-500">Revisa los datos y crea tu capacitación. 🚀</p>}</div>
            <button type="submit" disabled={saving} className="btn-primary px-6 py-3">
              {saving ? <Spinner className="h-4 w-4" /> : <Rocket className="h-4 w-4" />}
              {saving ? 'Creando…' : 'Crear capacitación'}
            </button>
          </div>
        </div>
      </form>
    </AdminLayout>
  );
}
