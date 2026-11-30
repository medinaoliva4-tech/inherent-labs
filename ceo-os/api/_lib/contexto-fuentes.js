// Fuentes de Contexto vivo: grupos de Telegram y note takers por webhook.
// Los grupos no conversan con el bot: solo ingieren señales laborales. El webhook no llama a ningún proveedor.
import crypto from 'node:crypto';
import * as db from './db.js';
import { body } from './http.js';
import { guardAny, permiteArea, levelOf, userFor, effective, viewsDoc, domain } from './access.js';
import * as intel from './intel.js';
import * as mensajeria from '../../public/js/canales/mensajeria.js';
import { extraerCompromisos, extraerSenales, diaDe, isoDe } from '../../public/js/contexto/extractor.js';
import { normalizarNoteTaker } from '../../public/js/contexto/fuentes.js';
import { conectorReuniones, ingerir, puedeEscribirMarca } from './contexto-vivo.js';

export const COLL_CHATS = 'ctx_chats', COLL_PENDIENTES = 'ctx_pendientes';
const AREAS = ['clients', 'content', 'estrategia', 'sales', 'operations'];
const SISTEMA = { email: 'notetaker:webhook', role: 'ceo', active: true, areas: AREAS, views: Object.fromEntries(AREAS.map((a) => [a, 'edita'])), scope: 'todos' };
const lc = (x) => String(x || '').toLowerCase();
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const err = (res, e) => res.status(e.status || 500).json({ error: e.status ? e.message : 'No se pudo completar. Vuelve a intentar.', code: e.code || 'SERVIDOR' });
const chatIdDe = (id) => `telegram:${String(id)}`;
const mensajeIdDe = (m) => sha(`${m.chatId}:${m.messageId}`);

async function equipo(email) {
  const base = await userFor(lc(email));
  if (!base.active || base.role === 'client' || !(base.email.endsWith('@' + domain()) || base.external)) return null;
  return effective(base, await viewsDoc());
}
const puedeGestionarPendientes = (u) => u?.role === 'ceo' || u?.role === 'coo' || AREAS.some((a) => permiteArea(u, a, { write: true }) && levelOf(u, a) !== 'resumen');
// Con marca sugerida y existente, solo quien escribe esa marca la ve, la asigna o la descarta.
const alcanzaPendiente = async (u, p) => u.role === 'ceo' || u.role === 'coo' || !p.cliente_sugerido || !(await intel.slugValido(p.cliente_sugerido)) || puedeEscribirMarca(u, p.cliente_sugerido);
const comandoGrupo = (texto) => {
  const c = mensajeria.comandoDe(texto);
  return c && ['cliente', 'desconectar'].includes(c.comando === 'desconocido' ? String(texto).trim().split(/[\s@]/)[0].slice(1).toLowerCase() : c.comando)
    ? { comando: c.comando === 'desconocido' ? String(texto).trim().split(/[\s@]/)[0].slice(1).toLowerCase() : c.comando, arg: c.arg }
    : null;
};

async function guardarChat(cur, data, who) {
  if (!cur) {
    try { return await db.create(COLL_CHATS, data, who, chatIdDe(data.chatId)); }
    catch { return db.get(COLL_CHATS, chatIdDe(data.chatId)); }
  }
  return (await db.update(COLL_CHATS, cur.id, { ...cur, ...data }, cur.v, who)) || db.get(COLL_CHATS, cur.id);
}

