import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vision-pulso-'));
delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;
delete process.env.VERCEL;
process.env.LOCAL_DB = path.join(tmp, 'db');
process.env.LOCAL_REPO = path.join(tmp, 'repo');
process.env.SESSION_SECRET = 'vision-pulso-test-secret-01234567890123456789';
process.env.ADMIN_EMAILS = 'ceo@inherentglobal.com';
process.env.ALLOWED_DOMAIN = 'inherentglobal.com';
fs.mkdirSync(path.join(process.env.LOCAL_REPO, 'clients', 'alpha'), { recursive: true });
fs.mkdirSync(path.join(process.env.LOCAL_REPO, 'clients', 'beta'), { recursive: true });

const R = await import('../public/js/pulso/ritmos.js');
const P = await import('../api/_lib/pulso.js');
const db = await import('../api/_lib/db.js');
const session = await import('../api/_lib/session.js');
const api = (await import('../api/index.js')).default;

const AHORA = new Date('2026-11-30T15:00:00.000Z');
P.configurar({ ahora: () => AHORA });
const email = (name) => `${name}@inherentglobal.com`;
const test = async (name, fn) => { await fn(); console.log('✓', name); };
const point = (agenda, id) => agenda.secciones.flatMap((s) => s.puntos).find((p) => p.id === id);

await test('ritmos válidos, agenda completa y enlaces a pantallas reales', () => {
  const agenda = R.armarRitmo('lunes', {
    tasks: [
      { id: 't1', due: '2026-12-01', status: 'Por empezar', assignee: email('ops') },
      { id: 't1', due: '2026-12-01', status: 'Por empezar', assignee: email('ops') },
    ],
    deliverables: [{ id: 'd1', date: '2026-12-01', estado: 'En revisión' }],
    decisiones: [{ id: 'dec1', desde: '2026-11-30' }],
    leads: undefined,
    lotes: [],
    compromisos: [],
  }, { hoy: AHORA });
  assert.equal(agenda.ritmo, 'lunes');
  assert.equal(point(agenda, 'tareas-periodo').valor, 1, 'repetir el mismo documento no duplica');
  assert.equal(point(agenda, 'capacidad-periodo').valor, null);
  assert.match(point(agenda, 'capacidad-periodo').nota, /^⚠️ SIN DATOS · sale de /);
  for (const p of agenda.secciones.flatMap((s) => s.puntos)) {
    assert.match(p.enlace, /^#\//);
    assert.equal(p.link, p.enlace);
    assert.ok(p.fuente);
  }
});

await test('los cuatro ritmos respetan la agenda del manual y Guatemala', () => {
  for (const ritmo of ['lunes', 'viernes', 'mes', 'trimestre']) {
    const a = R.armarRitmo(ritmo, {}, { hoy: AHORA });
    assert.equal(a.periodo.zona, 'America/Guatemala');
    assert.ok(a.secciones.length >= 2);
    assert.ok(a.duracion || ritmo === 'mes' || ritmo === 'trimestre');
  }
  assert.equal(R.armarRitmo('__proto__', {}, { hoy: AHORA }), null);
});

await db.create('team', { role: 'ceo', active: true }, 'fixture', email('ceo'));
await db.create('team', { role: 'team', roles: ['operator'], active: true }, 'fixture', email('ops'));
await db.create('team', { role: 'client', client_slug: 'alpha', external: true, active: true }, 'fixture', email('cliente'));
await db.create('settings', { views: {
  operator: { home: 'edita', work: 'edita', operations: 'edita', content: 'edita' },
}, scope: { operator: 'asignados' } }, 'fixture', 'role_views');
await db.create('projects', { id: 'p-alpha', name: 'Alpha', client_slug: 'alpha', people: [email('ops')] }, 'fixture', 'p-alpha');
await db.create('projects', { id: 'p-beta', name: 'Beta', client_slug: 'beta', people: [email('otra')] }, 'fixture', 'p-beta');
await db.create('tasks', { title: 'Alpha visible', client_slug: 'alpha', project_id: 'p-alpha', assignee: email('ops'), due: '2026-12-01', status: 'Por empezar' }, 'fixture', 't-alpha');
await db.create('tasks', { title: 'Beta ajena', client_slug: 'beta', project_id: 'p-beta', assignee: email('otra'), due: '2026-12-01', status: 'Por empezar' }, 'fixture', 't-beta');
await db.create('finance', { metric: 'cash', value: 'NO DEBE SALIR' }, 'fixture', 'f-secret');

const call = async (who, ritmo) => {
  const jar = new Map();
  const res = {
    statusCode: 200,
    data: undefined,
    getHeader(k) { return jar.get(k); },
    setHeader(k, v) { jar.set(k, v); },
    status(n) { this.statusCode = n; return this; },
    json(x) { this.data = x; },
    end() {},
  };
  const req = { url: `/api/pulso/${ritmo}`, method: 'GET', headers: { host: 'localhost', 'x-ceoos': '1' }, query: {}, params: {} };
  session.issue(req, res, { email: email(who) });
  req.headers.cookie = jar.get('Set-Cookie').split(';')[0];
  await api(req, res);
  return res;
};

await test('la ruta filtra otra marca, no devuelve montos y repetir es solo lectura', async () => {
  const una = await call('ops', 'lunes');
  assert.equal(una.statusCode, 200);
  assert.equal(point(una.data, 'tareas-periodo').valor, 1);
  assert.doesNotMatch(JSON.stringify(una.data), /Beta ajena|NO DEBE SALIR|cash/);
  const mes = await call('ops', 'mes');
  assert.ok(mes.data.secciones.find((s) => s.id === 'economia').puntos.every((p) => p.valor === null), 'un rol no CEO no recibe montos');
  const antes = db.version();
  const dos = await call('ops', 'lunes');
  assert.deepEqual(dos.data, una.data);
  assert.equal(db.version(), antes);
});

await test('un cliente del portal recibe 403 y un ritmo hostil 400', async () => {
  assert.equal((await call('cliente', 'lunes')).statusCode, 403);
  assert.equal((await call('ops', '__proto__')).statusCode, 400);
});

console.log(`Pulso: ${4} casos verdes`);
process.exit(0);
