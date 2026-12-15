import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { v4 as uuid } from 'uuid';
import { convertPptxToPdf } from '../services/pptxConvert.service.js';
import { uploadsDir } from '../config/storage.js';
import {
  clasificar,
  firmaValida,
  leerCabecera,
  convertirDocumento,
  convertirVideo,
  MAX_PAGINAS,
} from '../services/materialConvert.service.js';
import { crearTrabajo, obtenerTrabajo } from '../services/jobs.service.js';

const MB = 1024 * 1024;
const LIMITE_POR_TIPO = { documento: 100 * MB, imagen: 15 * MB, video: 500 * MB };

// ---------------------------------------------------------------------------------------------
// Subida clásica (POST /api/admin/uploads): se mantiene igual para no romper el editor anterior.
// ---------------------------------------------------------------------------------------------
const ALLOWED = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.pptx', '.mp4', '.wmv', '.mov', '.avi']);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuid()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 500 * MB },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED.has(ext)) {
      const err = new Error('Tipo de archivo no permitido (solo PDF, PPTX, imágenes o video: mp4/wmv/mov/avi)');
      err.isUploadError = true;
      return cb(err);
    }
    cb(null, true);
  },
});

const router = Router();

router.post('/', upload.array('archivos', 20), async (req, res, next) => {
  try {
    const files = [];
    for (const f of req.files ?? []) {
      const ext = path.extname(f.filename).toLowerCase();
      if (ext === '.pptx') {
        const pdfPath = await convertPptxToPdf(f.path, uploadsDir);
        fs.unlink(f.path, () => {}); // ya no necesitamos el .pptx original
        files.push({
          url: `/uploads/${path.basename(pdfPath)}`,
          originalName: f.originalname.replace(/\.pptx$/i, '.pdf'),
          convertedFrom: 'pptx',
        });
      } else {
        files.push({ url: `/uploads/${f.filename}`, originalName: f.originalname });
      }
    }
    res.status(201).json({ files });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------------------------
// Subida universal (POST /api/admin/uploads/material): detecta el tipo y lo prepara para celular.
//   - Varias imágenes            → diapositivas (respuesta inmediata).
//   - Un PDF/PowerPoint/Word      → imágenes por página (trabajo en segundo plano).
//   - Un video                    → MP4 comprimido (trabajo en segundo plano).
// La respuesta trae { materialTipo, materialPayload } listo para guardar en la capacitación, o
// { trabajo } para consultar en GET /api/admin/uploads/trabajos/:id.
// ---------------------------------------------------------------------------------------------
const uploadMaterial = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => cb(null, `${uuid()}-original${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 500 * MB, files: MAX_PAGINAS },
  fileFilter: (req, file, cb) => {
    if (!clasificar(path.extname(file.originalname).toLowerCase())) {
      const err = new Error(
        'Formato no admitido. Sube PowerPoint, Word, PDF, imágenes (JPG, PNG, WEBP) o video (MP4, MOV, AVI, WMV…).'
      );
      err.isUploadError = true;
      return cb(err);
    }
    cb(null, true);
  },
});

function rechazar(res, archivos, status, error) {
  for (const f of archivos) fs.rm(f.path, { force: true }, () => {});
  return res.status(status).json({ error });
}

const nombreSeguro = (n) => String(n).replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 150) || 'material';
const urlDe = (ruta) => `/uploads/${path.basename(ruta)}`;

router.post('/material', uploadMaterial.array('archivos', MAX_PAGINAS), (req, res) => {
  const archivos = req.files ?? [];
  if (archivos.length === 0) return res.status(400).json({ error: 'No se recibió ningún archivo' });

  const info = archivos.map((f) => {
    const ext = path.extname(f.originalname).toLowerCase();
    return { f, ext, tipo: clasificar(ext) };
  });

  for (const { f, ext, tipo } of info) {
    if (!firmaValida(ext, leerCabecera(f.path))) {
      return rechazar(res, archivos, 400, `"${nombreSeguro(f.originalname)}" no es un archivo ${ext} válido.`);
    }
    if (f.size > LIMITE_POR_TIPO[tipo]) {
      return rechazar(res, archivos, 413, `"${nombreSeguro(f.originalname)}" supera el máximo de ${LIMITE_POR_TIPO[tipo] / MB} MB para este tipo de archivo.`);
    }
  }

  // Solo imágenes → diapositivas, sin conversión.
  if (info.every((i) => i.tipo === 'imagen')) {
    const imagenes = info.map(({ f, ext }) => {
      const final = path.join(uploadsDir, `${uuid()}${ext}`);
      fs.renameSync(f.path, final);
      return urlDe(final);
    });
    return res.status(201).json({
      materialTipo: 'imagenes',
      materialPayload: { imagenes, segundosPorDiapositiva: 5 },
      detectado: imagenes.length === 1 ? 'imagen' : 'imagenes',
    });
  }

  if (archivos.length > 1) {
    return rechazar(res, archivos, 400, 'Sube un solo documento o video a la vez (varias a la vez solo se admite con imágenes).');
  }

  const { f, ext, tipo } = info[0];
  const nombreOriginal = nombreSeguro(f.originalname);
  const base = uuid();

  const trabajo = crearTrabajo(req.user.id, async (avance) => {
    try {
      if (tipo === 'documento') {
        avance('Preparando el documento…', 5);
        const { pdf, paginas } = await convertirDocumento({ ruta: f.path, ext, outDir: uploadsDir, base, onEtapa: avance });
        // El PDF queda con nombre propio (sin "-original") para ofrecer "abrir documento completo".
        const pdfFinal = path.join(uploadsDir, `${base}.pdf`);
        if (pdf !== pdfFinal) fs.renameSync(pdf, pdfFinal);
        return {
          materialTipo: 'imagenes',
          materialPayload: {
            imagenes: paginas.map(urlDe),
            documentoUrl: urlDe(pdfFinal),
            nombreOriginal,
            segundosPorDiapositiva: 5,
          },
          detectado: ext === '.pdf' ? 'pdf' : ['.docx', '.doc', '.odt', '.rtf'].includes(ext) ? 'word' : 'powerpoint',
        };
      }
      // video
      avance('Comprimiendo el video para celulares…', 1);
      const salida = path.join(uploadsDir, `${base}.mp4`);
      const pesoOriginal = f.size;
      const { duracionSegundos } = await convertirVideo({ ruta: f.path, salida, onProgreso: (p) => avance(undefined, p) });
      fs.rmSync(f.path, { force: true });
      return {
        materialTipo: 'video',
        materialPayload: {
          archivoUrl: urlDe(salida),
          nombreOriginal,
          duracionEstimadaMin: Math.max(1, Math.round(duracionSegundos / 60)),
        },
        detectado: 'video',
        pesoOriginalMB: Math.round((pesoOriginal / MB) * 10) / 10,
        pesoFinalMB: Math.round((fs.statSync(salida).size / MB) * 10) / 10,
      };
    } catch (err) {
      // Limpieza de todo lo generado para este archivo.
      fs.rmSync(f.path, { force: true });
      for (const n of fs.readdirSync(uploadsDir)) if (n.startsWith(base)) fs.rmSync(path.join(uploadsDir, n), { force: true });
      throw err;
    }
  });

  res.status(202).json({ trabajo: { id: trabajo.id, estado: trabajo.estado, etapa: trabajo.etapa, progreso: 0 }, detectado: tipo });
});

router.get('/trabajos/:id', (req, res) => {
  const t = obtenerTrabajo(req.params.id);
  // Cada usuario solo ve sus propios trabajos.
  if (!t || t.userId !== req.user.id) return res.status(404).json({ error: 'Trabajo no encontrado (si el servidor se reinició, vuelve a subir el archivo)' });
  res.json({ id: t.id, estado: t.estado, etapa: t.etapa, progreso: t.progreso, resultado: t.resultado, error: t.error });
});

export default router;
