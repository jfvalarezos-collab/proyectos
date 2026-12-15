// Generación automática de preguntas de evaluación con la API de Claude (Anthropic).
//
// La clave vive SOLO en el servidor (ANTHROPIC_API_KEY en las variables de entorno); el navegador
// nunca la ve. Las preguntas generadas NO se guardan solas: vuelven al editor para que el
// facilitador las revise, corrija y recién entonces guarde la capacitación.
//
// Qué se le envía a Claude según el material:
//   - PDF (documento subido o PowerPoint/Word ya convertido) → el PDF completo.
//   - Diapositivas en imágenes sin PDF → hasta 20 imágenes.
//   - Texto escrito → el texto.
//   - Video o enlace (YouTube, Canva…) → Claude no puede verlos: se usan los temas tratados y las
//     notas que escriba el facilitador.
import fs from 'node:fs';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { uploadsDir } from '../config/storage.js';

export const MODELO = process.env.ANTHROPIC_MODEL || 'claude-opus-5-5';
const MAX_PDF_BYTES = 30 * 1024 * 1024; // límite de la API: 32 MB por petición
const MAX_IMAGENES = 20;
const MIN_TEXTO_SIN_ARCHIVO = 150;

let clienteInyectado = null;
// Solo para pruebas automáticas: permite simular la respuesta de Claude sin gastar créditos.
export function _usarClienteDePrueba(c) {
  clienteInyectado = c;
}

export function iaDisponible() {
  return !!(clienteInyectado || process.env.ANTHROPIC_API_KEY);
}

function errorVisible(mensaje, status = 400) {
  const e = new Error(mensaje);
  e.expose = true;
  e.status = status;
  return e;
}

// Ruta en disco de un archivo propio (/uploads/<nombre>), sin permitir salir de la carpeta.
function rutaUpload(url) {
  if (typeof url !== 'string' || !/^\/uploads\/[\w-]+\.[a-z0-9]{2,5}$/.test(url)) return null;
  const ruta = path.join(uploadsDir, path.basename(url));
  return fs.existsSync(ruta) ? ruta : null;
}

const MEDIA_IMAGEN = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

// Arma los bloques de contenido para Claude a partir del material de la capacitación.
export function construirContenido({ materialTipo, materialPayload = {}, temasTratados = '', notas = '' }) {
  const bloques = [];
  const p = materialPayload || {};
  let fuente = null;

  const pdfUrl = p.documentoUrl || (/\.pdf$/i.test(p.archivoUrl || '') ? p.archivoUrl : null);
  const pdf = pdfUrl && rutaUpload(pdfUrl);
  if (pdf) {
    if (fs.statSync(pdf).size > MAX_PDF_BYTES) {
      throw errorVisible('El documento es demasiado grande para generar preguntas automáticamente (máximo 30 MB). Escribe las preguntas a mano o resume el contenido en "Notas".');
    }
    bloques.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: fs.readFileSync(pdf).toString('base64') } });
    fuente = 'documento';
  } else if (Array.isArray(p.imagenes) && p.imagenes.length) {
    for (const url of p.imagenes.slice(0, MAX_IMAGENES)) {
      const ruta = rutaUpload(url);
      const media = ruta && MEDIA_IMAGEN[path.extname(ruta).toLowerCase()];
      if (media) bloques.push({ type: 'image', source: { type: 'base64', media_type: media, data: fs.readFileSync(ruta).toString('base64') } });
    }
    if (bloques.length) fuente = 'imagenes';
  }

  const texto = materialTipo === 'texto' ? String(p.texto ?? '').trim() : '';
  const extra = [
    temasTratados?.trim() && `Temas tratados: ${temasTratados.trim()}`,
    texto && `Contenido de la capacitación:\n${texto}`,
    notas?.trim() && `Notas del facilitador:\n${notas.trim()}`,
  ]
    .filter(Boolean)
    .join('\n\n');
  if (texto) fuente = fuente ?? 'texto';

  if (!fuente && extra.length < MIN_TEXTO_SIN_ARCHIVO) {
    throw errorVisible(
      'Claude no puede ver videos ni páginas externas (YouTube, Canva, Prezi…). Escribe en "Notas para la IA" un resumen de lo que se enseña (al menos unas líneas) y vuelve a intentar.'
    );
  }
  if (!fuente) fuente = 'notas';
  return { bloques, extra, fuente };
}

const SISTEMA = `Eres un especialista en Seguridad y Salud en el Trabajo (SST) en Ecuador que prepara evaluaciones breves para trabajadores al final de una capacitación.

Escribe preguntas de opción múltiple en español neutro, claras para trabajadores operativos (lenguaje sencillo, sin tecnicismos innecesarios). Reglas:
- Cada pregunta evalúa una idea importante del material (procedimientos, riesgos, medidas de control, uso de EPP, qué hacer ante una emergencia). Evita preguntas de memoria trivial (fechas, nombres de autores, números de diapositiva).
- Basa todo exclusivamente en el material proporcionado. No inventes normas ni datos que no estén en él.
- Exactamente 4 opciones por pregunta y una sola correcta. Las incorrectas deben ser plausibles pero claramente erróneas según el material.
- No uses "todas las anteriores", "ninguna de las anteriores" ni opciones que dependan de otras.
- Opciones de largo parecido entre sí; la correcta no debe ser siempre la más larga.
- Enunciados de máximo 200 caracteres y opciones de máximo 120.
- Incluye en "explicacion" una frase corta que justifique la respuesta correcta según el material.`;

