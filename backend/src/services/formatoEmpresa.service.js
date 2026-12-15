// Formato propio de cada empresa para el registro de asistencia (punto 4): logo, código,
// versión, fecha del formato, título, sistema de gestión y campos adicionales.
//
// Cada capacitación guarda una COPIA del formato vigente al crearse (formato_snapshot): si la
// empresa cambia de versión, los registros antiguos siguen saliendo con la versión con que se
// hicieron. Sin copia (capacitaciones anteriores o sin empresa) se usa el formato genérico.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { uploadsDir } from '../config/storage.js';
import { textoValido, largoValido } from './validation.js';

export const FORMATO_GENERICO = {
  codigo: 'FT-SST-02',
  version: '001',
  fecha: '',
  titulo: 'FORMATO DE REGISTRO DE ASISTENCIA A CAPACITACION Y ENTRENAMIENTO',
  sistema: 'Sistema de Gestión de la Seguridad Y Salud en el Trabajo',
  logoUrl: '',
  campos: [],
};
export const MAX_CAMPOS = 8;
const FECHA = /^(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])\/\d{4}$/;
const LOGO_URL = /^\/uploads\/[\w-]+\.(png|jpe?g)$/;

const parse = (s, def) => {
  try {
    return s ? JSON.parse(s) : def;
  } catch {
    return def;
  }
};

// Fila de empresas → objeto de formato (solo con lo que la empresa configuró).
export function formatoDeEmpresa(e) {
  if (!e) return null;
  return {
    codigo: e.formato_codigo || '',
    version: e.formato_version || '',
    fecha: e.formato_fecha || '',
    titulo: e.formato_titulo || '',
    sistema: e.formato_sistema || '',
    logoUrl: e.logo_url || '',
    campos: parse(e.campos_extra, []),
  };
}

export function empresaTieneFormato(e) {
  const f = formatoDeEmpresa(e);
  return !!f && !!(f.codigo || f.version || f.fecha || f.titulo || f.sistema || f.logoUrl || f.campos.length);
}

// Copia que se guarda en la capacitación: lo configurado por la empresa sobre el genérico.
export function copiaFormato(e) {
  if (!empresaTieneFormato(e)) return null;
  const f = formatoDeEmpresa(e);
  return {
    codigo: f.codigo || FORMATO_GENERICO.codigo,
    version: f.version || FORMATO_GENERICO.version,
    fecha: f.fecha,
    titulo: f.titulo || FORMATO_GENERICO.titulo,
    sistema: f.sistema || FORMATO_GENERICO.sistema,
    logoUrl: f.logoUrl,
    campos: f.campos,
    empresa: e.nombre,
    copiadoEn: new Date().toISOString(),
  };
}

// Formato con que se imprime una capacitación.
export function formatoDeSesion(session) {
  const copia = parse(session.formato_snapshot, null);
  if (copia) return { ...FORMATO_GENERICO, ...copia, personalizado: true };
  return { ...FORMATO_GENERICO, codigo: session.formato_codigo || FORMATO_GENERICO.codigo, personalizado: false };
}

// Valida lo que envía el administrador. Devuelve { error } o { valores } con columnas de BD.
export function validarFormatoEmpresa(b) {
  const valores = {};
  const texto = (campo, columna, max, nombre) => {
    if (b[campo] === undefined) return null;
    const v = String(b[campo] ?? '').trim();
    if (!largoValido(v, max)) return `${nombre} no puede superar ${max} caracteres`;
    valores[columna] = v;
    return null;
  };
  const err =
    texto('formatoCodigo', 'formato_codigo', 30, 'El código del formato') ||
    texto('formatoVersion', 'formato_version', 10, 'La versión') ||
    texto('formatoTitulo', 'formato_titulo', 150, 'El título del formato') ||
    texto('formatoSistema', 'formato_sistema', 150, 'El sistema de gestión');
  if (err) return { error: err };

  if (b.formatoFecha !== undefined) {
    const f = String(b.formatoFecha ?? '').trim();
    if (f && !FECHA.test(f)) return { error: 'La fecha del formato debe tener el formato DD/MM/AAAA' };
    valores.formato_fecha = f;
  }
  if (b.logoUrl !== undefined) {
    const l = String(b.logoUrl ?? '').trim();
    if (l && (!LOGO_URL.test(l) || !fs.existsSync(path.join(uploadsDir, path.basename(l))))) {
      return { error: 'El logo no es válido: súbelo de nuevo' };
    }
    valores.logo_url = l;
  }
  if (b.campos !== undefined) {
    if (!Array.isArray(b.campos) || b.campos.length > MAX_CAMPOS) {
      return { error: `Puedes definir hasta ${MAX_CAMPOS} campos adicionales` };
    }
    const campos = [];
    const etiquetas = new Set();
    for (const c of b.campos) {
      const etiqueta = String(c?.etiqueta ?? '').trim();
      const tipo = c?.tipo === 'fijo' ? 'fijo' : c?.tipo === 'capacitacion' ? 'capacitacion' : null;
      if (!etiqueta || !textoValido(etiqueta, 60)) return { error: 'Cada campo adicional necesita un nombre de hasta 60 caracteres' };
      if (!tipo) return { error: `Elige el tipo del campo «${etiqueta}»` };
      if (etiquetas.has(etiqueta.toLowerCase())) return { error: `El campo «${etiqueta}» está repetido` };
      etiquetas.add(etiqueta.toLowerCase());
      const valor = String(c?.valor ?? '').trim();
      if (tipo === 'fijo' && (!valor || !textoValido(valor, 200))) {
        return { error: `El campo fijo «${etiqueta}» necesita un valor de hasta 200 caracteres` };
      }
      const id = /^[\w-]{1,40}$/.test(String(c?.id ?? '')) ? String(c.id) : randomUUID().slice(0, 8);
      campos.push(tipo === 'fijo' ? { id, etiqueta, tipo, valor } : { id, etiqueta, tipo, obligatorio: !!c?.obligatorio });
    }
    valores.campos_extra = JSON.stringify(campos);
  }
  return { valores };
}

// Valores de los campos "por capacitación" que llena el facilitador. Devuelve { error } o { valores }.
export function validarValoresCampos(formato, valores) {
  const campos = (formato?.campos ?? []).filter((c) => c.tipo === 'capacitacion');
  const entrada = valores && typeof valores === 'object' && !Array.isArray(valores) ? valores : {};
  const limpios = {};
  for (const c of campos) {
    const v = String(entrada[c.id] ?? '').trim();
    if (!largoValido(v, 200)) return { error: `«${c.etiqueta}» no puede superar 200 caracteres` };
    if (c.obligatorio && !v) return { error: `Completa el campo «${c.etiqueta}»` };
    if (v) limpios[c.id] = v;
  }
  return { valores: limpios };
}

// Ancho y alto de un PNG o JPG leyendo su cabecera (para mantener la proporción del logo).
export function medidasImagen(ruta) {
  const b = fs.readFileSync(ruta);
  if (b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') {
    return { ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20), extension: 'png' };
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) return null;
      const marca = b[i + 1];
      const largo = b.readUInt16BE(i + 2);
      // SOF0..SOF15 salvo DHT (C4), JPG (C8) y DAC (CC)
      if (marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca)) {
        return { alto: b.readUInt16BE(i + 5), ancho: b.readUInt16BE(i + 7), extension: 'jpeg' };
      }
      i += 2 + largo;
    }
  }
  return null;
}
