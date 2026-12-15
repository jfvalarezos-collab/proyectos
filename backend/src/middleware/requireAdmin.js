import jwt from 'jsonwebtoken';
import db from '../db/db.js';

export const ROLES = ['administrador', 'facilitador', 'consulta'];

// Verifica el token y carga el usuario desde la base de datos en cada petición: así, si un
// administrador desactiva a alguien o le cambia el rol, el cambio rige de inmediato (no
// cuando expire el token). El rol que viaja en el token no se usa para autorizar.
export function requireAuth(req, res, next) {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'No autenticado' });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }

  const user = payload?.sub
    ? db.prepare('SELECT id, usuario, nombre, rol, activo FROM users WHERE id = ?').get(payload.sub)
    : null;
  if (!user || !user.activo) {
    return res.status(401).json({ error: 'Sesión no válida. Vuelve a iniciar sesión.' });
  }

  req.user = user;
  next();
}

// Uso: requireRole('administrador', 'facilitador'). Debe ir después de requireAuth.
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.rol)) {
      return res.status(403).json({ error: 'No tienes permiso para realizar esta acción' });
    }
    next();
  };
}

// Compatibilidad con el nombre anterior: "admin" = cualquier usuario autenticado del panel.
export const requireAdmin = requireAuth;
