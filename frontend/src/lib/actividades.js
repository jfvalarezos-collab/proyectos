import { GraduationCap, HardHat, Presentation, Briefcase, Sparkles } from 'lucide-react';

// Catálogo único de tipos de actividad (antes vivía solo en SessionCreate). Cada tipo tiene
// su ícono y color para que el panel sea reconocible de un vistazo.
export const ACTIVIDADES = [
  {
    value: 'induccion_reinduccion',
    label: 'Inducción / Reinducción',
    icon: GraduationCap,
    tone: 'bg-brand-50 text-brand-600 ring-brand-100',
  },
  {
    value: 'charla_seguridad',
    label: 'Charla de seguridad',
    icon: HardHat,
    tone: 'bg-safety-50 text-safety-600 ring-safety-100',
  },
  {
    value: 'seminario_taller',
    label: 'Seminario / Taller / Curso',
    icon: Presentation,
    tone: 'bg-violet-50 text-violet-600 ring-violet-100',
  },
  {
    value: 'capacitacion_cargo',
    label: 'Capacitación específica al cargo',
    icon: Briefcase,
    tone: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  },
  {
    value: 'otra',
    label: 'Otra',
    icon: Sparkles,
    tone: 'bg-slate-100 text-slate-600 ring-slate-200',
  },
];

export function getActividad(value) {
  return ACTIVIDADES.find((a) => a.value === value) ?? ACTIVIDADES[ACTIVIDADES.length - 1];
}

// Fechas guardadas como DD/MM/AAAA → Date (o null si no se puede leer).
export function parseFecha(fecha) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(fecha?.trim() ?? '');
  if (!m) return null;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
}
