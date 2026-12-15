// Informe de resultados de una capacitación: participación, notas, preguntas más falladas y
// conclusiones automáticas. Solo lectura; no expone cédulas ni firmas (minimización, LOPDP).
import db from '../db/db.js';
import { descifrarAsistente } from './crypto.service.js';
import { formatoDeSesion } from './formatoEmpresa.service.js';

const MAX_INTENTOS = 3;
const minimoCorrectas = (n) => (n === 10 ? 7 : 3);
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);
const redondear1 = (x) => Math.round(x * 10) / 10;

export function calcularInforme(sessionId) {
  const session = db
    .prepare(
      `SELECT s.*, e.nombre AS empresa_nombre, u.nombre AS creado_por_nombre
       FROM sessions s LEFT JOIN empresas e ON e.id = s.empresa_id LEFT JOIN users u ON u.id = s.created_by
       WHERE s.id = ?`
    )
    .get(sessionId);
  if (!session) return null;

  const preguntas = db
    .prepare('SELECT orden, texto, opciones, respuesta_correcta FROM questions WHERE session_id = ? ORDER BY orden')
    .all(sessionId)
    .map((q) => ({ ...q, opciones: JSON.parse(q.opciones || '[]') }));
  const total = preguntas.length || session.num_preguntas;
  const minimo = minimoCorrectas(total);

  const progreso = db.prepare('SELECT participant_token, viewed FROM content_progress WHERE session_id = ?').all(sessionId);
  const intentos = db
    .prepare('SELECT participant_token, intento_numero, respuestas, aciertos, aprobado, created_at FROM quiz_attempts WHERE session_id = ? ORDER BY participant_token, intento_numero')
    .all(sessionId)
    .map((a) => ({ ...a, respuestas: safeJson(a.respuestas) }));
  const asistentes = db
    .prepare('SELECT id, participant_token, nombre, cedula, cargo, firma_png, aciertos_aprobados, created_at FROM attendees WHERE session_id = ? ORDER BY created_at')
    .all(sessionId)
    .map(descifrarAsistente);

  // --- Participación por persona (token anónimo del navegador) ---
  const porPersona = new Map();
  for (const a of intentos) {
    if (!porPersona.has(a.participant_token)) porPersona.set(a.participant_token, []);
    porPersona.get(a.participant_token).push(a);
  }
  const personas = [...porPersona.values()].map((lista) => {
    const ultimo = lista[lista.length - 1];
    const aprobo = lista.some((x) => x.aprobado);
    return {
      intentos: lista.length,
      primero: lista[0].aciertos,
      final: aprobo ? lista.find((x) => x.aprobado).aciertos : ultimo.aciertos,
      aprobo,
      reprobo: !aprobo && lista.length >= MAX_INTENTOS,
      aprobadoPrimerIntento: !!lista[0].aprobado,
    };
  });

  const empezaron = new Set([...progreso.map((p) => p.participant_token), ...porPersona.keys()]).size;
  const terminaron = new Set([...progreso.filter((p) => p.viewed).map((p) => p.participant_token), ...porPersona.keys()]).size;
  const rindieron = personas.length;
  const aprobados = personas.filter((p) => p.aprobo).length;
  const reprobados = personas.filter((p) => p.reprobo).length;
  const enCurso = rindieron - aprobados - reprobados;
  const registrados = asistentes.length;
  const finalizados = personas.filter((p) => p.aprobo || p.reprobo);

  const promedio = (arr) => (arr.length ? redondear1(arr.reduce((s, x) => s + x, 0) / arr.length) : null);
  const notas = {
    total,
    minimo,
    promedioPrimerIntento: promedio(personas.map((p) => p.primero)),
    promedioFinal: promedio(personas.map((p) => p.final)),
    aprobadosPrimerIntentoPct: pct(personas.filter((p) => p.aprobadoPrimerIntento).length, rindieron),
    intentosPromedio: promedio(finalizados.map((p) => p.intentos)),
    distribucion: Array.from({ length: total + 1 }, (_, n) => ({ aciertos: n, personas: personas.filter((p) => p.final === n).length })),
  };

  // --- Preguntas: % de error sobre todas las respuestas dadas ---
  const intentosValidos = intentos.filter((a) => Array.isArray(a.respuestas) && a.respuestas.length === preguntas.length);
  const porPregunta = preguntas.map((q, i) => {
    const conteo = [0, 0, 0, 0];
    for (const a of intentosValidos) {
      const r = Number(a.respuestas[i]);
      if (r >= 0 && r <= 3) conteo[r]++;
    }
    const respondidas = conteo.reduce((s, x) => s + x, 0);
    const errores = respondidas - conteo[q.respuesta_correcta];
    let distractor = null;
    conteo.forEach((c, j) => {
      if (j !== q.respuesta_correcta && c > 0 && (!distractor || c > distractor.veces)) distractor = { opcion: j, texto: q.opciones[j], veces: c };
    });
    return {
      numero: i + 1,
      texto: q.texto,
      respuestaCorrecta: q.opciones[q.respuesta_correcta] ?? '',
      respondidas,
      errores,
      errorPct: pct(errores, respondidas),
      distractor,
    };
  });

  const intentosPorToken = new Map([...porPersona].map(([t, l]) => [t, l.length]));
  const aprobadosLista = asistentes.map((a) => ({
    nombre: a.nombre,
    cargo: a.cargo,
    aciertos: a.aciertos_aprobados,
    intentos: intentosPorToken.get(a.participant_token) ?? null,
    registradoEn: a.created_at,
  }));

  const participacion = { empezaron, terminaron, rindieron, aprobados, reprobados, enCurso, registrados };
  const advertencias = [];
  if (intentosValidos.length < intentos.length) {
    advertencias.push(
      `${intentos.length - intentosValidos.length} ${uno(intentos.length - intentosValidos.length, 'intento se hizo', 'intentos se hicieron')} con una versión anterior de la evaluación y no se cuentan en el análisis por pregunta.`
    );
  }
  if (rindieron > 0 && rindieron < 5) {
    advertencias.push('Con menos de 5 personas evaluadas los porcentajes son poco representativos.');
  }

  return {
    capacitacion: {
      id: session.id,
      temas: session.temas_tratados,
      actividad: session.actividad_tipo,
      actividadOtra: session.actividad_otra_detalle,
      fecha: session.fecha,
      ciudad: session.ciudad,
      lugar: session.lugar,
      facilitador: session.facilitador_nombre,
      empresa: session.empresa_nombre ?? null,
      formatoCodigo: formatoDeSesion(session).codigo,
      formatoVersion: formatoDeSesion(session).personalizado ? formatoDeSesion(session).version : null,
      logoUrl: formatoDeSesion(session).personalizado ? formatoDeSesion(session).logoUrl || null : null,
    },
    participacion,
    notas,
    preguntas: porPregunta,
    aprobados: aprobadosLista,
    advertencias,
    conclusiones: conclusionesAutomaticas({ participacion, notas, preguntas: porPregunta }),
    generadoEn: new Date().toISOString(),
  };
}

