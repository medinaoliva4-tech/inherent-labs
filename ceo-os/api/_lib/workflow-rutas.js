// Rutas del motor de workflows (api/_lib/workflow.js). Leer: quien ve Operaciones (`work`). Crear y cancelar definiciones: CEO y COO.
// Los adaptadores reales (publicar, pautar, enviar) NO están conectados: dicen «disconnected» y los pasos que los usan fallan con su motivo.
import * as db from './db.js';
import { guard } from './access.js';
import { body } from './http.js';
import * as W from './workflow.js';

// El catálogo de adaptadores del OS. `externo` = envía, publica o gasta (siempre detrás de una aprobación). Los internos son idempotentes.
export const ADAPTADORES = {
  nota: { seguro: true, descripcion: 'Deja una nota en la bitácora', capability: () => ({ estado: 'ready' }), execute: async ({ params }) => ({ nota: W.redactar(params?.texto) }) },
  'crear-tarea': {
    seguro: true, descripcion: 'Crea una tarea en Operaciones (una sola vez por llave)', capability: () => ({ estado: 'ready' }),
    execute: async ({ params, llave }) => {
      const id = `wf-${llave.replace(/[^\w-]/g, '-')}`.slice(0, 100), ya = await db.get('tasks', id);
      if (ya) return { tarea: id, repetida: true }; // idempotente: el mismo paso no crea dos tareas
      await db.create('tasks', { title: W.redactar(params?.titulo || 'Tarea del workflow'), status: 'Por empezar', tipo: 'Interna', origen: 'workflow', assignee: '' }, 'workflow', id);
      return { tarea: id };
    },
  },
  'zernio-publicar': { externo: true, seguro: false, descripcion: 'Programar o publicar en redes (Zernio)', capability: () => ({ estado: 'disconnected', razon: 'Zernio todavía no está conectado a los workflows' }), execute: async () => { throw new Error('sin conexión'); } },
  'meta-pauta': { externo: true, seguro: false, descripcion: 'Cambiar pauta o presupuesto (Meta)', capability: () => ({ estado: 'disconnected', razon: 'Meta Ads todavía no está conectado a los workflows' }), execute: async () => { throw new Error('sin conexión'); } },
};
const lc = (x) => String(x || '').toLowerCase();
const salida = (r) => ({ id: r.id, def_id: r.def_id, def_version: r.def_version, client_slug: r.client_slug, estado: r.estado, v: r.v, owner: r.owner, pasos: r.pasos, eventos: (r.eventos || []).slice(-30), resultados: r.resultados });
const defId = (r) => `${r.def_id}--v${r.def_version}`;
// ¿Todos sus pasos usan adaptadores de aquí? Una corrida de otra pantalla (p. ej. un lote de correos del Lead Engine) se decide allá:
// tocarla desde estas rutas la fallaría por «adaptador sin conexión» y dejaría su lote colgado.
const deAqui = (def, ads) => Boolean(def) && def.pasos.every((p) => p.tipo !== 'accion' || Boolean(ads[p.adaptador]));
const afuera = (res) => res.status(409).json({ error: 'Esta corrida se decide en su propia pantalla (por ejemplo, el lote en Revenue)', code: 'OTRA_PANTALLA' });
const err = (res, e) => res.status(e.status || 500).json({ error: e.status ? e.message : 'No se pudo completar', code: e.code || 'SERVIDOR', ...(e.errores ? { errores: e.errores } : {}) });

