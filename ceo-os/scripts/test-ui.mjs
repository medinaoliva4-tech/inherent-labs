// Pruebas del sistema de diseño (sin navegador): los íconos que usa el OS existen, cada color tiene día y noche,
// y el texto se lee (contraste AA) en los dos temas.
// npm run test:ui
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { tieneIco, svgIco, nombreIco } from '../public/js/iconos.js';
import { contraste } from '../public/js/sistema-visual.js';
import { soloCompu } from '../public/js/pocket.js';
import { rutaAccion, leerReproduccion, motivoSpotify, tiempo, idEquipo, elegirEquipo, fotoPermitida, rutaPortada, leerEquipos } from '../public/js/spotify-datos.js';
import { conLente, LENTE_HORMOZI } from '../public/js/llm/modos.js';
import { migasDe } from '../public/js/migas.js';
import { HERRAMIENTAS, WORKSPACES } from '../public/js/herramientas.js';
import { estadoApp } from '../public/js/app-mac-estado.js';
let ok = 0; const t = (n, f) => { f(); ok++; console.log('✓', n); };
const RAIZ = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public');
const archivos = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? archivos(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
const JS = archivos(path.join(RAIZ, 'js')).map((f) => [path.relative(RAIZ, f), fs.readFileSync(f, 'utf8')]);
const PRIM = fs.readFileSync(path.join(RAIZ, 'primitives.css'), 'utf8'); // los tokens viven en primitives.css
const CSS = PRIM + '\n' + fs.readFileSync(path.join(RAIZ, 'app.css'), 'utf8');

t('cada ícono que el OS nombra existe en el set', () => {
  const faltan = [];
  for (const [f, s] of JS) for (const m of s.matchAll(/\b(?:ico|svgIco)\(\s*'([\w-]+)'/g)) if (!m[1].endsWith('-') && !tieneIco(m[1])) faltan.push(`${f}: ${m[1]}`);
  // Los de la barra lateral se arman por entrada (ico('nav-home')) y los workspaces por su id (nav-strategy…).
  for (const k of ['home', 'organization', 'ai', 'strategy', 'marketing', 'creative', 'consulting', 'production', 'library', 'finances', 'portal']) if (!tieneIco('nav-' + k)) faltan.push(`nav-${k}`);
  // Los nombres de antes siguen como alias mientras algo los nombre.
  for (const k of ['hoy', 'proyectos', 'ventas', 'servicios', 'finanzas', 'inherent', 'marcas', 'estrategia', 'diseno']) if (!tieneIco('nav-' + k)) faltan.push(`nav-${k}`);
  // Los mapas de símbolos → ícono (Ventas, Mis tareas) también.
  for (const [f, s] of JS) for (const m of s.matchAll(/const GLIFO = \{([^}]*)\}/g)) for (const v of m[1].matchAll(/:\s*'([\w-]+)'/g)) if (!tieneIco(v[1])) faltan.push(`${f}: GLIFO ${v[1]}`);
  assert.deepEqual(faltan, []);
});

t('los íconos salen sin estilos sueltos y con su tamaño', () => {
  const s = svgIco('cal', 18);
  assert.match(s, /class="lni lni-lg"/);
  assert.match(s, /width="18" height="18"/);
  assert.ok(!/style=/.test(s));
  assert.match(svgIco('x', 'sm'), /lni-sm/);
  assert.equal(nombreIco('gear'), 'settings');
  assert.ok(svgIco('chat-ia', 20).includes('fill="currentColor"'), 'el ícono del Chat (la chispa) es el propio');
});

// Los tokens --ui-* del bloque «SISTEMA v2»: el primer :root{…} es el día y el primer :root[data-theme="dark"]{…} la noche.
const v2 = CSS.slice(CSS.indexOf('/* ===================== SISTEMA v2'));
// El bloque de tokens --ui-* de un selector (el primero que trae --ui-bg).
const bloque = (sel) => { let i = -1; do { i = PRIM.indexOf(sel + '{', i + 1); } while (i >= 0 && !PRIM.slice(i, PRIM.indexOf('\n}', i)).includes('--ui-bg:')); const j = PRIM.indexOf('\n}', i); return PRIM.slice(i, j); };
const tokens = (b) => Object.fromEntries([...b.matchAll(/--(ui-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const DIA = tokens(bloque(':root')), NOCHE = tokens(bloque(':root[data-theme="dark"]'));

t('cada color tiene su valor oscuro', () => {
  const colores = Object.keys(DIA).filter((k) => !/^ui-(focus)$/.test(k) && /^(#|rgb|0 )/.test(DIA[k]));
  const faltan = colores.filter((k) => !(k in NOCHE));
  assert.deepEqual(faltan, []);
  assert.ok(colores.length >= 20, `solo ${colores.length} colores`);
});

t('el texto se lee: contraste AA (4.5) en los dos temas', () => {
  const malos = [];
  for (const [tema, T] of [['día', DIA], ['noche', NOCHE]]) for (const tx of ['ui-ink', 'ui-ink2', 'ui-mut', 'ui-acc']) for (const fondo of ['ui-bg', 'ui-surf']) {
    const c = contraste(T[tx], T[fondo]); if (c < 4.5) malos.push(`${tema}: ${tx} sobre ${fondo} = ${c}`);
  }
  // El texto de la acción principal se lee en ambos temas.
  for (const [tema, T] of [['día', DIA], ['noche', NOCHE]]) { const c = contraste(T['ui-acc-ink'], T['ui-acc']); if (c < 4.5) malos.push(`${tema}: texto de acción = ${c}`); }
  assert.deepEqual(malos, []);
});

t('las zonas de papel (cotización, portadas) usan grises neutros', () => {
  const papel = v2.match(/:is\(\.qdoc,\.feat,\.bx,\.rview,\.recbar,\.inbox,\.sp-cover\)\{([^}]*)\}/);
  assert.ok(papel, 'falta la regla de papel');
  for (const k of ['--bg:var(--ui-paper-bg)', '--ink:var(--ui-paper-ink)', '--surface:var(--ui-paper-surf)', '--ui-ink:var(--ui-paper-ink)']) assert.ok(papel[1].includes(k), k);
  const tokens = fs.readFileSync(path.join(RAIZ, 'primitives.css'), 'utf8');
  for (const k of ['--ui-paper-bg:#f4f4f5', '--ui-paper-ink:#18181b', '--ui-paper-surf:#ffffff']) assert.ok(tokens.includes(k), k);
});

t('el tema arranca antes de pintar y sin destellos', () => {
  const idx = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
  assert.ok(idx.indexOf('/js/tema-boot.js') > 0 && idx.indexOf('/js/tema-boot.js') < idx.indexOf('/app.css'), 'tema-boot va en el head, antes del CSS');
  const boot = fs.readFileSync(path.join(RAIZ, 'js/tema-boot.js'), 'utf8');
  const iniciar = (guardado, luz) => {
    const attrs = {}, meta = {}, chat = {}, memoria = {};
    let alCambiar;
    const sistema = { matches: luz, addEventListener: (_ev, fn) => { alCambiar = fn; } };
    const document = {
      documentElement: { setAttribute: (k, v) => { attrs[k] = v; } },
      querySelector: (s) => s === '.llm' ? { setAttribute: (k, v) => { chat[k] = v; } } : { setAttribute: (k, v) => { meta[k] = v; } },
    };
    const window = { matchMedia: () => sistema };
    const localStorage = { getItem: () => guardado, setItem: (k, v) => { memoria[k] = v; } };
    vm.runInNewContext(boot, { document, window, localStorage });
    return { attrs, meta, chat, memoria, sistema, alCambiar, tema: window.inherentTema };
  };
  const automatico = iniciar(null, true);
  assert.equal(automatico.attrs['data-theme'], 'light');
  automatico.sistema.matches = false; automatico.alCambiar();
  assert.equal(automatico.attrs['data-theme'], 'dark');
  assert.equal(automatico.meta.content, '#0d0d0e');
  automatico.tema.elegir('claro');
  assert.equal(automatico.attrs['data-theme'], 'light');
  assert.equal(automatico.memoria['os.modo'], 'claro');
  assert.equal(automatico.chat['data-tema'], 'dia');
  assert.equal(iniciar('oscuro', true).attrs['data-theme'], 'dark');
  assert.equal(NOCHE['ui-bg'], '#0d0d0e');
});

const v3 = CSS.slice(CSS.indexOf('SISTEMA v3 (PLAN-GATEWAY')) + '\n' + PRIM; // los tokens viven en primitives.css
t('sistema v3: la paleta es la aprobada y solo los estados llevan color', () => {
  assert.deepEqual([NOCHE['ui-ink'], NOCHE['ui-mut'], NOCHE['ui-acc'], NOCHE['ui-ok']], ['#f5f5f7', '#a6a6ad', '#f5f5f7', '#a7f3d0']);
  for (const k of ['ui-m-estrategia', 'ui-m-organizacion', 'ui-m-diseno']) {
    const [r, g, b] = NOCHE[k].slice(1).match(/../g).map((x) => parseInt(x, 16));
    assert.ok(Math.max(r, g, b) - Math.min(r, g, b) < 36, `${k} debe ser neutro`);
  }
});
t('sistema v3: sin texturas ni formas de fondo', () => {
  assert.match(v3, /body::after\{display:none\}/);
  assert.ok(!/radial-gradient\([^;]*dots|background-image:var\(--grain\)/.test(v3));
});
t('sistema v3: respeta reducir movimiento, reducir transparencia y más contraste', () => {
  for (const m of ['prefers-reduced-motion', 'prefers-reduced-transparency', 'prefers-contrast']) assert.ok(v3.includes(m), m);
});
t('light mode: el texto se lee sobre blanco y silver', () => {
  const b = PRIM.slice(PRIM.indexOf(':root[data-theme="light"]{')), v = (k) => b.match(new RegExp(`--${k}:(#[0-9a-f]{6})`))[1];
  const malos = []; for (const tx of ['ui-ink', 'ui-ink2', 'ui-mut']) for (const f of ['ui-bg', 'ui-surf', 'ui-side']) { const c = contraste(v(tx), v(f)); if (c < 4.5) malos.push(`${tx}/${f}=${c}`); }
  assert.deepEqual(malos, []);
  assert.ok(!CSS.split('/* Chat: esconder el panel')[1].slice(0, 3000).includes('rgb(255 255 255 / .08)'));
});
t('solo oscuro: no quedan selectores de tema en la app', () => {
  for (const [f, s] of JS) if (f !== path.join('js', 'tema.js')) assert.ok(!/themebtn|ponerTema|temaElegido/.test(s), f);
});

t('transiciones: una sola curva suave, entradas sin saltos y reducir movimiento intacto', () => {
  assert.match(v3, /--suave:/);
  assert.match(v3, /view-transition-new\(vt-main\)\{animation:vt3In 320ms var\(--suave\)/);
  assert.match(v3, /\.lm\.llega/);
  const trans = v3.slice(v3.indexOf('TRANSICIONES'), v3.indexOf('/* ===== Workspaces y acciones'));
  assert.ok(!/#[0-9a-f]{6}|rgb\(|background:|border-radius/.test(trans.replace(/\.llega|transition[^;}]*/g, '')), 'este bloque solo mueve: no toca colores ni formas');
});
const APP = JS.find(([f]) => f === path.join('js', 'app.js'))[1];
const NAV_SRC = APP.slice(APP.indexOf('const NAV = ['), APP.indexOf('const navDe'));
t('el fondo no instala luz que siga el cursor', () => {
  assert.doesNotMatch(APP, /instalarLuz\(\)/);
  assert.doesNotMatch(CSS, /#luz(?:-aro)?\b/);
});
t('vidrio: el fondo se ve a través del contenido, y lo que flota sigue sólido', () => {
  const bloque = CSS.slice(CSS.indexOf('/* ===== Vidrio de fondo'));
  assert.match(bloque, /#main\{[^}]*--ui-surf:rgb\(var\(--ui-tint\) \/ \.0/);
  for (const s of ['.ui-menu', '.ui-dlg', '.ag-foot', '.cma-tabla th']) assert.ok(bloque.includes(s), `${s} debe seguir sólido`);
  assert.match(bloque, /prefers-reduced-transparency/);
});
t('vidrio real: en la app de la Mac se ve lo que hay detrás de la ventana', () => {
  const main = fs.readFileSync(path.join(RAIZ, '..', 'escritorio', 'main.js'), 'utf8');
  const pre = fs.readFileSync(path.join(RAIZ, '..', 'escritorio', 'preload.js'), 'utf8');
  const boot = fs.readFileSync(path.join(RAIZ, 'js/tema-boot.js'), 'utf8');
  assert.match(main, /vibrancy:\s*'under-window'/); assert.match(main, /'#00000000'/);
  assert.match(pre, /vidrio:/);
  assert.match(boot, /inherentEscritorio[^;]*vidrio/); // una app vieja no pide transparencia: se quedaría sin fondo
  assert.match(CSS, /html\[data-vidrio="real"\]\{background:rgb\(/);
});
t('vidrio en la web: formas grandes detrás, sin textura y apagadas si piden menos transparencia', () => {
  const bloque = CSS.slice(CSS.indexOf('/* ===== Vidrio de fondo'));
  assert.match(bloque, /html::before,html::after\{/);
  assert.match(bloque, /prefers-reduced-transparency:reduce\)\{[^\n]*html::before/);
});
t('Pocket: lo de pantalla grande se abre en la compu y el día a día se queda', () => {
  for (const r of ['org/setup', 'org/team/vistas', 'org/team/laya', 'org/finanzas/profit', 'org/operations/time', 'ai/agentes/abc1/workflow']) assert.ok(soloCompu(r), r);
  for (const r of ['home', 'chat', 'org/work', 'org/operations', 'org/finanzas/fact', 'org/team/org', 'ai/agentes', 'ai/agentes/abc1', 'org/clients/akai/info']) assert.ok(!soloCompu(r), r);
  assert.match(APP, /soloCompu\(cur\.url\)/);
});
t('Pocket: mapas y tableros cambian de forma en el iPhone', () => {
  const b = CSS.slice(CSS.indexOf('/* ===== Pocket'));
  assert.match(b, /\.wc-cal \.dh/); assert.match(b, /\.kb-board\{display:grid;grid-template-columns:minmax\(0,1fr\)/); assert.match(b, /\.mt-side\{/);
  assert.match(b, /\.ainoti,/);
});
t('ventana de Mac: toda es la app, sin barra de título aparte', () => {
  const main = fs.readFileSync(path.join(RAIZ, '..', 'escritorio', 'main.js'), 'utf8');
  assert.match(main, /titleBarStyle:\s*'hiddenInset'/);
  assert.match(CSS, /-webkit-app-region:drag/); assert.match(CSS, /-webkit-app-region:no-drag/);
});
t('transiciones (Apple Motion): breves, sin desplazamiento y se pueden interrumpir', () => {
  const b = CSS.slice(CSS.indexOf('/* ===== Foundations'));
  assert.match(b, /::view-transition\{pointer-events:none\}/);
  assert.match(b, /view-transition-old\(vt-main\)\{animation:vtFuera 110ms/);
  assert.match(b, /prefers-contrast:more/);
});
t('acentos: azul en lo activo y rojo en lo que borra', () => {
  const b = CSS.slice(CSS.indexOf('/* ===== Acentos')) + PRIM;
  assert.match(b, /--ui-azul:#4a86e8/); assert.match(b, /--ui-rojo:#ff6b5e/);
  assert.match(b, /input\.switch:checked/); assert.match(b, /\.sp-meter i/); assert.match(b, /data-act="del"/);
});
t('sin café: el buscador es neutro', () => {
  assert.ok(!/rgb\(33 27 22/.test(CSS));
  assert.match(CSS, /\.spot\{border:0;background:rgb\(28 28 30/);
});
t('entrada al OS: neutra, sin café ni textura', () => {
  const b = CSS.slice(CSS.indexOf('/* ===== Entrada al OS'));
  assert.match(b, /\.login\{[^}]*#0d0d0e/); assert.ok(!APP.includes('class="art"'), 'la entrada no lleva foto'); assert.match(b, /\.login \.side::after\{display:none\}/);
  assert.ok(!/style="[^"]*--cream/.test(APP));
});
t('Spotify: control escondible, solo CEO y sin secreto', () => {
  assert.match(APP, /id="lat-sp"/);
  const js = JS.find(([f]) => f === path.join('js', 'spotify.js'))[1];
  assert.match(js, /me\?\.role !== 'ceo'/); assert.match(js, /data-sp="cerrar"/);
  const srv = fs.readFileSync(path.join(RAIZ, '..', 'api', '_lib', 'spotify.js'), 'utf8');
  assert.match(srv, /code_challenge_method: 'S256'/); assert.ok(!/client_secret/.test(srv));
});
t('Spotify: lee lo que suena y solo acepta los cuatro controles', () => {
  const r = leerReproduccion({ is_playing: true, device: { name: 'Mac' }, item: { name: 'Canción', artists: [{ name: 'A' }, { name: 'B' }], album: { images: [{ url: 'g' }, { url: 'p' }] } } });
  assert.deepEqual([r.sonando, r.titulo, r.artista, r.portada, r.dispositivo], [true, 'Canción', 'A, B', 'p', 'Mac']);
  assert.equal(leerReproduccion(null).sonando, false);
  assert.ok(['play', 'pause', 'next', 'previous'].every((a) => rutaAccion(a)));
});
t('Chat: la lente Hormozi se prende y se apaga', () => {
  assert.equal(conLente('base', false), 'base');
  assert.equal(conLente('base', true), `base\n\n${LENTE_HORMOZI}`);
});
t('Spotify: volumen y tiempo se acotan', () => {
  assert.deepEqual(rutaAccion('volumen', 140), ['PUT', 'volume?volume_percent=100']);
  assert.deepEqual(rutaAccion('buscar', -5), ['PUT', 'seek?position_ms=0']);
  assert.deepEqual(rutaAccion('play'), ['PUT', 'play']);
  assert.equal(rutaAccion('volumen', 'x'), null);
  assert.equal(rutaAccion('constructor'), null);
  assert.equal(tiempo(125000), '2:05');
});
t('Spotify: solo acepta ids de equipo limpios y marca el equipo activo', () => {
  assert.equal(idEquipo('abc-123_x'), 'abc-123_x'); assert.equal(idEquipo('a/b?c'), ''); assert.equal(idEquipo(''), '');
  assert.equal(leerReproduccion({ device: { is_active: true } }).activo, true);
  assert.equal(leerReproduccion(null).activo, false);
});
t('Spotify: prefiere el equipo activo, luego la compu', () => {
  const tel = { id: 't', type: 'Smartphone' }, mac = { id: 'm', type: 'Computer' };
  assert.equal(elegirEquipo([tel, mac]).id, 'm');
  assert.equal(elegirEquipo([mac, { ...tel, is_active: true }]).id, 't');
  assert.equal(elegirEquipo([{ ...mac, is_restricted: true }]), null);
  assert.equal(elegirEquipo([]), null);
});
t('Spotify: solo pasa fotos de Spotify por el servidor', () => {
  assert.ok(fotoPermitida('https://i.scdn.co/image/a')); assert.ok(fotoPermitida('https://image-cdn-ak.spotifycdn.com/image/a'));
  assert.ok(!fotoPermitida('http://i.scdn.co/a')); assert.ok(!fotoPermitida('https://scdn.co.evil.com/a')); assert.ok(!fotoPermitida('nada'));
  assert.equal(rutaPortada('https://evil.com/a'), '');
  assert.match(rutaPortada('https://i.scdn.co/image/a'), /^\/api\/spotify\/portada\?u=https%3A/);
  assert.deepEqual(leerEquipos({ devices: [{ id: 'a', name: 'Mac', type: 'Computer', is_active: true }, { id: 'b', is_restricted: true }] }), [{ id: 'a', nombre: 'Mac', tipo: 'Computer', activo: true }]);
});
t('migas: la dirección dice cliente, área y herramienta', () => {
  const n = { cliente: () => 'AKAI', area: () => 'Strategy', herramienta: () => 'Radar', pestana: () => 'Research' };
  assert.deepEqual(migasDe('ws/strategy/akai/overview', n).map((x) => x.t), ['Clientes', 'AKAI', 'Strategy']);
  assert.deepEqual(migasDe('ws/strategy/akai/research/competitor-radar', n).map((x) => x.t), ['Clientes', 'AKAI', 'Strategy', 'Research', 'Radar']);
  assert.deepEqual(migasDe('areas/strategy/meta', n).map((x) => x.t), ['Áreas', 'Strategy', 'Mapa de la Meta']);
  assert.deepEqual(migasDe('org/clients/akai/x', n).map((x) => x.t), ['Clientes', 'AKAI']);
  assert.deepEqual(migasDe('home', { pagina: 'Hoy' }).map((x) => x.t), ['Hoy']);
});
t('Spotify: la política deja cargar el reproductor oficial', () => {
  const v = fs.readFileSync(path.join(RAIZ, '..', 'vercel.json'), 'utf8');
  assert.match(v, /script-src 'self' https:\/\/sdk\.scdn\.co;/);
  assert.match(v, /frame-src [^;]*https:\/\/sdk\.scdn\.co/);
  assert.match(v, /encrypted-media=\(self/);
});
t('Spotify: lee el player y dice el motivo real', () => {
  const r = leerReproduccion({ is_playing: true, progress_ms: 1000, device: { name: 'Mac', volume_percent: 40, supports_volume: true }, item: { name: 'A', duration_ms: 9000, artists: [{ name: 'B' }], album: { images: [{ url: 'g' }, { url: 'm' }, { url: 'c' }] } } });
  assert.deepEqual([r.portada, r.volumen, r.duracion], ['m', 40, 9000]);
  assert.equal(leerReproduccion({ device: { supports_volume: false, volume_percent: 3 } }).volumen, null);
  assert.match(motivoSpotify(403, 'PREMIUM_REQUIRED'), /Premium/);
  assert.match(motivoSpotify(403, 'UNKNOWN'), /no permite/);
  assert.match(motivoSpotify(404, ''), /Abre Spotify/);
});
t('toast: una sola capa de CSS, con tipos, acción y cola; el error no es gris', () => {
  const core = fs.readFileSync(path.join(RAIZ, 'js', 'core.js'), 'utf8');
  assert.equal((CSS.match(/^#toast\{/gm) || []).length, 1, 'un solo bloque #toast');
  assert.ok(!/#toast\.(on|err)/.test(CSS), 'ya no hay capas viejas de #toast.on / #toast.err');
  for (const k of ['toast-ok', 'toast-error', 'toast-info', 'toast-a']) assert.ok(CSS.includes('.' + k), k);
  assert.match(core, /export function toast\(msg, opts\)/); assert.match(core, /TOAST_MAX = 3/); assert.match(core, /accion/); assert.match(CSS, /\.toast-error\{background:color-mix\(in srgb,var\(--ui-bad\)/, 'el error va en tono de error, no gris');
});

console.log(`\n${ok} pruebas del sistema de diseño pasaron`);
