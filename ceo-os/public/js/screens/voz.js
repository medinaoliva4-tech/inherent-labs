// La página Voz (#/voz): el aro, lo que se dice y el micrófono, con la voz Kore. La conversación ocurre aquí mismo; al
// colgar, lo último que contestó queda a la vista (no se guarda). Cuando exista el Chat, se conecta ahí.
import { html, mount, api, toast, skel } from '../core.js';
import { armarPantalla } from '../conversacion-ui.js';
import { abrirVozViva } from '../voz-viva.js';

export const esqueleto = () => skel('pagina');
const SISTEMA = 'Eres el asistente de voz de Inherent. Habla en español latino y trata de «tú». Responde como en una llamada: frases cortas y naturales, máximo tres o cuatro, sin listas, código ni enlaces. Todavía no tienes acceso a los datos del sistema: si te preguntan por ellos, dilo y no inventes.';
const SIN_LLAVE = 'Falta la llave de Gemini en este equipo';
let ultimo = ''; // lo último que contestó (solo mientras la app está abierta)

export async function render(el, { alive }) {
  let lista = false;
  try { ({ lista } = await api('voz/estado')); } catch (e) { toast(e.message, true); }
  if (!alive()) return;
  mount(el, html`<div class="vozp"></div>`);
  const p = armarPantalla('', null, { teclado: false, dentro: el.querySelector('.vozp') });
  let llamada = false;
  const quieta = () => {
    llamada = false; p.energia = () => 0.12;
    p.caja.dataset.estado = 'reposo';
    p.etiqueta.textContent = lista ? 'Toca el micrófono para hablar' : SIN_LLAVE;
    p.texto(ultimo, '');
    p.mic.disabled = !lista; p.mic.setAttribute('aria-label', 'Empezar a hablar');
  };
  p.mic.addEventListener('click', async () => {
    if (llamada) return; // ya en llamada: el micrófono pausa o sigue (voz-viva.js)
    llamada = true; p.etiqueta.textContent = 'Conectando…';
    const salida = new (window.AudioContext || window.webkitAudioContext)(); // se crea con el clic: así el navegador deja sonar
    try {
      const abrio = await abrirVozViva({ sistema: SISTEMA, salida, pantalla: p, alCerrar: (xs) => { ultimo = [...xs].reverse().find((m) => m.role === 'assistant')?.content || ultimo; if (alive()) quieta(); } });
      if (!abrio) { salida.close(); lista = false; quieta(); } else if (abrio === 'nada') quieta(); // no se abrió (permiso o error)
    } catch { toast('No pude abrir la voz en este equipo.', true); salida.close().catch(() => {}); quieta(); }
  });
  addEventListener('hashchange', () => p.quitar(), { once: true });
  quieta();
}
