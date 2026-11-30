// R6 · Propuesta automática y presentación del día 20.
// Las salidas son borradores. No hay envío ni adaptador externo conectado.
import * as db from './db.js';
import { guardAny, levelOf, permiteArea, scoper, seesCosts } from './access.js';
import { body } from './http.js';
import { ficha } from './estrategia.js';
import * as intel from './intel.js';
import { fuentesParaPropuesta } from './contexto-vivo.js';
import { quoteTotal } from './flow.js';
import { armarPropuesta, limpiarBorrador } from '../../public/js/propuesta.js';
import { armarDia20 } from '../../public/js/dia20.js';
import { construirHilo } from '../../public/js/hilo.js';
import { AREA_DE } from '../../public/js/entregables.js';

export const COLL = 'propuestas';
const lc = (x) => String(x || '').toLowerCase();
const mesOk = (x) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(x || ''));
const slugOk = (x) => /^[a-z0-9][a-z0-9_-]{1,59}$/.test(String(x || ''));
const error = (res, e) => res.status(e.status || 500).json({ error: e.status ? e.message : 'No se pudo completar. Vuelve a intentar.', code: e.code || 'SERVIDOR' });
const vePrecio = (u) => u.role === 'ceo' || seesCosts(u) || (permiteArea(u, 'sales') && levelOf(u, 'sales') !== 'resumen');

async function acceso(req, res, slug, areas = ['sales', 'estrategia', 'clients']) {
  const u = await guardAny(req, res, areas); if (!u) return null;
  // «resumen» solo mira indicadores: no abre citas de llamadas ni el contenido de las piezas.
  if (u.role !== 'ceo' && !areas.some((x) => permiteArea(u, x) && levelOf(u, x) !== 'resumen')) { res.status(403).json({ error: 'Tu vista no abre esto' }); return null; }
  if (!slugOk(slug) || (slug === 'personal' && u.role !== 'ceo') || !(await intel.slugValido(slug))) { res.status(404).json({ error: 'No existe esa marca' }); return null; }
  const sc = await scoper(u);
  if (sc && slug !== 'inherent' && !sc.client(slug)) { res.status(404).json({ error: 'Esa marca no está entre las tuyas' }); return null; }
  return { u, sc };
}

async function cotizacionAprobada(u, sc, slug) {
  if (!vePrecio(u)) return null;
  const qs = (await db.list('quotes')).filter((q) => lc(q.client_slug) === lc(slug) && (!sc || sc.quotes(q)) && (q.status === 'Aceptada' || q.status === 'Aprobada' || q.approved_at));
  const q = qs.sort((a, z) => String(z.approved_at || z._meta?.updated_at || '').localeCompare(String(a.approved_at || a._meta?.updated_at || '')))[0];
  if (!q) return null;
  return { id: q.id, number: q.number, status: q.status, approved_at: q.approved_at, currency: q.currency, total: Array.isArray(q.items) && q.items.length ? quoteTotal(q) : null };
}

async function base(u, sc, slug) {
  const [f, fuentes, q] = await Promise.all([ficha(slug), fuentesParaPropuesta(u, slug), cotizacionAprobada(u, sc, slug)]);
  if (!f.hay) throw Object.assign(new Error('Falta la ficha de oferta: no puedo armar una propuesta.'), { status: 409, code: 'SIN_FICHA' });
  return armarPropuesta({ slug, nombre: f.nombre, ficha: f, fuentes, cotizacion: q });
}

async function propuestaActual(u, sc, slug) {
  const generado = await base(u, sc, slug), cur = await db.get(COLL, `propuesta-${slug}`);
  if (!cur) return { ...generado, v: null };
  const precio = generado.precio;
  return { ...cur.contenido, slug, estado: 'Borrador', precio, sinDatos: generado.sinDatos, puedeEnviar: false, v: cur.v };
}

export async function dia20(u, sc, slug, mes) {
  const docs = (await db.list('deliverables')).filter((d) => lc(d.client_slug) === lc(slug) && (!sc || sc.deliverables(d))
    && (u.role === 'ceo' || (AREA_DE[d.ws] && permiteArea(u, AREA_DE[d.ws]) && levelOf(u, AREA_DE[d.ws]) !== 'resumen')));
  const aprobados = docs.filter((d) => d.ciclo === mes && !d.archivado && ['Aprobado', 'Entregado'].includes(d.estado));
  return armarDia20({ slug, mes, entregables: aprobados, hilo: construirHilo(aprobados, { slug }) });
}

export function rutas(on) {
  on('GET', 'propuesta/:slug', async (req, res) => {
    const slug = lc(req.params.slug), a = await acceso(req, res, slug); if (!a) return;
    try { res.json(await propuestaActual(a.u, a.sc, slug)); } catch (e) { error(res, e); }
  });
  on('POST', 'propuesta/:slug/borrador', async (req, res) => {
    const slug = lc(req.params.slug), a = await acceso(req, res, slug); if (!a) return;
    try {
      const generado = await base(a.u, a.sc, slug), cur = await db.get(COLL, `propuesta-${slug}`), b = body(req), contenido = limpiarBorrador(b.propuesta, generado);
      if (cur && (b.v == null || Number(b.v) !== cur.v)) return res.status(409).json({ error: 'Alguien cambió el borrador justo ahora. Recarga y vuelve a intentar.', code: 'CONFLICTO' });
      const data = { slug, estado: 'Borrador', contenido, fuente: 'Contexto vivo + ficha + cotizador' };
      const saved = cur ? await db.update(COLL, cur.id, { ...cur, ...data }, cur.v, a.u.email) : await db.create(COLL, data, a.u.email, `propuesta-${slug}`);
      if (!saved) return res.status(409).json({ error: 'Alguien cambió el borrador justo ahora. Recarga y vuelve a intentar.', code: 'CONFLICTO' });
      res.json({ ...saved.contenido, slug, estado: 'Borrador', v: saved.v, puedeEnviar: false });
    } catch (e) { error(res, e); }
  });
  on('GET', 'dia20/:slug', async (req, res) => {
    const slug = lc(req.params.slug), a = await acceso(req, res, slug, ['clients', 'content']); if (!a) return;
    const mes = String(req.query.mes || ''); if (!mesOk(mes)) return res.status(400).json({ error: 'El mes usa AAAA-MM' });
    try { res.json(await dia20(a.u, a.sc, slug, mes)); } catch (e) { error(res, e); }
  });
}
