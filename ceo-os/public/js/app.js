// La entrada del OS: el router y la única barra. En reconstrucción (2026-11-29) el OS tiene tres páginas: Agentes
// (#/ai/agentes), Biblioteca (#/org/library) y Voz (#/voz). Además,
// Mi perfil (para salir) y el portal del cliente, vacíos. Cualquier otra dirección abre Agentes. Una sola barra: lateral en
// la compu (⌘B la deja en íconos); en el cel, la barra de abajo. Los permisos los pone el servidor; aquí solo se reflejan.
import { menu as uiMenu, instalarUi, cerrarMenu, cerrarPopover } from './ui.js';
import { pintarActualizacion } from './app-mac.js';
import { pintarSpotify } from './spotify.js';
import { pocket, soloCompu } from './pocket.js';
import { applyViews } from './roleviews.js';
import { applyLevels, baseDefaults, LEVELS_ID } from './levels.js';
import { $, $$, html, raw, mount, api, events, toast, closeDrawer, setViewSection, IC, emblem, emblemaTema, initials, infoTips, canTransition, ico, skel, roleName, escalonar } from './core.js';
import { migasDe } from './migas.js';

// Tooltips de [data-tip] y teclado/ARIA de toda lista .tabs / .seg (ui.js), una vez para todo el OS.
instalarUi();

const root = $('#root');
// ---------- La pantalla de arranque (index.html › #boot) ----------
// La página nunca queda en blanco: el HTML ya pinta el emblema, una barra fina y la etapa («Conectando…»). Aquí se le cambia
// la etapa, se saca de #root (mount() lo vaciaría) para que se quede encima mientras se pinta lo de abajo, y se desvanece
// (fundido + leve escala, 220 ms; con «reducir movimiento», solo el fundido) cuando el cascarón o el login ya están listos.
const boot = $('#boot');
let bootSale = !boot; // true: ya se fue (o nunca hubo)
const bootEtapa = (t) => {
  const e = $('#boot-t'); if (!e || bootSale || e.textContent === t) return;
  e.textContent = t; e.classList.remove('cambia'); void e.offsetWidth; e.classList.add('cambia');
};
const bootSoltar = () => { if (boot && !bootSale && boot.parentElement !== document.body) document.body.append(boot); };
function bootSalir() {
  if (bootSale) return;
  bootSoltar(); bootSale = true;
  // Dos cuadros: lo de abajo se pinta con la pantalla de arranque todavía encima, y entonces se desvanece.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    boot.classList.add('fuera'); boot.setAttribute('aria-hidden', 'true');
    const fin = () => boot.remove();
    boot.addEventListener('transitionend', fin, { once: true }); setTimeout(fin, 500);
  }));
}
export let me = null;
let renderGen = 0;

const ERR = { conector: 'No se pudo conectar la app.', dominio: 'No pudimos verificar esa cuenta de Google.', noaprobado: 'Esa cuenta todavía no tiene acceso. Pídele a Inherent que la apruebe.', estado: 'El inicio de sesión expiró. Inténtalo otra vez.', inactivo: 'Tu cuenta está desactivada. Habla con el CEO.', google: 'Google no dejó terminar el inicio de sesión.', servidor: 'Falló al guardar tu sesión.' };

// Conectar una app (Claude, ChatGPT…): llega a `/?connect=<id>`; si no hay sesión, primero se entra con Google.
{ const c = new URLSearchParams(location.search).get('connect'); if (c) { try { sessionStorage.setItem('connect', c); } catch {} history.replaceState(null, '', '/'); } }
const pendingConnect = () => { try { return sessionStorage.getItem('connect'); } catch { return null; } };

