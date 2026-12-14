import { useState } from 'react';
import { PlayCircle, Link2, FileText, Images, CheckCircle2, UploadCloud, Clock } from 'lucide-react';
import { api } from '../lib/api.js';
import { Spinner } from './ui.jsx';

const TIPOS = [
  {
    value: 'video',
    label: 'Video grabado',
    desc: 'YouTube, Vimeo, Drive, OneDrive…',
    icon: PlayCircle,
  },
  {
    value: 'presentacion',
    label: 'Presentación en línea',
    desc: 'Prezi, Canva, Genially, Slides…',
    icon: Link2,
  },
  {
    value: 'texto',
    label: 'Texto / documento',
    desc: 'Texto, PDF, PowerPoint o video',
    icon: FileText,
  },
  {
    value: 'imagenes',
    label: 'Presentación PowerPoint',
    desc: 'Archivo .pptx/.pdf o diapositivas',
    icon: Images,
  },
];

// Documentos (PDF/PPTX) y videos (presentaciones exportadas como .mp4/.wmv, grabaciones de
// NotebookLM, etc.) comparten el mismo input de "subir archivo completo" — sin esto en el
// accept, el selector de Windows los oculta aunque sí existan en la carpeta.
const DOCUMENTO_ACCEPT =
  '.pdf,.pptx,.mp4,.wmv,.mov,.avi,' +
  'application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,' +
  'video/mp4,video/x-ms-wmv,video/quicktime,video/x-msvideo';

// Una sesión guardada sin contenido real (ej. tipo "video" sin URL) deja al trabajador viendo
// una pantalla vacía sin nada que marque el contenido como visto — usado por SessionCreate y
// SessionDetail para bloquear el guardado antes de que eso llegue a publicarse.
export function materialTieneContenido(materialTipo, materialPayload = {}) {
  if (materialTipo === 'video' || materialTipo === 'presentacion') {
    return !!materialPayload.url?.trim();
  }
  if (materialTipo === 'texto') {
    return !!materialPayload.texto?.trim() || !!materialPayload.archivoUrl;
  }
  if (materialTipo === 'imagenes') {
    return !!materialPayload.archivoUrl || materialPayload.imagenes?.length > 0;
  }
  return false;
}

function UploadBox({ label, accept, multiple, onChange }) {
  return (
    <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/60 px-4 py-6 text-center transition hover:border-brand-400 hover:bg-brand-50/40">
      <UploadCloud className="h-8 w-8 text-brand-500" />
      <span className="text-sm font-semibold text-slate-700">Haz clic para elegir archivo{multiple ? 's' : ''}</span>
      <span className="hint max-w-md">{label}</span>
      <input type="file" className="sr-only" accept={accept} multiple={multiple} onChange={onChange} />
    </label>
  );
}

function Cargado({ children }) {
  return (
    <p className="mt-2 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 break-all">
      <CheckCircle2 className="h-4 w-4 shrink-0" /> {children}
    </p>
  );
}

function MinutosInput({ label, value, onChange }) {
  return (
    <div>
      <label className="label flex items-center gap-1.5">
        <Clock className="h-4 w-4 text-slate-400" /> Minutos mínimos de visualización
      </label>
      <input type="number" min="1" className="input w-32" value={value || ''} onChange={onChange} />
      <p className="hint mt-1">{label}</p>
    </div>
  );
}

