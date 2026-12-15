// Localiza los programas externos que usa la conversión de material:
//   soffice  (LibreOffice)  → PowerPoint/Word a PDF
//   pdftoppm (poppler)      → PDF a imágenes por página
//   ffmpeg / ffprobe        → compresión de video a MP4 compatible con celulares
//
// En Docker/Railway se instalan con apt y están en el PATH. En Windows se buscan además en las
// rutas típicas de instalación (instalador oficial y winget). Cada uno se puede forzar con una
// variable de entorno: LIBREOFFICE_PATH, PDFTOPPM_PATH, FFMPEG_PATH, FFPROBE_PATH.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const esWindows = process.platform === 'win32';
const localAppData = process.env.LOCALAPPDATA || '';
const wingetLinks = path.join(localAppData, 'Microsoft', 'WinGet', 'Links');
const wingetPackages = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');

// Busca <exe> dentro de los paquetes de winget (los "portables" como poppler no siempre
// quedan en el PATH). Recorre hasta 5 niveles.
function buscarEnWinget(prefijoPaquete, exe) {
  if (!esWindows || !fs.existsSync(wingetPackages)) return [];
  const encontrados = [];
  const recorrer = (dir, nivel) => {
    if (nivel > 5 || encontrados.length) return;
    let entradas = [];
    try {
      entradas = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entradas) {
      const p = path.join(dir, e.name);
      if (e.isFile() && e.name.toLowerCase() === exe.toLowerCase()) encontrados.push(p);
      else if (e.isDirectory()) recorrer(p, nivel + 1);
    }
  };
  for (const d of fs.readdirSync(wingetPackages)) {
    if (d.toLowerCase().startsWith(prefijoPaquete.toLowerCase())) recorrer(path.join(wingetPackages, d), 0);
  }
  return encontrados;
}

const CANDIDATOS = {
  soffice: () => [
    process.env.LIBREOFFICE_PATH,
    'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
    'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
    'soffice',
  ],
  pdftoppm: () => [
    process.env.PDFTOPPM_PATH,
    path.join(wingetLinks, 'pdftoppm.exe'),
    ...buscarEnWinget('oschwartz10612.Poppler', 'pdftoppm.exe'),
    'pdftoppm',
  ],
  ffmpeg: () => [
    process.env.FFMPEG_PATH,
    path.join(wingetLinks, 'ffmpeg.exe'),
    ...buscarEnWinget('Gyan.FFmpeg', 'ffmpeg.exe'),
    'ffmpeg',
  ],
  ffprobe: () => [
    process.env.FFPROBE_PATH,
    path.join(wingetLinks, 'ffprobe.exe'),
    ...buscarEnWinget('Gyan.FFmpeg', 'ffprobe.exe'),
    'ffprobe',
  ],
};

const NOMBRES = {
  soffice: 'LibreOffice',
  pdftoppm: 'poppler (pdftoppm)',
  ffmpeg: 'ffmpeg',
  ffprobe: 'ffmpeg (ffprobe)',
};

const cache = new Map();

// Un nombre sin ruta solo sirve si el sistema lo encuentra en el PATH.
function existeEnPath(cmd) {
  const r = spawnSync(cmd, ['-version'], { stdio: 'ignore', timeout: 15_000, windowsHide: true });
  return !(r.error && r.error.code === 'ENOENT');
}

export function localizar(herramienta) {
  if (cache.has(herramienta)) return cache.get(herramienta);
  let ruta = null;
  for (const c of CANDIDATOS[herramienta]().filter(Boolean)) {
    if (path.isAbsolute(c) ? fs.existsSync(c) : existeEnPath(c)) {
      ruta = c;
      break;
    }
  }
  if (ruta) cache.set(herramienta, ruta); // si no se encontró, se vuelve a buscar la próxima vez
  return ruta;
}

// Igual que localizar(), pero lanza un error claro (visible para el administrador) si falta.
export function requerir(herramienta) {
  const ruta = localizar(herramienta);
  if (!ruta) {
    const err = new Error(
      `El servidor no tiene instalado ${NOMBRES[herramienta]}, necesario para convertir este tipo de archivo. ` +
        'Avísale al responsable técnico.'
    );
    err.code = 'TOOL_NOT_FOUND';
    err.expose = true;
    throw err;
  }
  return ruta;
}

export function estadoHerramientas() {
  return Object.fromEntries(Object.keys(CANDIDATOS).map((h) => [h, !!localizar(h)]));
}