import { esNativo, iniciar as loginNativo, escucharRetorno } from './login-nativo.js';
async function loginView() {
  delete document.documentElement.dataset.pantalla; delete document.documentElement.dataset.capa; delete document.documentElement.dataset.barra;
  let st = { google: false, db: false, domain: 'inherentglobal.com' };
  try { st = await api('status'); } catch {}
  const qs = new URLSearchParams(location.search); const err = qs.get('error'), detail = qs.get('detail');
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  bootSoltar(); // la pantalla de arranque se queda encima mientras el login se pinta, y se desvanece (misma salida que el cascarón)
  mount(root, html`<div class="login">
    <div class="side entra-lista">
      <div class="lg-marca"><div>${emblem()}</div><div style="width:auto"><img src="/brand/wordmark-light.svg" alt="Inherent"><small>Operating System</small></div></div>
      <p class="lg-frase">We build cool brands—and the growth systems behind them.</p>
      <p class="lg-sub">${pendingConnect() ? 'Entra con tu Google para conectar Inherent OS con tu app.' : 'Entra con tu cuenta de Google de Inherent.'}</p>
      ${err ? html`<div class="warnbox">${ERR[err] || 'No se pudo iniciar sesión.'}${detail ? html`<div class="sm" style="margin-top:4px;opacity:.8">Detalle: ${detail}</div>` : ''}</div>` : ''}
      ${st.google ? html`<a class="gbtn" href="/api/auth/google">${IC.google} Continuar con Google</a>
        <a class="gbtn sec" href="/api/auth/google?portal=1">Soy cliente: entrar a mi portal</a>`
        : html`<div class="warnbox">El login con Google todavía no está configurado.</div>`}
      ${!st.db ? html`<div class="warnbox">La base de datos todavía no está conectada.</div>` : ''}
      ${local ? html`<a class="gbtn sec" href="/api/auth/dev">Entrar en modo prueba (solo local)</a>` : ''}
      <p class="lg-nota">Equipo: cuentas <b>@${st.domain}</b> · Clientes: el correo que Inherent aprobó</p>
      <div class="perm"><span>Al entrar te pediremos permiso para:</span>
        <div>${IC.cal} <span><b>Google Calendar</b>: ver y crear eventos de proyectos</span></div>
        <div>${IC.drive} <span><b>Google Drive</b>: ver y crear archivos de la Biblioteca</span></div>
      </div>
    </div></div>`);
  if (err) history.replaceState(null, '', '/');
  // App nativa: el login con Google sale al navegador del sistema y vuelve con un código de un uso (login-nativo.js).
  if (esNativo()) {
    for (const a of root.querySelectorAll('a.gbtn[href^="/api/auth/google"]')) a.addEventListener('click', (e) => { e.preventDefault(); loginNativo({ portal: /portal=1/.test(a.getAttribute('href')) }).catch((x) => toast(x.message, true)); });
    escucharRetorno({ alEntrar: () => location.replace('/'), alFallar: (m) => toast(m, true) });
  }
  bootSalir();
}

// ---------- La barra: las páginas ----------
const NAV = [
  { id: 'agentes', nombre: 'Agentes', ruta: 'ai/agentes', icono: 'agents' },
  { id: 'library', nombre: 'Biblioteca', ruta: 'org/library', icono: 'nav-library' },
  { id: 'voz', nombre: 'Voz', ruta: 'voz', icono: 'mic' },
];
const sees = (k) => (me.role === 'client' ? false : k !== 'library' || me.areas.includes('library'));
const navVisible = () => NAV.filter((n) => sees(n.id));
// La pantalla (screens/<archivo>.js) y el nombre de cada clave.
const SCREENS = { agentes: 'agentes', library: 'library', voz: 'voz', me: 'vacia', portal: 'vacia' };
const LABEL = { agentes: 'Agentes', library: 'Biblioteca', voz: 'Voz', me: 'Mi perfil', portal: 'Mi portal' };
// La capa de cada pantalla (html[data-capa]).
const CAPA = { agentes: 'ai', library: 'org', voz: 'ai' };

