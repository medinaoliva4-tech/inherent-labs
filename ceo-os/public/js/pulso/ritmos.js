// Pulso · ritmos (puro): arma las cuatro reuniones con lo que sí tiene fuente.
// No toca DOM, red ni base. El servidor entrega las listas ya filtradas por alcance.
import { parteDeFecha } from '../ciclo.js';

export const SIN_DATOS = '⚠️ SIN DATOS';
const ZONA = 'America/Guatemala';
const OFFSET = { offsetHoras: -6 };
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export const RITMOS = Object.freeze({
  lunes: Object.freeze({ id: 'lunes', nombre: 'Lunes', duracion: '30 min', objetivo: 'Ordena la semana: objetivos, responsables y capacidad.' }),
  viernes: Object.freeze({ id: 'viernes', nombre: 'Viernes', duracion: '45 min', objetivo: 'Cierra la semana: resultados, desvíos y siguiente paso.' }),
  mes: Object.freeze({ id: 'mes', nombre: 'Mes', duracion: null, objetivo: 'Lee el mes con las cifras que sí existen.' }),
  trimestre: Object.freeze({ id: 'trimestre', nombre: 'Trimestre', duracion: null, objetivo: 'Revisa mercados, ofertas y ventaja con evidencia.' }),
});

const limpio = (x) => String(x ?? '').trim();
const fechaCorta = (x) => {
  const s = limpio(x);
  if (ISO.test(s)) return s;
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ]/);
  return m ? m[1] : null;
};
const fechaDe = (x) => fechaCorta(x?.due) || fechaCorta(x?.fecha) || fechaCorta(x?.date) || fechaCorta(x?.en) || fechaCorta(x?.para_cuando)
  || fechaCorta(x?.created) || fechaCorta(x?.created_at) || fechaCorta(x?._meta?.created_at) || fechaCorta(x?._meta?.updated_at);
const fechaBase = (hoy) => {
  const p = parteDeFecha(hoy, OFFSET);
  return new Date(Date.UTC(p.y, p.m - 1, p.d));
};
const iso = (d) => d.toISOString().slice(0, 10);
const sumar = (d, n) => new Date(d.getTime() + n * 86400000);
const lunesDe = (d) => sumar(d, -((d.getUTCDay() + 6) % 7));
const finMes = (y, m) => new Date(Date.UTC(y, m, 0));
const rango = (ritmo, hoy) => {
  const base = fechaBase(hoy), y = base.getUTCFullYear(), m = base.getUTCMonth() + 1;
  if (ritmo === 'mes') return [new Date(Date.UTC(y, m - 1, 1)), finMes(y, m)];
  if (ritmo === 'trimestre') { const primero = Math.floor((m - 1) / 3) * 3; return [new Date(Date.UTC(y, primero, 1)), finMes(y, primero + 3)]; }
  const inicio = lunesDe(base); return [inicio, sumar(inicio, ritmo === 'viernes' ? 4 : 6)];
};
const mesCorto = (d) => `${d.getUTCDate()} ${MESES[d.getUTCMonth()].slice(0, 3)}`;
const periodoTexto = (ritmo, desde, hasta) => {
  if (ritmo === 'mes') return `${MESES[desde.getUTCMonth()]} ${desde.getUTCFullYear()}`;
  if (ritmo === 'trimestre') return `T${Math.floor(desde.getUTCMonth() / 3) + 1} ${desde.getUTCFullYear()}`;
  return `${mesCorto(desde)} – ${mesCorto(hasta)} ${hasta.getUTCFullYear()}`;
};

export function periodoDe(ritmo, hoy = new Date()) {
  if (!Object.hasOwn(RITMOS, ritmo)) return null;
  const [desde, hasta] = rango(ritmo, hoy);
  return { desde: iso(desde), hasta: iso(hasta), zona: ZONA, etiqueta: periodoTexto(ritmo, desde, hasta) };
}

const unicos = (xs) => {
  if (!Array.isArray(xs)) return null;
  const vistos = new Set(), out = [];
  for (const x of xs) {
    if (!x || typeof x !== 'object') continue;
    const id = limpio(x.id) || JSON.stringify(x);
    if (vistos.has(id)) continue;
    vistos.add(id); out.push(x);
  }
  return out;
};
const enPeriodo = (x, periodo) => { const f = fechaDe(x); return Boolean(f && f >= periodo.desde && f <= periodo.hasta); };
const terminada = (x) => ['aprobado', 'entregado', 'completado', 'completada', 'hecho', 'hecha', 'terminado', 'terminada', 'done'].includes(limpio(x?.estado || x?.status).toLowerCase());
const cuenta = (xs, periodo, pred = () => true) => {
  const lista = unicos(xs); if (lista === null) return null;
  if (!lista.length) return 0;
  const conFecha = lista.filter((x) => fechaDe(x));
  if (!conFecha.length) return null;
  return conFecha.filter((x) => enPeriodo(x, periodo) && pred(x)).length;
};
const unicosDe = (xs, periodo, clave) => {
  const lista = unicos(xs); if (lista === null) return null;
  const filtrada = lista.filter((x) => enPeriodo(x, periodo));
  if (!lista.length) return 0;
  if (lista.length && !lista.some((x) => fechaDe(x))) return null;
  return new Set(filtrada.map(clave).map(limpio).filter(Boolean)).size;
};
const valorEconomia = (xs, clave) => {
  const lista = unicos(xs); if (lista === null) return null;
  const normal = (x) => limpio(x).toLowerCase().replace(/[\s_-]/g, '');
  const buscada = normal(clave);
  const item = lista.find((x) => [x.metric, x.metrica, x.k, x.key, x.tipo, x.name, x.nombre].some((v) => normal(v) === buscada));
  if (!item) return null;
  const valor = item.value ?? item.valor ?? item.amount ?? item.total ?? item.monto;
  if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
  return typeof valor === 'string' && valor.trim() && Number.isFinite(Number(valor)) ? Number(valor) : null;
};
const textoFalta = (fuente) => `${SIN_DATOS} · sale de ${fuente.toLowerCase()}`;
const punto = (id, titulo, valor, fuente, fuenteId, enlace) => ({
  id, titulo, valor: valor == null ? null : valor, fuente, fuente_id: fuenteId, enlace, link: enlace,
  ...(valor == null ? { nota: textoFalta(fuente) } : {}),
});
const seccion = (id, titulo, puntos) => ({ id, titulo, puntos });

