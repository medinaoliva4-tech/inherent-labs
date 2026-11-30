// Propuesta automática: alcance con evidencia primero y precio después.
// Puro: no DOM, red ni acceso a datos. El servidor inyecta ficha, Contexto vivo y cotización.

export const SIN_DATOS = '⚠️ SIN DATOS';
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const clean = (v, n = 600) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const fuente = (x = {}) => ({
  id: clean(x.id || x.ruta || '', 120), tipo: clean(x.tipo || '', 40), titulo: clean(x.titulo || '', 160),
});
const fuenteFicha = () => ({ id: '00-onboarding/plan-contratado.md', tipo: 'ficha', titulo: 'Ficha de oferta' });

function citaDeFuente(f) {
  if (!f || f.interno) return [];
  const xs = [];
  for (const c of Array.isArray(f.compromisos) ? f.compromisos : []) if (c?.cita) xs.push({ texto: clean(c.cita), fuente: fuente(f), clase: 'compromiso' });
  const s = f.senales || {};
  for (const c of Array.isArray(s.quiere) ? s.quiere : []) if (c?.cita) xs.push({ texto: clean(c.cita), fuente: fuente(f), clase: 'necesidad' });
  if (xs.length) return xs;
  // Una fuente recién ingresada puede no traer el resumen del extractor: se conserva la cita literal marcada por el cliente.
  return clean(f.texto, 600).split(/\n+/).map((x) => clean(x.replace(/^\[[^\]]+\]\s*/, '').replace(/^[^:]{1,80}:\s*/, '')))
    .filter((x) => /\b(quier|necesit|busc|plan|entreg|resultado|alcance|incluy|contenido|voz|objetivo)\w*/i.test(x))
    .slice(0, 12).map((texto) => ({ texto, fuente: fuente(f), clase: 'necesidad' }));
}

export function armarPropuesta({ slug = '', nombre = '', ficha = {}, fuentes = [], cotizacion = null } = {}) {
  const alcance = [];
  for (const x of Array.isArray(ficha.incluye) ? ficha.incluye : []) {
    const k = clean(x?.k, 120), v = clean(x?.v, 600);
    if (!k || !v || BAD_KEYS.has(k.toLowerCase())) continue;
    alcance.push({ texto: `${k}: ${v}`, fuente: fuenteFicha(), tipo: 'ficha' });
  }
  const citas = fuentes.flatMap(citaDeFuente).filter((x) => x.texto && x.fuente.id).slice(0, 24);
  for (const c of citas) {
    if (!alcance.some((x) => x.texto === c.texto && x.fuente.id === c.fuente.id)) alcance.push({ texto: c.texto, fuente: c.fuente, tipo: 'llamada' });
  }
  const aprobado = cotizacion && ['Aprobada', 'Aceptada'].includes(cotizacion.status) || Boolean(cotizacion?.approved_at);
  const total = aprobado && Number.isFinite(Number(cotizacion?.total)) ? Number(cotizacion.total) : null;
  const precio = total === null ? null : {
    valor: total, moneda: clean(cotizacion.currency, 12) || null,
    fuente: { id: clean(cotizacion.id, 120), tipo: 'cotizador', titulo: clean(cotizacion.number || 'Cotización aprobada', 120) },
  };
  return {
    slug: clean(slug, 60), nombre: clean(nombre, 120), estado: 'Borrador', orden: ['alcance', 'precio'],
    alcance, precio, puedeEnviar: false,
    sinDatos: { alcance: alcance.length ? null : `${SIN_DATOS} · la ficha no trae la tabla «Qué incluye» y no hay llamadas con alcance`, precio: precio ? null : `${SIN_DATOS} · falta una cotización aprobada` },
  };
}

// Guarda solo un borrador. El precio siempre viene del servidor actual, nunca del cuerpo del cliente.
export function limpiarBorrador(borrador, base) {
  const alcance = (Array.isArray(borrador?.alcance) ? borrador.alcance : base?.alcance || []).map((x) => {
    const texto = clean(x?.texto, 600), f = fuente(x?.fuente);
    // Solo sobreviven puntos que el servidor generó (mismo texto y misma fuente): se puede quitar u ordenar, no inventar.
    return (base?.alcance || []).find((y) => y.texto === texto && y.fuente.id === f.id) || null;
  }).filter(Boolean).slice(0, 40);
  return { ...base, estado: 'Borrador', alcance, precio: base?.precio || null, puedeEnviar: false };
}