// ---------- Lo que se recuerda por persona (localStorage, siempre en try/catch) ----------
const LS = (k) => `os.${k}.${me?.email || ''}`;
const lsGet = (k) => { try { return localStorage.getItem(LS(k)); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(LS(k), v); } catch {} };
const hashNow = () => location.hash.replace(/^#\/?/, '');
const desk = matchMedia('(min-width: 761px)');

// ---------- Rutas → { key, rest, url }: la pantalla a abrir, su sub-ruta y la dirección canónica ----------
function resolve(path) {
  let parts = path.replace(/\/+$/, '').split('/');
  if (parts.length === 1 && parts[0] === '') parts = landing().split('/');
  const [a] = parts;
  if (a === 'me') return { key: 'me', rest: parts.slice(1), url: parts.join('/') };
  if (me.role === 'client') return { key: 'portal', rest: [], url: 'portal' };
  // Biblioteca: la pantalla escribe #/library/…; la dirección canónica es #/org/library/….
  const b = a === 'org' ? parts.slice(1) : parts;
  if (b[0] === 'library' && sees('library')) return { key: 'library', rest: b.slice(1), url: 'org/' + b.join('/') };
  if (a === 'voz') return { key: 'voz', rest: [], url: 'voz' };
  // Agentes: #/ai/agentes[/<agente>[/<pestaña>]]. Todo lo demás abre la lista.
  const ID = /^[\w-]{4,60}$/, [ag, tab] = a === 'ai' && parts[1] === 'agentes' ? parts.slice(2) : [];
  const rest = !ID.test(ag || '') ? [] : ['workflow', 'settings'].includes(tab) ? [ag, tab] : [ag];
  return { key: 'agentes', rest, url: ['ai', 'agentes', ...rest].join('/') };
}
// Dónde abre la app: la última ruta o Agentes.
function landing() {
  if (me.role === 'client') return 'portal';
  const last = lsGet('last.route');
  return /^(ai\/agentes|org\/library|voz)(\/|$)/.test(last || '') ? last : 'ai/agentes';
}
// El nombre de donde estás, para la vista grande («← Biblioteca / documento»).
setViewSection(() => (me ? LABEL[resolve(hashNow()).key] : ''));

// ---------- La barra lateral (compu) ----------
const latMini = () => lsGet('barra.mini') === '1';
const latIt = (ruta, label, icon, on) => html`<a class="lat-it${on ? ' on' : ''}" href="#/${ruta}" aria-label="${label}"${latMini() ? raw(` title="${label}"`) : ''}${on ? raw(' aria-current="page"') : ''}>${icon}<span class="lat-t">${label}</span></a>`;
// El indicador del ítem activo: dos píldoras (span.lat-ind, app.css) que se deslizan de un ítem al siguiente en vez de apagarse
// en uno y encenderse en otro: la del ítem de la barra y la de la página abierta dentro de su grupo. paintLat vuelve a pintar
// la barra entera en cada navegación; los indicadores son los únicos nodos que se conservan (se vuelven a meter y se les da un
// cuadro para que recuerden dónde estaban: de ahí parte el viaje). `quieto`: acomodarlos sin viaje (la primera vez, o cuando
// la barra cambia de tamaño). En el cel no hay barra lateral: no hacen nada.
const latInds = {};
let latRO = null;
function latIndicador(nav, quieto = false) {
  for (const [k, sel] of [['item', '.lat-it.on'], ['pag', '.lat-subs a.on']]) {
    let ind = latInds[k];
    if (!ind) { ind = latInds[k] = document.createElement('span'); ind.className = `lat-ind lat-ind-${k}`; ind.setAttribute('aria-hidden', 'true'); }
    if (ind.parentElement !== nav) { nav.prepend(ind); void ind.offsetWidth; }
    const on = [...nav.querySelectorAll(sel)].find((x) => x.getClientRects().length);
    if (!on) { ind.classList.remove('on'); nav.removeAttribute('data-ind-' + k); continue; }
    const n = nav.getBoundingClientRect(), r = on.getBoundingClientRect();
    const sinViaje = quieto || !ind.classList.contains('on');
    ind.classList.toggle('fijo', sinViaje);
    ind.style.width = r.width + 'px'; ind.style.height = r.height + 'px';
    ind.style.transform = `translate(${Math.round(r.left - n.left + nav.scrollLeft)}px, ${Math.round(r.top - n.top + nav.scrollTop)}px)`;
    ind.classList.add('on'); nav.setAttribute('data-ind-' + k, '');
    if (sinViaje) { void ind.offsetWidth; ind.classList.remove('fijo'); }
  }
  if (!latRO && 'ResizeObserver' in window) { latRO = new ResizeObserver(() => { const k = $('#lat-nav'); if (k) latIndicador(k, true); }); latRO.observe(nav); }
}
function paintLat(cur = resolve(hashNow())) {
  const lat = $('.lat'), nav = lat && $('#lat-nav', lat); if (!nav) return;
  // Se vuelve a pintar en cada navegación: el foco del teclado se queda en el mismo link.
  const foco = document.activeElement?.closest?.('#lat-nav a')?.getAttribute('href') || '';
  const items = me.role === 'client' ? [{ id: 'portal', nombre: 'Mi portal', ruta: 'portal', icono: 'nav-portal' }] : navVisible();
  mount(nav, html`${cur.key === 'me' ? latIt('me', 'Mi perfil', ico('user', 16), true) : ''}${items.map((n) => latIt(n.ruta, n.nombre, ico(n.icono, 16), cur.key === n.id))}`);
  latIndicador(nav);
  if (foco) [...nav.querySelectorAll('a')].find((x) => x.getAttribute('href') === foco)?.focus({ focusVisible: false });
}
// ---------- El cel: la barra de abajo ----------
function celHtml() {
  const items = me.role === 'client' ? [{ id: 'portal', nombre: 'Mi portal', ruta: 'portal', icono: 'nav-portal' }] : navVisible();
  return html`<nav class="nav-cel" aria-label="Secciones">${items.map((n) => html`<a class="nc-b" href="#/${n.ruta}" data-nc="${n.id}">${ico(n.icono, 20)}<span>${n.nombre}</span></a>`)}</nav>`;
}
function paintCel(cur = resolve(hashNow())) {
  const tt = $('#top-t'); if (tt) tt.textContent = LABEL[cur.key] || 'Inherent';
  for (const b of $$('.nav-cel [data-nc]')) { const on = b.dataset.nc === cur.key; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }
}
function markNav(cur = resolve(hashNow())) { paintLat(cur); paintCel(cur); pintarMigas(cur); }
// Atrás, adelante y la dirección.
function pintarMigas(cur) {
  const n = $('#migas'); if (!n) return;
  n.hidden = false;
  const xs = migasDe(cur.url, { pagina: LABEL[cur.key] });
  const nav = window.navigation, atras = nav ? nav.canGoBack : true, adelante = nav ? nav.canGoForward : true;
  mount(n, html`<button type="button" data-mig="atras" aria-label="Atrás" title="Atrás" ${atras ? '' : 'disabled'}>${ico('chevron-left', 17)}</button><button type="button" data-mig="adelante" aria-label="Adelante" title="Adelante" ${adelante ? '' : 'disabled'}>${ico('chevron-right', 17)}</button>
    <ol>${xs.map((x, i) => (i === xs.length - 1 ? html`<li aria-current="page">${x.t}</li>` : html`<li><a href="${x.r}">${x.t}</a></li>`))}</ol>`);
}
// El menú de «tú», al pie de la barra: abre hacia arriba.
function menuYo(btn) {
  const modo = window.inherentTema?.modo() || 'automatico';
  uiMenu(btn, [
    { label: 'Mi perfil', icon: 'user', href: '#/me' },
    '-',
    { label: 'Apariencia automática', icon: 'sparkles', checked: modo === 'automatico', onSelect: () => window.inherentTema?.elegir('automatico') },
    { label: 'Modo claro', icon: 'sparkles', checked: modo === 'claro', onSelect: () => window.inherentTema?.elegir('claro') },
    { label: 'Modo oscuro', icon: 'sparkles', checked: modo === 'oscuro', onSelect: () => window.inherentTema?.elegir('oscuro') },
  ], { etiqueta: 'Tu cuenta', placement: 'top-start', ancho: 240 });
}
const ponerMini = (on) => { lsSet('barra.mini', on ? '1' : '0'); document.documentElement.toggleAttribute('data-lat-mini', on); if (me) paintLat(); const b = $('.lat [data-lat="mini"]'); if (b) { b.setAttribute('aria-label', on ? 'Mostrar la barra (⌘B)' : 'Esconder la barra (⌘B)'); b.title = on ? 'Mostrar la barra · ⌘B' : 'Esconder la barra · ⌘B'; } };
function latHtml() {
  return html`<aside class="lat" aria-label="Barra lateral">
    <div class="lat-top">${me.role === 'client' ? '' : html`<span class="lat-ws"><span>Inherent OS</span></span>`}<button type="button" class="lat-ib" data-lat="mini" aria-label="Esconder la barra (⌘B)" title="Esconder la barra · ⌘B">${ico('panel-left', 16)}</button></div>
    <nav class="lat-nav" id="lat-nav" aria-label="Secciones"></nav>
    <div class="lat-pie">
      ${me.role === 'client' ? '' : html`<div class="lat-sp" id="lat-sp" hidden></div>`}
      <div class="lat-yo"><button type="button" class="lat-yo-b" data-lat="yo" aria-haspopup="menu" aria-expanded="false" title="Tu cuenta">${me.picture ? html`<img src="${me.picture}" alt="" referrerpolicy="no-referrer">` : html`<i>${initials(me.name)}</i>`}<span><b>${me.name}</b><small>${me.title || roleName(me.role)}</small></span></button></div>
    </div></aside>`;
}
function instalarLat() {
  const lat = $('.lat'); if (!lat) return;
  lat.addEventListener('click', (e) => { const b = e.target.closest('[data-lat]'); if (!b) return; if (b.dataset.lat === 'yo') menuYo(b); else ponerMini(!latMini()); });
  ponerMini(latMini());
  desk.addEventListener('change', () => markNav());
  pintarActualizacion();
  pintarSpotify(me);
}
// ⌘B (Ctrl+B): la barra con o sin nombres. No cuando se escribe.
document.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || e.key.toLowerCase() !== 'b' || !me || !desk.matches || !$('.lat')) return;
  if (e.target.closest?.('input,textarea,select,[contenteditable="true"]')) return;
  e.preventDefault(); ponerMini(!latMini());
});

