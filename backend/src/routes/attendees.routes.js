import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import db from '../db/db.js';
import { validarCedulaEcuatoriana } from '../services/cedula.js';
import { LIMITES, textoValido } from '../services/validation.js';
import { cifrar } from '../services/crypto.service.js';

// Cambia la versión si se modifica el texto del aviso en el frontend
// (frontend/src/pages/attendee/AttendeeForm.jsx): así queda registrado qué aviso aceptó
// cada persona.
export const AVISO_PRIVACIDAD_VERSION = '2026-12-v1';

const router = Router({ mergeParams: true });

router.get('/me', (req, res) => {
  const session = req.trainingSession;
  const participantToken = req.query.participantToken;
  if (!participantToken) return res.status(400).json({ error: 'participantToken es requerido' });

  // Minimización de datos: al celular solo se le confirma si ya se registró. Nunca se
  // devuelven la cédula ni la firma (antes viajaban completas en esta respuesta).
  const attendee = db
    .prepare('SELECT nombre FROM attendees WHERE session_id = ? AND participant_token = ?')
    .get(session.id, participantToken);
  res.json({ registered: !!attendee, attendee: attendee ? { nombre: attendee.nombre } : null });
});

router.post('/', (req, res) => {
  const session = req.trainingSession;
  const { participantToken, nombre, cedula, cargo, firmaPng, consentimiento } = req.body ?? {};

  // LOPDP: sin consentimiento expreso e informado no se guardan los datos personales.
  if (consentimiento !== true) {
    return res
      .status(400)
      .json({ error: 'Debes aceptar el aviso de privacidad para registrar tu asistencia' });
  }

  if (!participantToken || !nombre?.trim() || !cargo?.trim() || !firmaPng) {
    return res.status(400).json({ error: 'nombre, cargo y firma son requeridos' });
  }
  if (!textoValido(nombre, LIMITES.nombre)) {
    return res.status(400).json({ error: `El nombre no puede superar ${LIMITES.nombre} caracteres` });
  }
  if (!textoValido(cargo, LIMITES.cargo)) {
    return res.status(400).json({ error: `El cargo no puede superar ${LIMITES.cargo} caracteres` });
  }
  if (typeof firmaPng !== 'string' || firmaPng.length > LIMITES.firmaPng) {
    return res.status(400).json({ error: 'La firma es demasiado grande' });
  }
  if (!validarCedulaEcuatoriana(cedula)) {
    return res.status(400).json({ error: 'Cédula ecuatoriana inválida' });
  }
  if (!/^data:image\/png;base64,/.test(firmaPng)) {
    return res.status(400).json({ error: 'Firma inválida' });
  }

  const already = db
    .prepare('SELECT id FROM attendees WHERE session_id = ? AND participant_token = ?')
    .get(session.id, participantToken);
  if (already) {
    return res.status(409).json({ error: 'Ya se envió un registro para este participante en esta sesión' });
  }

  const progress = db
    .prepare('SELECT viewed FROM content_progress WHERE session_id = ? AND participant_token = ?')
    .get(session.id, participantToken);
  if (!progress?.viewed) {
    return res.status(403).json({ error: 'No se completó la visualización del contenido' });
  }

  const attempts = db
    .prepare('SELECT * FROM quiz_attempts WHERE session_id = ? AND participant_token = ? ORDER BY intento_numero')
    .all(session.id, participantToken);
  const attemptAprobado = attempts.find((a) => a.aprobado);
  if (!attemptAprobado) {
    const umbralPct = session.num_preguntas === 10 ? 70 : 60;
    return res
      .status(403)
      .json({ error: `No hay un intento de evaluación aprobado (≥${umbralPct}%) para este participante` });
  }

  const id = uuid();
  // Cédula y firma se guardan cifradas (si DATA_ENCRYPTION_KEY está configurada).
  db.prepare(
    `INSERT INTO attendees (id, session_id, participant_token, nombre, cedula, cargo, firma_png, aciertos_aprobados,
       consentimiento_at, consentimiento_version)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?)`
  ).run(
    id,
    session.id,
    participantToken,
    nombre.trim(),
    cifrar(cedula),
    cargo.trim(),
    cifrar(firmaPng),
    attemptAprobado.aciertos,
    AVISO_PRIVACIDAD_VERSION
  );

  // Solo confirmación: no se devuelven cédula ni firma.
  res.status(201).json({ id, nombre: nombre.trim(), registered: true });
});

export default router;
