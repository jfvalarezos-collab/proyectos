const BASE = '/api';

function getToken() {
  return localStorage.getItem('sst_admin_token');
}

async function request(path, { method = 'GET', body, auth = false, isForm = false } = {}) {
  const headers = {};
  if (!isForm) headers['Content-Type'] = 'application/json';
  if (auth) {
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });

  if (res.status === 204) return null;

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : await res.blob();

  // Sesión vencida, usuario desactivado o token de una versión anterior: se limpia y se
  // vuelve al login, en vez de dejar el panel mostrando errores.
  if (res.status === 401 && auth) {
    clearAdminToken();
    if (!window.location.pathname.startsWith('/admin/login')) {
      window.location.assign('/admin/login?expirada=1');
    }
  }

  if (!res.ok) {
    const message = isJson ? data?.error || 'Error inesperado' : 'Error inesperado';
    const err = new Error(message);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

// Subida con barra de progreso real (fetch no informa el avance del envío; XMLHttpRequest sí).
// Útil para videos de cientos de MB.
function uploadWithProgress(path, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}${path}`);
    const token = getToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onerror = () => reject(new Error('Se perdió la conexión mientras se subía el archivo. Intenta de nuevo.'));
    xhr.onload = () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* respuesta no JSON */
      }
      if (xhr.status === 401) {
        clearAdminToken();
        window.location.assign('/admin/login?expirada=1');
      }
      if (xhr.status >= 200 && xhr.status < 300) return resolve(data);
      const err = new Error(
        data?.error || (xhr.status === 413 ? 'El archivo es demasiado grande.' : 'No se pudo subir el archivo.')
      );
      err.status = xhr.status;
      reject(err);
    };
    xhr.send(formData);
  });
}

async function downloadWithAuth(path) {
  const token = getToken();
  const res = await fetch(`${BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!res.ok) {
    let message = 'Error al descargar el archivo';
    const isJson = res.headers.get('content-type')?.includes('application/json');
    if (isJson) {
      const data = await res.json().catch(() => null);
      message = data?.error || message;
    }
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }

  const blob = await res.blob();
  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^";]+)"?/);
  const filename = match ? match[1] : 'export.xlsx';
  return { blob, filename };
}

export const api = {
  login: (usuario, password) => request('/auth/login', { method: 'POST', body: { usuario, password } }),
  me: () => request('/auth/me', { auth: true }),
  changeMyPassword: (actual, nueva) =>
    request('/auth/password', { method: 'POST', body: { actual, nueva }, auth: true }),

  listUsers: () => request('/admin/users', { auth: true }),
  createUser: (payload) => request('/admin/users', { method: 'POST', body: payload, auth: true }),
  updateUser: (id, payload) => request(`/admin/users/${id}`, { method: 'PUT', body: payload, auth: true }),
  resetUserPassword: (id, password) =>
    request(`/admin/users/${id}/password`, { method: 'POST', body: { password }, auth: true }),

  listSessions: () => request('/admin/sessions', { auth: true }),
  createSession: (payload) => request('/admin/sessions', { method: 'POST', body: payload, auth: true }),
  getSession: (id) => request(`/admin/sessions/${id}`, { auth: true }),
  updateSession: (id, payload) => request(`/admin/sessions/${id}`, { method: 'PUT', body: payload, auth: true }),
  deleteSession: (id) => request(`/admin/sessions/${id}`, { method: 'DELETE', auth: true }),
  getSessionQr: (id) => request(`/admin/sessions/${id}/qr`, { auth: true }),
  getInforme: (id) => request(`/admin/sessions/${id}/informe`, { auth: true }),
  redactarInformeIA: (id) => request(`/admin/sessions/${id}/informe/ia`, { method: 'POST', auth: true }),
  getSessionAttendees: (id) => request(`/admin/sessions/${id}/attendees`, { auth: true }),
  updateAttendee: (sessionId, attendeeId, payload) =>
    request(`/admin/sessions/${sessionId}/attendees/${attendeeId}`, { method: 'PUT', body: payload, auth: true }),
  deleteAttendee: (sessionId, attendeeId) =>
    request(`/admin/sessions/${sessionId}/attendees/${attendeeId}`, { method: 'DELETE', auth: true }),

  listEmpresas: () => request('/admin/empresas', { auth: true }),
  createEmpresa: (payload) => request('/admin/empresas', { method: 'POST', body: payload, auth: true }),
  subirLogoEmpresa: (id, formData) => request(`/admin/empresas/${id}/logo`, { method: 'POST', body: formData, auth: true, isForm: true }),
  updateEmpresa: (id, payload) => request(`/admin/empresas/${id}`, { method: 'PUT', body: payload, auth: true }),

  getPrivacidadEstado: () => request('/admin/privacidad/estado', { auth: true }),
  getBitacora: () => request('/admin/privacidad/bitacora', { auth: true }),
  setQuestions: (id, preguntas) =>
    request(`/admin/sessions/${id}/questions`, { method: 'PUT', body: { preguntas }, auth: true }),
  uploadFiles: (formData) => request('/admin/uploads', { method: 'POST', body: formData, auth: true, isForm: true }),
  uploadMaterial: (formData, onProgress) => uploadWithProgress('/admin/uploads/material', formData, onProgress),
  iaEstado: () => request('/admin/ia/estado', { auth: true }),
  generarPreguntas: (payload) => request('/admin/ia/preguntas', { method: 'POST', body: payload, auth: true }),
  getTrabajo: (id) => request(`/admin/uploads/trabajos/${id}`, { auth: true }),
  exportSession: (id) => downloadWithAuth(`/admin/sessions/${id}/export`),
  downloadDatabaseBackup: () => downloadWithAuth('/admin/backup'),

  getPublicSession: (token) => request(`/public/sessions/${token}`),
  contentStart: (token, participantToken) =>
    request(`/public/sessions/${token}/content/start`, { method: 'POST', body: { participantToken } }),
  contentStatus: (token, participantToken) =>
    request(`/public/sessions/${token}/content/status?participantToken=${encodeURIComponent(participantToken)}`),
  contentComplete: (token, participantToken, evidence) =>
    request(`/public/sessions/${token}/content/complete`, {
      method: 'POST',
      body: { participantToken, evidence },
    }),
  quizAttempts: (token, participantToken) =>
    request(`/public/sessions/${token}/quiz/attempts?participantToken=${encodeURIComponent(participantToken)}`),
  quizAttempt: (token, participantToken, respuestas) =>
    request(`/public/sessions/${token}/quiz/attempt`, {
      method: 'POST',
      body: { participantToken, respuestas },
    }),
  attendeeMe: (token, participantToken) =>
    request(`/public/sessions/${token}/attendees/me?participantToken=${encodeURIComponent(participantToken)}`),
  submitAttendee: (token, payload) =>
    request(`/public/sessions/${token}/attendees`, { method: 'POST', body: payload }),
};

export function saveAdminToken(token) {
  localStorage.setItem('sst_admin_token', token);
}
export function clearAdminToken() {
  localStorage.removeItem('sst_admin_token');
}
export function isAdminLoggedIn() {
  return !!getToken();
}