// ---------- El cascarón: la barra, la cabecera del cel y el main ----------
function shell() {
  document.documentElement.dataset.barra = 'lateral';
  mount(root, html`${latHtml()}<div class="app">
    <header class="top">
      <b class="top-t" id="top-t"></b>
      <div class="brand"><div class="emb">${emblemaTema()}</div><div class="word"><img src="/brand/wordmark-dark.svg" alt="Inherent" style="height:24px;display:inline-block;vertical-align:middle"><sup>OS</sup></div></div>
      <div class="sp"></div>
      <div class="avatar" id="avatar" title="Mi perfil" role="button" tabindex="0" aria-label="Mi perfil">${me.picture ? html`<img src="${me.picture}" alt="" referrerpolicy="no-referrer" style="width:100%;height:100%;border-radius:50%;object-fit:cover">` : initials(me.name)}</div>
    </header>
    <nav class="migas" id="migas" aria-label="Dónde estás" hidden></nav>
    <main id="main"></main>
    ${celHtml()}
  </div>`);
  instalarLat();
  $('#avatar').onclick = () => { location.hash = '/me'; };
  $('#avatar').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); location.hash = '/me'; } };
}

// Cuando el esqueleto (o un «Cargando…») cede su lugar a la pantalla, lo que llega entra escalonado (core.js › escalonar:
// .entra con --i). Se arma por navegación y se apaga solo: al entrar la pantalla, o a los 8 s si nunca llega.
function entradaAuto(main, alive) {
  const mo = new MutationObserver(() => {
    if (!alive()) return mo.disconnect();
    if (main.querySelector(':scope > .skel, :scope > .loading')) return; // todavía carga
    mo.disconnect(); escalonar(main);
  });
  mo.observe(main, { childList: true }); setTimeout(() => mo.disconnect(), 8000);
}

