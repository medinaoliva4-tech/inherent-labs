// R2 · Voz por Telegram. PGlite temporal, sin red: Telegram y Gateway son fetch falsos.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vision-voz-'));
delete process.env.DATABASE_URL; delete process.env.POSTGRES_URL; delete process.env.VERCEL;
process.env.LOCAL_DB = path.join(tmp, 'db'); process.env.LOCAL_REPO = path.join(tmp, 'repo');
process.env.SESSION_SECRET = 'vision-voz-secret-01234567890123456789';
process.env.ADMIN_EMAILS = 'ceo@inherentglobal.com';
Object.assign(process.env, {
  TELEGRAM_BOT_TOKEN: 'telegram-voz-secreto',
  GATEWAY_URL: 'https://gateway.test/v1',
  GATEWAY_API_KEY: 'gateway-voz-secreto',
  GATEWAY_TRANSCRIPTION_MODEL: 'modelo-voz-test',
  VOICE_MAX_BYTES: '1000',
  VOICE_MAX_SECONDS: '60',
  VOICE_TIMEOUT_MS: '5000',
});

const V = await import('../api/_lib/voz.js');
const C = await import('../api/_lib/canales.js');
const M = await import('../public/js/canales/mensajeria.js');
const db = await import('../api/_lib/db.js');

let count = 0;
const test = async (name, fn) => { await fn(); console.log('✓', name); count++; };
const email = (x) => `${x}@inherentglobal.com`;
const sent = [], vistos = [], llamadas = [];
const audio = new Uint8Array([1, 2, 3, 4]);
const fakeFetch = async (url, opts = {}) => {
  llamadas.push({ url: String(url), opts });
  if (String(url).includes('/getFile?')) return { ok: true, json: async () => ({ ok: true, result: { file_path: 'voice/file.ogg', file_size: audio.byteLength } }) };
  if (String(url).includes('/file/bot')) return { ok: true, headers: new Headers({ 'content-type': 'audio/ogg', 'content-length': String(audio.byteLength) }), arrayBuffer: async () => audio.buffer };
  if (String(url).endsWith('/audio/transcriptions')) return { ok: true, json: async () => ({ text: 'Alpha, revisa el calendario mañana.' }) };
  throw new Error('URL inesperada');
};
const voiceUpdate = (chat, file = 'voice-id', duration = 4) => ({ message: { message_id: 1, from: { id: chat, is_bot: false }, chat: { id: chat, type: 'private' }, voice: { file_id: file, duration } } });
const groupVoice = (chat, messageId, file = 'voice-id', duration = 4) => ({ message: { message_id: messageId, from: { id: 100, is_bot: false, first_name: 'Ana' }, chat: { id: chat, type: 'supergroup' }, voice: { file_id: file, duration } } });

fs.mkdirSync(path.join(process.env.LOCAL_REPO, 'clients/alpha/00-onboarding'), { recursive: true });
fs.mkdirSync(path.join(process.env.LOCAL_REPO, 'clients/beta/00-onboarding'), { recursive: true });
for (const slug of ['alpha', 'beta']) fs.writeFileSync(path.join(process.env.LOCAL_REPO, `clients/${slug}/00-onboarding/plan-contratado.md`), `# ${slug}`);
await db.create('team', { role: 'team', roles: ['ops'], areas: ['content'], scope: 'asignados', active: true, external: false }, 'test', email('ops'));
await db.create('team', { role: 'client', client_slug: 'alpha', active: true, external: true }, 'test', 'cliente@alpha.com');
await db.create('projects', { name: 'Alpha', client_slug: 'alpha', people: [email('ops')] }, 'test');
await db.create('settings', { views: { ops: { content: 'edita' } }, scope: { ops: 'asignados' } }, 'test', 'role_views');
await db.upsert('canal_vinculos', 'telegram:100', { canal: 'telegram', chatId: '100', email: email('ops'), espera: null, ultimo_entrante: Date.now() }, 'test');
await db.upsert('ctx_chats', 'telegram:-100', { canal: 'telegram', chatId: '-100', slug: 'alpha', estado: 'conectado', conectado_por: email('ops'), archivado: false }, 'test');

const hook = async (u) => { const m = M.parsearTelegram(u); await C.tratar(m); };
C.configurar({ enviarMensaje: async (m) => { sent.push(m); return { ok: true }; }, log: () => {}, fetchImpl: fakeFetch, ahora: () => Date.now() });

await test('el parser conserva duración y rechaza mensajes de voz hostiles', () => {
  const m = M.parsearTelegram(voiceUpdate(100, 'voice-id', 9));
  assert.deepEqual([m.tipo, m.archivoId, m.duracion], ['voz', 'voice-id', 9]);
  assert.equal(M.parsearTelegram(voiceUpdate(100, '<script>alert(1)</script>')), null);
});

