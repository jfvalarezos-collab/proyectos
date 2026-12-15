import db from '../db/db.js';

// Registra una acción sensible en la bitácora. Nunca debe tumbar la petición principal:
// si falla la escritura, se deja constancia en el log y se continúa.
//   registrar(req, 'asistente.eliminar', { entidad: 'attendee', entidadId: id, detalle: 'Juan Pérez' })
export function registrar(req, accion, { entidad = '', entidadId = '', detalle = '' } = {}) {
  try {
    db.prepare(
      `INSERT INTO audit_log (user_id, usuario, accion, entidad, entidad_id, detalle, ip)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      req.user?.id ?? null,
      req.user?.usuario ?? '',
      accion,
      entidad,
      String(entidadId ?? ''),
      String(detalle ?? '').slice(0, 500),
      String(req.ip ?? '').slice(0, 64)
    );
  } catch (err) {
    console.error('No se pudo registrar en la bitácora:', accion, err.message);
  }
}
