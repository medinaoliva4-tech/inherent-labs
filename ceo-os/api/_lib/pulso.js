// Pulso · ritmos (servidor): lectura agregada y filtrada por rol y alcance.
// No escribe. Los adaptadores externos no participan aquí: todo sale de la base local.
import * as db from './db.js';
import { guardAny, permiteArea, scoper, inScope } from './access.js';
import { AREA_DE } from '../../public/js/entregables.js';
import { armarRitmo, RITMOS } from '../../public/js/pulso/ritmos.js';
import { decisionesDe } from './decide.js';
import { COLL_LOTE } from './lead-engine.js';

const AREAS = ['home', 'work', 'operations', 'clients', 'sales', 'content', 'resultados', 'finanzas'];
const COLL_C = 'ctx_compromisos';
const lc = (x) => String(x || '').toLowerCase();
const slugDe = (x) => lc(x?.client_slug || x?.cliente || x?.slug);
const scopedSlug = (sc, slug) => !slug || slug === 'inherent' || (!sc || sc.client(slug));
// La marca personal es solo del CEO, aun en un conteo.
const personalOk = (u, x) => u.role === 'ceo' || slugDe(x) !== 'personal';
const sinMeta = (x, fields = []) => {
  const out = {};
  for (const k of fields) if (x?.[k] !== undefined) out[k] = x[k];
  if (x?._meta?.created_at) out.created_at = x._meta.created_at;
  if (x?._meta?.updated_at) out.updated_at = x._meta.updated_at;
  return out;
};

const deps = { ahora: () => new Date() };
export function configurar(o = {}) { if (typeof o.ahora === 'function') deps.ahora = o.ahora; }

async function datosDe(u) {
  const [tasks, projects, leads] = await Promise.all([db.list('tasks'), db.list('projects'), db.list('leads')]);
  const sc = await scoper(u, { tasks, projects, leads });
  const tareas = tasks.filter((x) => inScope(sc, 'tasks', x) && personalOk(u, x)).map((x) => sinMeta(x, ['id', 'due', 'date', 'fecha', 'status', 'estado', 'assignee', 'accountable']));
  const puedeContenido = u.role === 'ceo' || ['estrategia', 'content'].some((a) => permiteArea(u, a));
  const entregables = puedeContenido ? (await db.list('deliverables')).filter((x) => {
    const area = AREA_DE[x.ws]; return Boolean(area && permiteArea(u, area) && inScope(sc, 'deliverables', x) && personalOk(u, x));
  }).map((x) => sinMeta(x, ['id', 'client_slug', 'ciclo', 'estado', 'date', 'fecha', 'en'])) : undefined;
  const puedeVentas = u.role === 'ceo' || permiteArea(u, 'sales');
  const leadsVisibles = puedeVentas ? leads.filter((x) => inScope(sc, 'leads', x)).map((x) => sinMeta(x, ['id', 'client_slug', 'created', 'date', 'fecha'])) : undefined;
  const lotes = puedeVentas ? (await db.list(COLL_LOTE)).filter((x) => scopedSlug(sc, slugDe(x)) && personalOk(u, x)).map((x) => sinMeta(x, ['id', 'slug', 'estado', 'fecha', 'date', 'created', 'items'])) : undefined;
  const puedeContexto = u.role === 'ceo' || ['clients', 'content', 'estrategia', 'sales', 'operations'].some((a) => permiteArea(u, a));
  const compromisos = puedeContexto ? (await db.list(COLL_C)).filter((x) => scopedSlug(sc, slugDe(x)) && personalOk(u, x)).map((x) => sinMeta(x, ['id', 'slug', 'estado', 'para_cuando', 'fecha', 'date', 'en'])) : undefined;
  const finance = u.role === 'ceo' ? await db.list('finance') : undefined;
  const puedeDecidir = u.role === 'ceo' || ['estrategia', 'content', 'operations'].some((a) => permiteArea(u, a));
  const decisiones = puedeDecidir ? await decisionesDe(u, { hoy: deps.ahora() }) : undefined;
  return { tasks: tareas, deliverables: entregables, decisiones, leads: leadsVisibles, lotes, compromisos, finance };
}

export function rutas(on) {
  on('GET', 'pulso/:ritmo', async (req, res) => {
    const u = await guardAny(req, res, AREAS); if (!u) return;
    const ritmo = lc(req.params.ritmo);
    if (!Object.hasOwn(RITMOS, ritmo)) return res.status(400).json({ error: 'El ritmo es lunes, viernes, mes o trimestre', code: 'RITMO' });
    const datos = await datosDe(u);
    res.json({ ...armarRitmo(ritmo, datos, { hoy: deps.ahora() }), solo_lectura: true, rol: u.role, alcance: u.scope || 'todos' });
  });
}
