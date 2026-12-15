import { Router } from 'express';
import db from '../db/db.js';
import { cifradoActivo } from '../services/crypto.service.js';
import { listarRespaldosAuto } from '../services/autoBackup.service.js';

// Solo administrador (montado detrás de requireRole('administrador') en app.js).
const router = Router();

// Bitácora de acciones sensibles, más reciente primero.
router.get('/bitacora', (req, res) => {
  const limite = Math.min(Math.max(Number(req.query.limite) || 200, 1), 1000);
  const rows = db
    .prepare(
      `SELECT id, usuario, accion, entidad, entidad_id, detalle, ip, created_at
       FROM audit_log ORDER BY id DESC LIMIT ?`
    )
    .all(limite);
  res.json(rows);
});

// Estado de las medidas de protección de datos, para el panel.
router.get('/estado', (req, res) => {
  const { total } = db.prepare('SELECT COUNT(*) AS total FROM attendees').get();
  const { sinCifrar } = db
    .prepare("SELECT COUNT(*) AS sinCifrar FROM attendees WHERE cedula NOT LIKE 'enc:v1:%' OR firma_png NOT LIKE 'enc:v1:%'")
    .get();
  const { conConsentimiento } = db
    .prepare('SELECT COUNT(*) AS conConsentimiento FROM attendees WHERE consentimiento_at IS NOT NULL')
    .get();
  res.json({
    cifradoActivo: cifradoActivo(),
    asistentes: total,
    sinCifrar,
    conConsentimiento,
    respaldosAutomaticos: listarRespaldosAuto().reverse(),
  });
});

export default router;