await test('el adaptador descarga con getFile y manda multipart al Gateway sin exponer secretos', async () => {
  llamadas.length = 0;
  const out = await V.transcribirTelegram({ archivoId: 'voice-id', duracion: 4, fetchImpl: fakeFetch });
  assert.match(out, /^Alpha,/);
  assert.equal(llamadas.length, 3);
  assert.match(llamadas[0].url, /getFile\?file_id=voice-id$/);
  assert.match(llamadas[1].url, /file\/bottelegram-voz-secreto\//);
  assert.equal(llamadas[2].url, 'https://gateway.test/v1/audio/transcriptions');
  assert.equal(llamadas[2].opts.headers.authorization, 'Bearer gateway-voz-secreto');
  assert.ok(llamadas[2].opts.body instanceof FormData);
  const body = llamadas[2].opts.body;
  assert.equal(body.get('model'), 'modelo-voz-test');
  assert.equal(out.includes('gateway-voz-secreto'), false);
  assert.equal(V.capacidadVoz().estado, 'ready');
});

await test('sin configuración completa responde sin conexión y no llama a la red', async () => {
  const prev = process.env.GATEWAY_URL; delete process.env.GATEWAY_URL;
  assert.equal(V.capacidadVoz().estado, 'disconnected');
  await assert.rejects(() => V.transcribirTelegram({ archivoId: 'voice-id', fetchImpl: async () => { throw new Error('no debe llamar'); } }), /conectada|configurada/);
  process.env.GATEWAY_URL = prev;
});

await test('privado: voz sigue el mismo responder, usa marca solo si la nombra al inicio y respeta alcance', async () => {
  C.configurar({ transcribir: (args) => V.transcribirTelegram({ ...args, fetchImpl: fakeFetch }), responder: async (texto, u, contexto) => { vistos.push({ texto, email: u.email, contexto }); return 'Respuesta'; } });
  sent.length = 0; await hook(voiceUpdate(100));
  assert.equal(vistos.at(-1).texto, 'Alpha, revisa el calendario mañana.');
  assert.deepEqual(vistos.at(-1).contexto.marca, 'alpha');
  assert.equal(vistos.at(-1).contexto.ciclo.dia > 0, true);
  const antes = vistos.length;
  llamadas.length = 0;
  const hostile = async () => 'Beta <script>alert(1)</script>';
  C.configurar({ transcribir: hostile }); await hook(voiceUpdate(100, 'voice-id-2'));
  assert.equal(vistos.length, antes + 1);
  assert.equal(vistos.at(-1).contexto.marca, null, 'no adivina una marca fuera del alcance');
  assert.equal(vistos.at(-1).texto, 'Beta <script>alert(1)</script>');
});

await test('sin vínculo no responde; grupo laboral ingresa una vez, no responde y la repetición no retranscribe', async () => {
  sent.length = 0; let transcripciones = 0;
  C.configurar({ transcribir: async (args) => { transcripciones++; return args.chatId === '-100' ? 'Te mando el brief mañana.' : 'hola'; }, responder: async () => 'no debe responder' });
  await hook(voiceUpdate(999)); assert.equal(sent.length, 0);
  await hook(groupVoice(-100, 8));
  const fuentes = await db.list('ctx_fuentes');
  assert.equal(fuentes.filter((x) => x.origen === 'mensaje').length, 1);
  assert.equal(sent.length, 0);
  await hook(groupVoice(-100, 8));
  assert.equal((await db.list('ctx_fuentes')).filter((x) => x.origen === 'mensaje').length, 1);
  assert.equal(transcripciones, 1, 'la repetición se corta antes de descargar');
});

await test('la voz que sigue a Pedir cambios conserva el flujo y manda la transcripción como nota', async () => {
  const id = 'cambio-voz';
  await db.upsert('deliverables', id, { id, v: 1, titulo: 'Pieza', tool: 'brand-dna', ws: 'content', estado: 'En revisión' }, 'test');
  const vin = await db.get('canal_vinculos', 'telegram:100');
  await db.update('canal_vinculos', vin.id, { ...vin, espera: { id, v: 1, exp: Date.now() + 60_000 } }, vin.v, 'test');
  const invocadas = [];
  C.configurar({ transcribir: async () => 'Cambia el título, por favor.', responder: async () => { throw new Error('no debe responder'); }, invocar: async (...x) => { invocadas.push(x); return { status: 200, data: {} }; } });
  sent.length = 0; await hook(voiceUpdate(100, 'voice-cambios'));
  assert.match(sent.at(-1).texto, /pedí cambios/);
  assert.equal(invocadas[0][3].nota, 'Cambia el título, por favor.');
  assert.equal((await db.get('canal_vinculos', 'telegram:100')).espera, null);
});

await test('los topes rechazan audio largo y archivo hostil antes del Gateway', async () => {
  await assert.rejects(() => V.transcribirTelegram({ archivoId: 'voice-id', duracion: 61, fetchImpl: fakeFetch }), /límite/);
  await assert.rejects(() => V.transcribirTelegram({ archivoId: '../token', duracion: 4, fetchImpl: fakeFetch }), /archivo/);
});

const fugas = JSON.stringify(llamadas);
assert.doesNotMatch(fugas, /gateway-voz-secreto/);
console.log(`${count} pruebas de Voz OK`);
