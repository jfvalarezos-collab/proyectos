import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import db from '../db/db.js';
import { buildSessionQrDataUrl, buildSessionUrl } from '../services/qr.service.js';
import questionsRouter from './questions.routes.js';
import exportRouter from './export.routes.js';
import { validarCamposSesion, validarMaterial, LIMITES, textoValido } from '../services/validation.js';
import { requireRole } from '../middleware/requireAdmin.js';
import { cifrar, descifrarAsistente, enmascararCedula } from '../services/crypto.service.js';
import { validarCedulaEcuatoriana } from '../services/cedula.js';
import { registrar } from '../services/audit.service.js';
import rateLimit from 'express-rate-limit';
import { calcularInforme, redactarConclusionesIA } from '../services/informe.service.js';
import { pedirJson, iaDisponible } from '../services/preguntasIA.service.js';
import { copiaFormato, formatoDeSesion, validarValoresCampos } from '../services/formatoEmpresa.service.js';

const router = Router();

function rowToSession(row) {
  if (!row) return null;
  const { formato_snapshot, campos_extra_valores, ...resto } = row;
  let valores = {};
  try {
    valores = JSON.parse(campos_extra_valores || '{}');
  } catch {}
  return {
    ...resto,
    material_payload: JSON.parse(row.material_payload || '{}'),
    published: !!row.published,
    formato: formatoDeSesion(row),
    campos_extra_valores: valores,
  };
}

// Formato del registro (punto 4). Al crear la capacitación, al cambiarle la empresa o al pedir
// actualizarFormato se guarda una COPIA del formato vigente de la empresa; si no, se conserva la
// que ya tenía (los registros antiguos mantienen su versión). Devuelve { error } o las columnas.
function resolverFormato(b, existing = null) {
  const empresaFinal = b.empresaId === undefined ? existing?.empresa_id ?? null : b.empresaId || null;
  let snapshot = existing?.formato_snapshot ?? null;
  const renovar = !existing || empresaFinal !== (existing.empresa_id ?? null) || b.actualizarFormato === true;
  if (renovar) {
    const e = empresaFinal ? db.prepare('SELECT * FROM empresas WHERE id = ?').get(empresaFinal) : null;
    const copia = copiaFormato(e);
    snapshot = copia ? JSON.stringify(copia) : null;
  }
  const formato = snapshot ? JSON.parse(snapshot) : null;
  let previos = {};
  try {
    previos = JSON.parse(existing?.campos_extra_valores || '{}');
  } catch {}
  const v = validarValoresCampos(formato, b.camposExtra !== undefined ? b.camposExtra : previos);
  if (v.error) return { error: v.error };
  return { snapshot, valores: JSON.stringify(v.valores), codigo: formato?.codigo ?? null, renovado: renovar && !!existing };
}

// --- Permisos por rol (este router va detrás de requireAuth en app.js) ---
//  administrador: todas las capacitaciones, lectura y escritura.
//  facilitador:   solo las que creó, lectura y escritura.
//  consulta:      todas, solo lectura (GET).
router.use((req, res, next) => {
  if (req.method !== 'GET' && req.user.rol === 'consulta') {
    return res.status(403).json({ error: 'Tu rol es de solo consulta: no puedes modificar capacitaciones' });
  }
  next();
});

// empresaId: undefined = no se toca; null/'' = sin empresa; otro = debe existir y estar activa.
function validarEmpresa(empresaId) {
  if (empresaId === undefined || empresaId === null || empresaId === '') return null;
  const e = db.prepare('SELECT activo FROM empresas WHERE id = ?').get(String(empresaId));
  if (!e) return 'La empresa seleccionada no existe';
  if (!e.activo) return 'La empresa seleccionada está desactivada';
  return null;
}

function puedeVer(user, session) {
  return user.rol !== 'facilitador' || session.created_by === user.id;
}

router.get('/', (req, res) => {
  const soloPropias = req.user.rol === 'facilitador';
  const rows = db
    .prepare(
      `SELECT s.*, (SELECT COUNT(*) FROM attendees a WHERE a.session_id = s.id) AS total_asistentes,
              u.nombre AS creado_por_nombre, e.nombre AS empresa_nombre
       FROM sessions s LEFT JOIN users u ON u.id = s.created_by
       LEFT JOIN empresas e ON e.id = s.empresa_id
       ${soloPropias ? 'WHERE s.created_by = ?' : ''}
       ORDER BY s.created_at DESC`
    )
    .all(...(soloPropias ? [req.user.id] : []));
  res.json(rows.map(rowToSession));
});

