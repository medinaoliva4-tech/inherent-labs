// Reconstrucción del OS (2026-11-29): Mi perfil (para poder salir) y el portal del cliente, todavía sin contenido.
import { html, mount, api } from '../core.js';

export async function render(el, { area, label }) {
  mount(el, html`<div class="view-h"><div><h1>${area === 'me' ? 'Mi perfil' : label}</h1><p class="mut">Esta página está vacía mientras la reconstruimos.</p></div></div>
    ${area === 'me' ? html`<button type="button" class="btn ghost" data-salir>Cerrar sesión</button>` : ''}`);
  el.querySelector('[data-salir]')?.addEventListener('click', async () => { await api('auth/logout', { method: 'POST' }).catch(() => {}); location.href = '/'; });
}
