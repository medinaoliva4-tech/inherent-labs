// Revenue · registro de atribución. Solo lógica pura: no DOM, no red.
// La modalidad se declara en el CRM porque el manual no define una inferencia automática.

export const MODALIDADES = Object.freeze(['Sourced', 'Managed', 'Closed']);
export const BASES = Object.freeze(['firmado', 'facturado', 'cobrado']);
export const SIN_DATOS = '⚠️ SIN DATOS';
export const CRITERIOS = Object.freeze([
  'origen_crm',
  'actividad_crm',
  'elegibilidad_cliente',
  'base_comision',
  'reglas_renovacion_disputa',
]);

const SLUG = /^[a-z0-9][a-z0-9_-]{1,59}$/i;
const ID = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,119}$/;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const MONEY = /^\d+$/;
const CURRENCY = /^[A-Z]{3}$/;

const texto = (x, max = 300) => typeof x === 'string' && x.trim() && x.length <= max && !/[<>\u0000-\u001f]/.test(x)
  ? x.replace(/\s+/g, ' ').trim() : '';
const fechaOk = (x) => {
  const s = String(x || '');
  if (!ISO.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return d.toISOString().slice(0, 10) === s;
};
const big = (x) => typeof x === 'bigint' ? x : MONEY.test(String(x ?? '')) ? BigInt(String(x)) : null;

export function modalidadDe(x) {
  const s = String(x ?? '').trim().toLowerCase();
  return MODALIDADES.find((m) => m.toLowerCase() === s) || null;
}

export function clasificar(input = {}) {
  const modalidad = modalidadDe(input.modalidad);
  return modalidad ? { ok: true, modalidad } : { ok: false, error: 'La modalidad debe ser Sourced, Managed o Closed' };
}

export function validarImporte(importe) {
  if (!importe || typeof importe !== 'object' || Array.isArray(importe)) return { ok: false, error: 'Falta el importe de la venta' };
  const minor = big(importe.minor), currency = String(importe.currency || '').trim().toUpperCase(), base = String(importe.base || '').trim().toLowerCase();
  if (minor == null || !CURRENCY.test(currency) || !BASES.includes(base)) return { ok: false, error: 'El importe necesita minor, moneda y base válidos' };
  return { ok: true, importe: { minor: minor.toString(), currency, base } };
}

export function validar(input = {}) {
  const c = clasificar(input), slug = String(input.cliente_slug || '').trim().toLowerCase();
  if (!c.ok) return c;
  if (!SLUG.test(slug) || !ID.test(String(input.lead_id || '')) || !ID.test(String(input.venta_id || ''))) return { ok: false, error: 'Cliente, lead o venta inválidos' };
  if (!fechaOk(input.fecha_venta)) return { ok: false, error: 'La fecha de venta no es válida' };
  const importe = validarImporte(input.importe); if (!importe.ok) return importe;
  const criterios = input.criterios && typeof input.criterios === 'object' && !Array.isArray(input.criterios) ? input.criterios : {};
  if (CRITERIOS.some((k) => !texto(criterios[k]))) return { ok: false, error: 'Faltan criterios verificables de atribución' };
  return { ok: true, modalidad: c.modalidad, cliente_slug: slug, lead_id: String(input.lead_id), venta_id: String(input.venta_id), fecha_venta: input.fecha_venta, importe: importe.importe,
    criterios: Object.fromEntries(CRITERIOS.map((k) => [k, texto(criterios[k])])) };
}

export function validarRegla(input = {}) {
  const base = String(input.base || '').trim().toLowerCase(), moneda = String(input.moneda || '').trim().toUpperCase();
  const n = big(input.numerador), d = big(input.denominador), redondeo = String(input.redondeo || '').trim().toLowerCase();
  if (!texto(input.nombre, 120) || input.aplica_a !== 'Growth Partnership' || !fechaOk(input.vigente_desde) || (input.vigente_hasta && !fechaOk(input.vigente_hasta))
    || !BASES.includes(base) || !CURRENCY.test(moneda) || n == null || n < 0n || d == null || d <= 0n || !['down', 'up', 'half-up'].includes(redondeo))
    return { ok: false, error: 'La regla necesita nombre, Growth Partnership, fechas, base, moneda y fracción válidas' };
  if (input.vigente_hasta && input.vigente_hasta < input.vigente_desde) return { ok: false, error: 'La vigencia está al revés' };
  return { ok: true, regla: { nombre: texto(input.nombre, 120), aplica_a: 'Growth Partnership', vigente_desde: input.vigente_desde, vigente_hasta: input.vigente_hasta || null, base, moneda,
    numerador: n.toString(), denominador: d.toString(), redondeo } };
}

export function reglaVigente(reglas = [], fecha) {
  if (!fechaOk(fecha)) return null;
  return (Array.isArray(reglas) ? reglas : []).filter((r) => r?.aprobado && r.aplica_a === 'Growth Partnership' && fechaOk(r.vigente_desde)
    && r.vigente_desde <= fecha && (!r.vigente_hasta || r.vigente_hasta >= fecha) && validarRegla(r).ok)
    .sort((a, z) => z.vigente_desde.localeCompare(a.vigente_desde) || String(z.aprobado?.en || '').localeCompare(String(a.aprobado?.en || '')))[0] || null;
}

function redondear(n, d, modo) {
  const q = n / d, r = n % d;
  if (r === 0n || modo === 'down') return q;
  if (modo === 'up') return q + 1n;
  return r * 2n >= d ? q + 1n : q;
}

export function calcularFee(venta = {}, regla = null) {
  const importe = validarImporte(venta.importe);
  if (!regla || !importe.ok || regla.aplica_a !== 'Growth Partnership' || regla.base !== importe.importe.base || regla.moneda !== importe.importe.currency) return { fee: null, motivo: SIN_DATOS };
  const v = validarRegla(regla), n = big(regla.numerador), d = big(regla.denominador);
  if (!v.ok || n == null || d == null || n < 0n || d <= 0n) return { fee: null, motivo: SIN_DATOS };
  return { fee: { minor: redondear(BigInt(importe.importe.minor) * n, d, regla.redondeo).toString(), currency: importe.importe.currency, base: importe.importe.base, regla_id: regla.id || null }, motivo: null };
}

export function normalizarRegla(input = {}) { const v = validarRegla(input); return v.ok ? v.regla : null; }
