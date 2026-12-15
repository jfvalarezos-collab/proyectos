import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuid } from 'uuid';
import db from '../db/db.js';
import { registrar } from '../services/audit.service.js';
import { ROLES } from '../middleware/requireAdmin.js';
import {
  usuarioValido,
  passwordValida,
  textoValido,
  PASSWORD_MIN,
  BCRYPT_COST,
  LIMITES,
} from '../services/validation.js';

// Montado con requireAuth + requireRole('administrador') en app.js.
const router = Router();

const SELECT_PUBLICO = `SELECT u.id, u.usuario, u.nombre, u.rol, u.activo, u.created_at, u.last_login_at,
  (SELECT COUNT(*) FROM sessions s WHERE s.created_by = u.id) AS total_capacitaciones
  FROM users u`;

function toPublic(row) {
  return row && { ...row, activo: !!row.activo };
}

function administradoresActivos(excluirId) {
  return db
    .prepare("SELECT COUNT(*) AS n FROM users WHERE rol = 'administrador' AND activo = 1 AND id != ?")
    .get(excluirId ?? '').n;
}

router.get('/', (req, res) => {
  const rows = db.prepare(`${SELECT_PUBLICO} ORDER BY u.activo DESC, u.nombre COLLATE NOCASE`).all();
  res.json(rows.map(toPublic));
});

router.post('/', (req, res) => {
  const { usuario, nombre, rol, password } = req.body ?? {};
  if (!usuarioValido(usuario)) {
    return res
      .status(400)
      .json({ error: 'El usuario debe tener de 3 a 40 caracteres: letras, números, punto, guion o guion bajo' });
  }
  if (!textoValido(nombre, LIMITES.nombre)) {
    return res.status(400).json({ error: `El nombre es requerido (máximo ${LIMITES.nombre} caracteres)` });
  }
  if (!ROLES.includes(rol)) return res.status(400).json({ error: 'Rol no válido' });
  if (!passwordValida(password)) {
    return res.status(400).json({ error: `La contraseña debe tener entre ${PASSWORD_MIN} y 128 caracteres` });
  }
  if (db.prepare('SELECT 1 FROM users WHERE usuario = ?').get(usuario)) {
    return res.status(409).json({ error: 'Ya existe un usuario con ese nombre de usuario' });
  }

  const id = uuid();
  db.prepare('INSERT INTO users (id, usuario, nombre, password_hash, rol) VALUES (?, ?, ?, ?, ?)').run(
    id,
    usuario,
    nombre.trim(),
    bcrypt.hashSync(password, BCRYPT_COST),
    rol
  );
  registrar(req, 'usuario.crear', { entidad: 'user', entidadId: id, detalle: `${usuario} (${rol})` });
  res.status(201).json(toPublic(db.prepare(`${SELECT_PUBLICO} WHERE u.id = ?`).get(id)));
});

// Edita nombre, rol y estado. Reglas: nadie cambia su propio rol ni se desactiva a sí mismo,
// y nunca puede quedar el sistema sin al menos un administrador activo.
router.put('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Usuario no encontrado' });
  const { nombre, rol, activo } = req.body ?? {};
  const esUnoMismo = existing.id === req.user.id;

  if (nombre !== undefined && !textoValido(nombre, LIMITES.nombre)) {
    return res.status(400).json({ error: `El nombre es requerido (máximo ${LIMITES.nombre} caracteres)` });
  }
  if (rol !== undefined && !ROLES.includes(rol)) return res.status(400).json({ error: 'Rol no válido' });

  const nuevoRol = rol ?? existing.rol;
  const nuevoActivo = activo === undefined ? !!existing.activo : !!activo;

  if (esUnoMismo && (nuevoRol !== existing.rol || !nuevoActivo)) {
    return res.status(400).json({ error: 'No puedes cambiar tu propio rol ni desactivar tu propia cuenta' });
  }
  const dejaDeSerAdminActivo =
    existing.rol === 'administrador' && existing.activo && (nuevoRol !== 'administrador' || !nuevoActivo);
  if (dejaDeSerAdminActivo && administradoresActivos(existing.id) === 0) {
    return res.status(400).json({ error: 'Debe quedar al menos un administrador activo' });
  }

  db.prepare('UPDATE users SET nombre = ?, rol = ?, activo = ? WHERE id = ?').run(
    nombre !== undefined ? nombre.trim() : existing.nombre,
    nuevoRol,
    nuevoActivo ? 1 : 0,
    existing.id
  );
  registrar(req, 'usuario.editar', {
    entidad: 'user',
    entidadId: existing.id,
    detalle: `rol=${nuevoRol} activo=${nuevoActivo ? 'sí' : 'no'}`,
  });
  res.json(toPublic(db.prepare(`${SELECT_PUBLICO} WHERE u.id = ?`).get(existing.id)));
});

// Restablecer la contraseña de otro usuario (p. ej. si la olvidó).
router.post('/:id/password', (req, res) => {
  const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Usuario no encontrado' });
  const { password } = req.body ?? {};
  if (!passwordValida(password)) {
    return res.status(400).json({ error: `La contraseña debe tener entre ${PASSWORD_MIN} y 128 caracteres` });
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(password, BCRYPT_COST), existing.id);
  registrar(req, 'usuario.restablecer_clave', { entidad: 'user', entidadId: existing.id });
  res.json({ ok: true });
});

export default router;
