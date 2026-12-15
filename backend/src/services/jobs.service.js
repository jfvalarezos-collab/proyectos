// Cola de trabajos en segundo plano para conversiones pesadas (videos, documentos largos).
// Así la subida responde enseguida y el panel consulta el avance, en vez de dejar una petición
// HTTP abierta varios minutos (que el proxy de Railway podría cortar).
//
// Es en memoria y procesa de a uno, a propósito: el servidor tiene una sola instancia y
// comprimir dos videos a la vez lo saturaría. Si el servidor se reinicia, los trabajos en curso
// se pierden y el administrador tiene que volver a subir el archivo.
import { randomUUID } from 'node:crypto';

const trabajos = new Map();
const cola = [];
let ocupado = false;
const UNA_HORA = 60 * 60 * 1000;

export function crearTrabajo(userId, tarea) {
  const id = randomUUID();
  const t = { id, userId, estado: 'en_cola', etapa: 'En cola…', progreso: 0, resultado: null, error: null, creado: Date.now() };
  trabajos.set(id, t);
  cola.push({ t, tarea });
  procesar();
  return t;
}

async function procesar() {
  if (ocupado) return;
  const siguiente = cola.shift();
  if (!siguiente) return;
  ocupado = true;
  const { t, tarea } = siguiente;
  t.estado = 'procesando';
  const actualizar = (etapa, progreso) => {
    if (etapa) t.etapa = etapa;
    if (progreso !== undefined) t.progreso = progreso;
  };
  try {
    t.resultado = await tarea(actualizar);
    t.estado = 'listo';
    t.progreso = 100;
    t.etapa = 'Listo';
  } catch (err) {
    console.error('Falló la conversión de material:', err.message, err.cause?.message?.slice(-500) ?? '');
    t.estado = 'error';
    t.error = err.expose ? err.message : 'No se pudo procesar el archivo.';
  } finally {
    ocupado = false;
    setImmediate(procesar);
  }
}

export function obtenerTrabajo(id) {
  return trabajos.get(id) ?? null;
}

export function enCola() {
  return cola.length + (ocupado ? 1 : 0);
}

// Limpieza de trabajos terminados hace más de una hora.
setInterval(() => {
  const limite = Date.now() - UNA_HORA;
  for (const [id, t] of trabajos) if (t.creado < limite && t.estado !== 'procesando' && t.estado !== 'en_cola') trabajos.delete(id);
}, 10 * 60 * 1000).unref();
