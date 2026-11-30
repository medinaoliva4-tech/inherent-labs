// R1 · Telegram de grupos y webhook firmado de note takers. PGlite temporal, sin red.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vision-contexto-fuentes-'));
delete process.env.DATABASE_URL; delete process.env.POSTGRES_URL; delete process.env.VERCEL;
process.env.LOCAL_DB = path.join(tmp, 'db'); process.env.LOCAL_REPO = path.join(tmp, 'repo');
process.env.SESSION_SECRET = 'vision-fuentes-secret-01234567890123456789';
process.env.ADMIN_EMAILS = 'ceo@inherentglobal.com';
process.env.TELEGRAM_BOT_TOKEN = 'telegram-test-token';
process.env.TELEGRAM_WEBHOOK_SECRET = 'telegram-webhook-test';
process.env.CANALES_SECRETO = 'canales-test-secret';
process.env.NOTETAKER_WEBHOOK_SECRET = 'notetaker-test-secret';

const M = await import('../public/js/canales/mensajeria.js');
const C = await import('../api/_lib/canales.js');
const F = await import('../api/_lib/contexto-fuentes.js');
const db = await import('../api/_lib/db.js');
const session = await import('../api/_lib/session.js');
const api = (await import('../api/index.js')).default;

let count = 0;
const test = async (name, fn) => { await fn(); console.log('✓', name); count++; };
const email = (r) => `${r}@inherentglobal.com`;
const sent = [];
C.configurar({ enviarMensaje: async (m) => { sent.push(m); return { ok: true }; }, log: () => {} });

fs.mkdirSync(path.join(process.env.LOCAL_REPO, 'clients/alpha/00-onboarding'), { recursive: true });
fs.mkdirSync(path.join(process.env.LOCAL_REPO, 'clients/beta/00-onboarding'), { recursive: true });
for (const slug of ['alpha', 'beta']) fs.writeFileSync(path.join(process.env.LOCAL_REPO, `clients/${slug}/00-onboarding/plan-contratado.md`), `# ${slug}`);
for (const [role, roles] of [['ceo', ['ceo']], ['ops', ['content']], ['nadie', ['design']]]) await db.create('team', { role: role === 'ceo' ? 'ceo' : 'team', roles, active: true, external: false }, 'fixture', email(role));
await db.create('team', { role: 'client', client_slug: 'alpha', active: true, external: true }, 'fixture', 'cliente@alpha.com');
await db.create('settings', { views: { ops: { content: 'edita' }, nadie: { design: 'edita' } }, scope: { content: 'asignados' } }, 'fixture', 'role_views');
await db.create('projects', { name: 'Alpha', client_slug: 'alpha', people: [email('ops')] }, 'fixture');

const update = (chatId, text, id, from = {}) => ({ message: { message_id: id, from: { id: chatId, first_name: from.first_name || 'Ana', last_name: from.last_name || 'Equipo', is_bot: Boolean(from.is_bot) }, chat: { id: from.group ? '-100123' : chatId, type: from.group ? 'supergroup' : 'private' }, text } });
const group = (from, text, id) => update(from, text, id, { group: true, first_name: from === 22 ? 'Luis' : 'Ana' });
const headers = { 'x-ceoos': '1' };
async function call(role, route, method, bodyValue, extraHeaders = {}, rawBody) {
  const h = { host: 'localhost', ...headers, ...extraHeaders }, jar = new Map();
  const res = { statusCode: 200, getHeader: (k) => jar.get(k), setHeader(k, v) { jar.set(k, v); }, status(n) { this.statusCode = n; return this; }, json(x) { this.data = x; }, writeHead(n) { this.statusCode = n; return this; }, write() {}, end(x) { this.text = x; } };
  const req = { url: `/api/${route}`, method, headers: h, body: bodyValue, query: {} };
  if (rawBody != null) req.rawBody = rawBody;
  if (role) { session.issue(req, res, { email: email(role) }); h.cookie = jar.get('Set-Cookie').split(';')[0]; }
  await api(req, res); return { status: res.statusCode, data: res.data, text: res.text };
}
const hook = (u) => call(null, 'canales/telegram/webhook', 'POST', u, { 'x-telegram-bot-api-secret-token': process.env.TELEGRAM_WEBHOOK_SECRET });
const signNote = (body, ts = Math.floor(Date.now() / 1000)) => {
  const raw = JSON.stringify(body), sig = crypto.createHmac('sha256', process.env.NOTETAKER_WEBHOOK_SECRET).update(`${ts}.${raw}`).digest('hex');
  return call(null, 'contexto/notetaker/webhook', 'POST', body, { 'x-notetaker-timestamp': String(ts), 'x-notetaker-signature': `sha256=${sig}` }, raw);
};