async function render() {
  cerrarMenu(); cerrarPopover();
  const cur = resolve(hashNow());
  // La dirección siempre dice dónde se abrió de verdad (las rutas que ya no existen se reescriben).
  if (cur.url !== hashNow()) history.replaceState(null, '', '#/' + cur.url);
  const H = document.documentElement;
  H.dataset.pantalla = cur.key; H.dataset.capa = CAPA[cur.key] || ''; markNav(cur);
  if (cur.key !== 'me') lsSet('last.route', cur.url);
  $('#avatar')?.classList.toggle('on', cur.key === 'me');
  // Contenedor nuevo por pantalla: así no quedan escuchadores de la pantalla anterior.
  // Cambiar de sección sin saltos: arriba de una vez (sin animar el scroll) y la página no se encoge
  // mientras carga la siguiente (antes «Cargando…» la hacía chiquita y el navegador brincaba).
  const old = $('#main'), keep = old.offsetHeight;
  const main = old.cloneNode(false); main.removeAttribute('inert'); main.classList.remove('llm-host'); main.style.minHeight = keep + 'px';
  // La primera pantalla no usa View Transition: la pantalla de arranque que se desvanece encima ya es su transición.
  const gen = ++renderGen, vt = canTransition() && bootSale, alive = () => gen === renderGen;
  // El módulo de la pantalla llega ANTES de la transición (después de la primera vez ya está en caché): así la transición
  // nunca espera a la red y la pantalla no se queda congelada en la anterior.
  // Mientras baja, la pantalla vieja ya no se puede tocar (si no, una pestaña tocada a destiempo cambiaría la dirección).
  old.inert = true;
  let mod = null, err = null;
  try { mod = await import(`./screens/${pocket() && soloCompu(cur.url) ? 'solo-compu' : SCREENS[cur.key]}.js`); } catch (e) { err = e; }
  if (!alive()) return;
  // Si lo que falló fue bajar el código de la pantalla, «Reintentar» recarga la página (el navegador de la app de Mac
  // recuerda el módulo que falló y volver a pedirlo fallaría igual).
  const fallo = (e) => { main.style.minHeight = ''; const recarga = e === err || /dynamically imported module|Importing a module script failed|module script/i.test(e?.message || ''); mount(main, html`<div class="warnbox ui-fallo">${e.code === 'NO_DB' ? 'La base de datos todavía no está conectada.' : recarga ? 'No se pudo abrir esta parte (¿se fue el internet?).' : e.message || 'No cargó.'} <button type="button" class="btn ghost sm" data-reintentar="${recarga ? 'recargar' : ''}">Reintentar</button></div>`); };
  main.addEventListener('click', (e) => { const b = e.target.closest('[data-reintentar]'); if (b && alive()) { if (b.dataset.reintentar === 'recargar') location.reload(); else render(); } });
  let lista = null;
  const pintar = () => {
    if (!alive()) return null; // ya se pidió otra pantalla: esta no se pinta
    closeDrawer();
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); $('.app')?.scrollTo({ top: 0, left: 0, behavior: 'instant' }); // en el cel el que se desliza es .app
    old.replaceWith(main);
    if (!vt) { main.classList.add('enter'); setTimeout(() => main.classList.remove('enter'), 900); }
    // La forma de la pantalla mientras llegan los datos (se ve solo si tarda: antes de 160 ms no aparece nada).
    mount(main, mod?.esqueleto?.() || skel('pagina'));
    bootSalir(); // la primera vez: lo de abajo ya está pintado, la pantalla de arranque se desvanece
    entradaAuto(main, alive);
    if (err) { fallo(err); return null; }
    lista = Promise.resolve()
      .then(() => mod.render(main, { me, area: cur.key, sub: cur.rest, label: LABEL[cur.key] || cur.key, alive }))
      .catch((e) => { if (alive()) fallo(e); })
      .finally(() => { if (alive()) main.style.minHeight = ''; });
    // Si la pantalla queda lista en menos de 150 ms entra directo; si no, entra su esqueleto y los datos llegan encima.
    return Promise.race([lista, new Promise((r) => setTimeout(r, 150))]);
  };
  if (vt) {
    const rootEl = document.documentElement, tipoVt = 'nav'; rootEl.dataset.vt = tipoVt;
    const t = document.startViewTransition(pintar);
    t.ready.catch(() => {}); // saltada por otra o con la pestaña oculta, `ready` se rechaza: no es un error
    t.finished.catch(() => {}).finally(() => { if (rootEl.dataset.vt === tipoVt) delete rootEl.dataset.vt; }); // una transición saltada por otra no es un error
    await t.updateCallbackDone.catch(() => {});
  } else pintar();
  await lista;
}

