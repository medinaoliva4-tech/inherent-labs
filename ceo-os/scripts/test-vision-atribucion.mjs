// R4 · Revenue: atribución. PGlite temporal, sin red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vision-atribucion-'));
delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;
delete process.env.VERCEL;
process.env.LOCAL_DB = path.join(tmp, 'db');
process.env.LOCAL_REPO = path.join(tmp, 'repo');
process.env.SESSION_SECRET = 'vision-test-only-secret-01234567890123456789';
process.env.ADMIN_EMAILS = 'ceo@inherentglobal.com';

const M = await import('../public/js/revenue/atribucion.js');
const S = await import('../api/_lib/atribucion.js');
const db = await import('../api/_lib/db.js');
const session = await import('../api/_lib/session.js');
const api = (await import('../api/index.js')).default;
const { fail: failHttp } = await import('../api/_lib/http.js');

let count = 0;
const test = async (name, fn) => { await fn(); console.log('✓', name); count++; };
const criteria = {
  origen_crm: 'lead-entrada-alpha',
  actividad_crm: 'actividad-venta-alpha',
  elegibilidad_cliente: 'aceptada-por-cliente-alpha',
  base_comision: 'cobrado',
  reglas_renovacion_disputa: 'contrato-alpha-vigente',
};
const sale = {
  cliente_slug: 'alpha',
  lead_id: 'lead-alpha',
  venta_id: 'sale-alpha-1',
  modalidad: 'Closed',
  fecha_venta: '2026-11-20',
  importe: { minor: '123456789012345678901', currency: 'GTQ', base: 'cobrado' },
  criterios: criteria,
};
const rule = {
  nombre: 'Regla de prueba',
  aplica_a: 'Growth Partnership',
  vigente_desde: '2026-01-01',
  base: 'cobrado',
  moneda: 'GTQ',
  numerador: '3',
  denominador: '7',
  redondeo: 'down',
};

await test('clasifica solo modalidades declaradas y rechaza entrada hostil', () => {
  assert.deepEqual(M.clasificar({ modalidad: 'Sourced' }), { ok: true, modalidad: 'Sourced' });
  assert.deepEqual(M.clasificar({ modalidad: 'managed' }), { ok: true, modalidad: 'Managed' });
  assert.equal(M.clasificar({ modalidad: 'Closed<script>' }).ok, false);
  assert.equal(M.clasificar({ modalidad: 'inventada' }).ok, false);
});

await test('valida los 5 criterios, cliente, lead, fecha e importe entero', () => {
  const ok = M.validar({ ...sale });
  assert.equal(ok.ok, true);
  assert.equal(M.validar({ ...sale, criterios: { ...criteria, actividad_crm: '' } }).ok, false);
  assert.equal(M.validar({ ...sale, cliente_slug: '../beta' }).ok, false);
  assert.equal(M.validar({ ...sale, fecha_venta: '2026-02-31' }).ok, false);
  assert.equal(M.validar({ ...sale, importe: { ...sale.importe, minor: '1.2' } }).ok, false);
});

await test('elige la regla aprobada vigente y calcula dinero exacto sin float; sin regla = SIN DATOS', () => {
  const aprobada = { ...rule, id: 'fee-1', aprobado: { por: 'ceo@inherentglobal.com', en: '2026-01-02' } };
  assert.equal(M.reglaVigente([aprobada], '2026-11-20').id, 'fee-1');
  assert.equal(M.reglaVigente([{ ...aprobada, vigente_desde: '2027-01-01' }], '2026-11-20'), null);
  assert.equal(M.reglaVigente([{ ...aprobada, aprobado: null }], '2026-11-20'), null);
  const out = M.calcularFee(sale, aprobada);
  assert.equal(out.fee.minor, '52910052433862433814');
  assert.equal(out.fee.currency, 'GTQ');
  assert.equal(M.calcularFee(sale, null).fee, null);
  assert.equal(M.calcularFee(sale, null).motivo, M.SIN_DATOS);
});

