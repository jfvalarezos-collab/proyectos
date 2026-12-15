// Respaldo automático diario de la base de datos.
//
// Cada 24 h (y al arrancar, si el último tiene más de un día) se genera con VACUUM INTO una
// copia completa y consistente en <STORAGE_DIR>/data/respaldos/, y se conservan solo los
// últimos BACKUP_RETENTION_DAYS (14 por defecto). Las cédulas y firmas siguen cifradas
// dentro de la copia.
//
// ⚠ Estas copias viven en el MISMO volumen que la base: protegen contra errores humanos
//   (borrados, cambios por equivocación) pero no contra la pérdida del volumen. Descarga
//   también el respaldo manual (menú "Respaldo de datos") y guárdalo fuera del servidor.
import fs from 'node:fs';
import path from 'node:path';
import db from '../db/db.js';
import { dataDir } from '../config/storage.js';

export const respaldosDir = path.join(dataDir, 'respaldos');
const UN_DIA = 24 * 60 * 60 * 1000;
const PATRON = /^auto-(\d{4}-\d{2}-\d{2})\.db$/;

function retencion() {
  const n = Number(process.env.BACKUP_RETENTION_DAYS);
  return Number.isInteger(n) && n >= 1 && n <= 365 ? n : 14;
}

export function listarRespaldosAuto() {
  if (!fs.existsSync(respaldosDir)) return [];
  return fs
    .readdirSync(respaldosDir)
    .filter((f) => PATRON.test(f))
    .sort()
    .map((f) => ({ archivo: f, bytes: fs.statSync(path.join(respaldosDir, f)).size }));
}

export function crearRespaldoAuto() {
  fs.mkdirSync(respaldosDir, { recursive: true });
  const fecha = new Date().toISOString().slice(0, 10);
  const destino = path.join(respaldosDir, `auto-${fecha}.db`);
  const temporal = `${destino}.tmp`;
  fs.rmSync(temporal, { force: true });
  db.prepare('VACUUM INTO ?').run(temporal);
  fs.renameSync(temporal, destino); // reemplazo atómico: nunca queda un respaldo a medias

  const sobrantes = listarRespaldosAuto().slice(0, -retencion());
  for (const r of sobrantes) fs.rmSync(path.join(respaldosDir, r.archivo), { force: true });
  return destino;
}

function ejecutar() {
  try {
    const destino = crearRespaldoAuto();
    console.log(`Respaldo automático creado: ${path.basename(destino)}`);
  } catch (err) {
    console.error('Falló el respaldo automático:', err.message);
  }
}

export function iniciarRespaldoAutomatico() {
  if (process.env.AUTO_BACKUP === 'off') return;
  const ultimo = listarRespaldosAuto().at(-1);
  const hoy = new Date().toISOString().slice(0, 10);
  if (!ultimo || !ultimo.archivo.includes(hoy)) ejecutar();
  setInterval(ejecutar, UN_DIA).unref();
}
