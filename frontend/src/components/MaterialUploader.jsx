import { useEffect, useRef, useState } from 'react';
import { UploadCloud, Link2, FileText, Presentation, FileVideo, Image as ImageIcon, ArrowRight } from 'lucide-react';
import { api } from '../lib/api.js';
import { detectarEnlace } from '../lib/enlaces.js';
import { Alert, Spinner } from './ui.jsx';

export const ACCEPT_UNIVERSAL =
  '.pdf,.pptx,.ppt,.pps,.ppsx,.odp,.docx,.doc,.odt,.rtf,.jpg,.jpeg,.png,.webp,' +
  '.mp4,.mov,.avi,.wmv,.mkv,.webm,.m4v,.3gp,.mpeg,.mpg,' +
  'application/pdf,image/*,video/*';

const FORMATOS = [
  { icon: Presentation, texto: 'PowerPoint' },
  { icon: FileText, texto: 'PDF y Word' },
  { icon: ImageIcon, texto: 'Imágenes' },
  { icon: FileVideo, texto: 'Videos' },
];

function Barra({ valor }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-brand-100" role="progressbar" aria-valuenow={valor} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-brand-600 transition-[width] duration-300" style={{ width: `${valor}%` }} />
    </div>
  );
}

// Zona única para cargar el material: archivo (se detecta el tipo y se convierte en el
// servidor para verse bien en celular) o enlace (se convierte a su versión incrustable).
// Al terminar llama a onListo(materialTipo, materialPayload, resumen).
export default function MaterialUploader({ onListo }) {
  const [estado, setEstado] = useState({ fase: 'inicio' }); // inicio | subiendo | procesando
  const [error, setError] = useState('');
  const [arrastrando, setArrastrando] = useState(false);
  const [enlace, setEnlace] = useState('');
  const inputRef = useRef(null);
  const vivo = useRef(true);

  useEffect(() => () => {
    vivo.current = false;
  }, []);

  const ocupado = estado.fase !== 'inicio';

  async function esperarTrabajo(id) {
    for (;;) {
      await new Promise((r) => setTimeout(r, 1500));
      if (!vivo.current) return null;
      const t = await api.getTrabajo(id);
      if (t.estado === 'listo') return t.resultado;
      if (t.estado === 'error') throw new Error(t.error);
      setEstado({ fase: 'procesando', etapa: t.etapa, progreso: t.progreso });
    }
  }

  async function subir(files) {
    const lista = Array.from(files ?? []);
    if (!lista.length || ocupado) return;
    setError('');
    setEstado({ fase: 'subiendo', progreso: 0, nombre: lista.length === 1 ? lista[0].name : `${lista.length} archivos` });
    try {
      const fd = new FormData();
      lista.forEach((f) => fd.append('archivos', f));
      const r = await api.uploadMaterial(fd, (p) => setEstado((e) => ({ ...e, progreso: p })));
      let resultado = r;
      if (r.trabajo) {
        setEstado({ fase: 'procesando', etapa: r.trabajo.etapa, progreso: 0 });
        resultado = await esperarTrabajo(r.trabajo.id);
        if (!resultado) return;
      }
      onListo(resultado.materialTipo, resultado.materialPayload, resultado);
    } catch (err) {
      setError(err.message);
    } finally {
      if (vivo.current) setEstado({ fase: 'inicio' });
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  function usarEnlace(e) {
    e.preventDefault();
    setError('');
    const r = detectarEnlace(enlace);
    if (!r.valido) return setError(r.error);
    onListo(r.materialTipo, { url: r.url, duracionEstimadaMin: 5 }, { detectado: r.plataforma, aviso: r.aviso });
    setEnlace('');
  }

  const vistaPreviaEnlace = enlace.trim() ? detectarEnlace(enlace) : null;

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!ocupado) setArrastrando(true);
        }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(e) => {
          e.preventDefault();
          setArrastrando(false);
          subir(e.dataTransfer.files);
        }}
        className={`rounded-2xl border-2 border-dashed px-4 py-7 text-center transition-colors ${
          arrastrando ? 'border-brand-500 bg-brand-50' : 'border-slate-300 bg-slate-50/60'
        }`}
      >
        {estado.fase === 'inicio' ? (
          <>
            <UploadCloud className="mx-auto h-9 w-9 text-brand-600" aria-hidden />
            <p className="mt-2 font-bold text-slate-800">Arrastra aquí el material de la capacitación</p>
            <p className="text-sm text-slate-500">o</p>
            <button type="button" onClick={() => inputRef.current?.click()} className="btn-primary mt-2">
              Elegir archivo
            </button>
            <input
              ref={inputRef}
              type="file"
              className="sr-only"
              accept={ACCEPT_UNIVERSAL}
              multiple
              aria-label="Elegir archivo de material"
              onChange={(e) => subir(e.target.files)}
            />
            <ul className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs font-medium text-slate-500">
              {FORMATOS.map(({ icon: Icon, texto }) => (
                <li key={texto} className="inline-flex items-center gap-1">
                  <Icon className="h-3.5 w-3.5" aria-hidden /> {texto}
                </li>
              ))}
            </ul>
            <p className="hint mt-2">
              Se adapta solo para verse bien en celulares. Documentos hasta 100 MB, videos hasta 500 MB. Para
              diapositivas en imágenes, selecciona varias a la vez.
            </p>
          </>
        ) : (
          <div className="mx-auto max-w-md space-y-3 text-left" aria-live="polite">
            <p className="flex items-center gap-2 text-sm font-semibold text-brand-800">
              <Spinner className="h-4 w-4" />
              {estado.fase === 'subiendo' ? `Subiendo ${estado.nombre}… ${estado.progreso}%` : estado.etapa}
            </p>
            <Barra valor={estado.progreso ?? 0} />
            {estado.fase === 'procesando' && (
              <p className="hint">
                Puedes seguir completando el resto del formulario; no cierres esta página hasta que termine.
              </p>
            )}
          </div>
        )}
      </div>

      <form onSubmit={usarEnlace} className="space-y-2">
        <label htmlFor="material-enlace" className="label">O pega un enlace (YouTube, Canva, Prezi, Google Drive, Genially…)</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              id="material-enlace"
              className="input pl-10"
              placeholder="https://"
              inputMode="url"
              value={enlace}
              disabled={ocupado}
              onChange={(e) => setEnlace(e.target.value)}
            />
          </div>
          <button type="submit" className="btn-secondary" disabled={ocupado || !enlace.trim()}>
            Usar enlace <ArrowRight className="h-4 w-4" />
          </button>
        </div>
        {vistaPreviaEnlace?.valido && (
          <p className="text-xs text-slate-500">
            Detectado: <strong className="text-slate-700">{vistaPreviaEnlace.plataforma}</strong>
          </p>
        )}
      </form>

      {error && <Alert>{error}</Alert>}
    </div>
  );
}
