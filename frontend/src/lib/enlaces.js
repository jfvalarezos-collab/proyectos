// Reconoce el enlace pegado por el administrador y lo convierte a su versión "incrustable":
// la mayoría de plataformas bloquean su página normal dentro de otra web y el trabajador veía
// un recuadro en blanco. También decide el tipo de material (video o presentación).

const YOUTUBE_ID = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{6,})/i;

const PLATAFORMAS = [
  {
    nombre: 'YouTube',
    tipo: 'video',
    test: (u) => YOUTUBE_ID.test(u.href),
    // El reproductor de YouTube detecta solo el final del video: se deja el enlace estándar.
    embed: (u) => `https://www.youtube.com/watch?v=${u.href.match(YOUTUBE_ID)[1]}`,
  },
  {
    nombre: 'Vimeo',
    tipo: 'video',
    test: (u) => /(^|\.)vimeo\.com$/.test(u.hostname),
    embed: (u) => {
      const id = u.pathname.match(/(\d{6,})/)?.[1];
      return id ? `https://player.vimeo.com/video/${id}` : u.href;
    },
  },
  {
    nombre: 'Canva',
    tipo: 'presentacion',
    test: (u) => /(^|\.)canva\.com$/.test(u.hostname) && /\/design\//.test(u.pathname),
    embed: (u) => {
      const m = u.pathname.match(/\/design\/([^/]+)\/([^/]+)/);
      return m ? `https://www.canva.com/design/${m[1]}/${m[2]}/view?embed` : u.href;
    },
    aviso: 'En Canva, el diseño debe estar compartido como "Cualquier persona con el enlace puede ver".',
  },
  {
    nombre: 'Prezi',
    tipo: 'presentacion',
    test: (u) => /(^|\.)prezi\.com$/.test(u.hostname),
    embed: (u) => {
      const p = u.pathname.match(/^\/p\/(?:embed\/)?([\w-]+)/);
      if (p) return `https://prezi.com/p/embed/${p[1]}/`;
      const v = u.pathname.match(/^\/(?:i\/)?view\/([\w-]+)/);
      return v ? `https://prezi.com/view/${v[1]}/` : u.href;
    },
    aviso: 'En Prezi, la presentación debe ser pública o compartida con enlace.',
  },
  {
    nombre: 'Google Slides',
    tipo: 'presentacion',
    test: (u) => u.hostname === 'docs.google.com' && /^\/presentation\/d\//.test(u.pathname),
    embed: (u) => `https://docs.google.com/presentation/d/${u.pathname.split('/')[3]}/embed`,
    aviso: 'Compártela como "Cualquier persona con el enlace".',
  },
  {
    nombre: 'Google Docs',
    tipo: 'presentacion',
    test: (u) => u.hostname === 'docs.google.com' && /^\/document\/d\//.test(u.pathname),
    embed: (u) => `https://docs.google.com/document/d/${u.pathname.split('/')[3]}/preview`,
    aviso: 'Compártelo como "Cualquier persona con el enlace".',
  },
  {
    nombre: 'Google Drive',
    tipo: 'video',
    test: (u) => u.hostname === 'drive.google.com' && /\/file\/d\//.test(u.pathname),
    embed: (u) => `https://drive.google.com/file/d/${u.pathname.match(/\/file\/d\/([^/]+)/)[1]}/preview`,
    aviso: 'Compártelo como "Cualquier persona con el enlace". Si es un documento, mejor descárgalo y súbelo como archivo.',
  },
  {
    nombre: 'Genially',
    tipo: 'presentacion',
    test: (u) => /(^|\.)(genial\.ly|genially\.com)$/.test(u.hostname),
    embed: (u) => u.href,
  },
];

// Devuelve { valido, plataforma, materialTipo, url, aviso } o { valido: false, error }.
export function detectarEnlace(texto) {
  const limpio = String(texto ?? '').trim();
  let u;
  try {
    u = new URL(limpio);
  } catch {
    return { valido: false, error: 'Pega un enlace completo, que empiece con https://' };
  }
  if (!['https:', 'http:'].includes(u.protocol)) {
    return { valido: false, error: 'El enlace debe empezar con https://' };
  }
  const p = PLATAFORMAS.find((x) => x.test(u));
  if (!p) {
    return {
      valido: true,
      plataforma: 'Enlace web',
      materialTipo: 'presentacion',
      url: u.href,
      aviso: 'Algunas páginas no permiten mostrarse dentro de otra web. Revisa la vista previa antes de publicar.',
    };
  }
  return { valido: true, plataforma: p.nombre, materialTipo: p.tipo, url: p.embed(u), aviso: p.aviso };
}

// Para mostrar enlaces guardados antes de esta mejora (p. ej. un Canva sin "?embed").
export function urlIncrustable(url) {
  const r = detectarEnlace(url);
  return r.valido ? r.url : url;
}