// Se llama desde canales.js. Nunca devuelve mensajes para enviar al grupo.
export async function tratarGrupo(m, { transcribir = null } = {}) {
  if (!m?.chatType || !m.messageId || !m.usuarioExterno) return;
  const id = chatIdDe(m.chatId), cur = await db.get(COLL_CHATS, id), cmd = comandoGrupo(m.texto);
  if (cmd?.comando === 'cliente') {
    const vinculo = await db.get('canal_vinculos', `telegram:${m.usuarioExterno}`), u = vinculo?.email ? await equipo(vinculo.email) : null;
    const slug = lc(cmd.arg);
    if (!u || !slug || !(await puedeEscribirMarca(u, slug))) return;
    if (cur?.estado === 'conectado' && lc(cur.conectado_por) !== lc(u.email)) return;
    await guardarChat(cur, { canal: 'telegram', chatId: String(m.chatId), slug, estado: 'conectado', conectado_por: u.email, conectado_en: new Date().toISOString(), archivado: false }, u.email);
    return;
  }
  if (cmd?.comando === 'desconectar') {
    const vinculo = await db.get('canal_vinculos', `telegram:${m.usuarioExterno}`), u = vinculo?.email ? await equipo(vinculo.email) : null;
    if (!u || !cur || cur.estado !== 'conectado' || lc(cur.conectado_por) !== lc(u.email) || !(await puedeEscribirMarca(u, cur.slug))) return;
    await db.update(COLL_CHATS, cur.id, { ...cur, estado: 'desconectado', archivado: true, desconectado_por: u.email, desconectado_en: new Date().toISOString() }, cur.v, u.email);
    return;
  }
  if (!cur || cur.estado !== 'conectado' || cur.archivado || typeof m.texto !== 'string') return;
  const u = await equipo(cur.conectado_por);
  if (!u || !(await puedeEscribirMarca(u, cur.slug))) return;
  const receipt = mensajeIdDe(m); if (await db.get(COLL_CHATS, receipt)) return;
  let texto = m.texto;
  if (m.tipo === 'voz') {
    if (typeof transcribir !== 'function') return;
    try { texto = await transcribir({ canal: m.canal, chatId: m.chatId, archivoId: m.archivoId, duracion: m.duracion, usuario: u }); } catch { return; }
  }
  if (typeof texto !== 'string' || !texto.trim()) return;
  const fecha = isoDe(diaDe(new Date())), participante = String(m.nombre || m.usuarioExterno).slice(0, 80), turnos = [{ quien: participante, t: null, texto }];
  const compromisos = extraerCompromisos(turnos, { participantes: [participante], fecha }), senales = extraerSenales(turnos, { participantes: [participante] });
  if (!compromisos.length && !Object.values(senales).some((xs) => Array.isArray(xs) && xs.length)) return;
  await ingerir(u, cur.slug, { origen: 'mensaje', interno: true, fecha, titulo: `Telegram · ${participante}`, participantes: [{ nombre: participante }], texto }, { clave: `telegram:${m.chatId}:${m.messageId}` });
  try { await db.create(COLL_CHATS, { tipo: 'mensaje', chatId: String(m.chatId), messageId: String(m.messageId), slug: cur.slug, estado: 'procesado' }, u.email, receipt); } catch { /* otro webhook ya dejó el recibo */ }
}

const rawDe = (req) => {
  if (req.rawBody != null) return Buffer.isBuffer(req.rawBody) ? req.rawBody.toString() : String(req.rawBody);
  return typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
};
const firmaOk = (timestamp, firma, raw, secret) => {
  if (!secret || !/^\d{1,12}$/.test(String(timestamp || '')) || !/^sha256=[0-9a-f]{64}$/i.test(String(firma || ''))) return false;
  const segundos = Number(timestamp); if (!Number.isSafeInteger(segundos) || Math.abs(Math.floor(Date.now() / 1000) - segundos) > 300) return false;
  const esperada = crypto.createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest(), recibida = Buffer.from(String(firma).slice(7), 'hex');
  return recibida.length === esperada.length && crypto.timingSafeEqual(esperada, recibida);
};
const salidaPendiente = (p) => ({ id: p.id, v: p.v, proveedor: p.proveedor, titulo: p.titulo, fecha: p.fecha, cliente: p.cliente_sugerido || null, participantes: p.participantes, estado: p.estado });

async function recibirNoteTaker(req, res) {
  const secret = String(process.env.NOTETAKER_WEBHOOK_SECRET || '').trim();
  if (!secret) return res.status(503).json({ error: 'El webhook de transcripciones no está conectado', code: 'SIN_SECRETO' });
  const timestamp = String(req.headers['x-notetaker-timestamp'] || ''), raw = rawDe(req);
  if (!firmaOk(timestamp, req.headers['x-notetaker-signature'], raw, secret)) return res.status(401).end();
  let normal;
  try { normal = normalizarNoteTaker(JSON.parse(raw)); } catch { return res.status(400).json({ error: 'El cuerpo no es JSON válido', code: 'CUERPO' }); }
  if (!normal.ok) return res.status(400).json({ error: normal.error, code: normal.code });
  const id = sha(`${normal.proveedor}\n${normal.id}`), vieja = await db.get(COLL_PENDIENTES, id);
  if (vieja) return res.status(vieja.estado === 'pendiente' ? 202 : 200).json({ id, estado: vieja.estado, duplicada: true });
  const slug = normal.cliente && await intel.slugValido(normal.cliente) ? normal.cliente : '';
  if (slug) {
    const fuente = await ingerir(SISTEMA, slug, { origen: 'reunion', fecha: normal.fecha || undefined, titulo: normal.titulo, participantes: normal.participantes, texto: normal.transcripcion }, { clave: `notetaker:${normal.proveedor}:${normal.id}` });
    await db.create(COLL_PENDIENTES, { proveedor: normal.proveedor, proveedor_id: normal.id, titulo: normal.titulo, fecha: normal.fecha, cliente_sugerido: normal.cliente_sugerido, participantes: normal.participantes, transcripcion: normal.transcripcion, estado: 'ingresada', archivado: false, slug, fuente_id: fuente.fuente.id }, 'notetaker', id);
    return res.status(200).json({ id, estado: 'ingresada', duplicada: Boolean(fuente.fuente.duplicada) });
  }
  const p = await db.create(COLL_PENDIENTES, { proveedor: normal.proveedor, proveedor_id: normal.id, titulo: normal.titulo, fecha: normal.fecha, cliente_sugerido: normal.cliente_sugerido, participantes: normal.participantes, transcripcion: normal.transcripcion, estado: 'pendiente', archivado: false }, 'notetaker', id);
  return res.status(202).json({ id: p.id, v: p.v, estado: p.estado });
}

