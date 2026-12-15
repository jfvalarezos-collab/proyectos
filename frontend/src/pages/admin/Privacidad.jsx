import { useEffect, useState } from 'react';
import { ShieldCheck, ShieldAlert, Lock, FileSignature, DatabaseBackup, History } from 'lucide-react';
import { api } from '../../lib/api.js';
import AdminLayout from '../../components/AdminLayout.jsx';
import { Alert, Spinner } from '../../components/ui.jsx';

const ACCIONES = {
  'capacitacion.exportar_excel': 'Exportó el Excel de asistencia',
  'capacitacion.eliminar': 'Eliminó una capacitación',
  'asistente.rectificar': 'Corrigió datos de un asistente',
  'asistente.eliminar': 'Eliminó un asistente',
  'respaldo.descargar': 'Descargó el respaldo de datos',
  'usuario.crear': 'Creó un usuario',
  'usuario.editar': 'Editó un usuario',
  'usuario.restablecer_clave': 'Restableció una contraseña',
  'empresa.crear': 'Registró una empresa',
  'empresa.editar': 'Editó una empresa',
  'ia.generar_preguntas': 'Generó preguntas con IA',
  'ia.redactar_informe': 'Redactó un informe con IA',
  'capacitacion.formato': 'Cambió el formato del registro',
};

function fecha(sqliteUtc) {
  const d = new Date(String(sqliteUtc).replace(' ', 'T') + 'Z');
  return Number.isNaN(d.getTime())
    ? sqliteUtc
    : d.toLocaleString('es-EC', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function Medida({ ok, icon: Icon, titulo, children }) {
  return (
    <div className="card flex gap-4 p-5">
      <div
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ring-1 ${
          ok ? 'bg-emerald-50 text-emerald-700 ring-emerald-100' : 'bg-amber-50 text-amber-700 ring-amber-100'
        }`}
      >
        <Icon className="h-5 w-5" aria-hidden />
      </div>
      <div className="min-w-0">
        <p className="font-bold text-slate-900">{titulo}</p>
        <div className="mt-1 text-sm text-slate-600">{children}</div>
      </div>
    </div>
  );
}

export default function Privacidad() {
  const [estado, setEstado] = useState(null);
  const [bitacora, setBitacora] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.getPrivacidadEstado(), api.getBitacora()])
      .then(([e, b]) => {
        setEstado(e);
        setBitacora(b);
      })
      .catch((err) => setError(err.message));
  }, []);

  return (
    <AdminLayout title="Protección de datos" subtitle="Estado de las medidas y registro de acciones sensibles">
      {error && <Alert>{error}</Alert>}
      {!estado && !error ? (
        <div className="flex justify-center py-16 text-brand-600"><Spinner className="h-8 w-8" /></div>
      ) : (
        estado && (
          <div className="space-y-8">
            <div className="grid gap-4 md:grid-cols-3">
              <Medida
                ok={estado.cifradoActivo && estado.sinCifrar === 0}
                icon={estado.cifradoActivo ? Lock : ShieldAlert}
                titulo="Cédulas y firmas cifradas"
              >
                {estado.cifradoActivo ? (
                  estado.sinCifrar === 0 ? (
                    <>Los {estado.asistentes} registros están cifrados con AES-256.</>
                  ) : (
                    <>{estado.sinCifrar} registro(s) aún sin cifrar: se cifrarán al reiniciar el servidor.</>
                  )
                ) : (
                  <>
                    Inactivo. Falta configurar <code className="font-mono text-xs">DATA_ENCRYPTION_KEY</code> en el
                    servidor.
                  </>
                )}
              </Medida>
              <Medida ok icon={FileSignature} titulo="Consentimiento del asistente">
                {estado.conConsentimiento} de {estado.asistentes} registros con aviso aceptado. Los anteriores al
                aviso quedan sin fecha de consentimiento.
              </Medida>
              <Medida ok={estado.respaldosAutomaticos.length > 0} icon={DatabaseBackup} titulo="Respaldo automático diario">
                {estado.respaldosAutomaticos.length > 0 ? (
                  <>
                    Último: {estado.respaldosAutomaticos[0].archivo.replace(/^auto-|\.db$/g, '')} ·{' '}
                    {estado.respaldosAutomaticos.length} copia(s) guardadas. Descarga también una copia fuera del
                    servidor cada semana.
                  </>
                ) : (
                  <>Aún no hay respaldos automáticos.</>
                )}
              </Medida>
            </div>

            <section>
              <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900">
                <History className="h-5 w-5 text-brand-600" aria-hidden /> Bitácora de acciones
              </h2>
              <div className="card overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Fecha</th>
                      <th className="px-5 py-3 font-semibold">Usuario</th>
                      <th className="px-5 py-3 font-semibold">Acción</th>
                      <th className="px-5 py-3 font-semibold">Detalle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bitacora.map((r) => (
                      <tr key={r.id}>
                        <td className="whitespace-nowrap px-5 py-3 tabular-nums text-slate-600">{fecha(r.created_at)}</td>
                        <td className="px-5 py-3 font-semibold text-slate-800">{r.usuario || '—'}</td>
                        <td className="px-5 py-3">{ACCIONES[r.accion] ?? r.accion}</td>
                        <td className="max-w-xs truncate px-5 py-3 text-slate-500" title={r.detalle}>{r.detalle || '—'}</td>
                      </tr>
                    ))}
                    {bitacora.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-5 py-8 text-center text-slate-500">
                          <ShieldCheck className="mx-auto mb-2 h-6 w-6 text-slate-300" aria-hidden />
                          Todavía no hay acciones registradas.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )
      )}
    </AdminLayout>
  );
}
