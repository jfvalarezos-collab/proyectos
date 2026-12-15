import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { validarMaterial, textoValido, LIMITES } from '../services/validation.js';
import { generarPreguntas, iaDisponible, MODELO } from '../services/preguntasIA.service.js';
import { registrar } from '../services/audit.service.js';

// Montado detrás de requireAuth + requireRole('administrador', 'facilitador') en app.js.
const router = Router();

// Cada generación cuesta dinero: máximo 20 por usuario y por hora.
const limiteGeneracion = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `usuario:${req.user.id}`,
  message: { error: 'Llegaste al límite de 20 generaciones por hora. Intenta más tarde o escribe las preguntas a mano.' },
});

router.get('/estado', (req, res) => {
  res.json({ disponible: iaDisponible(), modelo: MODELO });
});

router.post('/preguntas', limiteGeneracion, async (req, res, next) => {
  const b = req.body ?? {};
  const cantidad = Number(b.numPreguntas ?? 10);
  if (![5, 10].includes(cantidad)) return res.status(400).json({ error: 'numPreguntas debe ser 5 o 10' });
  const invalido = validarMaterial(b.materialTipo, b.materialPayload ?? {});
  if (invalido) return res.status(400).json({ error: invalido });
  if (b.temasTratados !== undefined && !textoValido(String(b.temasTratados), LIMITES.textoLargo)) {
    return res.status(400).json({ error: 'Los temas tratados son demasiado largos' });
  }
  if (b.notas !== undefined && !textoValido(String(b.notas), 20_000)) {
    return res.status(400).json({ error: 'Las notas no pueden superar 20.000 caracteres' });
  }

  try {
    const r = await generarPreguntas({
      materialTipo: b.materialTipo,
      materialPayload: b.materialPayload ?? {},
      temasTratados: String(b.temasTratados ?? ''),
      notas: String(b.notas ?? ''),
      cantidad,
    });
    registrar(req, 'ia.generar_preguntas', {
      entidad: 'session',
      entidadId: b.sessionId ?? '',
      detalle: `${cantidad} preguntas desde ${r.fuente} (${r.uso?.input_tokens ?? '?'} tokens entrada, ${r.uso?.output_tokens ?? '?'} salida)`,
    });
    res.json({ preguntas: r.preguntas, fuente: r.fuente });
  } catch (err) {
    if (err.expose) {
      if (err.cause) console.error('Generación de preguntas con IA:', err.message, '-', err.cause.message);
      return res.status(err.status || 400).json({ error: err.message });
    }
    next(err);
  }
});

export default router;