window.addEventListener('hashchange', () => me && render());
document.addEventListener('click', (e) => { const b = e.target.closest('[data-mig]'); if (b) history[b.dataset.mig === 'atras' ? 'back' : 'forward'](); });
// El CEO cambió la matriz de Vistas por rol: la barra se recalcula y, si la ruta ya no se ve, se vuelve a pintar.
events.addEventListener('roleviews', (e) => { if (!me) return; applyViews(me, e.detail); markNav(); if (resolve(hashNow()).url !== hashNow()) render(); });
// Una pantalla cambió su ruta sola: la barra se pone al día.
events.addEventListener('navsync', () => { if (me) markNav(); });
// La Biblioteca escribe #/library/…: aquí se canoniza (#/org/library/…) para que recargar y compartir el link funcionen.
{ const rs = history.replaceState.bind(history);
  history.replaceState = (st, t, url) => {
    if (me && typeof url === 'string' && url.startsWith('#/library')) url = '#/org/' + url.slice(2);
    const out = rs(st, t, url);
    if (me && typeof url === 'string' && url.startsWith('#/') && !url.startsWith('#/me')) { lsSet('last.route', url.slice(2)); if ($('.lat')) queueMicrotask(() => markNav()); }
    return out;
  }; }
$('#veil').onclick = closeDrawer;
events.addEventListener('logout', () => { if (me) { me = null; toast('Tu sesión expiró', true); loginView(); } });