export default function MaterialEditor({ materialTipo, materialPayload, onChange }) {
  const [uploadingLabel, setUploadingLabel] = useState('');
  const [uploadError, setUploadError] = useState('');

  function setPayload(patch) {
    onChange(materialTipo, { ...materialPayload, ...patch });
  }

  async function handleFileUpload(e, target) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    const isPptx = files.some((f) => /\.pptx$/i.test(f.name));
    setUploadingLabel(
      isPptx ? 'Convirtiendo PowerPoint a PDF… puede tardar unos segundos' : 'Subiendo…'
    );
    setUploadError('');
    try {
      const formData = new FormData();
      files.forEach((f) => formData.append('archivos', f));
      const { files: uploaded } = await api.uploadFiles(formData);
      if (target === 'imagenes') {
        setPayload({ imagenes: [...(materialPayload.imagenes || []), ...uploaded.map((f) => f.url)] });
      } else {
        setPayload({ archivoUrl: uploaded[0].url });
      }
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploadingLabel('');
      e.target.value = '';
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {TIPOS.map((t) => {
          const Icon = t.icon;
          const activo = materialTipo === t.value;
          return (
            <button
              type="button"
              key={t.value}
              onClick={() => !activo && onChange(t.value, {})}
              className={`flex items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition ${
                activo
                  ? 'border-brand-500 bg-brand-50 ring-4 ring-brand-100'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span
                className={`h-11 w-11 shrink-0 rounded-xl grid place-items-center ${
                  activo ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className={`block text-sm font-bold ${activo ? 'text-brand-800' : 'text-slate-800'}`}>
                  {t.label}
                </span>
                <span className="block text-xs text-slate-500">{t.desc}</span>
              </span>
            </button>
          );
        })}
      </div>

      {(materialTipo === 'video' || materialTipo === 'presentacion') && (
        <div className="space-y-4 animate-fade-up">
          <div>
            <label className="label">Enlace del material</label>
            <div className="relative">
              <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                className="input pl-10"
                placeholder="https://..."
                value={materialPayload.url || ''}
                onChange={(e) => setPayload({ url: e.target.value })}
              />
            </div>
          </div>
          <MinutosInput
            label="Tiempo que el asistente debe permanecer viendo el contenido antes de continuar. En enlaces de YouTube se ignora: se detecta automáticamente cuándo termina el video."
            value={materialPayload.duracionEstimadaMin}
            onChange={(e) => setPayload({ duracionEstimadaMin: Number(e.target.value) })}
          />
        </div>
      )}

      {materialTipo === 'texto' && (
        <div className="space-y-4 animate-fade-up">
          <div>
            <label className="label">Contenido de la capacitación</label>
            <textarea
              className="input h-36"
              placeholder="Pega aquí el contenido de la capacitación…"
              value={materialPayload.texto || ''}
              onChange={(e) => setPayload({ texto: e.target.value })}
            />
          </div>
          <div>
            <label className="label">O sube un archivo (opcional)</label>
            <UploadBox
              label="PDF, PowerPoint (.pptx) o video (.mp4, .wmv, .mov, .avi). El .pptx se convierte a PDF automáticamente."
              accept={DOCUMENTO_ACCEPT}
              onChange={(e) => handleFileUpload(e, 'documento')}
            />
            {materialPayload.archivoUrl && <Cargado>Documento cargado: {materialPayload.archivoUrl}</Cargado>}
          </div>
        </div>
      )}

      {materialTipo === 'imagenes' && (
        <div className="space-y-4 animate-fade-up">
          <div>
            <label className="label">Presentación completa</label>
            <UploadBox
              label=".pptx, .pdf o video (.mp4, .wmv, .mov, .avi — por ejemplo una presentación exportada como video o generada en NotebookLM). El .pptx se convierte a PDF automáticamente."
              accept={DOCUMENTO_ACCEPT}
              onChange={(e) => handleFileUpload(e, 'documento')}
            />
            {materialPayload.archivoUrl && <Cargado>Presentación cargada: {materialPayload.archivoUrl}</Cargado>}
          </div>

          {materialPayload.archivoUrl && (
            <MinutosInput
              label="Tiempo que el asistente debe permanecer viendo el contenido antes de continuar."
              value={materialPayload.duracionEstimadaMin}
              onChange={(e) => setPayload({ duracionEstimadaMin: Number(e.target.value) })}
            />
          )}

          <div>
            <label className="label">O, en vez del archivo, sube imágenes de las diapositivas (opcional)</label>
            <UploadBox
              label="Imágenes JPG o PNG, una por diapositiva."
              accept="image/*"
              multiple
              onChange={(e) => handleFileUpload(e, 'imagenes')}
            />
          </div>
          {materialPayload.imagenes?.length > 0 && (
            <div>
              <label className="label">Segundos mínimos por diapositiva</label>
              <input
                type="number"
                min="1"
                className="input w-32"
                value={materialPayload.segundosPorDiapositiva || 3}
                onChange={(e) => setPayload({ segundosPorDiapositiva: Number(e.target.value) })}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                {materialPayload.imagenes.map((url, i) => (
                  <div key={i} className="relative">
                    <img src={url} alt={`Diapositiva ${i + 1}`} className="h-20 rounded-lg border border-slate-200 shadow-sm" />
                    <span className="absolute left-1 top-1 rounded-md bg-slate-900/70 px-1.5 text-[10px] font-bold text-white">
                      {i + 1}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {uploadingLabel && (
        <p className="flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm font-medium text-brand-700">
          <Spinner className="h-4 w-4" /> {uploadingLabel}
        </p>
      )}
      {uploadError && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{uploadError}</p>}
    </div>
  );
}
