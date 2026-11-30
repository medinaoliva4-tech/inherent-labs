// Agent Area (#/ai/agentes…). Un AGENTE es quien trabaja (su flujo, su IA, sus conexiones).
//   #/ai/agentes                        → la lista de agentes
//   #/ai/agentes/<agente>[/<pestaña>]   → el portal del agente: Resumen · Flujo · Configuración
import { skel } from '../core.js';
import { pintarAgentes } from '../agentes-ui.js';
import { pintarPortal } from '../agentes-portal.js';

export const esqueleto = () => skel('pagina');
const ID = /^[\w-]{4,60}$/;

export async function render(el, { me, sub = [], alive }) {
  const [agente, tab] = sub;
  if (ID.test(agente || '')) return pintarPortal(el, me, agente, tab || 'overview', alive);
  return pintarAgentes(el, me, alive, { titulo: 'Agentes' });
}
