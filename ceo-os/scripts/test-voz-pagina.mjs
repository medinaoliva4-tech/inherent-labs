// La página Voz: la llave de Gemini se queda en el servidor y al navegador solo llega un permiso de un solo uso.
import assert from 'node:assert/strict';
delete process.env.DATABASE_URL; delete process.env.POSTGRES_URL; delete process.env.VERCEL; delete process.env.GEMINI_API_KEY;
process.env.LOCAL_DB = 'memory://'; process.env.ALLOWED_DOMAIN = 'example.test'; process.env.ADMIN_EMAILS = 'prueba@example.test'; process.env.SESSION_SECRET = 'fixture-local-sin-secretos-reales';
const { rutas } = await import('../api/_lib/voz-viva.js'), session = await import('../api/_lib/session.js');
const { setupVoz, urlVoz, aPcm16, leerMensaje } = await import('../public/js/voz-gemini.js');
const R = new Map(); rutas((m, p, fn) => R.set(`${m} ${p}`, fn));
const req = { method: 'POST', headers: { 'x-ceoos': '1', 'user-agent': 'prueba' }, body: {} };
const respuesta = () => { const h = {}; return { code: 200, status(n) { this.code = n; return this; }, json(x) { this.body = x; }, setHeader(k, v) { h[k] = v; }, getHeader: (k) => h[k] }; };
const pedir = async (ruta) => { const res = respuesta(); await R.get(ruta)({ ...req, method: ruta.split(' ')[0] }, res); return res; };
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('✓', n); };
const original = globalThis.fetch; let llamadas = [];
const gemini = (estado, cuerpo) => { globalThis.fetch = async (url, o) => { llamadas.push([url, o]); return { ok: estado < 400, status: estado, json: async () => cuerpo }; }; };
gemini(500, {});

await t('sin sesión no hay voz', async () => assert.equal((await pedir('POST voz/token')).code, 401));
const s = respuesta(); session.issue(req, s, { email: 'prueba@example.test' }); req.headers.cookie = [].concat(s.getHeader('Set-Cookie')).map((x) => x.split(';')[0]).join('; ');
await t('sin llave lo dice y no llama a nadie', async () => {
  const r = await pedir('POST voz/token'); assert.equal(r.code, 503); assert.equal(r.body.code, 'NO_VOZ'); assert.equal(llamadas.length, 0);
  assert.deepEqual((await pedir('GET voz/estado')).body, { lista: false });
});
await t('con llave entrega un permiso de un solo uso con la voz Kore, sin la llave', async () => {
  process.env.GEMINI_API_KEY = 'llave-de-prueba'; gemini(200, { name: 'auth_tokens/abc' });
  assert.deepEqual((await pedir('GET voz/estado')).body, { lista: true });
  const r = await pedir('POST voz/token'); assert.equal(r.code, 200); assert.equal(r.body.voz, 'Kore'); assert.equal(r.body.token, 'auth_tokens/abc');
  assert.ok(!JSON.stringify(r.body).includes('llave-de-prueba'));
  const [url, o] = llamadas[0]; assert.ok(url.startsWith('https://generativelanguage.googleapis.com/')); assert.ok(!url.includes('llave-de-prueba'));
  assert.equal(o.headers['x-goog-api-key'], 'llave-de-prueba'); assert.equal(JSON.parse(o.body).uses, 1);
});
await t('si Gemini rechaza, el error no enseña detalles', async () => {
  gemini(403, { error: { message: 'API key llave-de-prueba invalid' } });
  const log = console.error; console.error = () => {};
  const r = await pedir('POST voz/token'); console.error = log;
  assert.equal(r.code, 502); assert.ok(!JSON.stringify(r.body).includes('llave'));
});
await t('la sesión pide audio con esa voz y lee lo que llega', async () => {
  const x = setupVoz({ modelo: 'm', voz: 'Kore', sistema: 'hola' }).setup;
  assert.equal(x.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Kore'); assert.deepEqual(x.generationConfig.responseModalities, ['AUDIO']);
  assert.ok(urlVoz('a b').endsWith('access_token=a%20b')); assert.equal(aPcm16(new Float32Array(4800), 48000).length, 1600);
  assert.equal(leerMensaje({ setupComplete: {} }).listo, true); assert.equal(leerMensaje({ serverContent: { outputTranscription: { text: 'sí' } } }).dicho, 'sí');
});
globalThis.fetch = original;
console.log(`${ok} pruebas de Voz pasaron`); process.exit(0);
