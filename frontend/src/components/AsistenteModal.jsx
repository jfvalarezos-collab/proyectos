import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api } from '../lib/api.js';
import { validarCedulaEcuatoriana } from '../lib/cedula.js';
import { Alert, Modal, Spinner } from './ui.jsx';

// Derechos del titular (LOPDP): corregir o eliminar el registro de un asistente cuando lo
// solicita. La cédula se muestra enmascarada; solo se reemplaza si se escribe una nueva.
export default function AsistenteModal({ sessionId, asistente, onClose, onCambio }) {
  const [nombre, setNombre] = useState(asistente.nombre);
  const [cargo, setCargo] = useState(asistente.cargo);
  const [cedula, setCedula] = useState('');
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function guardar(e) {
    e.preventDefault();
    setError('');
    if (nombre.trim().length < 3) return setError('Escribe el nombre completo.');
    if (cargo.trim().length < 2) return setError('Escribe el cargo.');
    if (cedula && !validarCedulaEcuatoriana(cedula)) return setError('La cédula nueva no es válida.');
    setOcupado(true);
    try {
      await api.updateAttendee(sessionId, asistente.id, {
        nombre: nombre.trim(),
        cargo: cargo.trim(),
        ...(cedula ? { cedula } : {}),
      });
      onCambio();
      onClose();
    } catch (err) {
      setError(err.message);
      setOcupado(false);
    }
  }

  async function eliminar() {
    setError('');
    setOcupado(true);
    try {
      await api.deleteAttendee(sessionId, asistente.id);
      onCambio();
      onClose();
    } catch (err) {
      setError(err.message);
      setOcupado(false);
    }
  }

  return (
    <Modal
      open
      onClose={() => !ocupado && onClose()}
      title="Datos del asistente"
      description="Usa esta opción cuando la persona pida corregir o eliminar sus datos."
    >
      {confirmarBorrado ? (
        <div className="space-y-4">
          <Alert tone="warning">
            Se eliminará el registro de <strong>{asistente.nombre}</strong> (firma, cédula y evaluación) de esta
            capacitación. No se puede deshacer y quedará anotado en la bitácora.
          </Alert>
          {error && <Alert>{error}</Alert>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setConfirmarBorrado(false)} className="btn-secondary" disabled={ocupado}>
              Cancelar
            </button>
            <button
              type="button"
              onClick={eliminar}
              disabled={ocupado}
              className="btn bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-200"
            >
              {ocupado ? <Spinner className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />} Eliminar registro
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={guardar} className="space-y-4">
          <div>
            <label htmlFor="asis-nombre" className="label">Nombre completo</label>
            <input id="asis-nombre" className="input" maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </div>
          <div>
            <label htmlFor="asis-cedula" className="label">Cédula</label>
            <input
              id="asis-cedula"
              className="input tracking-wider"
              inputMode="numeric"
              maxLength={10}
              placeholder={`${asistente.cedula} — escribe solo si hay que corregirla`}
              value={cedula}
              onChange={(e) => setCedula(e.target.value.replace(/\D/g, ''))}
            />
          </div>
          <div>
            <label htmlFor="asis-cargo" className="label">Cargo</label>
            <input id="asis-cargo" className="input" maxLength={120} value={cargo} onChange={(e) => setCargo(e.target.value)} />
          </div>
          {error && <Alert>{error}</Alert>}
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="btn-secondary" disabled={ocupado}>Cancelar</button>
            <button type="submit" className="btn-primary" disabled={ocupado}>
              {ocupado && <Spinner className="h-4 w-4" />} Guardar corrección
            </button>
          </div>
          <div className="border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setConfirmarBorrado(true)}
              className="btn-ghost whitespace-nowrap px-2 text-rose-600 hover:bg-rose-50"
              disabled={ocupado}
            >
              <Trash2 className="h-4 w-4" /> Eliminar el registro de esta persona
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
