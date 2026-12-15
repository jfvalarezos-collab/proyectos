// Validaciones compartidas del backend. El frontend valida lo mismo para dar una mejor
// experiencia, pero la validación que vale es esta: cualquiera puede llamar la API directo.

export const LIMITES = {
  nombre: 120,
  cargo: 120,
  participantToken: 100,
  // La firma es un PNG recortado en base64; incluso en pantallas de alta densidad queda muy
  // por debajo de esto.
  firmaPng: 1_500_000,
  textoCorto: 200,
  textoLargo: 5000,
  materialTexto: 100_000,
};

// --- Usuarios ---
export const PASSWORD_MIN = 10;
export const BCRYPT_COST = 12;

export function usuarioValido(usuario) {
  return typeof usuario === 'string' && /^[a-zA-Z0-9._-]{3,40}$/.test(usuario);
}

export function passwordValida(password) {
  return typeof password === 'string' && password.length >= PASSWORD_MIN && password.length <= 128;
}

export function textoValido(valor, max) {
  return typeof valor === 'string' && valor.trim().length > 0 && valor.length <= max;
}

// Para textos opcionales: acepta vacío, solo controla tipo y largo.
export function largoValido(valor, max) {
  return typeof valor === 'string' && valor.length <= max;
}

export function participantTokenValido(token) {
  return typeof token === 'string' && /^[\w-]{8,100}$/.test(token);
}

// Solo enlaces web reales: bloquea javascript:, data:, file:, etc., que en un <iframe> o
// <a> podrían ejecutar código en el navegador del trabajador.
export function urlWebValida(url) {
  if (typeof url !== 'string' || url.length > 2000) return false;
  try {
    const u = new URL(url.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

// Archivos propios: deben ser rutas a /uploads/<nombre-generado>, nunca rutas externas ni
// con "../".
export function urlArchivoPropioValida(url) {
  return typeof url === 'string' && /^\/uploads\/[\w-]+\.[a-z0-9]{2,5}$/i.test(url);
}

const TIPOS_MATERIAL = new Set(['video', 'presentacion', 'texto', 'imagenes']);

// Devuelve un mensaje de error, o null si el material es válido.
export function validarMaterial(tipo, payload) {
  if (tipo !== undefined && !TIPOS_MATERIAL.has(tipo)) return 'Tipo de material no válido';
  if (payload === undefined) return null;
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    return 'Material de capacitación con formato inválido';
  }
  if (payload.url !== undefined && payload.url !== '' && !urlWebValida(payload.url)) {
    return 'El enlace del material debe empezar con https:// (o http://)';
  }
  if (payload.archivoUrl !== undefined && payload.archivoUrl !== '' && !urlArchivoPropioValida(payload.archivoUrl)) {
    return 'Archivo de material no válido';
  }
  if (payload.documentoUrl !== undefined && payload.documentoUrl !== '' && !urlArchivoPropioValida(payload.documentoUrl)) {
    return 'Documento de material no válido';
  }
  if (payload.nombreOriginal !== undefined && !textoValido(String(payload.nombreOriginal), 200)) {
    return 'Nombre de archivo no válido';
  }
  if (payload.imagenes !== undefined) {
    if (!Array.isArray(payload.imagenes) || payload.imagenes.length > 200) return 'Lista de imágenes no válida';
    if (!payload.imagenes.every(urlArchivoPropioValida)) return 'Imagen de material no válida';
  }
  if (payload.texto !== undefined && (typeof payload.texto !== 'string' || payload.texto.length > LIMITES.materialTexto)) {
    return `El texto del material no puede superar ${LIMITES.materialTexto.toLocaleString('es')} caracteres`;
  }
  for (const campo of ['duracionEstimadaMin', 'segundosPorDiapositiva']) {
    const v = payload[campo];
    if (v !== undefined && v !== null && v !== '' && v !== 0 && !(Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 600)) {
      return 'Duración del material no válida';
    }
  }
  return null;
}

// Campos de texto de la cabecera de una sesión (crear/editar). Solo valida los presentes.
export function validarCamposSesion(b) {
  const cortos = ['formatoCodigo', 'ciudad', 'lugar', 'fecha', 'actividadTipo', 'actividadOtraDetalle', 'facilitadorNombre'];
  for (const campo of cortos) {
    const v = b[campo];
    if (v !== undefined && v !== null && (typeof v !== 'string' || v.length > LIMITES.textoCorto)) {
      return `El campo ${campo} no es válido (máximo ${LIMITES.textoCorto} caracteres)`;
    }
  }
  const t = b.temasTratados;
  if (t !== undefined && t !== null && (typeof t !== 'string' || t.length > LIMITES.textoLargo)) {
    return `Los temas tratados no pueden superar ${LIMITES.textoLargo} caracteres`;
  }
  return null;
}
