import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import db from '../db/db.js';
import { requireRole } from '../middleware/requireAdmin.js';
import { textoValido } from '../services/validation.js';
import { registrar } from '../services/audit.service.js';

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
  if (b.contactoPrivacidad !== undefined && !textoValido(String(b.contactoPrivacidad), 200)) {
    return 'El contacto de privacidad no puede superar 200 caracteres';
  }
  return null;
}

const SELECT = `SELECT e.*, (SELECT COUNT(*) FROM sessions s WHERE s.empresa_id = e.id) AS total_capacitaciones
                FROM empresas e`;

router.get('/', (req, res) => {
  res.json(db.prepare(`${SELECT} ORDER BY e.activo DESC, e.nombre`).all());
});

router.post('/', requireRole('administrador'), (req, res) => {
  const b = req.body ?? {};
  const error = validar(b);
  if (error) return res.status(400).json({ error });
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
  registrar(req, 'empresa.crear', { entidad: 'empresa', entidadId: id, detalle: nombre });
  res.status(201).json(db.prepare(`${SELECT} WHERE e.id = ?`).get(id));
});

router.put('/:id', requireRole('administrador'), (req, res) => {
  const e = db.prepare('SELECT * FROM empresas WHERE id = ?').get(req.params.id);
  if (!e) return res.status(404).json({ error: 'Empresa no encontrada' });
  const b = req.body ?? {};
  const error = validar(b, true);
  if (error) return res.status(400).json({ error });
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
  registrar(req, 'empresa.editar', { entidad: 'empresa', entidadId: e.id, detalle: nombre });
  res.json(db.prepare(`${SELECT} WHERE e.id = ?`).get(e.id));
});

export default router;