function puntosTrabajo(datos, periodo, hoyIso) {
  const tareas = datos.tasks, entregables = datos.deliverables;
  return {
    tareas: punto('tareas-periodo', 'Tareas del periodo', cuenta(tareas, periodo), 'Tareas', 'tasks', '#/org/work'),
    tareasHechas: punto('tareas-completadas', 'Tareas completadas', cuenta(tareas, periodo, terminada), 'Tareas', 'tasks', '#/org/work'),
    tareasPendientes: punto('tareas-pendientes', 'Tareas pendientes', cuenta(tareas, periodo, (x) => !terminada(x)), 'Tareas', 'tasks', '#/org/work'),
    tareasAtrasadas: punto('tareas-atrasadas', 'Tareas atrasadas', cuenta(tareas, periodo, (x) => !terminada(x) && fechaDe(x) < hoyIso), 'Tareas', 'tasks', '#/org/work'),
    responsables: punto('responsables-periodo', 'Responsables con trabajo', unicosDe(tareas, periodo, (x) => x.assignee || x.accountable), 'Tareas', 'tasks', '#/org/team'),
    entregables: punto('entregables-periodo', 'Entregables del periodo', cuenta(entregables, periodo), 'Entregables', 'deliverables', '#/org/clients'),
    entregablesHechos: punto('entregables-completados', 'Entregables completados', cuenta(entregables, periodo, terminada), 'Entregables', 'deliverables', '#/org/clients'),
  };
}

export function armarRitmo(ritmo, datos = {}, { hoy = new Date() } = {}) {
  if (!Object.hasOwn(RITMOS, ritmo)) return null;
  const cfg = RITMOS[ritmo];
  const periodo = periodoDe(ritmo, hoy), t = puntosTrabajo(datos, periodo, iso(fechaBase(hoy)));
  const decisiones = punto('decisiones-periodo', 'Decisiones del periodo', cuenta(datos.decisiones, periodo), 'Decide', 'decisiones', '#/decide');
  const leads = punto('leads-periodo', 'Leads del periodo', cuenta(datos.leads, periodo), 'Leads', 'leads', '#/org/sales');
  const lotes = punto('lotes-periodo', 'Lotes del periodo', cuenta(datos.lotes, periodo), 'Lotes de Revenue', 'lead_lotes', '#/revenue');
  const compromisos = punto('compromisos-periodo', 'Compromisos del periodo', cuenta(datos.compromisos, periodo, (x) => limpio(x.estado).toLowerCase() !== 'descartado'), 'Compromisos de contexto', 'ctx_compromisos', '#/org/clients');
  const capacidad = punto('capacidad-periodo', 'Capacidad', null, 'Capacidad del equipo', 'capacidad', '#/org/team');
  const economia = (id, titulo, clave) => punto(id, titulo, valorEconomia(datos.finance, clave), 'Finanzas', 'finance', '#/finanzas');
  const secciones = ritmo === 'lunes' ? [
    seccion('objetivos', 'Objetivos', [t.tareas, t.entregables]),
    seccion('responsables', 'Responsables', [t.responsables, decisiones]),
    seccion('capacidad', 'Capacidad', [capacidad]),
  ] : ritmo === 'viernes' ? [
    seccion('resultados', 'Resultados', [t.tareasHechas, t.entregablesHechos, leads]),
    seccion('desvios', 'Desvíos', [t.tareasAtrasadas, compromisos, decisiones]),
    seccion('siguiente', 'Siguiente paso', [t.tareasPendientes]),
  ] : ritmo === 'mes' ? [
    seccion('entrega', 'Entrega', [t.tareas, t.entregables, leads, lotes]),
    seccion('economia', 'Economía', [economia('mrr', 'MRR', 'mrr'), economia('success-fees', 'Success fees', 'success_fee'), economia('margen', 'Margen', 'margen'), economia('cash', 'Caja', 'cash')]),
    seccion('aprendizaje', 'Aprendizaje', [decisiones, compromisos]),
  ] : [
    seccion('mercados', 'Mercados', [leads, lotes]),
    seccion('ofertas', 'Ofertas', [t.entregables, decisiones]),
    seccion('ventaja', 'Ventaja', [compromisos, capacidad]),
  ];
  return { ritmo, nombre: cfg.nombre, duracion: cfg.duracion, objetivo: cfg.objetivo, periodo, secciones };
}

export const agendaDe = armarRitmo;
