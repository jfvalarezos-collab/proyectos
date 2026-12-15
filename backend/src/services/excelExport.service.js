import ExcelJS from 'exceljs';
import fs from 'node:fs';
import path from 'node:path';
import { uploadsDir } from '../config/storage.js';
import { formatoDeSesion, medidasImagen } from './formatoEmpresa.service.js';

// Medidas aproximadas de la cuadrícula en píxeles (columnas de ancho 4, filas de 15 pt).
const PX_COLUMNA = 33;
const PX_FILA = 20;

// Coloca el logo dentro del recuadro A1:I4 conservando su proporción y centrado.
function ponerLogo(workbook, ws, logoUrl) {
  const ruta = path.join(uploadsDir, path.basename(logoUrl || ''));
  if (!logoUrl || !fs.existsSync(ruta)) return false;
  const m = medidasImagen(ruta);
  if (!m) return false;
  const caja = { ancho: 9 * PX_COLUMNA - 12, alto: 4 * PX_FILA - 10 };
  const escala = Math.min(caja.ancho / m.ancho, caja.alto / m.alto);
  const ancho = Math.round(m.ancho * escala);
  const alto = Math.round(m.alto * escala);
  const x = (9 * PX_COLUMNA - ancho) / 2;
  const y = (4 * PX_FILA - alto) / 2;
  const id = workbook.addImage({ buffer: fs.readFileSync(ruta), extension: m.extension });
  ws.addImage(id, { tl: { col: x / PX_COLUMNA, row: y / PX_FILA }, ext: { width: ancho, height: alto } });
  return true;
}

// Bloque de campos adicionales: dos por fila (etiqueta + valor). Devuelve la siguiente fila libre.
function bloqueCampos(ws, fila, titulo, pares) {
  if (!pares.length) return fila;
  ws.mergeCells(`A${fila}:AA${fila}`);
  ws.getCell(`A${fila}`).value = titulo;
  styleTitle(ws.getCell(`A${fila}`), { size: 9 });
  borderAll(ws, `A${fila}`);
  fila += 1;
  const posiciones = [['A', 'F', 'G', 'N'], ['O', 'S', 'T', 'AA']];
  for (let i = 0; i < pares.length; i += 2) {
    ws.getRow(fila).height = 20;
    posiciones.forEach(([eIni, eFin, vIni, vFin], k) => {
      const par = pares[i + k];
      ws.mergeCells(`${eIni}${fila}:${eFin}${fila}`);
      ws.mergeCells(`${vIni}${fila}:${vFin}${fila}`);
      if (par) {
        ws.getCell(`${eIni}${fila}`).value = par[0];
        ws.getCell(`${eIni}${fila}`).font = { size: 8, bold: true };
        ws.getCell(`${vIni}${fila}`).value = par[1];
      }
      [eIni, vIni].forEach((c) => {
        ws.getCell(`${c}${fila}`).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
        borderAll(ws, `${c}${fila}`);
      });
    });
    fila += 1;
  }
  return fila;
}

const ACTIVIDAD_LABELS = {
  induccion_reinduccion: 'Inducción/Reinducción',
  charla_seguridad: 'Charla de seguridad',
  seminario_taller: 'Seminario / Taller / Curso',
  capacitacion_cargo: 'Capacitación especifica al cargo',
  otra: 'Otra',
};

const MATERIAL_LABELS = {
  video: 'Video (enlace)',
  presentacion: 'Enlace de presentación',
  texto: 'Texto / documento',
  imagenes: 'Presentaciones en Prezi/PowerPoint',
};

function mark(actividadTipo, key) {
  return actividadTipo === key ? '[X]' : '[ ]';
}

function splitFecha(fecha) {
  // Espera fecha en formato DD/MM/AAAA
  const partes = String(fecha || '').split('/');
  if (partes.length !== 3) return { dd: '', mm: '', aa: '' };
  return { dd: partes[0], mm: partes[1], aa: partes[2].slice(-2) };
}

function styleTitle(cell, { size = 10, bold = true } = {}) {
  cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  cell.font = { size, bold };
}

function borderAll(ws, range) {
  ws.getCell(range).border = {
    top: { style: 'thin' },
    left: { style: 'thin' },
    bottom: { style: 'thin' },
    right: { style: 'thin' },
  };
}

