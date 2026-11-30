// R6 · Propuesta automática y presentación del día 20.
// TDD: PGlite temporal, sin red. Primero debe fallar porque aún no existen los módulos de R6.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vision-propuesta-'));
delete process.env.DATABASE_URL; delete process.env.POSTGRES_URL; delete process.env.VERCEL;
process.env.LOCAL_DB = path.join(tmp, 'db'); process.env.LOCAL_REPO = path.join(tmp, 'repo');
process.env.SESSION_SECRET = 'vision-test-only-secret-01234567890123456789';
process.env.ADMIN_EMAILS = 'ceo@inherentglobal.com';

const P = await import('../public/js/propuesta.js');
const D = await import('../public/js/dia20.js');
const db = await import('../api/_lib/db.js');
const session = await import('../api/_lib/session.js');
const api = (await import('../api/index.js')).default;

let count = 0;
const test = async (name, fn) => { await fn(); console.log('✓', name); count++; };
const email = (role) => `${role}@inherentglobal.com`;
const file = (rel, text) => { const p = path.join(process.env.LOCAL_REPO, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };

file('clients/alpha/00-onboarding/plan-contratado.md', `# Ficha — Alpha

| Campo | Valor |
|---|---|
| Plan | Brand Growth |
| Línea | Growth |

## Qué incluye

| Entregable | Valor |
|---|---|
| Resultado que busca | Ordenar su demanda con una voz clara |
| Entregables exactos | Plan de contenido aprobado |
| Aporta | Accesos y decisiones a tiempo |
`);
file('clients/other/00-onboarding/plan-contratado.md', '# Ficha — Other\n');
fs.mkdirSync(path.join(process.env.LOCAL_REPO, 'clients', 'noficha'), { recursive: true });

for (const role of ['ceo', 'coo', 'sales', 'operador', 'cliente']) {
  const config = role === 'sales' ? { role: 'team', roles: ['ventas'] } : role === 'operador' ? { role: 'team', roles: ['content'] } : { role };
  await db.create('team', { ...config, active: true, client_slug: role === 'cliente' ? 'alpha' : '' }, 'fixture', email(role));
}
await db.create('settings', { views: {
  coo: { clients: 'edita', content: 'edita', sales: 'completo' },
  ventas: { sales: 'edita', clients: 'oculto', content: 'oculto' },
  content: { content: 'edita', clients: 'oculto' },
}, scope: { ventas: 'asignados', coo: 'asignados' } }, 'fixture', 'role_views');
await db.create('projects', { id: 'p-alpha', client_slug: 'alpha', people: [email('sales'), email('coo')] }, 'fixture', 'p-alpha');

const base = { client_slug: 'alpha', ciclo: '2026-11', ws: 'creative', estado: 'Aprobado', archivado: false, version: 1, aprobado: { version: 1 }, entradas: [], criterios: { cumple: [], falta: [] }, ia: { via: 'manual' } };
const approved = await db.create('deliverables', { ...base, id: 'd-alpha-1', tool: 'customer-bullseye', titulo: 'Diana aprobada', contenido: { resumen: 'Cliente ideal y foco del ciclo' }, resultado: [{ metrica: 'Leads', valor: 'dato real', nota: 'nota que no debe entrar' }] }, 'fixture', 'd-alpha-1');
await db.create('deliverables', { ...base, id: 'd-alpha-2', tool: 'moodboard-studio', titulo: 'Pieza aprobada', entradas: [{ deliverable_id: approved.id, version: 1, tool: approved.tool }], contenido: { resumen: 'Dirección visual', precio: 'Q999', horas: 4, nota_interna: 'secreto' } }, 'fixture', 'd-alpha-2');
await db.create('deliverables', { ...base, id: 'd-other-1', client_slug: 'other', titulo: 'Otra marca' }, 'fixture', 'd-other-1');
await db.create('ctx_fuentes', { id: 'f-alpha-1', slug: 'alpha', tipo: 'llamada', origen: 'llamada', titulo: 'Llamada comercial', fecha: '2026-11-03', interno: false, texto: '[00:01] Ana: Queremos ordenar la demanda con una voz clara.\n[00:02] Ana: Necesitamos un plan de contenido aprobado.', participantes: [{ nombre: 'Ana', lado: 'cliente' }] }, 'fixture', 'f-alpha-1');
await db.create('ctx_fuentes', { id: 'f-alpha-interna', slug: 'alpha', tipo: 'nota', origen: 'nota', fecha: '2026-11-03', interno: true, texto: 'SECRETO_INTERNO: no mostrar', participantes: [] }, 'fixture', 'f-alpha-interna');
await db.create('quotes', { id: 'q-draft', client_slug: 'alpha', status: 'Borrador', currency: 'GTQ', items: [{ name: 'No aprobado', qty: 1, price: 999 }] }, 'fixture', 'q-draft');
await db.create('quotes', { id: 'q-ok', client_slug: 'alpha', number: 'COT-OK', status: 'Aceptada', approved_at: '2026-11-04T12:00:00Z', currency: 'GTQ', items: [{ name: 'Alcance aprobado', qty: 1, price: 321 }] }, 'fixture', 'q-ok');

const request = async (role, route, method = 'GET', body = {}) => {
  const headers = { host: 'localhost', 'x-ceoos': '1' }, jar = new Map();
  const res = { statusCode: 200, getHeader: (k) => jar.get(k), setHeader: (k, v) => jar.set(k, v), status(n) { this.statusCode = n; return this; }, json(x) { this.data = x; }, writeHead(n) { this.statusCode = n; }, write() {}, end() {} };
  const req = { url: `/api/${route}`, method, headers, body, query: Object.fromEntries(new URL(`http://x/${route}`).searchParams) };
  session.issue(req, res, { email: email(role) }); headers.cookie = jar.get('Set-Cookie').split(';')[0];
  await api(req, res); return { status: res.statusCode, data: res.data };
};

await test('propuesta: alcance primero, cada punto con fuente y precio solo de cotización aprobada', () => {
  const p = P.armarPropuesta({ slug: 'alpha', nombre: 'Alpha', ficha: { incluye: [{ k: 'Entregables exactos', v: 'Plan aprobado' }] }, fuentes: [{ id: 'f1', tipo: 'llamada', titulo: 'Llamada', texto: '[00:01] Ana: Queremos el plan aprobado.' }], cotizacion: { id: 'q1', number: 'COT-OK', status: 'Aceptada', currency: 'GTQ', total: 321 } });
  assert.equal(p.estado, 'Borrador'); assert.ok(p.alcance.length); assert.ok(p.alcance.every((x) => x.fuente?.id));
  assert.equal(p.orden[0], 'alcance'); assert.equal(p.orden[1], 'precio'); assert.equal(p.precio.valor, 321); assert.equal(p.puedeEnviar, false);
});

await test('propuesta: sin precio aprobado = null y SIN DATOS; no toma borrador ni inventa promesas', () => {
  const p = P.armarPropuesta({ ficha: { incluye: [{ k: 'Incluye', v: 'Solo esto' }] }, fuentes: [], cotizacion: { status: 'Borrador', total: 999999 } });
  assert.equal(p.precio, null); assert.match(p.sinDatos.precio, /SIN DATOS/); assert.deepEqual(p.alcance.map((x) => x.texto), ['Incluye: Solo esto']);
});

await test('propuesta: entrada hostil no mete prototipo ni nota interna', () => {
  const p = P.armarPropuesta({ ficha: { incluye: [{ k: '__proto__', v: 'constructor' }, { k: 'Normal', v: '<script>alert(1)</script>' }] }, fuentes: [{ id: 'f', tipo: 'nota', interno: true, texto: 'SECRETO_INTERNO' }] });
  assert.equal(Object.hasOwn(p.alcance[0] || {}, '__proto__'), false); assert.doesNotMatch(JSON.stringify(p), /SECRETO_INTERNO/); assert.doesNotMatch(JSON.stringify(p), /constructor/);
});

await test('día 20: solo aprobados del ciclo, omite montos/horas/notas y conserva el hilo', async () => {
  const d = D.armarDia20({ slug: 'alpha', mes: '2026-11', entregables: await db.list('deliverables') });
  assert.equal(d.hayPiezas, true); assert.ok(d.slides.some((x) => x.tipo === 'hilo')); assert.ok(d.slides.some((x) => x.tipo === 'resultado'));
  const s = JSON.stringify(d); assert.doesNotMatch(s, /999|horas|nota_interna|SECRETO/); assert.doesNotMatch(s, /d-other-1/);
});

await test('GET propuesta: sin permiso, otra marca y cliente portal nunca entran; repetición no duplica', async () => {
  assert.equal((await request('operador', 'propuesta/alpha')).status, 403);
  assert.equal((await request('sales', 'propuesta/other')).status, 404);
  assert.equal((await request('cliente', 'propuesta/alpha')).status, 403);
  const a = await request('sales', 'propuesta/alpha'); const b = await request('sales', 'propuesta/alpha');
  assert.equal(a.status, 200); assert.deepEqual(a.data, b.data); assert.equal((await db.list('propuestas')).length, 0);
});

await test('GET propuesta: sin ficha bloquea aunque exista una transcripción', async () => {
  await db.create('projects', { id: 'p-noficha', client_slug: 'noficha', people: [email('sales')] }, 'fixture', 'p-noficha');
  const r = await request('sales', 'propuesta/noficha'); assert.equal(r.status, 409); assert.equal(r.data.code, 'SIN_FICHA');
});

await test('GET día 20: aplica alcance y no expone precio aunque sí existan cotizaciones', async () => {
  assert.equal((await request('sales', 'dia20/alpha?mes=2026-11')).status, 403);
  assert.equal((await request('cliente', 'dia20/alpha?mes=2026-11')).status, 403);
  const a = await request('coo', 'dia20/alpha?mes=2026-11'); assert.equal(a.status, 200); assert.doesNotMatch(JSON.stringify(a.data), /321|COT-OK|precio|horas|nota_interna/);
  assert.equal((await request('coo', 'dia20/other?mes=2026-11')).status, 404);
  assert.equal((await request('coo', 'dia20/alpha?mes=2026-13')).status, 400);
});

await test('POST propuesta borrador: exige versión y usa CAS; repetir una versión vieja da conflicto', async () => {
  const body = { propuesta: { estado: 'Borrador', alcance: [{ texto: 'Plan', fuente: { id: 'f' } }], precio: null } };
  const first = await request('sales', 'propuesta/alpha/borrador', 'POST', body); assert.equal(first.status, 200); assert.equal(first.data.estado, 'Borrador');
  const second = await request('sales', 'propuesta/alpha/borrador', 'POST', { ...body, v: first.data.v }); assert.equal(second.status, 200);
  const stale = await request('sales', 'propuesta/alpha/borrador', 'POST', { ...body, v: first.data.v }); assert.equal(stale.status, 409); assert.equal(stale.data.code, 'CONFLICTO');
  const bad = await request('sales', 'propuesta/alpha/borrador', 'POST', { ...body, v: second.data.v, propuesta: { __proto__: { leaked: true }, precio: { valor: 999999 } } });
  assert.equal(bad.status, 200); assert.doesNotMatch(JSON.stringify(await db.list('propuestas')), /999999|leaked/);
});

await test('día 20: «ahora», «mensaje clave» y «internacional» no se borran; dinero y horas sí', () => {
  const r = D.armarDia20({ slug: 'alpha', mes: '2026-11', entregables: [{ id: 'x', client_slug: 'alpha', ciclo: '2026-11', estado: 'Aprobado', titulo: 'T', contenido: { resumen: 'Ahora el mensaje clave es internacional', extra: 'Tomó 4 horas', otro: 'Cuesta Q500' } }] });
  const c = r.slides.find((x) => x.tipo === 'entregable').contenido;
  assert.equal(c.resumen, 'Ahora el mensaje clave es internacional'); assert.equal(c.extra, ''); assert.equal(c.otro, '');
});

await test('borrador: un punto inventado no se guarda, aunque traiga una fuente', () => {
  const b = P.armarPropuesta({ ficha: { incluye: [{ k: 'Incluye', v: 'Solo esto' }] } });
  const r = P.limpiarBorrador({ alcance: [...b.alcance, { texto: 'Ventas garantizadas', fuente: b.alcance[0].fuente }] }, b);
  assert.deepEqual(r.alcance.map((x) => x.texto), ['Incluye: Solo esto']);
});

await test('una vista «resumen» no abre propuesta ni día 20', async () => {
  await db.create('team', { role: 'team', roles: ['mirar'], active: true, client_slug: '' }, 'fixture', email('mirar'));
  const cfg = await db.get('settings', 'role_views');
  await db.update('settings', 'role_views', { ...cfg, views: { ...cfg.views, mirar: { sales: 'resumen', clients: 'resumen', content: 'resumen' } } }, cfg.v, 'fixture');
  assert.equal((await request('mirar', 'propuesta/alpha')).status, 403);
  assert.equal((await request('mirar', 'dia20/alpha?mes=2026-11')).status, 403);
});

console.log(`${count} pruebas de propuesta y día 20 OK`);
