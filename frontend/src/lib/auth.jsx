import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ShieldCheck, HardHat, Eye } from 'lucide-react';
import { api, isAdminLoggedIn } from './api.js';

// Roles: la autorización real la hace el backend; aquí solo se decide qué mostrar.
export const ROLES = {
  administrador: {
    label: 'Administrador',
    icon: ShieldCheck,
    badge: 'bg-brand-50 text-brand-700 ring-1 ring-brand-200',
    descripcion: 'Todo, incluidos usuarios y respaldo de datos.',
  },
  facilitador: {
    label: 'Facilitador',
    icon: HardHat,
    badge: 'bg-safety-50 text-safety-600 ring-1 ring-safety-100',
    descripcion: 'Crea y gestiona sus propias capacitaciones.',
  },
  consulta: {
    label: 'Consulta',
    icon: Eye,
    badge: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
    descripcion: 'Ve todas las capacitaciones y exporta Excel, sin modificar.',
  },
};

export function permisos(user) {
  const rol = user?.rol;
  return {
    editarCapacitaciones: rol === 'administrador' || rol === 'facilitador',
    gestionarUsuarios: rol === 'administrador',
    respaldo: rol === 'administrador',
    verCreador: rol === 'administrador' || rol === 'consulta',
  };
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(isAdminLoggedIn());

  const refresh = useCallback(async () => {
    if (!isAdminLoggedIn()) {
      setUser(null);
      setLoading(false);
      return null;
    }
    setLoading(true);
    try {
      const me = await api.me();
      setUser(me);
      return me;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <AuthContext.Provider value={{ user, loading, setUser, refresh, can: permisos(user) }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

export function RoleBadge({ rol, className = '' }) {
  const r = ROLES[rol];
  if (!r) return null;
  const Icon = r.icon;
  return (
    <span className={`badge ${r.badge} ${className}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden /> {r.label}
    </span>
  );
}
