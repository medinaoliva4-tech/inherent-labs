// Adaptador Telegram → Gateway compatible con OpenAI /audio/transcriptions.
// No guarda audio, texto ni tokens. Todo lo externo entra por fetchImpl para probar sin red.
const env = (k, entorno = process.env) => String(entorno?.[k] || '').trim();
const entero = (x) => Number.isSafeInteger(Number(x)) && Number(x) > 0 ? Number(x) : null;
const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };

function configuracion(entorno = process.env) {
  const url = (env('GATEWAY_URL', entorno) || env('LITELLM_BASE', entorno)).replace(/\/+$/, '');
  const llave = env('GATEWAY_API_KEY', entorno) || env('GATEWAY_KEY', entorno) || env('LITELLM_MASTER_KEY', entorno);
  const modelo = env('GATEWAY_TRANSCRIPTION_MODEL', entorno) || env('VOICE_TRANSCRIPTION_MODEL', entorno);
  const maxBytes = entero(env('VOICE_MAX_BYTES', entorno)), maxSeconds = entero(env('VOICE_MAX_SECONDS', entorno)), timeoutMs = entero(env('VOICE_TIMEOUT_MS', entorno));
  return { token: env('TELEGRAM_BOT_TOKEN', entorno), url, llave, modelo, maxBytes, maxSeconds, timeoutMs };
}

export function capacidadVoz(entorno = process.env) {
  const c = configuracion(entorno), faltan = [['TELEGRAM_BOT_TOKEN', c.token], ['GATEWAY_URL o LITELLM_BASE', c.url], ['GATEWAY_API_KEY, GATEWAY_KEY o LITELLM_MASTER_KEY', c.llave], ['GATEWAY_TRANSCRIPTION_MODEL', c.modelo], ['VOICE_MAX_BYTES', c.maxBytes], ['VOICE_MAX_SECONDS', c.maxSeconds], ['VOICE_TIMEOUT_MS', c.timeoutMs]].filter(([, v]) => !v).map(([k]) => k);
  return faltan.length ? { estado: 'disconnected', razon: 'La transcripción de voz no está conectada: falta configuración del entorno.' } : { estado: 'ready', razon: '' };
}

const archivoOk = (x) => /^[A-Za-z0-9:_-]{1,200}$/.test(String(x || ''));
const respuestaOk = (r) => r && typeof r.json === 'function' && typeof r.ok === 'boolean';
const combinarSenal = (senal, ms) => {
  const plazo = AbortSignal.timeout(ms);
  return senal && typeof AbortSignal.any === 'function' ? AbortSignal.any([senal, plazo]) : plazo;
};
const errorRed = (code = 'VOZ_FALLO') => fail(code, 'La transcripción de voz no está disponible ahora.');

export async function transcribirTelegram({ canal = 'telegram', archivoId, duracion, fetchImpl = globalThis.fetch, signal, entorno = process.env } = {}) {
  const c = configuracion(entorno), cap = capacidadVoz(entorno);
  if (cap.estado !== 'ready') fail('SIN_CONEXION', 'La transcripción de voz no está conectada.');
  if (canal !== 'telegram') fail('SIN_CONEXION', 'La transcripción de voz no está conectada para este canal.');
  if (!archivoOk(archivoId)) fail('ARCHIVO', 'El archivo de voz no es válido.');
  if (duracion != null && (!Number.isFinite(Number(duracion)) || Number(duracion) > c.maxSeconds)) fail('LIMITE_DURACION', 'La nota de voz supera el límite permitido.');
  if (typeof fetchImpl !== 'function') errorRed('SIN_FETCH');
  const s = combinarSenal(signal, c.timeoutMs), api = `https://api.telegram.org/bot${c.token}`;
  let meta;
  try {
    const r = await fetchImpl(`${api}/getFile?file_id=${encodeURIComponent(archivoId)}`, { signal: s });
    if (!respuestaOk(r) || !r.ok) errorRed('TELEGRAM_ARCHIVO');
    meta = await r.json();
  } catch (e) { if (e?.code === 'TELEGRAM_ARCHIVO') throw e; errorRed('TELEGRAM_ARCHIVO'); }
  const ruta = meta?.result?.file_path, declarado = Number(meta?.result?.file_size);
  if (typeof ruta !== 'string' || !/^[A-Za-z0-9_./-]{1,500}$/.test(ruta)) fail('ARCHIVO', 'Telegram no devolvió un archivo de voz válido.');
  if (Number.isFinite(declarado) && declarado > c.maxBytes) fail('LIMITE_TAMANO', 'La nota de voz supera el límite permitido.');
  let descarga;
  try {
    descarga = await fetchImpl(`${api}/file/bot${c.token}/${ruta}`, { signal: s });
    if (!descarga || typeof descarga.ok !== 'boolean' || !descarga.ok || typeof descarga.arrayBuffer !== 'function') errorRed('TELEGRAM_DESCARGA');
    const anunciado = Number(descarga.headers?.get?.('content-length'));
    if (Number.isFinite(anunciado) && anunciado > c.maxBytes) fail('LIMITE_TAMANO', 'La nota de voz supera el límite permitido.');
  } catch (e) { if (e?.code === 'TELEGRAM_DESCARGA' || e?.code === 'LIMITE_TAMANO') throw e; errorRed('TELEGRAM_DESCARGA'); }
  let bytes;
  try { bytes = new Uint8Array(await descarga.arrayBuffer()); } catch { errorRed('TELEGRAM_DESCARGA'); }
  if (!bytes?.byteLength || bytes.byteLength > c.maxBytes) fail('LIMITE_TAMANO', 'La nota de voz supera el límite permitido.');
  const form = new FormData(); form.append('model', c.modelo); form.append('file', new Blob([bytes], { type: 'audio/ogg' }), 'telegram-voice.ogg');
  let salida;
  try {
    const r = await fetchImpl(`${c.url}/audio/transcriptions`, { method: 'POST', headers: { authorization: `Bearer ${c.llave}` }, body: form, signal: s });
    if (!respuestaOk(r) || !r.ok) errorRed('GATEWAY_TRANSCRIPCION');
    salida = await r.json();
  } catch (e) { if (e?.code === 'GATEWAY_TRANSCRIPCION') throw e; errorRed('GATEWAY_TRANSCRIPCION'); }
  const texto = typeof salida?.text === 'string' ? salida.text : typeof salida?.transcription === 'string' ? salida.transcription : '';
  if (!texto.trim()) fail('SIN_TEXTO', 'No pude entender la nota de voz.');
  return texto.trim();
}