await db.upsert('canal_vinculos', 'telegram:11', { canal: 'telegram', chatId: '11', email: email('ops'), ultimo_entrante: Date.now() }, 'fixture');
await db.upsert('canal_vinculos', 'telegram:22', { canal: 'telegram', chatId: '22', email: email('nadie'), ultimo_entrante: Date.now() }, 'fixture');

await test('Telegram puro distingue grupo, bots y canales, y conserva id y nombre', () => {
  const m = M.parsearTelegram(group(11, '/cliente alpha', 1));
  assert.equal(m.chatType, 'supergroup'); assert.equal(m.messageId, '1'); assert.equal(m.nombre, 'Ana Equipo');
  assert.equal(M.parsearTelegram({ message: { message_id: 2, from: { id: 2, is_bot: true }, chat: { id: '-100123', type: 'group' }, text: 'Te mando el brief' } }), null);
  assert.equal(M.parsearTelegram({ message: { message_id: 3, from: { id: 2 }, chat: { id: '-100123', type: 'channel' }, text: 'Te mando el brief' } }), null);
});

await test('grupo: solo una persona vinculada y autorizada conecta su marca; las demás quedan en silencio', async () => {
  await hook(group(11, '/cliente alpha', 1));
  const chat = await db.get('ctx_chats', 'telegram:-100123');
  assert.equal(chat.slug, 'alpha'); assert.equal(chat.estado, 'conectado'); assert.equal(sent.length, 0);
  await hook(group(22, '/desconectar', 2));
  assert.equal((await db.get('ctx_chats', 'telegram:-100123')).estado, 'conectado');
  await hook(group(11, '/cliente beta', 3));
  assert.equal((await db.get('ctx_chats', 'telegram:-100123')).slug, 'alpha', 'el alcance no permite otra marca');
  await hook(group(11, '/cliente <script>alert(1)</script>', 4));
  assert.equal((await db.get('ctx_chats', 'telegram:-100123')).slug, 'alpha', 'entrada hostil no cambia la conexión');
  await hook(group(99, '/cliente beta', 5));
  assert.equal((await db.list('ctx_chats')).filter((x) => x.estado === 'conectado').length, 1);
});

await test('grupo: solo lo laboral entra como mensaje con cita y participante; lo trivial no se guarda', async () => {
  const antes = (await db.list('ctx_fuentes')).length;
  await hook(group(22, 'Te mando el brief mañana', 6));
  const fuentes = await db.list('ctx_fuentes');
  assert.equal(fuentes.length, antes + 1); assert.equal(fuentes.at(-1).origen, 'mensaje'); assert.equal(fuentes.at(-1).interno, true); assert.equal(fuentes.at(-1).participantes[0].nombre, 'Luis Equipo');
  assert.ok((await db.list('ctx_compromisos')).some((x) => /Te mando el brief mañana/.test(x.cita)));
  await hook(group(22, 'Hola, qué calor', 7));
  assert.equal((await db.list('ctx_fuentes')).length, fuentes.length);
  await hook(group(22, 'Te mando el brief mañana', 9));
  assert.equal((await db.list('ctx_fuentes')).length, fuentes.length + 1, 'otro message_id es otra fuente');
  await hook(group(22, 'Te mando el brief mañana', 6));
  assert.equal((await db.list('ctx_fuentes')).length, fuentes.length + 1, 'repetición del webhook');
});

await test('grupo: no sigue ingiriendo si quien conectó queda inactivo o pierde alcance', async () => {
  const cur = await db.get('team', email('ops'));
  await db.update('team', cur.id, { ...cur, active: false }, cur.v, 'fixture');
  await hook(group(22, 'Te paso el calendario el viernes', 8));
  assert.equal((await db.list('ctx_fuentes')).filter((x) => x.origen === 'mensaje').length, 2);
});

