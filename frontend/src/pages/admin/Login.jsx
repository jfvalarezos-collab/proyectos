import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../lib/auth.jsx';
import { User, Lock, Eye, EyeOff, QrCode, ClipboardCheck, FileSpreadsheet, ArrowRight } from 'lucide-react';
import { api, saveAdminToken } from '../../lib/api.js';
import { Logo, Alert, Spinner } from '../../components/ui.jsx';

const FEATURES = [
  { icon: QrCode, title: 'Acceso por QR', text: 'Tus trabajadores entran desde el celular, sin instalar nada.' },
  { icon: ClipboardCheck, title: 'Evaluación y firma', text: 'Quiz automático y firma digital en pantalla.' },
  { icon: FileSpreadsheet, title: 'Registro en Excel', text: 'Exporta el formato FT-SST-02 con un clic.' },
];

export default function Login() {
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const [params] = useSearchParams();
  const sesionExpirada = params.get('expirada') === '1';

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { token, user } = await api.login(usuario, password);
      saveAdminToken(token);
      setUser(user);
      navigate('/admin');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      {/* Panel de marca */}
      <div className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-800 via-brand-900 to-brand-950 p-12 text-white">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-500/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-safety-500/20 blur-3xl" />

        <Logo light />

        <div className="relative space-y-8">
          <div>
            <h2 className="text-4xl font-extrabold leading-tight tracking-tight">
              Capacitaciones que
              <br />
              <span className="bg-gradient-to-r from-safety-400 to-amber-300 bg-clip-text text-transparent">
                sí se cumplen.
              </span>
            </h2>
            <p className="mt-4 max-w-md text-brand-100">
              Gestiona tus charlas de Seguridad y Salud en el Trabajo, evalúa a tu equipo y ten el registro listo
              para auditoría.
            </p>
          </div>

          <ul className="space-y-4">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-4">
                <div className="h-11 w-11 shrink-0 rounded-xl bg-white/10 ring-1 ring-white/20 grid place-items-center">
                  <Icon className="h-5 w-5 text-safety-400" />
                </div>
                <div>
                  <p className="font-bold">{title}</p>
                  <p className="text-sm text-brand-200">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-brand-300">Prevenir es la mejor herramienta de seguridad.</p>
      </div>

      {/* Formulario */}
      <div className="flex items-center justify-center bg-slate-50 px-4 py-12">
        <div className="w-full max-w-sm animate-fade-up">
          <div className="lg:hidden mb-8 flex justify-center">
            <Logo />
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">¡Bienvenido de nuevo! 👋</h1>
          <p className="mt-1 text-sm text-slate-500">Ingresa al panel de administración.</p>

          <form onSubmit={onSubmit} className="mt-8 space-y-5">
            <div>
              <label className="label">Usuario</label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  className="input pl-10"
                  value={usuario}
                  onChange={(e) => setUsuario(e.target.value)}
                  autoComplete="username"
                  autoFocus
                />
              </div>
            </div>
            <div>
              <label className="label">Contraseña</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="input pl-10 pr-10"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-700"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && <Alert>{error}</Alert>}
            {!error && sesionExpirada && (
              <Alert tone="info">Tu sesión terminó. Ingresa de nuevo para continuar.</Alert>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full py-3">
              {loading ? <Spinner className="h-4 w-4" /> : null}
              {loading ? 'Ingresando…' : 'Ingresar al panel'}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
