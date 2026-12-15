import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import authRoutes from './routes/auth.routes.js';
import sessionsRoutes from './routes/sessions.routes.js';
import uploadsRoutes from './routes/uploads.routes.js';
import publicRoutes from './routes/public.routes.js';
import backupRoutes from './routes/backup.routes.js';
import { requireAuth, requireRole } from './middleware/requireAdmin.js';
import usersRoutes from './routes/users.routes.js';
import empresasRoutes from './routes/empresas.routes.js';
import privacidadRoutes from './routes/privacidad.routes.js';
import iaRoutes from './routes/ia.routes.js';
import { securityHeaders, restrictedCors, loginLimiter, publicLimiter } from './middleware/security.js';
import { uploadsDir } from './config/storage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();

// Detrás del proxy de Railway / túnel de Cloudflare: así req.ip es la IP real del cliente
// (necesario para que el límite de intentos no trate a todos como la misma IP).
// Configurable con TRUST_PROXY (número de proxies delante; 0 para desactivar).
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 1));
app.disable('x-powered-by');

app.use(securityHeaders);
app.use(restrictedCors);
// 2 MB alcanza de sobra para la firma (PNG recortado) y la configuración de una sesión;
// los archivos grandes (PDF, video) van por multipart en /api/admin/uploads, no por JSON.
app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(uploadsDir, { dotfiles: 'deny', index: false }));

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use('/api/auth/login', loginLimiter);
app.use('/api/public', publicLimiter);
app.use('/api/auth', authRoutes);
// Permisos por rol: ver middleware/requireAdmin.js. El detalle por capacitación (dueño,
// solo lectura para consulta) se controla dentro de sessions.routes.js.
app.use('/api/admin/uploads', requireAuth, requireRole('administrador', 'facilitador'), uploadsRoutes);
app.use('/api/admin/sessions', requireAuth, sessionsRoutes);
// El respaldo contiene toda la base de datos (incluidos los hash de contraseñas): solo admin.
app.use('/api/admin/backup', requireAuth, requireRole('administrador'), backupRoutes);
app.use('/api/admin/users', requireAuth, requireRole('administrador'), usersRoutes);
app.use('/api/admin/empresas', requireAuth, empresasRoutes);
app.use('/api/admin/privacidad', requireAuth, requireRole('administrador'), privacidadRoutes);
app.use('/api/admin/ia', requireAuth, requireRole('administrador', 'facilitador'), iaRoutes);
app.use('/api/public', publicRoutes);

// Sirve el frontend ya compilado (frontend/dist) en este mismo puerto, para poder
// exponer un solo puerto vía túnel público en vez de depender del servidor de
// desarrollo de Vite. Si no existe el build (dev local sin `npm run build`), se
// omite y las rutas no-API simplemente devuelven 404 como antes.
const frontendDist = path.join(__dirname, '..', '..', 'frontend', 'dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  // Errores de subida de archivos (tamaño, cantidad, tipo no permitido) son culpa de la
  // petición, no del servidor: se responden como 400 con su mensaje.
  const status = err.status || err.statusCode || (err.name === 'MulterError' || err.isUploadError ? 400 : 500);
  // En errores internos (5xx) no se devuelve el mensaje original: puede revelar rutas,
  // consultas u otros detalles del servidor.
  // Excepción: errores marcados con `expose` (p. ej. "LibreOffice no está instalado"),
  // cuyo mensaje fue escrito para el administrador.
  const error =
    status >= 500 && !err.expose ? 'Error interno del servidor' : err.message || 'Solicitud inválida';
  res.status(status).json({ error });
});

export default app;