router.post('/', (req, res) => {
  const b = req.body ?? {};
  if (!b.ciudad || !b.lugar || !b.fecha || !b.actividadTipo) {
    return res.status(400).json({ error: 'ciudad, lugar, fecha y actividadTipo son requeridos' });
  }
  const invalido =
    validarCamposSesion(b) || validarMaterial(b.materialTipo, b.materialPayload) || validarEmpresa(b.empresaId);
  if (invalido) return res.status(400).json({ error: invalido });

  // La evaluación solo admite dos modalidades fijas: 5 o 10 preguntas. Si no se envía,
  // se asume 5 (compatibilidad con clientes viejos).
  const numPreguntas = b.numPreguntas === undefined ? 5 : Number(b.numPreguntas);
  if (![5, 10].includes(numPreguntas)) {
    return res.status(400).json({ error: 'numPreguntas debe ser 5 o 10' });
  }

  const fmt = resolverFormato(b);
  if (fmt.error) return res.status(400).json({ error: fmt.error });

  const id = uuid();
  const qrToken = uuid();

  db.prepare(
    `INSERT INTO sessions
      (id, formato_codigo, ciudad, lugar, fecha, actividad_tipo, actividad_otra_detalle,
       temas_tratados, material_tipo, material_payload, facilitador_nombre, qr_token, num_preguntas, created_by, empresa_id,
       formato_snapshot, campos_extra_valores)
     VALUES (@id, @formato_codigo, @ciudad, @lugar, @fecha, @actividad_tipo, @actividad_otra_detalle,
       @temas_tratados, @material_tipo, @material_payload, @facilitador_nombre, @qr_token, @num_preguntas, @created_by, @empresa_id,
       @formato_snapshot, @campos_extra_valores)`
  ).run({
    id,
    formato_codigo: fmt.codigo || b.formatoCodigo || 'FT-SST-02',
    ciudad: b.ciudad,
    lugar: b.lugar,
    fecha: b.fecha,
    actividad_tipo: b.actividadTipo,
    actividad_otra_detalle: b.actividadOtraDetalle || '',
    temas_tratados: b.temasTratados || '',
    material_tipo: b.materialTipo || 'texto',
    material_payload: JSON.stringify(b.materialPayload || {}),
    facilitador_nombre: b.facilitadorNombre || '',
    qr_token: qrToken,
    num_preguntas: numPreguntas,
    created_by: req.user.id,
    empresa_id: b.empresaId || null,
    formato_snapshot: fmt.snapshot,
    campos_extra_valores: fmt.valores,
  });

  // Preguntas vacías por defecto (5 o 10 según la modalidad elegida), listas para editar
  const insertQ = db.prepare(
    `INSERT INTO questions (id, session_id, orden, texto, opciones, respuesta_correcta)
     VALUES (@id, @session_id, @orden, '', '["","","",""]', 0)`
  );
  for (let i = 0; i < numPreguntas; i++) {
    insertQ.run({ id: uuid(), session_id: id, orden: i });
  }

  const row = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
  res.status(201).json(rowToSession(row));
});

// Todas las rutas /:id (detalle, editar, borrar, QR, asistentes, preguntas, exportar)
// pasan por aquí: un facilitador que pide una capacitación ajena recibe 404, igual que si
// no existiera, para no revelar qué capacitaciones hay.
router.use('/:id', (req, res, next) => {
  const session = db.prepare('SELECT id, created_by FROM sessions WHERE id = ?').get(req.params.id);
  if (!session || !puedeVer(req.user, session)) {
    return res.status(404).json({ error: 'Sesión no encontrada' });
  }
  next();
});

router.get('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM sessions WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Sesión no encontrada' });
  const questions = db
    .prepare('SELECT * FROM questions WHERE session_id = ? ORDER BY orden')
    .all(req.params.id)
    .map((q) => ({ ...q, opciones: JSON.parse(q.opciones) }));
  // ¿La empresa publicó un formato distinto al que copió esta capacitación? (para ofrecer actualizarlo)
  let formatoNuevoDisponible = false;
  if (row.empresa_id) {
    const vigente = copiaFormato(db.prepare('SELECT * FROM empresas WHERE id = ?').get(row.empresa_id));
    const actual = row.formato_snapshot ? JSON.parse(row.formato_snapshot) : null;
    const clave = (f) => (f ? JSON.stringify([f.codigo, f.version, f.fecha, f.titulo, f.sistema, f.logoUrl, f.campos]) : null);
    formatoNuevoDisponible = clave(vigente) !== clave(actual);
  }
  res.json({ ...rowToSession(row), questions, formatoNuevoDisponible });
});

