import { Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/admin/Login.jsx';
import Dashboard from './pages/admin/Dashboard.jsx';
import SessionCreate from './pages/admin/SessionCreate.jsx';
import SessionDetail from './pages/admin/SessionDetail.jsx';
import Informe from './pages/admin/Informe.jsx';
import Users from './pages/admin/Users.jsx';
import Empresas from './pages/admin/Empresas.jsx';
import Privacidad from './pages/admin/Privacidad.jsx';
import RequireAdmin from './pages/admin/RequireAdmin.jsx';
import AttendeeFlow from './pages/attendee/AttendeeFlow.jsx';
import { AuthProvider } from './lib/auth.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/admin" replace />} />

      <Route
        path="/admin/*"
        element={
          <AuthProvider>
            <Routes>
              <Route path="login" element={<Login />} />
              <Route
                index
                element={
                  <RequireAdmin>
                    <Dashboard />
                  </RequireAdmin>
                }
              />
              <Route
                path="sessions/new"
                element={
                  <RequireAdmin roles={['administrador', 'facilitador']}>
                    <SessionCreate />
                  </RequireAdmin>
                }
              />
              <Route
                path="sessions/:id"
                element={
                  <RequireAdmin>
                    <SessionDetail />
                  </RequireAdmin>
                }
              />
              <Route
                path="sessions/:id/informe"
                element={
                  <RequireAdmin>
                    <Informe />
                  </RequireAdmin>
                }
              />
              <Route
                path="users"
                element={
                  <RequireAdmin roles={['administrador']}>
                    <Users />
                  </RequireAdmin>
                }
              />
              <Route
                path="empresas"
                element={
                  <RequireAdmin roles={['administrador']}>
                    <Empresas />
                  </RequireAdmin>
                }
              />
              <Route
                path="privacidad"
                element={
                  <RequireAdmin roles={['administrador']}>
                    <Privacidad />
                  </RequireAdmin>
                }
              />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </AuthProvider>
        }
      />

      {/* El flujo del asistente es público: no carga la sesión del administrador. */}
      <Route path="/s/:token" element={<AttendeeFlow />} />

      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes>
  );
}
