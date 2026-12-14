import { useRef, useState } from 'react';
import { api } from '../../lib/api.js';
import SignatureCanvas from '../../components/SignatureCanvas.jsx';
import { Spinner } from '../../components/ui.jsx';
import { ArrowLeft, Eraser, Send } from 'lucide-react';

export default function SignatureStep({ qrToken, participantToken, formData, onBack, onSuccess }) {
  const padRef = useRef(null);
  const [empty, setEmpty] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');

  function clear() {
    padRef.current?.clear();
    setEmpty(true);
  }

  function checkEmpty() {
    setEmpty(padRef.current?.isEmpty() ?? true);
  }

  async function enviar() {
    if (empty) return;
    setEnviando(true);
    setError('');
    try {
      const firmaPng = padRef.current.toDataURL();
      await api.submitAttendee(qrToken, { participantToken, ...formData, firmaPng });
      onSuccess();
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div>
      {/* pb-40: espacio reservado para que el canvas no quede tapado detrás de la barra fija
          de botones de abajo. Es un valor fijo generoso, no depende de medir nada en tiempo
          real ni de window.innerHeight. */}
      <div className="pb-40">
        <p className="text-xs font-bold uppercase tracking-wide text-brand-600">Paso 4 de 5</p>
        <h2 className="mb-3 text-lg font-extrabold text-slate-900">Último paso: tu firma ✍️</h2>
        <div onPointerUp={checkEmpty} onMouseUp={checkEmpty} onTouchEnd={checkEmpty}>
          <SignatureCanvas ref={padRef} />
        </div>
      </div>

      {/* Barra de botones fija al fondo de la pantalla (position: fixed = anclada al viewport
          real del navegador, no al contenido). Siempre visible sin importar cuánto mida el
          canvas o el resto del contenido arriba — no depende de ningún cálculo de altura. */}
      <div
        className="fixed inset-x-0 bottom-0 z-50 bg-white border-t border-slate-300 px-4 pt-3 space-y-2 shadow-[0_-2px_8px_rgba(0,0,0,0.08)]"
        style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}
      >
        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex gap-2">
          <button onClick={onBack} className="btn-secondary flex-1 py-2">
            <ArrowLeft className="h-4 w-4" /> Atrás
          </button>
          <button onClick={clear} className="btn-secondary flex-1 py-2">
            <Eraser className="h-4 w-4" /> Borrar
          </button>
        </div>

        <button disabled={empty || enviando} onClick={enviar} className="btn-primary w-full py-3.5 text-base">
          {enviando ? <Spinner className="h-5 w-5" /> : <Send className="h-5 w-5" />}
          {enviando ? 'Enviando…' : empty ? 'Firma para continuar' : 'Enviar registro'}
        </button>
      </div>
    </div>
  );
}