router.put('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM sessions WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Sesión no encontrada' });
  const b = req.body ?? {};
  const invalido =
    validarCamposSesion(b) ||
    validarMaterial(b.materialTipo ?? existing.material_tipo, b.materialPayload) ||
    validarEmpresa(b.empresaId);
  if (invalido) return res.status(400).json({ error: invalido });
  const fmt = resolverFormato(b, existing);
  if (fmt.error) return res.status(400).json({ error: fmt.error });

  db.prepare(
    `UPDATE sessions SET
      formato_codigo = @formato_codigo, ciudad = @ciudad, lugar = @lugar, fecha = @fecha,
      actividad_tipo = @actividad_tipo, actividad_otra_detalle = @actividad_otra_detalle,
      temas_tratados = @temas_tratados, material_tipo = @material_tipo,
      material_payload = @material_payload, facilitador_nombre = @facilitador_nombre,
      published = @published, empresa_id = @empresa_id,
      formato_snapshot = @formato_snapshot, campos_extra_valores = @campos_extra_valores
     WHERE id = @id`
  ).run({
    id: req.params.id,
    formato_codigo: fmt.codigo || (b.formatoCodigo ?? existing.formato_codigo),
    ciudad: b.ciudad ?? existing.ciudad,
    lugar: b.lugar ?? existing.lugar,
    fecha: b.fecha ?? existing.fecha,
    actividad_tipo: b.actividadTipo ?? existing.actividad_tipo,
    actividad_otra_detalle: b.actividadOtraDetalle ?? existing.actividad_otra_detalle,
    temas_tratados: b.temasTratados ?? existing.temas_tratados,
    material_tipo: b.materialTipo ?? existing.material_tipo,
    material_payload: b.materialPayload ? JSON.stringify(b.materialPayload) : existing.material_payload,
    facilitador_nombre: b.facilitadorNombre ?? existing.facilitador_nombre,
    published: b.published !== undefined ? (b.published ? 1 : 0) : existing.published,
    empresa_id: b.empresaId === undefined ? existing.empresa_id : b.empresaId || null,
    formato_snapshot: fmt.snapshot,
    campos_extra_valores: fmt.valores,
  });
  if (fmt.renovado) {
    registrar(req, 'capacitacion.formato', {
      entidad: 'session',
      entidadId: req.params.id,
      detalle: `${existing.fecha} ${existing.temas_tratados.slice(0, 60)}: formato ${fmt.snapshot ? JSON.parse(fmt.snapshot).codigo + ' v' + JSON.parse(fmt.snapshot).version : 'genérico'}`,
    });
  }

  const row = db.prepare('SELECT * FROM sessions WHERE id = ?').get(req.params.id);
  res.json(rowToSession(row));
});

router.delete('/:id', (req, res) => {
  const s = db.prepare('SELECT temas_tratados, fecha FROM sessions WHERE id = ?').get(req.params.id);
  const info = db.prepare('DELETE FROM sessions WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Sesión no encontrada' });
  registrar(req, 'capacitacion.eliminar', {
    entidad: 'session',
    entidadId: req.params.id,
    detalle: `${s?.fecha ?? ''} ${(s?.temas_tratados ?? '').slice(0, 80)}`,
  });
  res.status(204).end();
});

router.get('/:id/qr', async (req, res) => {
  const row = db.prepare('SELECT qr_token FROM sessions WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Sesión no encontrada' });
  const frontendPort = Number(req.query.frontendPort) || 5173;
  const { url, dataUrl } = await buildSessionQrDataUrl(row.qr_token, frontendPort);
  res.json({ url, dataUrl });
});

// Listado en pantalla: cédula enmascarada y SIN firma (la firma solo sale en el Excel).
// Minimiza la exposición de datos personales en el navegador del panel.
// Informe de resultados (punto 3): lectura para todos los roles que pueden ver la capacitación.
router.get('/:id/informe', (req, res) => {
  const informe = calcularInforme(req.params.id);
  if (!informe) return res.status(404).json({ error: 'Sesión no encontrada' });
  res.json({ ...informe, iaDisponible: iaDisponible() });
});