async function conAcceso(req, res, write = false) {
  const u = await guardAny(req, res, AREAS, { write });
  if (!u || !puedeGestionarPendientes(u)) { if (u) res.status(403).json({ error: 'No puedes gestionar estas transcripciones' }); return null; }
  return u;
}
const idValido = (id) => /^[a-f0-9]{64}$/.test(String(id || ''));
async function pendiente(req, res) {
  const u = await conAcceso(req, res, true); if (!u) return null;
  const id = String(req.params.id || ''), cur = idValido(id) ? await db.get(COLL_PENDIENTES, id) : null;
  if (!cur || !(await alcanzaPendiente(u, cur))) { res.status(404).json({ error: 'No existe esa transcripción' }); return null; }
  return { u, cur };
}

export function rutas(on) {
  on('POST', 'contexto/notetaker/webhook', async (req, res) => { try { await recibirNoteTaker(req, res); } catch (e) { err(res, e); } });
  on('GET', 'contexto/pendientes', async (req, res) => {
    const u = await conAcceso(req, res); if (!u) return;
    const todos = await db.list(COLL_PENDIENTES), items = [];
    for (const p of todos) {
      if (p.estado === 'pendiente' && !p.archivado && await alcanzaPendiente(u, p)) items.push(salidaPendiente(p));
    }
    res.json({ items });
  });
  on('POST', 'contexto/pendientes/:id/asignar', async (req, res) => {
    const x = await pendiente(req, res); if (!x) return;
    const b = body(req), slug = lc(b.slug);
    if (x.cur.estado === 'asignada') return res.json({ id: x.cur.id, estado: x.cur.estado, ya: true });
    if (x.cur.estado !== 'pendiente') return res.status(409).json({ error: 'Esta transcripción ya está archivada', code: 'PASO' });
    if (b.v == null || Number(b.v) !== x.cur.v) return res.status(409).json({ error: 'Alguien lo cambió justo ahora. Recarga y vuelve a intentar.', code: 'CONFLICTO' });
    if (!(await intel.slugValido(slug)) || !(await puedeEscribirMarca(x.u, slug))) return res.status(404).json({ error: 'Esa marca no está entre las tuyas', code: 'MARCA' });
    const fuente = await ingerir(x.u, slug, { origen: 'reunion', fecha: x.cur.fecha || undefined, titulo: x.cur.titulo, participantes: x.cur.participantes, texto: x.cur.transcripcion }, { clave: `notetaker:${x.cur.proveedor}:${x.cur.proveedor_id}` });
    const d = await db.update(COLL_PENDIENTES, x.cur.id, { ...x.cur, estado: 'asignada', slug, asignada_por: x.u.email, asignada_en: new Date().toISOString(), fuente_id: fuente.fuente.id, archivado: false }, x.cur.v, x.u.email);
    if (!d) return res.status(409).json({ error: 'Alguien lo cambió justo ahora. Recarga y vuelve a intentar.', code: 'CONFLICTO' });
    res.json({ id: d.id, v: d.v, estado: d.estado, fuente: fuente.fuente });
  });
  on('POST', 'contexto/pendientes/:id/descartar', async (req, res) => {
    const x = await pendiente(req, res); if (!x) return;
    if (x.cur.estado === 'descartada') return res.json({ id: x.cur.id, estado: x.cur.estado, ya: true });
    if (x.cur.estado !== 'pendiente') return res.status(409).json({ error: 'Esta transcripción ya fue asignada', code: 'PASO' });
    const b = body(req); if (b.v == null || Number(b.v) !== x.cur.v) return res.status(409).json({ error: 'Alguien lo cambió justo ahora. Recarga y vuelve a intentar.', code: 'CONFLICTO' });
    const d = await db.update(COLL_PENDIENTES, x.cur.id, { ...x.cur, estado: 'descartada', archivado: true, descartada_por: x.u.email, descartada_en: new Date().toISOString() }, x.cur.v, x.u.email);
    if (!d) return res.status(409).json({ error: 'Alguien lo cambió justo ahora. Recarga y vuelve a intentar.', code: 'CONFLICTO' });
    res.json({ id: d.id, v: d.v, estado: d.estado, archivado: true });
  });
}

export { conectorReuniones };