function esquema() {
  return {
    type: 'object',
    properties: {
      preguntas: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            texto: { type: 'string' },
            opciones: { type: 'array', items: { type: 'string' } },
            respuestaCorrecta: { type: 'integer' },
            explicacion: { type: 'string' },
          },
          required: ['texto', 'opciones', 'respuestaCorrecta', 'explicacion'],
          additionalProperties: false,
        },
      },
    },
    required: ['preguntas'],
    additionalProperties: false,
  };
}

// Valida y normaliza la salida del modelo; descarta preguntas mal formadas.
export function normalizarPreguntas(datos, cantidad) {
  const lista = Array.isArray(datos?.preguntas) ? datos.preguntas : [];
  const limpias = [];
  for (const q of lista) {
    const texto = String(q?.texto ?? '').trim().slice(0, 1000);
    const opciones = Array.isArray(q?.opciones) ? q.opciones.map((o) => String(o ?? '').trim().slice(0, 500)) : [];
    const r = Number(q?.respuestaCorrecta);
    if (!texto || opciones.length !== 4 || opciones.some((o) => !o) || !Number.isInteger(r) || r < 0 || r > 3) continue;
    if (new Set(opciones.map((o) => o.toLowerCase())).size !== 4) continue;
    limpias.push({ texto, opciones, respuestaCorrecta: r, explicacion: String(q?.explicacion ?? '').trim().slice(0, 500) });
  }
  return limpias.slice(0, cantidad);
}

// Reparte la posición de la respuesta correcta (los modelos tienden a repetir la misma letra).
export function mezclarOpciones(preguntas, aleatorio = Math.random) {
  return preguntas.map((q) => {
    const orden = [0, 1, 2, 3];
    for (let i = orden.length - 1; i > 0; i--) {
      const j = Math.floor(aleatorio() * (i + 1));
      [orden[i], orden[j]] = [orden[j], orden[i]];
    }
    return { ...q, opciones: orden.map((i) => q.opciones[i]), respuestaCorrecta: orden.indexOf(q.respuestaCorrecta) };
  });
}

function cliente() {
  if (clienteInyectado) return clienteInyectado;
  if (!process.env.ANTHROPIC_API_KEY) {
    throw errorVisible('La generación con IA no está configurada en el servidor (falta ANTHROPIC_API_KEY). Avísale al responsable técnico.', 503);
  }
  // timeout: un documento largo puede tardar; maxRetries: el SDK reintenta errores transitorios.
  return new Anthropic({ timeout: 180_000, maxRetries: 2 });
}

// Llamada genérica a Claude con salida JSON estructurada y errores traducidos para el usuario.
export async function pedirJson({ sistema, contenido, esquema: schema, effort = 'medium' }) {
  let respuesta;
  try {
    respuesta = await cliente().beta.messages.create({
      model: MODELO,
      max_tokens: 16000,
      // Si el filtro de seguridad rechazara la petición, el servidor la reintenta con otro modelo.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort, format: { type: 'json_schema', schema } },
      system: sistema,
      messages: [{ role: 'user', content: contenido }],
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      throw Object.assign(errorVisible('La clave de la API de Claude no es válida o no tiene permisos. Avísale al responsable técnico.', 503), { cause: err });
    }
    if (err instanceof Anthropic.RateLimitError) {
      throw Object.assign(errorVisible('El servicio de IA está ocupado en este momento. Intenta de nuevo en un minuto.', 429), { cause: err });
    }
    if (err instanceof Anthropic.BadRequestError) {
      throw Object.assign(errorVisible('Claude no pudo leer este material (puede estar protegido o ser demasiado extenso). Prueba con "Notas para la IA".', 400), { cause: err });
    }
    if (err instanceof Anthropic.APIError) {
      throw Object.assign(errorVisible('El servicio de IA no respondió correctamente. Intenta de nuevo en unos minutos.', 502), { cause: err });
    }
    throw err;
  }

  if (respuesta.stop_reason === 'refusal') {
    throw errorVisible('La IA no pudo procesar esta solicitud. Hazlo de forma manual.', 422);
  }
  if (respuesta.stop_reason === 'max_tokens') {
    throw errorVisible('El material es demasiado extenso para procesarlo de una vez. Resume el contenido en "Notas para la IA".', 422);
  }
  const textoJson = respuesta.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  try {
    return { datos: JSON.parse(textoJson), modelo: respuesta.model, uso: respuesta.usage };
  } catch {
    throw errorVisible('La IA devolvió una respuesta incompleta. Intenta de nuevo.', 502);
  }
}

export async function generarPreguntas({ materialTipo, materialPayload, temasTratados, notas, cantidad }) {
  const { bloques, extra, fuente } = construirContenido({ materialTipo, materialPayload, temasTratados, notas });
  const pedido =
    `${extra ? `${extra}\n\n` : ''}Genera exactamente ${cantidad} preguntas de evaluación a partir de ` +
    (fuente === 'documento' ? 'el documento adjunto.' : fuente === 'imagenes' ? 'las diapositivas adjuntas.' : 'la información anterior.');

  const { datos, modelo, uso } = await pedirJson({ sistema: SISTEMA, contenido: [...bloques, { type: 'text', text: pedido }], esquema: esquema() });
  const preguntas = mezclarOpciones(normalizarPreguntas(datos, cantidad));
  if (preguntas.length < cantidad) {
    throw errorVisible(`La IA solo pudo generar ${preguntas.length} de ${cantidad} preguntas válidas. Intenta de nuevo o complétalas a mano.`, 422);
  }
  return { preguntas, fuente, modelo, uso };
}
