import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '../db/db.js';
import { requireAuth } from '../middleware/requireAdmin.js';
import { passwordValida, PASSWORD_MIN, BCRYPT_COST } from '../services/validation.js';

const router = Router();

// Hash de relleno para comparar aunque el usuario no exista: así el tiempo de respuesta no
// revela qué nombres de usuario son válidos.
const DUMMY_HASH = bcrypt.hashSync('relleno-para-tiempo-constante', 10);

function publicUser(u) {
  return { id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol };
}

router.post('/login', (req, res) => {
  const { usuario, password } = req.body ?? {};
  if (typeof usuario !== 'string' || typeof password !== 'string' || !usuario.trim() || !password) {
    return res.status(400).json({ error: 'Usuario y contraseña son requeridos' });
  }
  if (usuario.length > 40 || password.length > 128) {
    return res.status(401).json({ error: 'Credenciales inválidas' });
  }

  const user = db.prepare('SELECT * FROM users WHERE usuario = ?').get(usuario.trim());
  const ok = bcrypt.compareSync(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !ok || !user.activo) {
    return res.status(401).json({ error: 'Credenciales inválidas' });
  }

  db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(user.id);
  const token = jwt.sign({ sub: user.id, rol: user.rol }, process.env.JWT_SECRET, { expiresIn: '12h' });
  res.json({ token, usuario: user.usuario, user: publicUser(user) });
});

router.get('/me', requireAuth, (req, res) => {
  res.json(publicUser(req.user));
});

// Cambio de la propia contraseña: exige la contraseña actual.
router.post('/password', requireAuth, (req, res) => {
  const { actual, nueva } = req.body ?? {};
  const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  if (typeof actual !== 'string' || !bcrypt.compareSync(actual, user.password_hash)) {
    return res.status(400).json({ error: 'La contraseña actual no es correcta' });
  }
  if (!passwordValida(nueva)) {
    return res.status(400).json({ error: `La nueva contraseña debe tener entre ${PASSWORD_MIN} y 128 caracteres` });
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(nueva, BCRYPT_COST), req.user.id);
  res.json({ ok: true });
});

export default router;
