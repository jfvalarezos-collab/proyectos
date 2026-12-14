import { useState } from 'react';
import { Send, RotateCcw, Target } from 'lucide-react';
import { api } from '../../lib/api.js';
import { Spinner } from '../../components/ui.jsx';

const LETRAS = ['A', 'B', 'C', 'D'];

export default function Quiz({ session, qrToken, participantToken, onAprobado, onBloqueado }) {
  const totalPreguntas = session.questions.length;
  const umbralPct = totalPreguntas === 10 ? 70 : 60;
  const [respuestas, setRespuestas] = useState(Array(session.questions.length).fill(null));
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState('');

  const respondidas = respuestas.filter((r) => r !== null).length;
  const todasRespondidas = respondidas === totalPreguntas;

  function selectAnswer(qIndex, oIndex) {
    setRespuestas((prev) => prev.map((r, i) => (i === qIndex ? oIndex : r)));
  }

  function reintentar() {
    setRespuestas(Array(session.questions.length).fill(null));
    setResultado(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function enviar() {
    setEnviando(true);
    setError('');
    try {
      const data = await api.quizAttempt(qrToken, participantToken, respuestas);
      if (data.aprobado) {
        onAprobado({ aciertos: data.aciertos, totalPreguntas: data.totalPreguntas });
        return;
      }
      if (data.bloqueado) {
        onBloqueado();
        return;
      }
      setResultado(data);
    } catch (err) {
      if (err.status === 403 && err.data?.bloqueado) {
        onBloqueado();
      } else {
        setError(err.message);
      }
    } finally {
      setEnviando(false);
    }
  }

  if (resultado) {
    const pct = Math.round((resultado.aciertos / resultado.totalPreguntas) * 100);
    return (
      <div className="space-y-5 py-2 text-center">
        <div className="relative mx-auto h-28 w-28 animate-pop">
          <svg viewBox="0 0 36 36" className="h-28 w-28 -rotate-90">
            <circle cx="18" cy="18" r="15.9" fill="none" stroke="#fef3c7" strokeWidth="3.5" />
            <circle
              cx="18"
              cy="18"
              r="15.9"
              fill="none"
              stroke="#f59e0b"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={`${pct} 100`}
            />
          </svg>
          <div className="absolute inset-0 grid place-items-center">
            <p className="text-2xl font-extrabold text-amber-600">
              {resultado.aciertos}/{resultado.totalPreguntas}
            </p>
          </div>
        </div>
        <div>
          <p className="text-lg font-extrabold text-slate-900">¡Casi lo logras! 💪</p>
          <p className="mt-1 text-sm text-slate-600">
            Necesitas al menos el {resultado.totalPreguntas === 10 ? 70 : 60}% para aprobar.
          </p>
        </div>
        <div className="flex justify-center gap-1.5">
          {Array.from({ length: 3 }, (_, i) => (
            <span
              key={i}
              className={`h-2.5 w-8 rounded-full ${i < resultado.intentosRestantes ? 'bg-brand-500' : 'bg-slate-200'}`}
            />
          ))}
        </div>
        <p className="text-sm font-semibold text-slate-700">
          Te queda{resultado.intentosRestantes === 1 ? '' : 'n'} {resultado.intentosRestantes} intento
          {resultado.intentosRestantes === 1 ? '' : 's'}
        </p>
        <button onClick={reintentar} className="btn-primary w-full py-3.5 text-base">
          <RotateCcw className="h-5 w-5" /> Intentar de nuevo
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-brand-600">Paso 2 de 5</p>
        <h2 className="text-lg font-extrabold text-slate-900">¡Hora de demostrar lo aprendido! 🧠</h2>
        <div className="mt-2 flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">
          <Target className="h-4 w-4 shrink-0" />
          Responde las {totalPreguntas} preguntas · mínimo {umbralPct}% para aprobar
        </div>
      </div>

      {/* Progreso pegado arriba mientras responde */}
      <div className="sticky top-0 z-10 -mx-5 bg-white/95 px-5 py-2 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-500 transition-all duration-500"
              style={{ width: `${(respondidas / totalPreguntas) * 100}%` }}
            />
          </div>
          <span className="text-xs font-bold text-slate-600">
            {respondidas}/{totalPreguntas}
          </span>
        </div>
      </div>

      {session.questions.map((q, qIndex) => (
        <div key={q.id}>
          <p className="mb-3 flex gap-2 font-bold text-slate-900">
            <span
              className={`h-7 w-7 shrink-0 rounded-lg grid place-items-center text-xs font-extrabold transition ${
                respuestas[qIndex] !== null ? 'bg-emerald-500 text-white' : 'bg-brand-600 text-white'
              }`}
            >
              {qIndex + 1}
            </span>
            <span className="pt-0.5">{q.texto}</span>
          </p>
          <div className="space-y-2">
            {q.opciones.map((o, oIndex) => {
              const activo = respuestas[qIndex] === oIndex;
              return (
                <label
                  key={oIndex}
                  className={`flex items-center gap-3 rounded-xl border-2 px-3 py-3 cursor-pointer transition active:scale-[.99] ${
                    activo
                      ? 'border-brand-500 bg-brand-50 shadow-sm'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name={`q-${qIndex}`}
                    checked={activo}
                    onChange={() => selectAnswer(qIndex, oIndex)}
                  />
                  <span
                    className={`h-8 w-8 shrink-0 rounded-lg grid place-items-center text-sm font-extrabold transition ${
                      activo ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {LETRAS[oIndex] ?? oIndex + 1}
                  </span>
                  <span className={`text-sm ${activo ? 'font-semibold text-brand-900' : 'text-slate-700'}`}>{o}</span>
                </label>
              );
            })}
          </div>
        </div>
      ))}

      {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{error}</p>}

      <button disabled={!todasRespondidas || enviando} onClick={enviar} className="btn-primary w-full py-3.5 text-base">
        {enviando ? <Spinner className="h-5 w-5" /> : <Send className="h-5 w-5" />}
        {enviando
          ? 'Enviando…'
          : todasRespondidas
          ? 'Enviar respuestas'
          : `Faltan ${totalPreguntas - respondidas} pregunta${totalPreguntas - respondidas === 1 ? '' : 's'}`}
      </button>
    </div>
  );
}
