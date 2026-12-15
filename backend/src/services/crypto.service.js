// Cifrado de datos personales sensibles (cédula y firma) con AES-256-GCM.
//
// La clave vive SOLO en la variable de entorno DATA_ENCRYPTION_KEY (32 bytes en base64 o
// 64 caracteres hex), nunca en el código ni en la base de datos. Así, si alguien obtiene el
// archivo app.db o un respaldo, no puede leer cédulas ni firmas sin la clave.
//
// ⚠ Si se pierde la clave, los datos cifrados NO se pueden recuperar. Guárdala en un lugar
//   seguro (gestor de contraseñas) además de en las variables de Railway.
//
// Formato guardado: "enc:v1:<iv base64>:<tag base64>:<datos base64>". Los valores sin ese
// prefijo se consideran texto plano (registros anteriores al cifrado) y se leen tal cual.
import crypto from 'node:crypto';

const PREFIJO = 'enc:v1:';
let clave = null;
let avisado = false;

function cargarClave() {
  if (clave) return clave;
  const raw = process.env.DATA_ENCRYPTION_KEY?.trim();
  if (!raw) return null;
  const buf = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
  if (buf.length !== 32) {
    throw new Error('DATA_ENCRYPTION_KEY debe tener 32 bytes (64 caracteres hex o 44 en base64)');
  }
  clave = buf;
  return clave;
}

export function cifradoActivo() {
  return !!cargarClave();
}

export function avisarSiNoHayClave() {
  if (!cifradoActivo() && !avisado) {
    avisado = true;
    console.warn(
      '⚠ DATA_ENCRYPTION_KEY no está definida: las cédulas y firmas nuevas se guardarán SIN cifrar. ' +
        'Genera una con: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64\'))"'
    );
  }
}

export function estaCifrado(valor) {
  return typeof valor === 'string' && valor.startsWith(PREFIJO);
}

export function cifrar(texto) {
  if (texto === null || texto === undefined || estaCifrado(texto)) return texto;
  const k = cargarClave();
  if (!k) return texto;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', k, iv);
  const datos = Buffer.concat([cipher.update(String(texto), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIJO}${iv.toString('base64')}:${tag.toString('base64')}:${datos.toString('base64')}`;
}

export function descifrar(valor) {
  if (!estaCifrado(valor)) return valor;
  const k = cargarClave();
  if (!k) throw new Error('Hay datos cifrados pero falta DATA_ENCRYPTION_KEY en el servidor');
  const [ivB64, tagB64, datosB64] = valor.slice(PREFIJO.length).split(':');
  const decipher = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(datosB64, 'base64')), decipher.final()]).toString('utf8');
}

// Asistente tal como se guarda → asistente con cédula y firma legibles.
export function descifrarAsistente(row) {
  if (!row) return row;
  return {
    ...row,
    cedula: descifrar(row.cedula),
    ...(row.firma_png !== undefined ? { firma_png: descifrar(row.firma_png) } : {}),
  };
}

// Cédula parcialmente oculta para listados en pantalla: 17******65.
export function enmascararCedula(cedula) {
  const c = String(cedula ?? '');
  return c.length >= 6 ? `${c.slice(0, 2)}${'*'.repeat(c.length - 4)}${c.slice(-2)}` : c;
}
