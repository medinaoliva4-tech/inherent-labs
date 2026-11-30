// R4 · Revenue: atribución. Persistencia append-only y rutas fuera de /api/db.
// Los adaptadores externos no se llaman aquí: el registro recibe datos ya confirmados por el OS.
import crypto from 'node:crypto';
import * as db from './db.js';
import { guard, guardAny, scoper } from './access.js';
import { body } from './http.js';
import * as M from '../../public/js/revenue/atribucion.js';

export const COLL = 'revenue_attributions';
export const COLL_RULES = 'revenue_fee_rules';
const sha = (x) => crypto.createHash('sha256').update(String(x)).digest('hex').slice(0, 48);
const error = (status, code, message) => Object.assign(new Error(message), { status, code });
const slugOf = (a) => String(a?.slug || a?.id || '').replace(/^acc-/, '').toLowerCase();
const now = () => new Date().toISOString();

async function cuenta(slug) {
  const wanted = String(slug || '').toLowerCase();
  return (await db.list('accounts')).find((a) => slugOf(a) === wanted) || null;
}

async function dentro(u, slug) {
  const sc = await scoper(u);
  return !sc || sc.client(slug);
}

async function refs(u, data) {
  const acc = await cuenta(data.cliente_slug);
  if (!acc) throw error(404, 'CLIENTE', 'No encontré ese cliente');
  const lead = await db.get('leads', data.lead_id);
  if (!lead || (lead.client_slug && String(lead.client_slug).toLowerCase() !== data.cliente_slug)) throw error(404, 'LEAD', 'No encontré ese lead para ese cliente');
  const sc = await scoper(u);
  if (sc && (!sc.client(data.cliente_slug) || !sc.leads(lead))) throw error(404, 'ALCANCE', 'Ese cliente o lead no está entre los tuyos');
  return { acc, lead };
}

const safeRule = (d) => ({ id: d.id, v: d.v, nombre: d.nombre, aplica_a: d.aplica_a, vigente_desde: d.vigente_desde, vigente_hasta: d.vigente_hasta,
  base: d.base, moneda: d.moneda, numerador: d.numerador, denominador: d.denominador, redondeo: d.redondeo, aprobado: d.aprobado || null });

function vista(u, d) {
  if (u.role === 'ceo') return d;
  const { importe, fee, fee_motivo, regla, regla_id, regla_version, criterios, ...publica } = d;
  // Los criterios de comisión son texto libre y pueden traer montos o reglas: solo el CEO los ve.
  const { base_comision, reglas_renovacion_disputa, ...visibles } = criterios || {};
  return { ...publica, criterios: visibles };
}

async function latest(cliente, venta) {
  return (await db.list(COLL)).filter((x) => x.cliente_slug === cliente && x.venta_id === venta)
    .sort((a, z) => (z.version || 1) - (a.version || 1) || String(z._meta?.created_at).localeCompare(String(a._meta?.created_at)))[0] || null;
}

async function feePara(data) {
  const regla = M.reglaVigente(await db.list(COLL_RULES), data.fecha_venta);
  const calc = M.calcularFee(data, regla);
  return { fee: calc.fee, fee_motivo: calc.motivo, regla: regla ? safeRule(regla) : null, regla_id: regla?.id || null, regla_version: regla?.v || null };
}

async function abrirLectura(req, res) {
  const u = await guardAny(req, res, ['sales', 'finanzas']);
  return u;
}

async function soloCeo(req, res) {
  const u = await guard(req, res, 'finanzas', { write: true }); if (!u) return null;
  if (u.role !== 'ceo') { res.status(403).json({ error: 'Las reglas de comisión son solo del CEO' }); return null; }
  return u;
}

async function abreEscritura(req, res) {
  return guardAny(req, res, ['sales', 'finanzas'], { write: true });
}

function salidaRegla(u, r) { return u.role === 'ceo' ? safeRule(r) : null; }