function safeJson(s) {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

const uno = (n, singular, plural) => (n === 1 ? singular : plural);
const corto = (t, n = 90) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

// Conclusiones y recomendaciones por reglas: gratis, inmediatas y reproducibles.
export function conclusionesAutomaticas({ participacion: p, notas, preguntas }) {
  const conclusiones = [];
  const recomendaciones = [];

  if (p.empezaron === 0) {
    conclusiones.push('Todavía nadie ha ingresado a esta capacitación.');
    recomendaciones.push('Comparte el código QR o el enlace con los participantes.');
    return { conclusiones, recomendaciones };
  }
  if (p.rindieron === 0) {
    conclusiones.push(`${p.empezaron} ${uno(p.empezaron, 'persona ingresó', 'personas ingresaron')}, pero nadie ha rendido la evaluación todavía.`);
    return { conclusiones, recomendaciones };
  }

  const tasa = pct(p.aprobados, p.rindieron);
  const nivel = tasa >= 90 ? 'muy buena' : tasa >= 70 ? 'aceptable' : 'baja';
  conclusiones.push(`Aprobó el ${tasa}% de quienes rindieron la evaluación (${p.aprobados} de ${p.rindieron}): una tasa de aprobación ${nivel}.`);
  if (notas.promedioFinal !== null) {
    conclusiones.push(
      `La nota promedio final fue ${notas.promedioFinal}/${notas.total} (primer intento: ${notas.promedioPrimerIntento}/${notas.total}). El ${notas.aprobadosPrimerIntentoPct}% aprobó al primer intento.`
    );
  }
  if (tasa < 70) {
    recomendaciones.push('Repite la capacitación o refuerza el material antes de la próxima sesión: menos del 70% aprobó.');
  }
  if (notas.aprobadosPrimerIntentoPct < 60 && p.aprobados > 0) {
    recomendaciones.push('Muchos aprobaron solo tras reintentar: revisa que el material explique con claridad los temas evaluados.');
  }

  const dificiles = preguntas.filter((q) => q.respondidas > 0 && q.errorPct >= 40).sort((a, b) => b.errorPct - a.errorPct);
  if (dificiles.length) {
    for (const q of dificiles.slice(0, 3)) {
      const confusion = q.distractor ? ` La respuesta incorrecta más elegida fue «${corto(q.distractor.texto, 70)}».` : '';
      conclusiones.push(`La pregunta ${q.numero} («${corto(q.texto)}») tuvo ${q.errorPct}% de respuestas incorrectas.${confusion}`);
    }
    const nums = dificiles.slice(0, 3).map((q) => q.numero).join(', ');
    recomendaciones.push(`Refuerza en la próxima charla ${uno(Math.min(dificiles.length, 3), 'el tema de la pregunta', 'los temas de las preguntas')} ${nums}, aclarando la confusión más frecuente.`);
    const muyAltas = dificiles.filter((q) => q.errorPct >= 70);
    if (muyAltas.length) {
      recomendaciones.push(
        `Verifica la redacción y la respuesta marcada como correcta de ${uno(muyAltas.length, 'la pregunta', 'las preguntas')} ${muyAltas.map((q) => q.numero).join(', ')}: un error tan alto a veces indica una pregunta confusa o mal configurada.`
      );
    }
  } else {
    conclusiones.push('Ninguna pregunta superó el 40% de respuestas incorrectas: los temas se comprendieron de forma pareja.');
  }

  const abandonaron = p.empezaron - p.terminaron;
  if (abandonaron > 0 && pct(abandonaron, p.empezaron) >= 20) {
    conclusiones.push(`${abandonaron} de ${p.empezaron} personas no ${uno(abandonaron, 'terminó', 'terminaron')} de ver el material.`);
    recomendaciones.push('Considera acortar el material o dividirlo: una parte importante no lo terminó.');
  }
  if (p.reprobados > 0) {
    conclusiones.push(`${p.reprobados} ${uno(p.reprobados, 'persona agotó', 'personas agotaron')} los 3 intentos sin aprobar.`);
    recomendaciones.push('Programa una reinducción presencial para quienes no aprobaron; no quedan registrados en el listado de asistencia.');
  }
  const sinRegistro = p.aprobados - p.registrados;
  if (sinRegistro > 0) {
    recomendaciones.push(uno(sinRegistro, '1 persona aprobó pero no completó el registro con firma: recuérdale terminarlo.', `${sinRegistro} personas aprobaron pero no completaron el registro con firma: recuérdales terminarlo.`));
  }
  if (!recomendaciones.length) {
    recomendaciones.push('Mantén el material y la evaluación actuales: los resultados son buenos.');
  }
  return { conclusiones, recomendaciones };
}

// Redacción de conclusiones con Claude a partir de las cifras agregadas del informe.
// Solo se envían números y el texto de las preguntas: ningún nombre, cédula ni firma.
const SISTEMA_INFORME = `Eres un especialista en Seguridad y Salud en el Trabajo (SST) en Ecuador que redacta la sección de conclusiones de un informe de capacitación para la gerencia y el comité paritario.

Escribe en español neutro, en tono profesional y concreto. Reglas:
- Usa solo las cifras entregadas; no inventes datos, normas ni causas que no se desprendan de ellas.
- Conclusiones: 3 a 5 frases que interpreten los resultados (nivel de comprensión, temas débiles, participación).
- Recomendaciones: 3 a 5 acciones concretas y realizables para el responsable de SST (qué reforzar, a quién, cómo).
- Si hay pocas personas evaluadas, dilo y modera las conclusiones.
- Cada frase de máximo 300 caracteres, sin viñetas ni numeración dentro del texto.`;

export function resumenParaIA(inf) {
  const c = inf.capacitacion;
  return {
    capacitacion: { temas: c.temas, actividad: c.actividad === 'otra' ? c.actividadOtra : c.actividad, fecha: c.fecha, empresa: c.empresa },
    participacion: inf.participacion,
    notas: { ...inf.notas, distribucion: inf.notas.distribucion.filter((d) => d.personas > 0) },
    preguntas: inf.preguntas.map((q) => ({
      numero: q.numero,
      pregunta: q.texto,
      respuestaCorrecta: q.respuestaCorrecta,
      porcentajeError: q.errorPct,
      respondidas: q.respondidas,
      respuestaIncorrectaMasElegida: q.distractor?.texto ?? null,
    })),
    advertencias: inf.advertencias,
  };
}

export async function redactarConclusionesIA(inf, pedirJson) {
  const esquema = {
    type: 'object',
    properties: {
      conclusiones: { type: 'array', items: { type: 'string' } },
      recomendaciones: { type: 'array', items: { type: 'string' } },
    },
    required: ['conclusiones', 'recomendaciones'],
    additionalProperties: false,
  };
  const { datos, uso } = await pedirJson({
    sistema: SISTEMA_INFORME,
    contenido: [{ type: 'text', text: `Resultados de la capacitación (JSON):\n${JSON.stringify(resumenParaIA(inf), null, 2)}\n\nRedacta las conclusiones y recomendaciones.` }],
    esquema,
    effort: 'low',
  });
  const limpiar = (l) => (Array.isArray(l) ? l.map((t) => String(t ?? '').trim().slice(0, 600)).filter(Boolean).slice(0, 8) : []);
  const r = { conclusiones: limpiar(datos?.conclusiones), recomendaciones: limpiar(datos?.recomendaciones) };
  if (!r.conclusiones.length || !r.recomendaciones.length) {
    const e = new Error('La IA no devolvió conclusiones utilizables. Intenta de nuevo.');
    e.expose = true;
    e.status = 502;
    throw e;
  }
  return { ...r, uso };
}
