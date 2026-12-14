import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';

// ---------------------------------------------------------------------------
// Cabeceras de seguridad (helmet)
// ---------------------------------------------------------------------------
// La política CSP está ajustada a lo que la app realmente usa:
//  - script: solo el propio sitio + API de YouTube (detección de fin de video).
//  - frame: el material puede ser cualquier enlace https (Drive, OneDrive, Canva, Prezi,
//    Genially, Vimeo, YouTube…), por eso se permite https: en general pero nunca http:,
//    javascript: ni data:.
//  - style: Google Fonts + estilos en línea que React aplica con el atributo style.
//  - frame-ancestors 'self': nadie puede incrustar el panel en otro sitio (clickjacking).
// upgrade-insecure-requests se desactiva a propósito: la app también se usa por la red WiFi
// local con http://IP:3001, y esa directiva rompería ese acceso.
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      objectSrc: ["'none'"],
      formAction: ["'self'"],
      frameAncestors: ["'self'"],
      scriptSrc: ["'self'", 'https://www.youtube.com', 'https://s.ytimg.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      mediaSrc: ["'self'", 'blob:'],
      connectSrc: ["'self'"],
      frameSrc: ["'self'", 'https:'],
      workerSrc: ["'self'", 'blob:'],
    },
  },
  // Los PDF/videos subidos se muestran dentro de la propia app; same-origin basta.
  crossOriginResourcePolicy: { policy: 'same-origin' },
  // Necesario para que el reproductor de YouTube incrustado funcione.
  crossOriginEmbedderPolicy: false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
});

// ---------------------------------------------------------------------------
// CORS restringido
// ---------------------------------------------------------------------------
// El frontend se sirve desde el mismo dominio que la API, así que en producción no hace
// falta aceptar otros orígenes. Se permiten solo los definidos en PUBLIC_BASE_URL y,
// opcionalmente, CORS_ORIGINS (lista separada por comas) para casos especiales.
function allowedOrigins() {
  const list = [process.env.PUBLIC_BASE_URL, ...(process.env.CORS_ORIGINS || '').split(',')]
    .map((o) => o?.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return new Set(list);
}

export const restrictedCors = cors({
  origin(origin, cb) {
    // Sin cabecera Origin = misma página o herramientas como curl: se deja pasar; el
    // navegador no aplica CORS a peticiones del mismo origen.
    if (!origin) return cb(null, true);
    cb(null, allowedOrigins().has(origin.replace(/\/+$/, '')));
  },
});

// ---------------------------------------------------------------------------
// Límite de intentos
// ---------------------------------------------------------------------------
const mensaje = (texto) => ({ error: texto });

// Login: 5 intentos fallidos por IP cada 15 minutos (los exitosos no cuentan).
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: mensaje('Demasiados intentos fallidos. Espera 15 minutos antes de volver a intentar.'),
});

// Rutas públicas de los asistentes: generoso para que una capacitación con muchas personas
// en la misma red WiFi (misma IP pública) no se bloquee, pero corta abusos automatizados.
export const publicLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: mensaje('Demasiadas solicitudes. Espera un momento e intenta de nuevo.'),
});
