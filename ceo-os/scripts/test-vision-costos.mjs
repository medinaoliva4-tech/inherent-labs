// R5 · Router de costo y topes. PGlite temporal, sin red y sin un modelo real.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vision-costos-'));
delete process.env.DATABASE_URL; delete process.env.POSTGRES_URL; delete process.env.VERCEL;
process.env.LOCAL_DB = path.join(tmp, 'db');
process.env.SESSION_SECRET = 'vision-test-only-secret-01234567890123456789';
process.env.ADMIN_EMAILS = 'ceo@inherentglobal.com';

const C = await import('../public/js/sistemas/agente-spec.js');
const AB = await import('../api/_lib/agentes-banco.js');
const db = await import('../api/_lib/db.js');
const session = await import('../api/_lib/session.js');
const access = await import('../api/_lib/access.js');

let count = 0;
const test = async (name, fn) => { await fn(); console.log('✓', name); count++; };
const AHORA = Date.parse('2026-12-01T05:59:59.999Z'); // 23:59:59 en Guatemala
const E = { ceo: 'ceo@inherentglobal.com', ai: 'ana@inherentglobal.com', cliente: 'cliente@acme.com' };

await test('el mes usa Guatemala, no UTC', () => {
  assert.equal(C.mesDe(AHORA), '2026-11');
  assert.equal(C.mesDe(Date.parse('2026-12-01T06:00:00.000Z')), '2026-12');
});

await test('costo desconocido o sin tope no autoriza; costo cero sí', async () => {
  const cfg = { topes: { persona: {}, cliente: {} } };
  const sinTope = await AB.reservar({ persona: E.ai }, 1, { ahora: AHORA, config: cfg, idempotencia: 'sin-tope' });
  assert.equal(sinTope.ok, false); assert.equal(sinTope.estado, 'sin_tope');
  const desconocido = await AB.reservar({ persona: E.ai }, null, { ahora: AHORA, config: { topes: { persona: { [E.ai]: 10 } } }, idempotencia: 'sin-costo' });
  assert.equal(desconocido.ok, false); assert.equal(desconocido.estado, 'monto_invalido');
  const gratis = await AB.reservar({ persona: E.ai }, 0, { ahora: AHORA, config: cfg, idempotencia: 'gratis' });
  assert.equal(gratis.ok, true); assert.deepEqual(gratis.tomados, []);
});

await test('la reserva es idempotente y liquidar o liberar no duplica', async () => {
  const config = { topes: { persona: { [E.ai]: 10 }, cliente: { acme: 10 } } };
  const a = await AB.reservar({ persona: E.ai, cliente: 'acme' }, 2, { ahora: AHORA, config, idempotencia: 'tarea-1' });
  const repetida = await AB.reservar({ persona: E.ai, cliente: 'acme' }, 2, { ahora: AHORA, config, idempotencia: 'tarea-1' });
  assert.equal(a.ok, true); assert.equal(repetida.ok, true); assert.equal(repetida.repetida, true);
  assert.equal((await db.get(AB.COLL_PRESUPUESTO, 'g--persona--ana@inherentglobal.com--2026-11')).gastado, 2);
  await AB.liquidar(a, 1); await AB.liquidar(a, 1);
  assert.equal((await db.get(AB.COLL_PRESUPUESTO, 'g--persona--ana@inherentglobal.com--2026-11')).gastado, 1);
  assert.equal((await db.get(AB.COLL_PRESUPUESTO, 'g--cliente--acme--2026-11')).gastado, 1);
  const b = await AB.reservar({ persona: E.ai }, 2, { ahora: AHORA, config, idempotencia: 'tarea-fallida' });
  await AB.liberar(b); await AB.liberar(b);
  assert.equal((await db.get(AB.COLL_PRESUPUESTO, 'g--persona--ana@inherentglobal.com--2026-11')).gastado, 1);
});

await test('dos reservas distintas no rebasan el tope', async () => {
  const config = { topes: { persona: { 'carrera@inherentglobal.com': 1 } } };
  const dos = await Promise.all(['a', 'b'].map((id) => AB.reservar({ persona: 'carrera@inherentglobal.com' }, 0.6, { ahora: AHORA, config, idempotencia: `carrera-${id}` })));
  assert.equal(dos.filter((x) => x.ok).length, 1);
  assert.equal((await db.get(AB.COLL_PRESUPUESTO, 'g--persona--carrera@inherentglobal.com--2026-11')).gastado, 0.6);
});

