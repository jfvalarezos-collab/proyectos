// Utilidades del formato del registro de asistencia por empresa (punto 4).

// ¿La empresa configuró algo de su formato? Si no, se usa el genérico.
export function tieneFormato(e) {
  return !!(
    e &&
    (e.logo_url || e.formato_codigo || e.formato_version || e.formato_fecha || e.formato_titulo || e.formato_sistema || e.campos_extra?.length)
  );
}

// Código con que saldrá el registro de una capacitación de esa empresa.
export function codigoDeEmpresa(e) {
  return tieneFormato(e) ? e.formato_codigo || 'FT-SST-02' : null;
}

// Campos que llena el facilitador en cada capacitación.
export function camposCapacitacion(campos) {
  return (campos ?? []).filter((c) => c.tipo === 'capacitacion');
}

// Primer campo obligatorio vacío (o null si todo está completo).
export function campoObligatorioVacio(campos, valores) {
  return camposCapacitacion(campos).find((c) => c.obligatorio && !String(valores?.[c.id] ?? '').trim()) ?? null;
}
