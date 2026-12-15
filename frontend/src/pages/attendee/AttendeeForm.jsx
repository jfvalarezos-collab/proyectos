import { useState } from 'react';
import { UserRound, IdCard, Briefcase, ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { validarCedulaEcuatoriana } from '../../lib/cedula.js';

function Campo({ icon: Icon, label, ok, children }) {
  return (
    <div>
      <label className="label">{label}</label>
      <div className="relative">
        <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        {children}
        {ok && (
          <CheckCircle2 className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-emerald-500" />
        )}
      </div>
    </div>
  );
}

// Si cambias este texto, sube AVISO_PRIVACIDAD_VERSION en backend/src/routes/attendees.routes.js
// para que quede registrado qué versión del aviso aceptó cada persona.
function AvisoPrivacidad({ privacidad }) {
  const responsable = privacidad?.empresa || 'la empresa organizadora de esta capacitación';
  return (
    <details className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
      <summary className="cursor-pointer font-semibold text-slate-800">Leer el aviso de privacidad</summary>
      <div className="mt-3 space-y-2 leading-relaxed">
        <p>
          <strong>Responsable:</strong> {responsable}
          {responsable.endsWith('.') ? '' : '.'}
        </p>
        <p>
          <strong>Datos que se recogen:</strong> nombre, número de cédula, cargo, firma y resultado de la evaluación.
        </p>
        <p>
          <strong>Para qué:</strong> dejar constancia de tu asistencia a esta capacitación de Seguridad y Salud en el
          Trabajo, como exige la normativa laboral ecuatoriana. No se usan para otros fines ni se venden.
        </p>
        <p>
          <strong>Cómo se protegen:</strong> la cédula y la firma se guardan cifradas y solo el personal autorizado
          puede consultarlas.
        </p>
        <p>
          <strong>Tus derechos:</strong> conforme a la Ley Orgánica de Protección de Datos Personales puedes pedir
          acceder, corregir o eliminar tus datos
          {privacidad?.contacto ? (
            <>
              {' '}escribiendo a <strong>{privacidad.contacto}</strong>
            </>
          ) : (
            ' solicitándolo al facilitador de la capacitación'
          )}
          .
        </p>
      </div>
    </details>
  );
}

export default function AttendeeForm({ initial, privacidad, onNext }) {
  const [nombre, setNombre] = useState(initial.nombre);
  const [cedula, setCedula] = useState(initial.cedula);
  const [cargo, setCargo] = useState(initial.cargo);
  const [consentimiento, setConsentimiento] = useState(!!initial.consentimiento);
  const [touched, setTouched] = useState(false);

  const cedulaValida = validarCedulaEcuatoriana(cedula);
  const nombreOk = nombre.trim().length > 2;
  const cargoOk = cargo.trim().length > 1;
  const valido = nombreOk && cedulaValida && cargoOk && consentimiento;

  function onSubmit(e) {
    e.preventDefault();
    setTouched(true);
    if (!valido) return;
    onNext({ nombre: nombre.trim(), cedula, cargo: cargo.trim(), consentimiento });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-brand-600">Paso 3 de 5</p>
        <h2 className="text-lg font-extrabold text-slate-900">¡Aprobaste! Ahora tus datos ✍️</h2>
        <p className="text-sm text-slate-500">Así quedarás en el registro de asistencia.</p>
      </div>

      <Campo icon={UserRound} label="Nombre completo" ok={nombreOk}>
        <input
          className="input pl-10 pr-10 py-3 text-base"
          autoComplete="name"
          maxLength={120}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
        />
      </Campo>

      <div>
        <Campo icon={IdCard} label="Número de cédula" ok={cedulaValida}>
          <input
            inputMode="numeric"
            maxLength={10}
            className={`input pl-10 pr-10 py-3 text-base tracking-wider ${
              touched && !cedulaValida ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100' : ''
            }`}
            value={cedula}
            onChange={(e) => setCedula(e.target.value.replace(/\D/g, ''))}
          />
        </Campo>
        {touched && !cedulaValida && (
          <p className="text-xs font-medium text-rose-600 mt-1.5">Cédula ecuatoriana inválida (10 dígitos).</p>
        )}
      </div>

      <Campo icon={Briefcase} label="Cargo" ok={cargoOk}>
        <input
          className="input pl-10 pr-10 py-3 text-base"
          autoComplete="organization-title"
          maxLength={120}
          value={cargo}
          onChange={(e) => setCargo(e.target.value)}
        />
      </Campo>

      <div className="space-y-3">
        <AvisoPrivacidad privacidad={privacidad} />
        <label
          className={`flex items-start gap-3 rounded-xl border p-3 text-sm ${
            touched && !consentimiento ? 'border-rose-300 bg-rose-50' : 'border-slate-200 bg-white'
          }`}
        >
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            checked={consentimiento}
            onChange={(e) => setConsentimiento(e.target.checked)}
          />
          <span className="text-slate-700">
            <ShieldCheck className="mr-1 inline h-4 w-4 text-emerald-600" aria-hidden />
            Leí el aviso de privacidad y autorizo el uso de mis datos para el registro de esta capacitación.
          </span>
        </label>
        {touched && !consentimiento && (
          <p className="text-xs font-medium text-rose-600" role="alert">
            Para registrar tu asistencia debes aceptar el aviso de privacidad.
          </p>
        )}
      </div>

      <button type="submit" className="btn-primary w-full py-3.5 text-base">
        Continuar a la firma <ArrowRight className="h-5 w-5" />
      </button>
    </form>
  );
}
