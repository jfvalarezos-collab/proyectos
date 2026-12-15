import { CheckCircle2, Circle } from 'lucide-react';

const LETRAS = ['A', 'B', 'C', 'D'];

function emptyQuestion() {
  return { texto: '', opciones: ['', '', '', ''], respuestaCorrecta: 0 };
}

export function emptyQuestions(count = 5) {
  return Array.from({ length: count }, emptyQuestion);
}

function preguntaCompleta(p) {
  return p.texto.trim() && p.opciones.every((o) => o.trim());
}

export default function QuestionEditor({ preguntas, onChange }) {
  function updateQuestion(index, patch) {
    const next = preguntas.map((p, i) => (i === index ? { ...p, ...patch } : p));
    onChange(next);
  }

  function updateOption(qIndex, oIndex, value) {
    const opciones = preguntas[qIndex].opciones.map((o, i) => (i === oIndex ? value : o));
    updateQuestion(qIndex, { opciones });
  }

  const completas = preguntas.filter(preguntaCompleta).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-brand-600 transition-all duration-300"
            style={{ width: `${(completas / preguntas.length) * 100}%` }}
          />
        </div>
        <span className="text-xs font-semibold text-slate-500">
          {completas}/{preguntas.length} listas
        </span>
      </div>

      {preguntas.map((p, qIndex) => {
        const lista = preguntaCompleta(p);
        return (
          <div
            key={qIndex}
            className={`rounded-2xl border p-4 sm:p-5 transition ${
              lista ? 'border-emerald-200 bg-emerald-50/30' : 'border-slate-200 bg-slate-50/50'
            }`}
          >
            <div className="flex items-center gap-3 mb-3">
              <span
                className={`h-8 w-8 shrink-0 rounded-lg grid place-items-center text-sm font-extrabold ${
                  lista ? 'bg-emerald-500 text-white' : 'bg-brand-600 text-white'
                }`}
              >
                {qIndex + 1}
              </span>
              <input
                className="input"
                placeholder="Escribe la pregunta…"
                value={p.texto}
                onChange={(e) => updateQuestion(qIndex, { texto: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {p.opciones.map((o, oIndex) => {
                const correcta = Number(p.respuestaCorrecta) === oIndex;
                return (
                  <div
                    key={oIndex}
                    className={`flex items-center gap-2 rounded-xl border bg-white pl-2 pr-1 transition ${
                      correcta ? 'border-emerald-400 ring-2 ring-emerald-100' : 'border-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => updateQuestion(qIndex, { respuestaCorrecta: oIndex })}
                      title="Marcar como respuesta correcta"
                      className={`flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-bold ${
                        correcta ? 'text-emerald-600' : 'text-slate-400 hover:text-slate-600'
                      }`}
                    >
                      {correcta ? <CheckCircle2 className="h-5 w-5" /> : <Circle className="h-5 w-5" />}
                      {LETRAS[oIndex]}
                    </button>
                    <input
                      className="flex-1 min-w-0 bg-transparent py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
                      placeholder={`Opción ${LETRAS[oIndex]}`}
                      value={o}
                      onChange={(e) => updateOption(qIndex, oIndex, e.target.value)}
                    />
                  </div>
                );
              })}
            </div>
            {p.explicacion && (
              <p className="mt-2 rounded-lg bg-white px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200">
                <span className="font-semibold text-slate-700">Por qué es la correcta (según la IA):</span> {p.explicacion}
              </p>
            )}
            <p className="hint mt-2">Toca el círculo de la opción correcta (queda en verde).</p>
          </div>
        );
      })}
    </div>
  );
}