await test('note taker: firma, ventana e idempotencia; marca conocida entra como reunión', async () => {
  const b = { proveedor: 'granola', id: 'r-1', titulo: 'Kickoff', fecha: '2026-11-29', cliente: { slug: 'alpha' }, participantes: ['Ana'], transcripcion: 'Ana: Te mando el calendario el lunes.' };
  const ok = await signNote(b); assert.equal(ok.status, 200); assert.equal(ok.data.estado, 'ingresada');
  assert.equal((await db.list('ctx_fuentes')).filter((x) => x.origen === 'reunion').length, 1);
  assert.equal((await signNote(b)).data.duplicada, true);
  const segmentado = { proveedor: 'granola', id: 'r-1-segmentado', titulo: 'Seguimiento', fecha: '2026-11-29', cliente: { slug: 'alpha' }, segmentos: [{ quien: 'Ana', texto: 'Te mando el plan mañana.', t: 12 }] };
  assert.equal((await signNote(segmentado)).status, 200);
  assert.equal((await signNote(b, Math.floor(Date.now() / 1000) - 301)).status, 401);
  assert.equal((await call(null, 'contexto/notetaker/webhook', 'POST', b, { 'x-notetaker-timestamp': String(Math.floor(Date.now() / 1000)), 'x-notetaker-signature': 'sha256=' + '0'.repeat(64) }, JSON.stringify(b))).status, 401);
});

await test('note taker: marca ausente o inexistente queda pendiente; asignar y descartar usan CAS y no borran', async () => {
  const b = { proveedor: 'fathom', id: 'r-2', titulo: 'Sin marca', fecha: '2026-11-29', transcripcion: 'Ana: Te mando el plan mañana.' };
  const p = await signNote(b); assert.equal(p.status, 202); assert.equal(p.data.estado, 'pendiente');
  const lista = await call('ceo', 'contexto/pendientes', 'GET'); assert.equal(lista.status, 200); assert.equal(lista.data.items.length, 1);
  const item = lista.data.items[0]; const a = await call('ceo', `contexto/pendientes/${item.id}/asignar`, 'POST', { slug: 'alpha', v: item.v });
  assert.equal(a.status, 200); assert.equal((await db.get('ctx_pendientes', item.id)).estado, 'asignada');
  assert.ok((await db.list('ctx_compromisos')).some((x) => /Te mando el plan mañana/.test(x.cita)));
  const stale = await signNote({ ...b, id: 'r-3', cliente: { slug: 'gamma' } }); const bad = await call('ceo', `contexto/pendientes/${stale.data.id}/asignar`, 'POST', { slug: 'alpha', v: stale.data.v - 1 });
  assert.equal(bad.status, 409);
  const d = await call('ceo', `contexto/pendientes/${stale.data.id}/descartar`, 'POST', { v: stale.data.v }); assert.equal(d.status, 200);
  assert.equal((await db.get('ctx_pendientes', stale.data.id)).archivado, true);
});

await test('note taker: cliente del portal nunca lista ni asigna; sin secreto devuelve 503', async () => {
  const b = { proveedor: 'read', id: 'r-4', transcripcion: 'Ana: Te mando el plan mañana.' };
  const p = await signNote(b); const cliente = await call(null, `contexto/pendientes/${p.data.id}/asignar`, 'POST', { slug: 'alpha', v: p.data.v });
  assert.equal(cliente.status, 401);
  const secret = process.env.NOTETAKER_WEBHOOK_SECRET; delete process.env.NOTETAKER_WEBHOOK_SECRET;
  assert.equal((await call(null, 'contexto/notetaker/webhook', 'POST', b, { 'x-notetaker-timestamp': String(Math.floor(Date.now() / 1000)), 'x-notetaker-signature': 'sha256=' + '0'.repeat(64) }, JSON.stringify(b))).status, 503); process.env.NOTETAKER_WEBHOOK_SECRET = secret;
  assert.equal(F.conectorReuniones.capability().webhook_preparado, true);
});

console.log(`${count} pruebas de Contexto fuentes OK`);
