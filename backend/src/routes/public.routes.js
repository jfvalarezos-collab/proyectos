import { Router } from 'express';
import db from '../db/db.js';
import contentRouter from './content.routes.js';
import quizRouter from './quiz.routes.js';
import attendeesRouter from './attendees.routes.js';
import { participantTokenValido } from '../services/validation.js';

const router = Router();

function loadSession(req, res, next) {
  const row = db.prepare('SELECT * FROM sessions WHERE qr_token = ?').get(req.params.token);
  if (!row) return res.status(404).json({ error: 'Sesión no encontrada' });
  if (!row.published) return res.status(403).json({ error: 'Esta sesión está cerrada para nuevos registros' });
  req.trainingSession = { ...row, material_payload: JSON.parse(row.material_payload || '{}') };
  next();
}

// El participantToken lo genera el navegador del asistente; aquí solo se acepta con el
// formato esperado (UUID u otro identificador alfanumérico), venga por query o por body.
function checkParticipantToken(req, res, next) {
  const token = req.query.participantToken ?? req.body?.participantToken;
  if (token !== undefined && !participantTokenValido(token)) {
    return res.status(400).json({ error: 'participantToken inválido' });
  }
  next();
}

router.get('/sessions/:token', loadSession, (req, res) => {
  const session = req.trainingSession;
  const questions = db
    .prepare('SELECT id, orden, texto, opciones FROM questions WHERE session_id = ? ORDER BY orden')
    .all(session.id)
    .map((q) => ({ ...q, opciones: JSON.parse(q.opciones) }));

  // No se envía la respuesta correcta al cliente.
  const { id, formato_codigo, ciudad, lugar, fecha, actividad_tipo, temas_tratados, material_tipo, material_payload, facilitador_nombre } = session;
  res.json({
    id,
    formatoCodigo: formato_codigo,
    ciudad,
    lugar,
    fecha,
    actividadTipo: actividad_tipo,
    temasTratados: temas_tratados,
    materialTipo: material_tipo,
    materialPayload: material_payload,
    facilitadorNombre: facilitador_nombre,
    // Para el aviso de privacidad: quién es responsable de los datos y a quién escribir.
    privacidad: (() => {
      const e = session.empresa_id
        ? db.prepare('SELECT nombre, contacto_privacidad FROM empresas WHERE id = ?').get(session.empresa_id)
        : null;
      return { empresa: e?.nombre ?? '', contacto: e?.contacto_privacidad || process.env.PRIVACY_CONTACT || '' };
    })(),
    questions,
  });
});

router.use('/sessions/:token/content', loadSession, checkParticipantToken, contentRouter);
router.use('/sessions/:token/quiz', loadSession, checkParticipantToken, quizRouter);
router.use('/sessions/:token/attendees', loadSession, checkParticipantToken, attendeesRouter);

export default router;