// Conclusiones redactadas por Claude (opcional, cuesta dinero): máximo 30 por usuario y hora.
const limiteInformeIA = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `informe:${req.user.id}`,
  message: { error: 'Llegaste al límite de 30 redacciones con IA por hora. Intenta más tarde.' },
});
router.post('/:id/informe/ia', requireRole('administrador', 'facilitador'), limiteInformeIA, async (req, res, next) => {
  const informe = calcularInforme(req.params.id);
  if (!informe) return res.status(404).json({ error: 'Sesión no encontrada' });
  if (informe.participacion.rindieron === 0) {
    return res.status(400).json({ error: 'Todavía nadie ha rendido la evaluación: no hay resultados que analizar.' });
  }
  try {
    const r = await redactarConclusionesIA(informe, pedirJson);
    registrar(req, 'ia.redactar_informe', {
      entidad: 'session',
      entidadId: req.params.id,
      detalle: `${informe.capacitacion.temas.slice(0, 80)} (${r.uso?.input_tokens ?? '?'} tokens entrada, ${r.uso?.output_tokens ?? '?'} salida)`,
    });
    res.json({ conclusiones: r.conclusiones, recomendaciones: r.recomendaciones });
  } catch (err) {
    if (err.expose) {
      if (err.cause) console.error('Informe con IA:', err.message, '-', err.cause.message);
      return res.status(err.status || 400).json({ error: err.message });
    }
    next(err);
  }
});

router.get('/:id/attendees', (req, res) => {
  const rows = db
    .prepare(
      `SELECT id, session_id, nombre, cedula, cargo, aciertos_aprobados, created_at, consentimiento_at
       FROM attendees WHERE session_id = ? ORDER BY created_at`
    )
    .all(req.params.id);
  res.json(rows.map((r) => ({ ...r, cedula: enmascararCedula(descifrarAsistente(r).cedula) })));
});

// Derecho de rectificación (LOPDP): corregir nombre, cédula o cargo de un asistente.
router.put('/:id/attendees/:attendeeId', requireRole('administrador', 'facilitador'), (req, res) => {
  const a = db
    .prepare('SELECT * FROM attendees WHERE id = ? AND session_id = ?')
    .get(req.params.attendeeId, req.params.id);
  if (!a) return res.status(404).json({ error: 'Asistente no encontrado' });

  const b = req.body ?? {};
  const nombre = b.nombre === undefined ? a.nombre : String(b.nombre).trim();
  const cargo = b.cargo === undefined ? a.cargo : String(b.cargo).trim();
  if (!nombre || !textoValido(nombre, LIMITES.nombre)) return res.status(400).json({ error: 'Nombre inválido' });
  if (!cargo || !textoValido(cargo, LIMITES.nombre)) return res.status(400).json({ error: 'Cargo inválido' });

  let cedula = a.cedula;
  if (b.cedula !== undefined) {
    const c = String(b.cedula).trim();
    if (!validarCedulaEcuatoriana(c)) return res.status(400).json({ error: 'Cédula ecuatoriana inválida' });
    const dup = db
      .prepare('SELECT id, cedula FROM attendees WHERE session_id = ? AND id <> ?')
      .all(req.params.id, a.id)
      .some((o) => descifrarAsistente(o).cedula === c);
    if (dup) return res.status(409).json({ error: 'Esa cédula ya está registrada en esta capacitación' });
    cedula = cifrar(c);
  }

  db.prepare('UPDATE attendees SET nombre = ?, cedula = ?, cargo = ? WHERE id = ?').run(nombre, cedula, cargo, a.id);
  const cambios = ['nombre', 'cedula', 'cargo'].filter((k) => b[k] !== undefined).join(', ');
  registrar(req, 'asistente.rectificar', { entidad: 'attendee', entidadId: a.id, detalle: `Campos: ${cambios}` });
  res.json({ ok: true });
});

// Derecho de eliminación (LOPDP): borrar el registro de un asistente a pedido del titular.
// Se borra también su progreso y sus intentos de evaluación en esa capacitación.
router.delete('/:id/attendees/:attendeeId', requireRole('administrador', 'facilitador'), (req, res) => {
  const a = db
    .prepare('SELECT id, nombre, participant_token FROM attendees WHERE id = ? AND session_id = ?')
    .get(req.params.attendeeId, req.params.id);
  if (!a) return res.status(404).json({ error: 'Asistente no encontrado' });

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM attendees WHERE id = ?').run(a.id);
    db.prepare('DELETE FROM quiz_attempts WHERE session_id = ? AND participant_token = ?').run(req.params.id, a.participant_token);
    db.prepare('DELETE FROM content_progress WHERE session_id = ? AND participant_token = ?').run(req.params.id, a.participant_token);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  const ses = db.prepare('SELECT temas_tratados, fecha FROM sessions WHERE id = ?').get(req.params.id);
  registrar(req, 'asistente.eliminar', {
    entidad: 'attendee',
    entidadId: a.id,
    detalle: `${(ses?.temas_tratados || 'Capacitación').slice(0, 80)} (${ses?.fecha ?? ''})`,
  });
  res.status(204).end();
});

router.use('/:id/questions', questionsRouter);
router.use('/:id/export', exportRouter);

export { buildSessionUrl };
export default router;