await db.create('team', { role: 'ceo', roles: ['ceo'], active: true }, 'fixture', E.ceo);
await db.create('team', { role: 'team', roles: ['ai-engineer'], active: true }, 'fixture', E.ai);
await db.create('team', { role: 'client', client_slug: 'acme', external: true, active: true }, 'fixture', E.cliente);
await db.create('projects', { name: 'Acme', client_slug: 'acme', people: [E.ai] }, 'fixture', 'p-acme');
await db.create('tasks', { title: 'Tarea Acme', project_id: 'p-acme', assignee: E.ai }, 'fixture', 't-acme');
await db.create('settings', { views: {}, scope: { 'ai-engineer': 'asignados' } }, 'fixture', 'role_views');
access.forgetViews();
await db.create(AB.COLL_PRESUPUESTO, { tipo: 'config', topes: { persona: { [E.ai]: 10 }, cliente: { acme: 10, zeta: 10 } } }, E.ceo, 'config');
await db.create(AB.COLL_PRESUPUESTO, { tipo: 'libro', tarea: 'acme-1', persona: E.ai, cliente: 'acme', monto: 1, mes: '2026-11' }, 'fixture');
await db.create(AB.COLL_PRESUPUESTO, { tipo: 'libro', tarea: 'zeta-1', persona: E.ai, cliente: 'zeta', monto: 9, mes: '2026-11' }, 'fixture');

function montar({ ejecutor = null } = {}) {
  const routes = [];
  AB.rutas((method, pattern, fn) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn }), { ahora: () => AHORA, ejecutor });
  return async (email, route, method = 'GET', b = {}) => {
    const headers = { host: 'localhost', 'x-ceoos': '1' }, jar = new Map();
    const res = { statusCode: 200, getHeader: (k) => jar.get(k), setHeader(k, v) { jar.set(k, v); }, status(n) { this.statusCode = n; return this; }, json(x) { this.data = x; } };
    const url = new URL(`http://x/${route}`), req = { url: `/api/${route}`, method, headers, body: b, query: Object.fromEntries(url.searchParams) };
    session.issue(req, res, { email }); headers.cookie = jar.get('Set-Cookie').split(';')[0];
    const p = url.pathname.slice(1);
    for (const r of routes) { const m = r.method === method && r.re.exec(p); if (m) { req.params = m.groups || {}; await r.fn(req, res); return { status: res.statusCode, data: res.data }; } }
    return { status: 404, data: { error: 'Ruta desconocida' } };
  };
}
const api = montar();

await test('el cliente nunca entra y el equipo no define topes', async () => {
  assert.equal((await api(E.cliente, 'sistemas/costo')).status, 404);
  assert.equal((await api(E.ai, 'sistemas/costo', 'POST', { topes: { persona: { [E.ai]: 1 } } })).status, 403);
  const hostil = await api(E.ceo, 'sistemas/costo', 'POST', { topes: JSON.parse('{"persona":{"__proto__":1}}') });
  assert.equal(hostil.status, 400); assert.equal({}.tope, undefined);
});

await test('la configuración del CEO usa CAS', async () => {
  const actual = await db.get(AB.COLL_PRESUPUESTO, 'config');
  const ok = await api(E.ceo, 'sistemas/costo', 'POST', { v: actual.v, topes: actual.topes });
  assert.equal(ok.status, 200); assert.ok(ok.data.v > actual.v);
  const viejo = await api(E.ceo, 'sistemas/costo', 'POST', { v: actual.v, topes: actual.topes });
  assert.equal(viejo.status, 409);
});

const CASOS = [{ id: 'c1', entrada: 'Lead nuevo', debeIncluir: ['puntaje'], noDebeIncluir: ['garantizado'] }];
const SPEC = {
  id: 'costos-banco', nombre: 'Banco de costos', resultado: { que: 'Califica leads', medida: 'Todos salen con puntaje' },
  fuentes: ['hilo'], acciones: ['crearTarea'], modelo: 'nivel-medio', harness: 'herramientas',
  contexto: { biblioteca: ['sop-leads'], hilo: true, rol: 'revenue', cliente: 'acme' }, presupuesto: { por_corrida: 0.01, por_mes: 0.02 },
};
const ejecutar = async (spec) => ({ texto: 'Puntaje 80. Siguiente paso: llamar.', tokens_in: 1000, tokens_out: 500, modelo: spec.modelo, ms: 1 });
const bancoApi = montar({ ejecutor: ejecutar });
for (const spec of [
  SPEC,
  { ...SPEC, id: 'costos-gratis', nombre: 'Banco gratis', modelo: 'nivel-bajo', contexto: { biblioteca: ['sop-leads'], hilo: true, rol: 'revenue' }, presupuesto: { por_corrida: 0.01, por_mes: 0.01 } },
  { ...SPEC, id: 'costos-tope-agente', nombre: 'Banco con tope', presupuesto: { por_corrida: 0.0025, por_mes: 0.0025 } },
]) assert.equal((await bancoApi(E.ceo, 'sistemas/agentes', 'POST', { spec })).status, 200);

