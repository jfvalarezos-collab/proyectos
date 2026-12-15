import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import db from '../db/db.js';
import { registrar } from '../services/audit.service.js';

const router = Router();

// Descarga un respaldo COMPLETO de la base de datos, para abrirlo con un cliente como
// Navicat/DB Browser y guardar copias fuera de esta computadora.
//
// La base trabaja en modo WAL: los cambios recientes viven en app.db-wal hasta que SQLite
// los consolida en app.db. Antes se descargaba app.db tal cual, así que el respaldo podía
// quedar sin los datos más nuevos. VACUUM INTO genera, desde la conexión abierta, un archivo
// único y consistente con todo (incluido lo que está en el WAL).
router.get('/', (req, res, next) => {
  const tmpPath = path.join(os.tmpdir(), `respaldo-sst-${randomUUID()}.db`);
  try {
    db.prepare('VACUUM INTO ?').run(tmpPath);
  } catch (err) {
    fs.rm(tmpPath, { force: true }, () => {});
    return next(err);
  }

  registrar(req, 'respaldo.descargar', { entidad: 'database' });
  const fecha = new Date().toISOString().slice(0, 10);
  res.download(tmpPath, `respaldo-sst-${fecha}.db`, (err) => {
    // El archivo temporal contiene todos los datos: se borra siempre, haya o no error.
    fs.rm(tmpPath, { force: true }, () => {});
    if (err && !res.headersSent) next(err);
  });
});

export default router;
