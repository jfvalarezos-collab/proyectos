// Conversión del material subido a formatos que se ven bien en cualquier celular.
//   Documentos (PDF, PowerPoint, Word) → imágenes JPG, una por página/diapositiva.
//     Los visores de PDF incrustados fallan en muchos celulares (pantalla en blanco o solo un
//     botón de descarga); una imagen por página se ve en cualquiera.
//   Videos (mp4, mov, avi, wmv, mkv, webm…) → MP4 H.264 + AAC, máximo 720p, con "faststart"
//     para que empiece a reproducirse antes de terminar de descargar. Además de reducir el peso,
//     hace reproducibles formatos que ningún navegador abre (wmv, avi).
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import { requerir } from './mediaTools.js';
import { convertOfficeToPdf } from './pptxConvert.service.js';

const execFileAsync = promisify(execFile);

export const MAX_PAGINAS = 200;

export const EXT_DOCUMENTO_OFFICE = new Set(['.pptx', '.ppt', '.pps', '.ppsx', '.odp', '.docx', '.doc', '.odt', '.rtf']);
export const EXT_PDF = new Set(['.pdf']);
export const EXT_VIDEO = new Set(['.mp4', '.mov', '.avi', '.wmv', '.mkv', '.webm', '.m4v', '.3gp', '.mpeg', '.mpg']);
export const EXT_IMAGEN = new Set(['.jpg', '.jpeg', '.png', '.webp']);

export function clasificar(ext) {
  if (EXT_PDF.has(ext) || EXT_DOCUMENTO_OFFICE.has(ext)) return 'documento';
  if (EXT_VIDEO.has(ext)) return 'video';
  if (EXT_IMAGEN.has(ext)) return 'imagen';
  return null;
}

// Verificación del contenido real (no solo la extensión), para que nadie suba, por ejemplo,
// un ejecutable renombrado como .pdf.
export function firmaValida(ext, cabecera) {
  const hex = cabecera.subarray(0, 12).toString('hex');
  const ascii = cabecera.subarray(0, 12).toString('latin1');
  if (ext === '.pdf') return ascii.startsWith('%PDF');
  if (['.pptx', '.ppsx', '.docx', '.odt', '.odp'].includes(ext)) return hex.startsWith('504b0304'); // ZIP
  if (['.ppt', '.pps', '.doc'].includes(ext)) return hex.startsWith('d0cf11e0a1b11ae1'); // OLE2
  if (ext === '.rtf') return ascii.startsWith('{\\rtf');
  if (ext === '.png') return hex.startsWith('89504e47');
  if (ext === '.jpg' || ext === '.jpeg') return hex.startsWith('ffd8ff');
  if (ext === '.webp') return ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP';
  if (EXT_VIDEO.has(ext)) {
    // mp4/mov/m4v/3gp: "ftyp" en el byte 4; avi: RIFF…AVI; wmv: ASF; mkv/webm: EBML; mpeg: 000001Bx
    return (
      ascii.slice(4, 8) === 'ftyp' ||
      ascii.slice(4, 8) === 'moov' ||
      ascii.slice(4, 8) === 'mdat' ||
      (ascii.startsWith('RIFF') && ascii.slice(8, 11) === 'AVI') ||
      hex.startsWith('3026b2758e66cf11') ||
      hex.startsWith('1a45dfa3') ||
      /^000001b[03a]/.test(hex)
    );
  }
  return false;
}

export function leerCabecera(ruta) {
  const fd = fs.openSync(ruta, 'r');
  try {
    const buf = Buffer.alloc(16);
    fs.readSync(fd, buf, 0, 16, 0);
    return buf;
  } finally {
    fs.closeSync(fd);
  }
}