export function rutas(on, { adaptadores = ADAPTADORES } = {}) {
  const abre = (req, res, write = false) => guard(req, res, 'work', { write });
  const puedeDefinir = (u) => ['ceo', 'coo'].includes(u.role);
  on('GET', 'workflows', async (req, res) => {
    const u = await abre(req, res); if (!u) return;
    const ult = new Map(); for (const d of await db.list(W.COLL_DEF)) if (!ult.has(d.def_id) || ult.get(d.def_id).version < d.version) ult.set(d.def_id, d);
    res.json({ definiciones: [...ult.values()].map((d) => ({ def_id: d.def_id, nombre: d.nombre, version: d.version, pasos: d.pasos, aqui: deAqui(d, adaptadores) })),
      adaptadores: Object.entries(adaptadores).map(([k, a]) => ({ id: k, externo: Boolean(a.externo), seguro: Boolean(a.seguro), descripcion: a.descripcion || '', ...a.capability?.() })) });
  });
  on('POST', 'workflows', async (req, res) => {
    const u = await abre(req, res, true); if (!u) return;
    if (!puedeDefinir(u)) return res.status(403).json({ error: 'Solo el CEO o el COO definen workflows' });
    try { const d = await W.guardarDefinicion(u, body(req).definicion, { adaptadores }); res.json({ def_id: d.def_id, version: d.version }); } catch (e) { err(res, e); }
  });
  on('POST', 'workflows/:def/run', async (req, res) => {
    const u = await abre(req, res, true); if (!u) return;
    const b = body(req), def = (await db.list(W.COLL_DEF)).filter((d) => d.def_id === req.params.def).sort((a, z) => z.version - a.version)[0];
    if (!def) return res.status(404).json({ error: 'No existe esa definición' });
    if (!deAqui(def, adaptadores)) return afuera(res);
    try { const { run, repetida } = await W.iniciar(u, def, { key: b.key, input: b.input, client_slug: lc(b.client_slug) }); res.json({ ...salida(await W.avanzar(run.id, { adaptadores })), repetida }); } catch (e) { err(res, e); }
  });
  const deRun = async (req, res, write) => {
    const u = await abre(req, res, write); if (!u) return {};
    const run = await db.get(W.COLL_RUN, String(req.params.id)); if (!run) { res.status(404).json({ error: 'No existe esa corrida' }); return {}; }
    if (!['ceo', 'coo'].includes(u.role) && run.owner !== u.email) { res.status(404).json({ error: 'No existe esa corrida' }); return {}; } // lo de otras personas no se ve
    const def = await db.get(W.COLL_DEF, defId(run));
    if (write && !deAqui(def, adaptadores)) { afuera(res); return {}; }
    return { u, run, def };
  };
  // El detalle trae el plan y, por cada paso en espera, lo EXACTO que se aprueba (la entrada, lo que ya dieron los pasos previos y lo que viene después).
  const detalle = (run, def) => {
    const aqui = deAqui(def, adaptadores), plan = (def?.pasos || []).map((p) => ({ id: p.id, tipo: p.tipo, adaptador: p.adaptador, aprueba: p.aprueba }));
    const por_aprobar = !aqui ? [] : def.pasos.filter((p) => run.pasos[p.id]?.estado === 'esperando').map((p) => ({ id: p.id, aprueba: p.aprueba, params: p.params, input: run.input,
      antes: Object.fromEntries((p.depende || []).map((d) => [d, run.resultados[d] ?? null])), despues: def.pasos.filter((x) => (x.depende || []).includes(p.id)).map((x) => ({ id: x.id, adaptador: x.adaptador, params: x.params })) }));
    return { ...salida(run), aqui, plan, por_aprobar, ...(run.input?.lote_id ? { lote_id: run.input.lote_id } : {}) };
  };
  // Lista compacta: quien no es CEO/COO solo ve sus corridas. Sin entradas, params ni resultados (pueden traer datos sensibles): el detalle va en `workflow-runs/:id`.
  on('GET', 'workflow-runs', async (req, res) => {
    const u = await abre(req, res); if (!u) return;
    const alto = ['ceo', 'coo'].includes(u.role), slug = lc(req.query?.slug), estado = lc(req.query?.estado);
    const defs = new Map((await db.list(W.COLL_DEF)).map((d) => [`${d.def_id}--v${d.version}`, d]));
    const lim = Math.min(200, Math.max(1, Number(req.query?.limit) || 50));
    const filas = (await db.list(W.COLL_RUN)).filter((r) => (alto || r.owner === u.email) && (!slug || r.client_slug === slug) && (!estado || r.estado === estado))
      .sort((a, z) => String(z.updated_at || z.created_at || '').localeCompare(String(a.updated_at || a.created_at || ''))).slice(0, lim);
    res.json({ corridas: filas.map((r) => ({ id: r.id, def_id: r.def_id, def_version: r.def_version, client_slug: r.client_slug, estado: r.estado, v: r.v, owner: r.owner, aqui: deAqui(defs.get(defId(r)), adaptadores),
      pasos: Object.fromEntries(Object.entries(r.pasos || {}).map(([k, p]) => [k, { estado: p.estado, ...(p.error ? { error: W.redactar(p.error) } : {}) }])) })) });
  });
  on('GET', 'workflow-runs/:id', async (req, res) => { const { run, def } = await deRun(req, res, false); if (run) res.json(detalle(run, def)); });
  on('POST', 'workflow-runs/:id/avanzar', async (req, res) => { const { run } = await deRun(req, res, true); if (!run) return; try { res.json(salida(await W.avanzar(run.id, { adaptadores }))); } catch (e) { err(res, e); } });
  on('POST', 'workflow-runs/:id/cancelar', async (req, res) => { const { u, run } = await deRun(req, res, true); if (!run) return; try { res.json(salida(await W.cancelar(u, run.id))); } catch (e) { err(res, e); } });
  on('POST', 'workflow-runs/:id/pasos/:paso/aprobar', async (req, res) => {
    const { u, run } = await deRun(req, res, true); if (!run) return;
    const b = body(req);
    try { await W.aprobar(u, run.id, String(req.params.paso), { hash: b.hash, v: b.v }); res.json(salida(await W.avanzar(run.id, { adaptadores }))); } catch (e) { err(res, e); }
  });
}
