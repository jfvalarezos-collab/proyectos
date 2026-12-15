import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { requerir } from './mediaTools.js';

const execFileAsync = promisify(execFile);

// Convierte un documento de Office (PowerPoint .pptx/.ppt/.odp o Word .docx/.doc/.odt/.rtf)
// a PDF usando LibreOffice en modo headless. Se usa un perfil de usuario temporal único por
// conversión (-env:UserInstallation) para evitar el error "otra instancia de soffice ya está
// en ejecución" cuando hay conversiones concurrentes o queda un proceso soffice.bin colgado.
export async function convertOfficeToPdf(inputPath, outputDir) {
  const soffice = requerir('soffice');

  const profileDir = path.join(os.tmpdir(), `lo-profile-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const profileUrl = `file:///${profileDir.replace(/\\/g, '/')}`;

  try {
    await execFileAsync(
      soffice,
      ['--headless', '--norestore', `-env:UserInstallation=${profileUrl}`, '--convert-to', 'pdf', '--outdir', outputDir, inputPath],
      { timeout: 180_000, windowsHide: true }
    );
  } catch (err) {
    // El detalle técnico (ruta de soffice, salida del proceso) queda en el log del servidor
    // vía `cause`; al administrador solo le llega un mensaje claro.
    const wrapped = new Error(
      'Falló la conversión del documento a PDF. Verifica que el archivo no esté dañado o protegido con contraseña, o expórtalo a PDF e intenta de nuevo.',
      { cause: err }
    );
    wrapped.code = 'CONVERSION_FAILED';
    wrapped.expose = true;
    throw wrapped;
  } finally {
    fs.rm(profileDir, { recursive: true, force: true }, () => {});
  }

  const outputPath = path.join(outputDir, `${path.basename(inputPath, path.extname(inputPath))}.pdf`);
  if (!fs.existsSync(outputPath)) {
    const err = new Error('La conversión terminó pero no se generó el archivo PDF esperado.');
    err.code = 'CONVERSION_OUTPUT_MISSING';
    err.expose = true;
    throw err;
  }
  return outputPath;
}

// Nombre anterior, usado por la subida clásica de .pptx (compatibilidad).
export const convertPptxToPdf = convertOfficeToPdf;