export async function buildAsistenciaWorkbook({ session, questions, attendees }) {
  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet('Asistencia', { pageSetup: { orientation: 'portrait', fitToPage: true } });

  ws.columns = Array.from({ length: 27 }, () => ({ width: 4 }));

  // Formato de la empresa (copia guardada en la capacitación) o el genérico de siempre.
  const formato = formatoDeSesion(session);

  ws.mergeCells('A1:I4');
  styleTitle(ws.getCell('A1'), { size: 9, bold: false });
  if (!ponerLogo(workbook, ws, formato.logoUrl)) {
    ws.getCell('A1').value = formato.personalizado ? formato.empresa || '' : 'LOGO EMPRESA';
  }

  ws.mergeCells('J1:AA1');
  ws.getCell('J1').value = formato.sistema;
  styleTitle(ws.getCell('J1'));

  ws.mergeCells('J2:AA3');
  ws.getCell('J2').value = formato.personalizado ? `Código:   ${formato.codigo}` : `NIVEL 7:   FORMATOS:   ${formato.codigo}`;
  styleTitle(ws.getCell('J2'));

  ws.mergeCells('J4:AA4');
  ws.getCell('J4').value = 'SG-SST';
  styleTitle(ws.getCell('J4'));

  ws.mergeCells('A5:S7');
  ws.getCell('A5').value = formato.titulo;
  styleTitle(ws.getCell('A5'), { size: 12 });

  ws.mergeCells('T5:V5');
  ws.getCell('T5').value = 'Fecha:';
  ws.mergeCells('W5:AA5');
  // Con formato de empresa, la fecha del encabezado es la del formato; la de la charla va en DD/MM/AA.
  ws.getCell('W5').value = (formato.personalizado && formato.fecha) || session.fecha || '';

  ws.mergeCells('T6:V6');
  ws.getCell('T6').value = 'Versión:';
  ws.mergeCells('W6:AA6');
  ws.getCell('W6').value = formato.version;

  ws.mergeCells('T7:AA7');
  ws.getCell('T7').value = 'Pagina 1 de 1';
  styleTitle(ws.getCell('T7'), { size: 9, bold: false });

  ws.mergeCells('A9:N9');
  ws.getCell('A9').value = 'Ciudad';
  ws.mergeCells('O9:X9');
  ws.getCell('O9').value = 'Lugar';
  ws.getCell('Y9').value = 'DD';
  ws.getCell('Z9').value = 'MM';
  ws.getCell('AA9').value = 'AA';
  ['A9', 'O9', 'Y9', 'Z9', 'AA9'].forEach((c) => styleTitle(ws.getCell(c), { size: 8 }));

  ws.mergeCells('A10:N10');
  ws.getCell('A10').value = session.ciudad || '';
  ws.mergeCells('O10:X10');
  ws.getCell('O10').value = session.lugar || '';
  const { dd, mm, aa } = splitFecha(session.fecha);
  ws.getCell('Y10').value = dd;
  ws.getCell('Z10').value = mm;
  ws.getCell('AA10').value = aa;

  ws.mergeCells('A11:I11');
  ws.getCell('A11').value = 'ACTIVIDAD REALIZADA';
  ws.mergeCells('J11:AA11');
  ws.getCell('J11').value = 'TEMAS TRATADOS';
  ['A11', 'J11'].forEach((c) => styleTitle(ws.getCell(c), { size: 9 }));

  // El bloque de actividades ocupa las filas 12 a 18 del formato; si hay menos opciones que
  // filas, las sobrantes quedan vacías para no descuadrar el merge de TEMAS TRATADOS (K12:AA18)
  // ni la tabla de asistentes que arranca en la fila 20.
  const ACTIVIDAD_FIRST_ROW = 12;
  Object.keys(ACTIVIDAD_LABELS).forEach((key, i) => {
    const r = ACTIVIDAD_FIRST_ROW + i;
    ws.mergeCells(`A${r}:I${r}`);
    const label = ACTIVIDAD_LABELS[key] + (key === 'otra' && session.actividad_otra_detalle ? ` (${session.actividad_otra_detalle})` : '');
    ws.getCell(`A${r}`).value = `${mark(session.actividad_tipo, key)} ${label}`;
    ws.getCell(`A${r}`).alignment = { vertical: 'middle', horizontal: 'left' };
  });

  ws.mergeCells('K12:AA18');
  ws.getCell('K12').value = session.temas_tratados || '';
  ws.getCell('K12').alignment = { vertical: 'top', horizontal: 'left', wrapText: true };

  // Campos adicionales que se llenan en cada capacitación (entre los datos y la tabla).
  let valores = session.campos_extra_valores ?? {};
  if (typeof valores === 'string') {
    try {
      valores = JSON.parse(valores);
    } catch {
      valores = {};
    }
  }
  const camposCapacitacion = formato.campos.filter((c) => c.tipo === 'capacitacion').map((c) => [c.etiqueta, valores[c.id] ?? '']);
  const camposFijos = formato.campos.filter((c) => c.tipo === 'fijo').map((c) => [c.etiqueta, c.valor]);

  let row = 20;
  if (camposCapacitacion.length) row = bloqueCampos(ws, 20, 'INFORMACIÓN ADICIONAL', camposCapacitacion) + 1;
  ws.mergeCells(`A${row}:A${row}`);
  ws.getCell(`A${row}`).value = 'No';
  ws.mergeCells(`B${row}:L${row}`);
  ws.getCell(`B${row}`).value = 'Nombre del Trabajador';
  ws.mergeCells(`M${row}:S${row}`);
  ws.getCell(`M${row}`).value = 'Cédula de Ciudadanía';
  ws.mergeCells(`T${row}:X${row}`);
  ws.getCell(`T${row}`).value = 'Cargo';
  ws.mergeCells(`Y${row}:AA${row}`);
  ws.getCell(`Y${row}`).value = 'Firma';
  ['A', 'B', 'M', 'T', 'Y'].forEach((c) => {
    styleTitle(ws.getCell(`${c}${row}`), { size: 9 });
    borderAll(ws, `${c}${row}`);
  });

  row += 1;
  const firstAttendeeRow = row;
  const list = attendees.length > 0 ? attendees : [];
  const rowCount = Math.max(list.length, 20);

  for (let i = 0; i < rowCount; i++) {
    const r = firstAttendeeRow + i;
    ws.getRow(r).height = 22;
    ws.mergeCells(`A${r}:A${r}`);
    ws.getCell(`A${r}`).value = i + 1;
    ws.mergeCells(`B${r}:L${r}`);
    ws.mergeCells(`M${r}:S${r}`);
    ws.mergeCells(`T${r}:X${r}`);
    ws.mergeCells(`Y${r}:AA${r}`);
    ['A', 'B', 'M', 'T', 'Y'].forEach((c) => borderAll(ws, `${c}${r}`));

    const attendee = list[i];
    if (attendee) {
      ws.getCell(`B${r}`).value = attendee.nombre;
      ws.getCell(`M${r}`).value = attendee.cedula;
      ws.getCell(`T${r}`).value = attendee.cargo;

      if (attendee.firma_png) {
        const base64 = attendee.firma_png.replace(/^data:image\/\w+;base64,/, '');
        const imageId = workbook.addImage({ base64, extension: 'png' });
        ws.addImage(imageId, {
          tl: { col: 24.1, row: r - 1 + 0.05 },
          ext: { width: 95, height: 26 },
        });
      }
    }
  }

  row = firstAttendeeRow + rowCount;

  row += 1;
  ws.mergeCells(`A${row}:AA${row}`);
  ws.getRow(row).height = 60;
  // El umbral de aprobación depende de la modalidad de la sesión: 5 preguntas (≥3, 60%)
  // o 10 preguntas (≥7, 70%). Ver la misma regla en quiz.routes.js.
  const minimoCorrectas = session.num_preguntas === 10 ? 7 : 3;
  const umbralPct = session.num_preguntas === 10 ? 70 : 60;
  const evaluacionResumen = attendees.length
    ? `Evaluación: ${attendees.filter((a) => a.aciertos_aprobados >= minimoCorrectas).length}/${attendees.length} asistentes aprobaron (≥${umbralPct}%).`
    : 'Evaluación: sin registros aún.';
  ws.getCell(`A${row}`).value =
    `Material utilizado: ${MATERIAL_LABELS[session.material_tipo] || session.material_tipo}` +
    (session.material_payload?.url ? ` — ${session.material_payload.url}` : '') +
    `\n${evaluacionResumen}`;
  ws.getCell(`A${row}`).alignment = { vertical: 'top', horizontal: 'left', wrapText: true };

  row += 1;
  ws.mergeCells(`A${row}:AA${row}`);
  ws.getCell(`A${row}`).value = 'Técnico en SST, responsable de la capacitación';
  styleTitle(ws.getCell(`A${row}`), { size: 10 });

  row += 1;
  ws.getRow(row).height = 40;
  ws.mergeCells(`A${row}:N${row}`);
  ws.getCell(`A${row}`).value = `Nombre: ${session.facilitador_nombre || ''}`;
  ws.mergeCells(`O${row}:AA${row}`);
  ws.getCell(`O${row}`).value = 'Firma y Cédula de Identidad';
  ['A', 'O'].forEach((c) => borderAll(ws, `${c}${row}`));

  // Campos fijos de la empresa (p. ej. Elaborado/Aprobado por) al pie del registro.
  if (camposFijos.length) bloqueCampos(ws, row + 2, 'CONTROL DEL DOCUMENTO', camposFijos);

  return workbook;
}
