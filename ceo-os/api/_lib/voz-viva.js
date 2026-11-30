// La voz de la página Voz: Gemini Live con la voz Kore. La llave (GEMINI_API_KEY) se queda aquí; al navegador solo le llega
// un permiso de un solo uso.
import { guard } from './access.js';

const VOZ = { modelo: 'gemini-3.8-live', voz: 'Kore' };
const llave = () => (process.env.GEMINI_API_KEY || '').trim();
const delEquipo = async (req, res) => {
  const u = await guard(req, res); if (!u) return null;
  if (u.role === 'client') { res.status(403).json({ error: 'Sin acceso' }); return null; }
  return u;
};

export function rutas(on) {
  on('GET', 'voz/estado', async (req, res) => { if (await delEquipo(req, res)) res.json({ lista: Boolean(llave()) }); });
  on('POST', 'voz/token', async (req, res) => {
    if (!(await delEquipo(req, res))) return;
    if (!llave()) return res.status(503).json({ error: 'La voz no está configurada', code: 'NO_VOZ' });
    const ya = Date.now();
    let r = null, j = {};
    try {
      r = await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', { method: 'POST', headers: { 'x-goog-api-key': llave(), 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),
        body: JSON.stringify({ uses: 1, expireTime: new Date(ya + 30 * 60000).toISOString(), newSessionExpireTime: new Date(ya + 60000).toISOString(), bidiGenerateContentSetup: { model: `models/${VOZ.modelo}` } }) });
      j = await r.json();
    } catch { /* se avisa abajo */ }
    if (!r?.ok || !j.name) { console.error(`voz/token: Gemini respondió ${r?.status || 'sin respuesta'}`); return res.status(502).json({ error: 'No pude abrir la voz. Inténtalo otra vez.' }); }
    res.json({ token: j.name, ...VOZ });
  });
}