await test('el precio cero corre sin tope; dos bancos cobran dos veces; la idempotencia devuelve 200 sin cobrar otra vez', async () => {
  const cfg = await api(E.ceo, 'sistemas/costo', 'POST', { precios: { 'nivel-medio': { in: 1, out: 3 }, 'nivel-bajo': { in: 0, out: 0 } }, topes: { persona: { [E.ai]: 100 }, cliente: { acme: 100 } } });
  assert.equal(cfg.status, 200);

  const gratis = await bancoApi(E.ceo, 'sistemas/agentes/costos-gratis/banco', 'POST', { casos: CASOS });
  assert.equal(gratis.status, 200); assert.equal(gratis.data.reporte.n_corridos, 1); assert.equal(gratis.data.reporte.costo_total, 0); assert.equal(gratis.data.presupuesto.cortado, false);

  const primera = await bancoApi(E.ai, 'sistemas/agentes/costos-banco/banco', 'POST', { casos: CASOS });
  const segunda = await bancoApi(E.ai, 'sistemas/agentes/costos-banco/banco', 'POST', { casos: CASOS });
  assert.equal(primera.status, 200); assert.equal(segunda.status, 200); assert.equal(primera.data.reporte.costo_total, 0.0025); assert.equal(segunda.data.reporte.costo_total, 0.0025);
  const tarea = 'banco:costos-banco--v1';
  const librosDos = (await db.list(AB.COLL_PRESUPUESTO)).filter((x) => x.tipo === 'libro' && x.tarea === tarea);
  assert.equal(librosDos.length, 2); assert.equal(librosDos.reduce((s, x) => s + x.monto, 0), 0.005);

  // Decisión de API: una repetición válida responde 200 con `repetida: true` y el resultado original.
  const idem1 = await bancoApi(E.ai, 'sistemas/agentes/costos-banco/banco', 'POST', { casos: CASOS, idempotencia: 'mismo-banco-1' });
  const antes = (await db.list(AB.COLL_PRESUPUESTO)).filter((x) => x.tipo === 'libro' && x.tarea === tarea).length;
  const idem2 = await bancoApi(E.ai, 'sistemas/agentes/costos-banco/banco', 'POST', { casos: CASOS, idempotencia: 'mismo-banco-1' });
  const despues = (await db.list(AB.COLL_PRESUPUESTO)).filter((x) => x.tipo === 'libro' && x.tarea === tarea).length;
  assert.equal(idem1.status, 200); assert.equal(idem2.status, 200); assert.equal(idem2.data.repetida, true); assert.equal(idem2.data.id, idem1.data.id); assert.deepEqual(idem2.data.reporte, idem1.data.reporte); assert.equal(despues, antes, 'la repetición no cobra otra vez');
});

await test('el tope mensual del agente corta aunque persona y cliente tengan saldo', async () => {
  const primera = await bancoApi(E.ai, 'sistemas/agentes/costos-tope-agente/banco', 'POST', { casos: CASOS, idempotencia: 'tope-1' });
  const segunda = await bancoApi(E.ai, 'sistemas/agentes/costos-tope-agente/banco', 'POST', { casos: CASOS, idempotencia: 'tope-2' });
  assert.equal(primera.status, 200); assert.equal(primera.data.reporte.n_corridos, 1);
  assert.equal(segunda.status, 200); assert.equal(segunda.data.reporte.n_corridos, 0); assert.equal(segunda.data.presupuesto.cortado, true); assert.equal(segunda.data.reporte.porCaso[0].fallas[0].regla, 'presupuesto'); assert.match(segunda.data.reporte.porCaso[0].fallas[0].detalle, /agente/);
  const libros = (await db.list(AB.COLL_PRESUPUESTO)).filter((x) => x.tipo === 'libro' && x.tarea === 'banco:costos-tope-agente--v1');
  assert.equal(libros.length, 1); assert.equal(libros[0].monto, 0.0025);
});

await test('el panel filtra otra marca por alcance', async () => {
  const r = await api(E.ai, 'sistemas/costo');
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.por_cliente.map((x) => x.clave), ['acme']);
  assert.equal(r.data.por_cliente[0].gastado, 1.01);
});

await test('el CEO recibe versión y topes, y puede guardar un cambio sin borrar los demás', async () => {
  const antes = (await api(E.ceo, 'sistemas/costo')).data;
  assert.ok(Number.isInteger(antes.v)); assert.ok(Object.keys(antes.topes.persona).length);
  const topes = { persona: { ...antes.topes.persona, 'nuevo@inherentglobal.com': 3 }, cliente: antes.topes.cliente };
  assert.equal((await api(E.ceo, 'sistemas/costo', 'POST', { v: antes.v, topes })).status, 200);
  const luego = (await api(E.ceo, 'sistemas/costo')).data;
  for (const k of Object.keys(antes.topes.persona)) assert.equal(luego.topes.persona[k], antes.topes.persona[k]);
  assert.equal((await api(E.ceo, 'sistemas/costo', 'POST', { v: antes.v, topes })).status, 409);
  assert.equal((await api(E.ai, 'sistemas/costo')).data.topes, undefined);
});

console.log(`${count} pruebas de costos OK`);
