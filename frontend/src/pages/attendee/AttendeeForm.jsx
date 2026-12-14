import { useState } from 'react';
import { UserRound, IdCard, Briefcase, ArrowRight, CheckCircle2 } from 'lucide-react';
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

export default function AttendeeForm({ initial, onNext }) {
  const [nombre, setNombre] = useState(initial.nombre);
  const [cedula, setCedula] = useState(initial.cedula);
  const [cargo, setCargo] = useState(initial.cargo);
  const [touched, setTouched] = useState(false);

  const cedulaValida = validarCedulaEcuatoriana(cedula);
  const nombreOk = nombre.trim().length > 2;
  const cargoOk = cargo.trim().length > 1;
  const valido = nombreOk && cedulaValida && cargoOk;

  function onSubmit(e) {
    e.preventDefault();
    setTouched(true);
    if (!valido) return;
    onNext({ nombre: nombre.trim(), cedula, cargo: cargo.trim() });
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

      <button type="submit" className="btn-primary w-full py-3.5 text-base">
        Continuar a la firma <ArrowRight className="h-5 w-5" />
      </button>
    </form>
  );
}