// ---------- Servidor ----------
const rutasT = [];
const on = (method, pattern, fn) => rutasT.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn });
S.rutas(on);
async function manejar(req, res) {
  try {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
    req.query = Object.fromEntries(url.searchParams);
    for (const r of rutasT) {
      const m = r.method === req.method && r.re.exec(p);
      if (m) { req.params = Object.fromEntries(Object.entries(m.groups || {}).map(([k, v]) => [k, decodeURIComponent(v)])); return await r.fn(req, res); }
    }
    res.status(404).json({ error: 'No existe' });
  } catch (e) { failHttp(res, e); }
}
const email = (r) => `${r}@inherentglobal.com`;
async function req(role, route, method = 'GET', b = {}, headers = { 'x-ceoos': '1' }) {
  const h = { host: 'localhost', ...headers }, jar = new Map();
  const res = { statusCode: 200, getHeader: (k) => jar.get(k), setHeader: (k, v) => jar.set(k, v), status(n) { this.statusCode = n; return this; }, json(x) { this.data = x; }, writeHead(n) { this.statusCode = n; return this; }, write() {}, end() {} };
  const r = { url: `/api/${route}`, method, headers: h, body: b, query: {}, params: {} };
  if (role) { session.issue(r, res, { email: email(role) }); h.cookie = jar.get('Set-Cookie').split(';')[0]; }
  await manejar(r, res); return { status: res.statusCode, data: res.data };
}
async function mainReq(role, route, method = 'GET', b = {}) {
  const h = { host: 'localhost', 'x-ceoos': '1' }, jar = new Map();
  const res = { statusCode: 200, getHeader: (k) => jar.get(k), setHeader: (k, v) => jar.set(k, v), status(n) { this.statusCode = n; return this; }, json(x) { this.data = x; }, writeHead(n) { this.statusCode = n; return this; }, write() {}, end() {} };
  const r = { url: `/api/${route}`, method, headers: h, body: b, query: {}, params: {} };
  if (role) { session.issue(r, res, { email: email(role) }); h.cookie = jar.get('Set-Cookie').split(';')[0]; }
  await api(r, res); return { status: res.statusCode, data: res.data };
}

await db.create('team', { role: 'team', roles: ['ventas'] }, 'fixture', email('ventas'));
await db.create('team', { role: 'client', client_slug: 'alpha', external: true }, 'fixture', 'cliente@alpha.com');
await db.create('settings', { views: { ventas: { sales: 'edita' } }, scope: { ventas: 'asignados' } }, 'fixture', 'role_views');
await db.create('accounts', { slug: 'alpha', name: 'Alpha' }, 'fixture', 'acc-alpha');
await db.create('accounts', { slug: 'beta', name: 'Beta' }, 'fixture', 'acc-beta');
await db.create('projects', { client_slug: 'alpha', people: [email('ventas')] }, 'fixture', 'project-alpha');
await db.create('leads', { client_slug: 'alpha', name: 'Lead Alpha', stage: 'Ganado' }, 'fixture', 'lead-alpha');
await db.create('leads', { client_slug: 'beta', name: 'Lead Beta', stage: 'Ganado' }, 'fixture', 'lead-beta');

let saved;
await test('solo el CEO crea y aprueba reglas; una venta sin regla queda SIN DATOS', async () => {
  const denied = await req('ventas', 'revenue/atribucion/fee-reglas', 'POST', rule);
  assert.equal(denied.status, 403);
  const created = await req('ceo', 'revenue/atribucion/fee-reglas', 'POST', rule);
  assert.equal(created.status, 201); assert.equal(created.data.regla.aprobado, null);
  const before = await req('ceo', 'revenue/atribucion', 'POST', { ...sale, fecha_venta: '2025-12-20', venta_id: 'sale-before-rule' });
  assert.equal(before.status, 201); assert.equal(before.data.atribucion.fee, null); assert.equal(before.data.atribucion.fee_motivo, M.SIN_DATOS);
  const approved = await req('ceo', `revenue/atribucion/fee-reglas/${created.data.regla.id}/aprobar`, 'POST', { v: created.data.regla.v });
  assert.equal(approved.status, 200); assert.equal(approved.data.regla.aprobado.por, email('ceo'));
  saved = approved.data.regla;
});

