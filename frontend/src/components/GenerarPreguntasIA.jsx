import { useEffect, useState } from 'react';
import { Sparkles, ChevronDown } from 'lucide-react';
import { api } from '../lib/api.js';
import { materialTieneContenido } from './MaterialEditor.jsx';
import { Alert, Spinner } from './ui.jsx';

const completa = (p) => p.texto.trim() && p.opciones.every((o) => o.trim());

// Genera las preguntas de la evaluación con Claude a partir del material cargado. Las preguntas
// se colocan en el editor para revisarlas: nada se guarda hasta que el facilitador guarda la
// capacitación.
export default function GenerarPreguntasIA({ sessionId, materialTipo, materialPayload, temasTratados, preguntas, onGeneradas }) {
  const [disponible, setDisponible] = useState(null);
  const [notas, setNotas] = useState('');
  const [verNotas, setVerNotas] = useState(false);
  const [generando, setGenerando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [error, setError] = useState('');
  const [listo, setListo] = useState('');

  useEffect(() => {
    api
      .iaEstado()
      .then((r) => setDisponible(r.disponible))
      .catch(() => setDisponible(false));
  }, []);

  const cantidad = preguntas.length;
  const hayPreguntas = preguntas.some(completa);
  const hayMaterial = materialTieneContenido(materialTipo, materialPayload);
  const materialSinLectura = ['video', 'presentacion'].includes(materialTipo);

  async function generar() {
    if (hayPreguntas && !confirmar) return setConfirmar(true);
    setConfirmar(false);
    setError('');
    setListo('');
    setGenerando(true);
    try {
      const r = await api.generarPreguntas({ sessionId, materialTipo, materialPayload, temasTratados, notas, numPreguntas: cantidad });
      onGeneradas(r.preguntas);
      setListo(`Se generaron ${r.preguntas.length} preguntas. Revísalas una por una y corrige lo necesario antes de guardar.`);
    } catch (err) {
      setError(err.message);
      if (/Notas para la IA/.test(err.message)) setVerNotas(true);
    } finally {
      setGenerando(false);
    }
  }

  if (disponible === false) {
    return (
      <p className="mb-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        <Sparkles className="mr-1.5 inline h-4 w-4 text-slate-400" aria-hidden />
        La generación de preguntas con IA no está activada en el servidor. Puedes escribirlas a mano.
      </p>
    );
  }

  return (
    <div className="mb-5 space-y-3 rounded-2xl border border-brand-100 bg-brand-50/50 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-bold text-brand-900">
            <Sparkles className="h-5 w-5 text-brand-600" aria-hidden /> Generar las preguntas con IA
          </p>
          <p className="text-sm text-slate-600">
            Claude lee el material y propone {cantidad} preguntas. Tú las revisas y editas antes de guardar.
          </p>
        </div>
        <button
          type="button"
          onClick={generar}
          disabled={generando || disponible === null || !hayMaterial}
          className="btn-primary shrink-0"
          title={!hayMaterial ? 'Primero carga el material de la capacitación' : undefined}
        >
          {generando ? <Spinner className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
          {generando ? 'Generando…' : `Generar ${cantidad} preguntas`}
        </button>
      </div>

      {!hayMaterial && <p className="hint">Primero carga el material en el paso anterior.</p>}
      {materialSinLectura && hayMaterial && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
          La IA no puede ver videos ni enlaces externos: escribe en "Notas para la IA" un resumen de lo que se enseña.
        </p>
      )}

      <button
        type="button"
        onClick={() => setVerNotas((v) => !v)}
        className="flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline"
        aria-expanded={verNotas}
      >
        <ChevronDown className={`h-4 w-4 transition-transform ${verNotas ? 'rotate-180' : ''}`} aria-hidden />
        Notas para la IA (opcional)
      </button>
      {verNotas && (
        <div>
          <label htmlFor="notas-ia" className="sr-only">Notas para la IA</label>
          <textarea
            id="notas-ia"
            className="input h-28"
            maxLength={20000}
            placeholder="Ej.: puntos clave que quieres evaluar, o un resumen del video. También puedes pedir un enfoque: «preguntas sobre qué hacer ante un derrame»."
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
          />
        </div>
      )}

      {generando && (
        <p className="flex items-center gap-2 text-sm text-brand-800" role="status">
          <Spinner className="h-4 w-4" /> Claude está leyendo el material. Puede tardar hasta un minuto…
        </p>
      )}
      {confirmar && (
        <Alert tone="warning">
          <span className="block">Ya tienes preguntas escritas. Si generas nuevas, se reemplazarán.</span>
          <span className="mt-2 flex gap-2">
            <button type="button" className="btn-secondary py-1.5" onClick={() => setConfirmar(false)}>Cancelar</button>
            <button type="button" className="btn-primary py-1.5" onClick={generar}>Reemplazar y generar</button>
          </span>
        </Alert>
      )}
      {error && <Alert>{error}</Alert>}
      {listo && <Alert tone="success">{listo}</Alert>}
    </div>
  );
}