async function start(u) {
  me = u;
  bootEtapa('Preparando tu espacio…'); // la sesión ya contestó: ahora van las vistas por rol y los niveles
  // El servidor ya manda areas, views, scope y start aplicados; la matriz se guarda para recalcular en vivo si el CEO la cambia.
  if (me.role !== 'client') { let doc = null; const lv = Promise.all([api('db/settings'), me.role === 'ceo' ? api('internos/baseline').catch(() => null) : null]).then(([r, b]) => { if (b) baseDefaults(b.base); applyLevels((r.items || []).find((x) => x.id === LEVELS_ID)); }).catch(() => {}); try { doc = await api('db/settings/role_views'); } catch {} applyViews(me, doc); await lv; }
  if (!hashNow()) history.replaceState(null, '', '#/' + landing());
  const c = pendingConnect();
  if (c && me.role !== 'client') { try { sessionStorage.removeItem('connect'); } catch {} const { consentView } = await import('./connectai.js'); bootSoltar(); setTimeout(bootSalir, 80); return consentView(root, me, c, () => { shell(); render(); }); }
  bootSoltar(); shell(); render();
  // Por si la primera pantalla no baja (sin internet): el arranque no se queda tapando el cascarón.
  setTimeout(bootSalir, 2500);
  // Las dos pantallas se bajan en segundo plano: el primer clic ya no espera a que llegue su código.
  if (me.role !== 'client') { const pre = () => { for (const n of navVisible()) import(`./screens/${SCREENS[n.id]}.js`).catch(() => {}); }; 'requestIdleCallback' in window ? requestIdleCallback(pre, { timeout: 3000 }) : setTimeout(pre, 1500); }
  // El cascarón instalable y los avisos usan el mismo service worker en todos los roles.
  import('./avisos.js').then((a) => a.registrarSW()).catch(() => {});
  // Las responsabilidades recurrentes (recetas internas encendidas) dejan su tarea al abrir la app, una vez al día. El cron diario hace lo mismo.
  if (['ceo', 'coo'].includes(me.role)) { try { const d = new Date().toISOString().slice(0, 10); if (localStorage.getItem('rec.run') !== d) api('recipes/run', { method: 'POST', body: {} }).then(() => { try { localStorage.setItem('rec.run', d); } catch {} }).catch(() => {}); } catch {} }
}
// «Conectando…» es la primera etapa (ya viene en el HTML); si la sesión tarda, la pantalla de arranque lo dice.
const bootLento = setTimeout(() => bootEtapa('Sigue conectando…'), 6000);
api('me').finally(() => clearTimeout(bootLento)).then(start).catch(loginView);
// La «i» de información se pone sola en cada título que se pinta.
{ let q = false; new MutationObserver(() => { if (q) return; q = true; requestAnimationFrame(() => { q = false; infoTips(root); }); }).observe(root, { childList: true, subtree: true }); }
