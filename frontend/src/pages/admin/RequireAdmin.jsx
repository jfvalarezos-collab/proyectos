import { Navigate } from 'react-router-dom';
import { isAdminLoggedIn } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { Spinner } from '../../components/ui.jsx';

// Protege las rutas del panel. `roles` (opcional) limita la página a ciertos roles; el
// backend vuelve a verificar cada acción, esto solo evita mostrar pantallas sin permiso.
export default function RequireAdmin({ children, roles }) {
  const { user, loading } = useAuth();

  if (!isAdminLoggedIn()) return <Navigate to="/admin/login" replace />;
  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-3 text-slate-500" role="status">
        <Spinner className="h-6 w-6 text-brand-600" /> Cargando panel…
      </div>
    );
  }
  if (roles && !roles.includes(user.rol)) return <Navigate to="/admin" replace />;
  return children;
}