// PDF → JPG por página (ancho máximo 1400 px, calidad 80). Devuelve las rutas en orden.
export async function pdfAImagenes(pdfPath, outDir, base) {
  const pdftoppm = requerir('pdftoppm');
  const prefijo = path.join(outDir, base);
  try {
    await execFileAsync(
      pdftoppm,
      ['-jpeg', '-jpegopt', 'quality=80', '-scale-to', '1400', '-l', String(MAX_PAGINAS), pdfPath, prefijo],
      { timeout: 300_000, windowsHide: true }
    );
  } catch (err) {
    const e = new Error('No se pudieron generar las páginas del documento. Verifica que el PDF no esté dañado o protegido.', {
      cause: err,
    });
    e.expose = true;
    throw e;
  }
  // pdftoppm nombra base-1.jpg… o base-01.jpg… según el total de páginas.
  const re = new RegExp(`^${base}-(\\d+)\\.jpg$`);
  const paginas = fs
    .readdirSync(outDir)
    .map((f) => ({ f, m: f.match(re) }))
    .filter((x) => x.m)
    .sort((a, b) => Number(a.m[1]) - Number(b.m[1]))
    .map((x) => path.join(outDir, x.f));
  if (paginas.length === 0) {
    const e = new Error('El documento no tiene páginas que mostrar.');
    e.expose = true;
    throw e;
  }
  return paginas;
}

export async function convertirDocumento({ ruta, ext, outDir, base, onEtapa }) {
  let pdf = ruta;
  if (EXT_DOCUMENTO_OFFICE.has(ext)) {
    onEtapa?.('Convirtiendo a PDF…', 15);
    pdf = await convertOfficeToPdf(ruta, outDir);
    fs.rmSync(ruta, { force: true }); // el original de Office ya no se necesita
  }
  onEtapa?.('Generando las páginas para celular…', 55);
  const paginas = await pdfAImagenes(pdf, outDir, base);
  return { pdf, paginas };
}

async function duracionSegundos(ruta) {
  const ffprobe = requerir('ffprobe');
  try {
    const { stdout } = await execFileAsync(
      ffprobe,
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', ruta],
      { timeout: 60_000, windowsHide: true }
    );
    const s = Number.parseFloat(stdout);
    return Number.isFinite(s) ? s : 0;
  } catch (err) {
    const e = new Error('El archivo de video no se pudo leer. Verifica que no esté dañado.', { cause: err });
    e.expose = true;
    throw e;
  }
}

// Comprime/convierte el video. onProgreso(0..100) se llama mientras avanza.
export async function convertirVideo({ ruta, salida, onProgreso }) {
  const ffmpeg = requerir('ffmpeg');
  const total = await duracionSegundos(ruta);
  const args = [
    '-hide_banner', '-y', '-i', ruta,
    // Máximo 1280 px de ancho (720p), sin agrandar videos más pequeños; dimensiones pares.
    '-vf', "scale='min(1280,iw)':-2",
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '96k', '-ac', '2',
    '-movflags', '+faststart',
    '-progress', 'pipe:1', '-nostats',
    salida,
  ];
  await new Promise((resolve, reject) => {
    const p = spawn(ffmpeg, args, { windowsHide: true });
    let stderr = '';
    p.stderr.on('data', (d) => {
      stderr = (stderr + d.toString()).slice(-4000);
    });
    p.stdout.on('data', (d) => {
      const m = d.toString().match(/out_time_ms=(\d+)/g);
      if (m && total > 0) {
        const us = Number(m.at(-1).split('=')[1]);
        onProgreso?.(Math.min(99, Math.round((us / 1e6 / total) * 100)));
      }
    });
    // Tope de seguridad: 2 horas por video.
    const timer = setTimeout(() => p.kill('SIGKILL'), 2 * 60 * 60 * 1000);
    p.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    p.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) return resolve();
      const e = new Error('No se pudo procesar el video. Prueba con otro formato (por ejemplo MP4).', {
        cause: new Error(stderr),
      });
      e.expose = true;
      reject(e);
    });
  });
  return { duracionSegundos: total };
}