await test('registra una venta ligada a lead/cliente, calcula fee y no duplica la misma venta', async () => {
  const r = await req('ceo', 'revenue/atribucion', 'POST', sale);
  assert.equal(r.status, 201); assert.equal(r.data.atribucion.modalidad, 'Closed'); assert.ok(r.data.atribucion.fee);
  const again = await req('ceo', 'revenue/atribucion', 'POST', sale);
  assert.equal(again.status, 200); assert.equal(again.data.ya_existia, true);
  assert.equal((await db.list('revenue_attributions')).filter((x) => x.venta_id === sale.venta_id).length, 1);
  const salesSale = await req('ventas', 'revenue/atribucion', 'POST', { ...sale, venta_id: 'sale-alpha-sales' });
  assert.equal(salesSale.status, 201); assert.equal(salesSale.data.atribucion.modalidad, 'Closed');
  assert.equal('importe' in salesSale.data.atribucion, false); assert.equal('regla' in salesSale.data.atribucion, false);
});

await test('corrección: deja la versión anterior, usa CAS y no borra', async () => {
  const first = (await db.list('revenue_attributions')).find((x) => x.venta_id === sale.venta_id);
  const correction = await req('ceo', 'revenue/atribucion', 'POST', { ...sale, modalidad: 'Managed', correccion_de: first.id, v: first.v });
  assert.equal(correction.status, 201); assert.equal(correction.data.atribucion.version, 2);
  const stale = await req('ceo', 'revenue/atribucion', 'POST', { ...sale, modalidad: 'Sourced', correccion_de: first.id, v: first.v });
  assert.equal(stale.status, 409); assert.equal(stale.data.code, 'CONFLICTO');
  assert.equal((await db.list('revenue_attributions')).filter((x) => x.venta_id === sale.venta_id).length, 2);
});

await test('Ventas ve modalidad sin montos ni regla; otra marca queda fuera; cliente recibe 403', async () => {
  const list = await req('ventas', 'revenue/atribucion');
  assert.equal(list.status, 200); assert.ok(list.data.atribuciones.length >= 1); assert.ok(list.data.atribuciones.every((x) => x.cliente_slug === 'alpha'));
  const row = list.data.atribuciones.find((x) => x.venta_id === sale.venta_id);
  assert.equal(row.modalidad, 'Managed'); assert.equal('importe' in row, false); assert.equal('fee' in row, false); assert.equal('regla' in row, false);
  const outsider = await req('ventas', 'revenue/atribucion/no-existe'); assert.equal(outsider.status, 404);
  const otherBrand = await req('ventas', 'revenue/atribucion', 'POST', { ...sale, cliente_slug: 'beta', lead_id: 'lead-beta', venta_id: 'sale-beta-sales' });
  assert.equal(otherBrand.status, 404);
  const client = await req('cliente', 'revenue/atribucion'); assert.equal(client.status, 403);
});

await test('api/index monta las rutas y no expone las colecciones por /api/db', async () => {
  const mounted = await mainReq('ventas', 'revenue/atribucion');
  assert.equal(mounted.status, 200);
  const hidden = await mainReq('ceo', 'db/revenue_attributions');
  assert.equal(hidden.status, 404);
});

await test('no liga referencias inexistentes y rechaza entrada hostil', async () => {
  const noLead = await req('ceo', 'revenue/atribucion', 'POST', { ...sale, venta_id: 'sale-no-lead', lead_id: 'no-existe' });
  assert.equal(noLead.status, 404);
  const hostile = await req('ceo', 'revenue/atribucion', 'POST', { ...sale, venta_id: '<script>sale</script>' });
  assert.equal(hostile.status, 400);
});

console.log(`\n${count} pruebas de atribución pasaron.`);
