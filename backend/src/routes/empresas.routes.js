import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import db from '../db/db.js';
import { requireRole } from '../middleware/requireAdmin.js';
import { textoValido, largoValido } from '../services/validation.js';
import { registrar } from '../services/audit.service.js';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { uploadsDir } from '../config/storage.js';
import { firmaValida, leerCabecera } from '../services/materialConvert.service.js';
import { validarFormatoEmpresa, medidasImagen } from '../services/formatoEmpresa.service.js';

// Empresas cliente. Todos los roles del panel pueden listarlas (para elegirla al crear o
// filtrar capacitaciones); solo el administrador las crea o modifica.
const router = Router();

const RUC = /^\d{13}$/;

function validar(b, parcial = false) {
  if (!parcial || b.nombre !== undefined) {
    const n = String(b.nombre ?? '').trim();
    if (n.length < 2 || !textoValido(n, 150)) return 'El nombre de la empresa debe tener entre 2 y 150 caracteres';
  }
  if (b.ruc !== undefined && b.ruc !== '' && !RUC.test(String(b.ruc).trim())) {
    return 'El RUC debe tener 13 dígitos';
  }
  if (b.contactoPrivacidad !== undefined && !largoValido(String(b.contactoPrivacidad), 200)) {
    return 'El contacto de privacidad no puede superar 200 caracteres';
  }
  return null;
}

const SELECT = `SELECT e.*, (SELECT COUNT(*) FROM sessions s WHERE s.empresa_id = e.id) AS total_capacitaciones
                FROM empresas e`;

// Las columnas del formato se devuelven tal cual, con campos_extra ya convertido a lista.
function fila(e) {
  if (!e) return e;
  let campos = [];
  try {
    campos = JSON.parse(e.campos_extra || '[]');
  } catch {}
  return { ...e, campos_extra: campos };
}

function guardarFormato(id, valores) {
  const cols = Object.keys(valores);
  if (!cols.length) return;
  db.prepare(`UPDATE empresas SET ${cols.map((c) => `${c} = @${c}`).join(', ')} WHERE id = @id`).run({ ...valores, id });
}

router.get('/', (req, res) => {
  res.json(db.prepare(`${SELECT} ORDER BY e.activo DESC, e.nombre`).all().map(fila));
});

router.post('/', requireRole('administrador'), (req, res) => {
  const b = req.body ?? {};
  const error = validar(b);
  if (error) return res.status(400).json({ error });
  const formato = validarFormatoEmpresa(b);
  if (formato.error) return res.status(400).json({ error: formato.error });
  const nombre = String(b.nombre).trim();
  if (db.prepare('SELECT 1 FROM empresas WHERE nombre = ?').get(nombre)) {
    return res.status(409).json({ error: 'Ya existe una empresa con ese nombre' });
  }
  const id = randomUUID();
  db.prepare('INSERT INTO empresas (id, nombre, ruc, contacto_privacidad) VALUES (?, ?, ?, ?)').run(
    id,
    nombre,
    String(b.ruc ?? '').trim(),
    String(b.contactoPrivacidad ?? '').trim()
  );
  guardarFormato(id, formato.valores);
  registrar(req, 'empresa.crear', { entidad: 'empresa', entidadId: id, detalle: nombre });
  res.status(201).json(fila(db.prepare(`${SELECT} WHERE e.id = ?`).get(id)));
});

router.put('/:id', requireRole('administrador'), (req, res) => {
  const e = db.prepare('SELECT * FROM empresas WHERE id = ?').get(req.params.id);
  if (!e) return res.status(404).json({ error: 'Empresa no encontrada' });
  const b = req.body ?? {};
  const error = validar(b, true);
  if (error) return res.status(400).json({ error });
  const formato = validarFormatoEmpresa(b);
  if (formato.error) return res.status(400).json({ error: formato.error });
  const nombre = b.nombre !== undefined ? String(b.nombre).trim() : e.nombre;
  if (db.prepare('SELECT 1 FROM empresas WHERE nombre = ? AND id <> ?').get(nombre, e.id)) {
    return res.status(409).json({ error: 'Ya existe una empresa con ese nombre' });
  }
  db.prepare('UPDATE empresas SET nombre = ?, ruc = ?, contacto_privacidad = ?, activo = ? WHERE id = ?').run(
    nombre,
    b.ruc !== undefined ? String(b.ruc).trim() : e.ruc,
    b.contactoPrivacidad !== undefined ? String(b.contactoPrivacidad).trim() : e.contacto_privacidad,
    b.activo !== undefined ? (b.activo ? 1 : 0) : e.activo,
    e.id
  );
  guardarFormato(e.id, formato.valores);
  const cambios = Object.keys(formato.valores).length ? ' (formato del registro)' : '';
  registrar(req, 'empresa.editar', { entidad: 'empresa', entidadId: e.id, detalle: nombre + cambios });
  res.json(fila(db.prepare(`${SELECT} WHERE e.id = ?`).get(e.id)));
});

// Logo de la empresa: PNG o JPG de hasta 2 MB. Solo guarda el archivo y devuelve su ruta; se
// asigna a la empresa al guardar el formato (PUT con logoUrl). Los logos anteriores NO se borran,
// porque los registros de capacitaciones pasadas siguen usando el logo con que se hicieron.
const subirLogo = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => cb(null, `logo-${randomUUID()}${path.extname(file.originalname).toLowerCase().replace('.jpeg', '.jpg')}`),
  }),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!['.png', '.jpg', '.jpeg'].includes(path.extname(file.originalname).toLowerCase())) {
      return cb(Object.assign(new Error('El logo debe ser una imagen PNG o JPG'), { status: 400 }));
    }
    cb(null, true);
  },
}).single('logo');

router.post('/:id/logo', requireRole('administrador'), (req, res) => {
  const e = db.prepare('SELECT * FROM empresas WHERE id = ?').get(req.params.id);
  if (!e) return res.status(404).json({ error: 'Empresa no encontrada' });
  subirLogo(req, res, (err) => {
    if (err) {
      const msg = err.code === 'LIMIT_FILE_SIZE' ? 'El logo no puede pesar más de 2 MB' : err.status === 400 ? err.message : 'No se pudo subir el logo';
      return res.status(400).json({ error: msg });
    }
    if (!req.file) return res.status(400).json({ error: 'Elige una imagen PNG o JPG' });
    const ext = path.extname(req.file.filename);
    const medidas = firmaValida(ext, leerCabecera(req.file.path)) ? medidasImagen(req.file.path) : null;
    if (!medidas || medidas.ancho < 16 || medidas.alto < 16 || medidas.ancho > 5000 || medidas.alto > 5000) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'El archivo no es una imagen PNG o JPG válida (entre 16 y 5000 píxeles por lado)' });
    }
    res.status(201).json({ logoUrl: `/uploads/${req.file.filename}` });
  });
});

export default router;
