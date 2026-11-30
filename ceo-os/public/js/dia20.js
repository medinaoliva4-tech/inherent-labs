// Presentación del día 20: solo lo aprobado en el ciclo, sin dinero, horas ni notas internas.
// Puro: no DOM ni red.
import { construirHilo } from './hilo.js';

export const SIN_DATOS = '⚠️ SIN DATOS';
const SENSIBLE = /costo|costos|precio|precios|monto|tarifa|margen|fee|hora|horas|intern|nota|secreto|token|password|clave/i;
// En el texto libre se buscan palabras enteras: «ahora», «internacional» o «mensaje clave» no son datos internos.
const SENSIBLE_TEXTO = /(?<![\p{L}])(costos?|precios?|montos?|tarifas?|m[aá]rgen(es)?|fees?|horas?|intern[oa]s?|secretos?|tokens?|passwords?|contraseñas?|nota interna)(?![\p{L}])/iu;
const texto = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 1200);
const seguroTexto = (v) => texto(v).split(/\n+/).filter((x) => !SENSIBLE_TEXTO.test(x) && !/(?:Q|USD|US\$|\$)\s*[\d,.]+/i.test(x)).join(' · ').slice(0, 1200);

function publico(v, clave = '') {
  if (SENSIBLE.test(clave)) return undefined;
  if (typeof v === 'string') return seguroTexto(v);
  if (typeof v === 'number' || typeof v === 'boolean' || v === null) return v;
  if (Array.isArray(v)) return v.map((x) => publico(x, clave)).filter((x) => x !== undefined).slice(0, 40);
  if (!v || typeof v !== 'object') return undefined;
  const out = Object.create(null);
  for (const [k, x] of Object.entries(v)) {
    if (SENSIBLE.test(k) || ['__proto__', 'constructor', 'prototype'].includes(k)) continue;
    const y = publico(x, k); if (y !== undefined) out[k] = y;
  }
  return out;
}

const aprobado = (d, mes) => d && !d.archivado && d.ciclo === mes && ['Aprobado', 'Entregado'].includes(d.estado) && d.client_slug;

export function armarDia20({ slug = '', mes = '', entregables = [], hilo = null } = {}) {
  const aprobados = (Array.isArray(entregables) ? entregables : []).filter((d) => aprobado(d, mes) && String(d.client_slug).toLowerCase() === String(slug).toLowerCase());
  if (!aprobados.length) return { slug, mes, hayPiezas: false, slides: [{ id: 'sin-piezas', tipo: 'vacio', titulo: 'Aún no hay piezas aprobadas', texto: `${SIN_DATOS} · no hay entregables aprobados para este ciclo` }] };
  const slides = [{ id: 'portada', tipo: 'portada', titulo: `Lo aprobado del ciclo ${mes}`, texto: 'Esto es lo que quedó listo para compartir.' }];
  for (const d of aprobados) slides.push({ id: `entregable-${d.id}`, tipo: 'entregable', titulo: texto(d.titulo || d.tool), estado: d.estado, version: d.aprobado?.version || d.version || null, contenido: publico(d.contenido || {}), fuente: { id: d.id, tipo: 'entregable' } });
  const resultados = aprobados.flatMap((d) => (Array.isArray(d.resultado) ? d.resultado : []).map((r, i) => ({ ...r, id: `${d.id}-${i}`, fuente: d.id })));
  const items = resultados.map((r) => ({ id: r.id, metrica: seguroTexto(r.metrica), valor: publico(r.valor, 'valor'), fuente: { id: r.fuente, tipo: 'resultado' } })).filter((r) => r.metrica && !SENSIBLE_TEXTO.test(r.metrica));
  if (items.length) slides.push({ id: 'resultados', tipo: 'resultado', titulo: 'Lo que medimos', items });
  const h = hilo || construirHilo(aprobados, { slug });
  slides.push({ id: 'hilo', tipo: 'hilo', titulo: 'Cómo se conecta', nodos: (h.nodes || []).filter((n) => n.conocimiento === 'aprobado').map((n) => ({ id: n.id, titulo: seguroTexto(n.label), estado: n.estado, version: n.aprobadaV || null, fuente: { id: n.id, tipo: 'hilo' } })), relaciones: (h.edges || []).map(({ id, from, to, version }) => ({ id, from, to, version })) });
  return { slug, mes, hayPiezas: true, slides };
}
