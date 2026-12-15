import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Printer,
  Sparkles,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Lightbulb,
  ClipboardList,
  BarChart3,
  Users,
  Target,
} from 'lucide-react';
import AdminLayout from '../../components/AdminLayout.jsx';
import { Alert, Spinner } from '../../components/ui.jsx';
import { api } from '../../lib/api.js';
import { useAuth, permisos } from '../../lib/auth.jsx';
import { getActividad } from '../../lib/actividades.js';

const UMBRAL_DIFICIL = 40; // % de error desde el que una pregunta se destaca

function fechaHora(iso) {
  const d = new Date(iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`);
  return d.toLocaleString('es-EC', { dateStyle: 'short', timeStyle: 'short' });
}

// Bloque del informe: tarjeta en pantalla, sección sin cortes al imprimir.
function Seccion({ icon: Icon, titulo, descripcion, children, partible = false }) {
  return (
    <section className={`card p-5 sm:p-6 print:rounded-none print:border-0 print:border-t print:border-slate-300 print:p-0 print:pt-4 print:shadow-none ${partible ? '' : 'break-inside-avoid'}`}>
      <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 break-after-avoid">
        <Icon className="h-5 w-5 text-brand-600 print:hidden" aria-hidden />
        {titulo}
      </h2>
      {descripcion && <p className="mt-0.5 text-sm text-slate-500">{descripcion}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

// Tabla equivalente de cada gráfico (accesibilidad): oculta al imprimir, donde las etiquetas bastan.
function VerComoTabla({ columnas, filas, resumen }) {
  return (
    <details className="mt-4 text-sm print:hidden">
      <summary className="cursor-pointer font-semibold text-brand-700 hover:underline">Ver como tabla</summary>
      <table className="mt-2 w-full text-left text-sm">
        <caption className="sr-only">{resumen}</caption>
        <thead className="text-slate-500">
          <tr>{columnas.map((c) => <th key={c} scope="col" className="border-b border-slate-200 py-1.5 pr-3 font-semibold">{c}</th>)}</tr>
        </thead>
        <tbody className="tabular-nums text-slate-700">
          {filas.map((f, i) => (
            <tr key={i}>{f.map((v, j) => <td key={j} className="border-b border-slate-100 py-1.5 pr-3">{v}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

function Indicador({ valor, etiqueta, detalle }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 break-inside-avoid">
      <p className="text-sm font-medium text-slate-600">{etiqueta}</p>
      <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">{valor}</p>
      {detalle && <p className="mt-0.5 text-xs text-slate-500">{detalle}</p>}
    </div>
  );
}

function Embudo({ p }) {
  const etapas = [
    ['Ingresaron al material', p.empezaron],
    ['Terminaron el material', p.terminaron],
    ['Rindieron la evaluación', p.rindieron],
    ['Aprobaron', p.aprobados],
    ['Firmaron el registro', p.registrados],
  ];
  const base = Math.max(p.empezaron, 1);
  return (
    <>
      <ul className="space-y-2.5">
        {etapas.map(([nombre, n]) => {
          const ancho = (n / base) * 100;
          return (
            <li key={nombre} className="grid grid-cols-[9.5rem_1fr] items-center gap-3 sm:grid-cols-[12rem_1fr]" title={`${nombre}: ${n}`}>
              <span className="text-sm text-slate-700">{nombre}</span>
              <span className="flex items-center gap-2">
                <span className="h-5 rounded-r bg-brand-600" style={{ width: `${Math.max(ancho, n > 0 ? 1.5 : 0)}%` }} aria-hidden />
                <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-slate-900">
                  {n}
                  <span className="ml-1 font-normal text-slate-500">({Math.round((n / base) * 100)}%)</span>
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <VerComoTabla
        resumen="Participación por etapa"
        columnas={['Etapa', 'Personas', '% de quienes ingresaron']}
        filas={etapas.map(([e, n]) => [e, n, `${Math.round((n / base) * 100)}%`])}
      />
    </>
  );
}

function Distribucion({ notas }) {
  const max = Math.max(...notas.distribucion.map((d) => d.personas), 1);
  const ALTO = 140;
  return (
    <>
      <div className="flex items-end gap-1.5" style={{ height: ALTO + 48 }} role="img" aria-label={`Distribución de notas finales sobre ${notas.total}. Mínimo para aprobar: ${notas.minimo}.`}>
        {notas.distribucion.map((d) => {
          const aprueba = d.aciertos >= notas.minimo;
          return (
            <div key={d.aciertos} className="flex flex-1 flex-col items-center justify-end" title={`${d.aciertos}/${notas.total}: ${d.personas} persona(s)`}>
              <span className="mb-1 text-xs font-semibold tabular-nums text-slate-700">{d.personas > 0 ? d.personas : ''}</span>
              <span
                className={`w-full max-w-[2.75rem] rounded-t ${aprueba ? 'bg-brand-600' : 'bg-brand-200'}`}
                style={{ height: d.personas ? Math.max((d.personas / max) * ALTO, 4) : 0 }}
              />
              <span className={`mt-1.5 w-full border-t pt-1 text-center text-xs tabular-nums ${d.aciertos === notas.minimo ? 'border-slate-900 font-bold text-slate-900' : 'border-slate-200 text-slate-500'}`}>
                {d.aciertos}
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
        <span>Aciertos sobre {notas.total} (nota final de cada persona)</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-brand-600" aria-hidden /> Aprueba ({notas.minimo} o más)</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-brand-200" aria-hidden /> No alcanza el mínimo</span>
      </p>
      <VerComoTabla
        resumen="Distribución de notas finales"
        columnas={['Aciertos', 'Personas', 'Resultado']}
        filas={notas.distribucion.map((d) => [`${d.aciertos}/${notas.total}`, d.personas, d.aciertos >= notas.minimo ? 'Aprueba' : 'No alcanza'])}
      />
    </>
  );
}

function PreguntasFalladas({ preguntas }) {
  const ordenadas = [...preguntas].sort((a, b) => b.errorPct - a.errorPct || a.numero - b.numero);
  if (!preguntas.some((q) => q.respondidas > 0)) {
    return <p className="text-sm text-slate-500">Aún no hay respuestas para analizar.</p>;
  }
  return (
    <>
      <ol className="space-y-4">
        {ordenadas.map((q) => {
          const dificil = q.errorPct >= UMBRAL_DIFICIL;
          return (
            <li key={q.numero} className="break-inside-avoid">
              <p className="text-sm text-slate-800">
                <span className="font-bold">Pregunta {q.numero}.</span> {q.texto}
              </p>
              <div className="mt-1.5 flex items-center gap-2" title={`${q.errores} de ${q.respondidas} respuestas incorrectas`}>
                <span className="relative h-3.5 flex-1 rounded-sm bg-slate-100">
                  <span
                    className={`absolute inset-y-0 left-0 rounded-sm ${dificil ? 'bg-safety-600' : 'bg-brand-600'}`}
                    style={{ width: `${q.errorPct}%` }}
                  />
                </span>
                <span className={`flex w-28 shrink-0 items-center gap-1 text-sm tabular-nums ${dificil ? 'font-bold text-safety-700' : 'text-slate-700'}`}>
                  {dificil && <AlertTriangle className="h-4 w-4" aria-hidden />}
                  {q.errorPct}% error
                </span>
              </div>
              {q.distractor && q.errores > 0 && (
                <p className="mt-1 text-xs text-slate-600">
                  Respuesta incorrecta más elegida: «{q.distractor.texto}» ({q.distractor.veces} {q.distractor.veces === 1 ? 'vez' : 'veces'}). Correcta: «{q.respuestaCorrecta}».
                </p>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-600">
        <AlertTriangle className="h-3.5 w-3.5 text-safety-700" aria-hidden />
        En naranja: {UMBRAL_DIFICIL}% o más de respuestas incorrectas (contando todos los intentos).
      </p>
      <VerComoTabla
        resumen="Porcentaje de error por pregunta"
        columnas={['Pregunta', 'Respuestas', 'Incorrectas', '% error']}
        filas={ordenadas.map((q) => [q.numero, q.respondidas, q.errores, `${q.errorPct}%`])}
      />
    </>
  );
}

// Lista editable: el facilitador puede ajustar la redacción antes de imprimir.
function ListaEditable({ items, onChange, etiqueta }) {
  return (
    <ul className="space-y-2">
      {items.map((t, i) => (
        <li key={`${i}-${t.slice(0, 20)}`} className="flex gap-2 text-sm leading-relaxed text-slate-800 break-inside-avoid">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" aria-hidden />
          <span
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-label={`${etiqueta} ${i + 1} (editable)`}
            className="flex-1 rounded px-1 -mx-1 outline-none hover:bg-slate-50 focus:bg-brand-50 focus:ring-2 focus:ring-brand-200 print:hover:bg-transparent"
            onBlur={(e) => onChange(items.map((x, j) => (j === i ? e.currentTarget.textContent.trim() : x)).filter(Boolean))}
          >
            {t}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function Informe() {
  const { id } = useParams();
  const { user } = useAuth();
  const puedeIA = permisos(user).editarCapacitaciones;
  const [inf, setInf] = useState(null);
  const [error, setError] = useState('');
  const [texto, setTexto] = useState(null); // { conclusiones, recomendaciones, origen }
  const [redactando, setRedactando] = useState(false);
  const [errorIA, setErrorIA] = useState('');

  useEffect(() => {
    api
      .getInforme(id)
      .then((r) => {
        setInf(r);
        setTexto({ ...r.conclusiones, origen: 'reglas' });
      })
      .catch((e) => setError(e.message));
  }, [id]);

  async function redactarConIA() {
    setErrorIA('');
    setRedactando(true);
    try {
      const r = await api.redactarInformeIA(id);
      setTexto({ ...r, origen: 'ia' });
    } catch (e) {
      setErrorIA(e.message);
    } finally {
      setRedactando(false);
    }
  }

  if (!inf) {
    return (
      <AdminLayout title="Informe de la capacitación" backTo={`/admin/sessions/${id}`}>
        {error ? <Alert>{error}</Alert> : <div className="flex items-center gap-3 text-slate-500"><Spinner /> Calculando el informe…</div>}
      </AdminLayout>
    );
  }

  const c = inf.capacitacion;
  const p = inf.participacion;
  const n = inf.notas;
  const actividad = c.actividad === 'otra' && c.actividadOtra ? c.actividadOtra : getActividad(c.actividad).label;
  const tasa = p.rindieron ? Math.round((p.aprobados / p.rindieron) * 100) : null;
  const datosCap = [
    ['Tema', c.temas || '—'],
    ['Actividad', actividad],
    ['Fecha', c.fecha || '—'],
    ['Lugar', [c.lugar, c.ciudad].filter(Boolean).join(', ') || '—'],
    ['Facilitador', c.facilitador || '—'],
    ...(c.empresa ? [['Empresa', c.empresa]] : []),
  ];

  return (
    <AdminLayout
      title="Informe de la capacitación"
      subtitle={c.temas}
      backTo={`/admin/sessions/${id}`}
      actions={
        <button type="button" onClick={() => window.print()} className="btn-primary">
          <Printer className="h-4 w-4" />
          <span className="hidden sm:inline">Descargar PDF</span>
        </button>
      }
    >
      <div className="space-y-5 print:space-y-6 print:text-[11pt]">
        <p className="text-sm text-slate-600 print:hidden">
          Para obtener el PDF pulsa <strong>Descargar PDF</strong> y elige <strong>Guardar como PDF</strong> como destino. Puedes corregir el texto de las conclusiones antes de hacerlo.
        </p>

        {/* Encabezado del documento */}
        <header className="card p-5 sm:p-6 break-inside-avoid print:rounded-none print:border-0 print:border-b-2 print:border-brand-900 print:p-0 print:pb-3 print:shadow-none">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-4">
              {c.logoUrl && <img src={c.logoUrl} alt={c.empresa ? `Logo de ${c.empresa}` : 'Logo de la empresa'} className="max-h-14 max-w-[9rem] object-contain" />}
              <div>
              <p className="text-sm font-semibold text-brand-700">Informe de resultados de capacitación SST</p>
              <h1 className="mt-0.5 text-xl font-extrabold text-slate-900 sm:text-2xl">{c.temas || 'Capacitación'}</h1>
              </div>
            </div>
            <p className="text-right text-xs text-slate-500">
              {c.formatoCodigo && <span className="block font-semibold text-slate-700">{c.formatoCodigo}</span>}
              {c.formatoVersion && <span className="block">Versión {c.formatoVersion}</span>}
              Generado: {fechaHora(inf.generadoEn)}
            </p>
          </div>
          <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2 print:grid-cols-3">
            {datosCap.map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs font-medium text-slate-500">{k}</dt>
                <dd className="font-semibold text-slate-800">{v}</dd>
              </div>
            ))}
          </dl>
        </header>

        {inf.advertencias.map((a) => (
          <Alert key={a} tone="warning">{a}</Alert>
        ))}

        {/* Indicadores principales */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:grid-cols-4">
          <Indicador valor={tasa === null ? '—' : `${tasa}%`} etiqueta="Aprobación" detalle={`${p.aprobados} de ${p.rindieron} evaluados`} />
          <Indicador valor={n.promedioFinal === null ? '—' : `${n.promedioFinal}/${n.total}`} etiqueta="Nota promedio final" detalle={n.promedioPrimerIntento === null ? null : `Primer intento: ${n.promedioPrimerIntento}/${n.total}`} />
          <Indicador valor={p.rindieron ? `${n.aprobadosPrimerIntentoPct}%` : '—'} etiqueta="Aprobó al primer intento" />
          <Indicador valor={n.intentosPromedio ?? '—'} etiqueta="Intentos promedio" detalle="Entre quienes terminaron" />
        </div>

        <div className="grid gap-5 lg:grid-cols-2 print:grid-cols-1">
          <Seccion icon={Users} titulo="Participación" descripcion="Cuántas personas avanzaron en cada etapa.">
            {p.empezaron === 0 ? (
              <p className="text-sm text-slate-500">Todavía nadie ha ingresado. Comparte el código QR para empezar.</p>
            ) : (
              <>
                <Embudo p={p} />
                <ul className="mt-4 flex flex-wrap gap-2 text-sm">
                  <li className="badge bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"><CheckCircle2 className="h-4 w-4" aria-hidden /> {p.aprobados} aprobados</li>
                  <li className="badge bg-rose-50 text-rose-800 ring-1 ring-rose-200"><XCircle className="h-4 w-4" aria-hidden /> {p.reprobados} reprobados (3 intentos)</li>
                  <li className="badge bg-slate-100 text-slate-700 ring-1 ring-slate-200"><Clock className="h-4 w-4" aria-hidden /> {p.enCurso} con intentos pendientes</li>
                </ul>
              </>
            )}
          </Seccion>

          <Seccion icon={BarChart3} titulo="Distribución de notas" descripcion="Nota final de cada persona evaluada.">
            {p.rindieron === 0 ? <p className="text-sm text-slate-500">Aún nadie ha rendido la evaluación.</p> : <Distribucion notas={n} />}
          </Seccion>
        </div>

        <Seccion icon={Target} partible titulo="Preguntas más falladas" descripcion="Ordenadas de mayor a menor porcentaje de respuestas incorrectas.">
          <PreguntasFalladas preguntas={inf.preguntas} />
        </Seccion>

        <Seccion icon={Lightbulb} partible titulo="Conclusiones y recomendaciones">
          <div className="mb-4 flex flex-col gap-3 rounded-xl bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
            <p className="text-sm text-slate-600">
              {texto.origen === 'ia' ? 'Redactadas por IA a partir de las cifras (sin datos personales). Revísalas antes de imprimir.' : 'Generadas automáticamente a partir de las cifras.'} Haz clic en un texto para corregirlo.
            </p>
            <div className="flex shrink-0 gap-2">
              {texto.origen === 'ia' && (
                <button type="button" className="btn-secondary py-2" onClick={() => setTexto({ ...inf.conclusiones, origen: 'reglas' })}>
                  <RotateCcw className="h-4 w-4" /> Automáticas
                </button>
              )}
              {puedeIA && inf.iaDisponible && p.rindieron > 0 && (
                <button type="button" className="btn-primary py-2" onClick={redactarConIA} disabled={redactando}>
                  {redactando ? <Spinner className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                  {redactando ? 'Redactando…' : 'Redactar con IA'}
                </button>
              )}
            </div>
          </div>
          {errorIA && <div className="mb-4 print:hidden"><Alert>{errorIA}</Alert></div>}
          <div className="grid gap-6 md:grid-cols-2 print:grid-cols-1 print:gap-4">
            <div>
              <h3 className="mb-2 text-sm font-bold text-slate-900">Conclusiones</h3>
              <ListaEditable etiqueta="Conclusión" items={texto.conclusiones} onChange={(l) => setTexto((t) => ({ ...t, conclusiones: l }))} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-bold text-slate-900">Recomendaciones</h3>
              <ListaEditable etiqueta="Recomendación" items={texto.recomendaciones} onChange={(l) => setTexto((t) => ({ ...t, recomendaciones: l }))} />
            </div>
          </div>
        </Seccion>

        <Seccion icon={ClipboardList} partible titulo={`Personas aprobadas y registradas (${inf.aprobados.length})`} descripcion="Quienes no aprueban no llegan a registrarse, por eso aquí solo constan aprobados.">
          {inf.aprobados.length === 0 ? (
            <p className="text-sm text-slate-500">Todavía no hay personas registradas.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th scope="col" className="border-b border-slate-200 py-2 pr-3 font-semibold">Nº</th>
                    <th scope="col" className="border-b border-slate-200 py-2 pr-3 font-semibold">Nombre</th>
                    <th scope="col" className="border-b border-slate-200 py-2 pr-3 font-semibold">Cargo</th>
                    <th scope="col" className="border-b border-slate-200 py-2 pr-3 text-right font-semibold">Nota</th>
                    <th scope="col" className="border-b border-slate-200 py-2 text-right font-semibold">Intentos</th>
                  </tr>
                </thead>
                <tbody className="text-slate-800">
                  {inf.aprobados.map((a, i) => (
                    <tr key={i} className="break-inside-avoid">
                      <td className="border-b border-slate-100 py-2 pr-3 tabular-nums text-slate-500">{i + 1}</td>
                      <td className="border-b border-slate-100 py-2 pr-3 font-medium">{a.nombre}</td>
                      <td className="border-b border-slate-100 py-2 pr-3">{a.cargo}</td>
                      <td className="border-b border-slate-100 py-2 pr-3 text-right tabular-nums">{a.aciertos}/{n.total}</td>
                      <td className="border-b border-slate-100 py-2 text-right tabular-nums">{a.intentos ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-6 hidden text-xs text-slate-500 print:block">
            Documento generado por el sistema de capacitaciones SST. No contiene números de cédula ni firmas de los participantes.
          </p>
        </Seccion>
      </div>
    </AdminLayout>
  );
}