export function rutas(on) {
  on('GET', 'revenue/atribucion', async (req, res) => {
    const u = await abrirLectura(req, res); if (!u) return;
    const out = [];
    for (const d of await db.list(COLL)) if (await dentro(u, d.cliente_slug)) out.push(vista(u, d));
    out.sort((a, z) => String(z.fecha_venta).localeCompare(String(a.fecha_venta)) || (z.version || 1) - (a.version || 1));
    res.json({ atribuciones: out });
  });

  on('POST', 'revenue/atribucion', async (req, res) => {
    const u = await abreEscritura(req, res); if (!u) return;
    try {
      const raw = body(req), v = M.validar(raw);
      if (!v.ok) return res.status(400).json({ error: v.error, code: 'ATRIBUCION' });
      const { acc, lead } = await refs(u, v);
      const anterior = await latest(v.cliente_slug, v.venta_id);
      const correccion = raw.correccion_de == null ? null : String(raw.correccion_de);
      if (anterior && !correccion) return res.status(200).json({ ya_existia: true, atribucion: vista(u, anterior) });
      if (correccion) {
        if (!anterior || correccion !== anterior.id || raw.v == null || Number(raw.v) !== anterior.v) return res.status(409).json({ error: 'La atribución cambió justo ahora. Recarga y vuelve a intentar.', code: 'CONFLICTO' });
        if (v.cliente_slug !== anterior.cliente_slug || v.venta_id !== anterior.venta_id || v.lead_id !== anterior.lead_id) return res.status(409).json({ error: 'Una corrección conserva cliente, lead y venta', code: 'CONFLICTO' });
      }
      const version = anterior ? (anterior.version || 1) + 1 : 1;
      const id = `${sha(`${v.cliente_slug}|${v.venta_id}`)}-v${version}`;
      const fee = await feePara(v);
      const doc = { ...v, cuenta_id: acc.id, lead_id: lead.id, version, correccion_de: anterior?.id || null, ...fee, registrado_por: u.email, registrado_en: now() };
      const creado = await db.create(COLL, doc, u.email, id);
      return res.status(201).json({ atribucion: vista(u, creado) });
    } catch (e) {
      if (/duplicate|unique/i.test(String(e.message))) return res.status(409).json({ error: 'La venta ya se registró o cambió justo ahora.', code: 'CONFLICTO' });
      return res.status(e.status || 500).json({ error: e.status ? e.message : 'No se pudo registrar la atribución', code: e.code || 'SERVIDOR' });
    }
  });

  on('GET', 'revenue/atribucion/fee-reglas', async (req, res) => {
    const u = await soloCeo(req, res); if (!u) return;
    res.json({ reglas: (await db.list(COLL_RULES)).map((r) => salidaRegla(u, r)) });
  });

  on('GET', 'revenue/atribucion/:id', async (req, res) => {
    const u = await abrirLectura(req, res); if (!u) return;
    const d = await db.get(COLL, req.params.id);
    if (!d || !(await dentro(u, d.cliente_slug))) return res.status(404).json({ error: 'No existe' });
    res.json(vista(u, d));
  });

  on('POST', 'revenue/atribucion/fee-reglas', async (req, res) => {
    const u = await soloCeo(req, res); if (!u) return;
    const v = M.validarRegla(body(req));
    if (!v.ok) return res.status(400).json({ error: v.error, code: 'REGLA_FEE' });
    const d = await db.create(COLL_RULES, { ...v.regla, aprobado: null }, u.email);
    res.status(201).json({ regla: salidaRegla(u, d) });
  });

  on('POST', 'revenue/atribucion/fee-reglas/:id/aprobar', async (req, res) => {
    const u = await soloCeo(req, res); if (!u) return;
    const cur = await db.get(COLL_RULES, req.params.id);
    if (!cur) return res.status(404).json({ error: 'No encontré esa regla' });
    const b = body(req);
    if (b.v == null || Number(b.v) !== cur.v) return res.status(409).json({ error: 'La regla cambió justo ahora. Recarga y vuelve a intentar.', code: 'CONFLICTO' });
    const out = await db.update(COLL_RULES, cur.id, { ...cur, aprobado: { por: u.email, en: now() } }, cur.v, u.email);
    if (!out) return res.status(409).json({ error: 'La regla cambió justo ahora. Recarga y vuelve a intentar.', code: 'CONFLICTO' });
    res.json({ regla: salidaRegla(u, out) });
  });
}
