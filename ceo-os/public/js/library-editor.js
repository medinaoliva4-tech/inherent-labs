// Biblioteca · el editor: se escribe directo en el documento, como en una app de notas. Cada renglón es un bloque; «# », «- »,
// «1. », «[] », «> » y «---» lo convierten, y «/» abre la lista de formatos (se filtra escribiendo). El modelo (Markdown ↔ bloques) es library-md.js.
import { aBloques, aMarkdown, renumerar, atajo, inlineHtml, consultaSlash, filtrarTipos, LISTAS } from './library-md.js';
const MARGEN = 30; // el ancho, a la izquierda, donde se toca la casilla

export function editor(raiz, markdown, { alCambiar = () => {}, soloLeer = false } = {}) {
  raiz.className = 'nt-doc';
  raiz.contentEditable = String(!soloLeer);
  raiz.spellcheck = true;
  raiz.setAttribute('role', 'textbox'); raiz.setAttribute('aria-multiline', 'true'); raiz.setAttribute('aria-label', 'Contenido de la página');

  // ---------- Bloques ↔ DOM ----------
  const esTexto = (el) => el && !['table', 'hr'].includes(el.dataset.t);
  function crear(b) {
    const el = document.createElement('div');
    el.className = 'nt-b';
    vestir(el, b);
    if (b.t === 'hr') { el.contentEditable = 'false'; el.append(document.createElement('hr')); return el; }
    if (b.t === 'table') {
      el.contentEditable = 'false';
      const t = document.createElement('table');
      for (const [i, fila] of (b.filas || []).entries()) {
        const tr = t.insertRow();
        for (const c of fila) { const td = document.createElement(i ? 'td' : 'th'); td.contentEditable = String(!soloLeer); td.innerHTML = inlineHtml(c) || '<br>'; tr.append(td); }
      }
      el.append(t); return el;
    }
    if (b.t === 'code') el.textContent = b.texto; else el.innerHTML = inlineHtml(b.texto);
    if (!el.firstChild) el.append(document.createElement('br'));
    return el;
  }
  function vestir(el, b) {
    el.dataset.t = b.t;
    el.dataset.s = String(b.sangria || 0);
    el.style.setProperty('--s', b.sangria || 0);
    if (b.t === 'todo') el.dataset.hecho = b.hecho ? '1' : ''; else delete el.dataset.hecho;
    if (b.t === 'ol') el.dataset.num = b.num ?? ''; else delete el.dataset.num;
    if (b.lengua) el.dataset.lengua = b.lengua; else delete el.dataset.lengua;
  }
  // Texto en línea de un nodo → Markdown.
  function enLinea(n) {
    if (n.nodeType === 3) return n.nodeValue.replace(/ /g, ' ').replace(/​/g, '');
    if (n.nodeType !== 1 && n.nodeType !== 11) return '';
    const dentro = [...n.childNodes].map(enLinea).join('');
    const tag = n.nodeName;
    const rodear = (m) => { const x = dentro.trim(); return x ? dentro.replace(x, () => m + x + m) : dentro; };
    if (tag === 'B' || tag === 'STRONG') return rodear('**');
    if (tag === 'I' || tag === 'EM') return rodear('*');
    if (tag === 'CODE') return dentro ? `\`${dentro}\`` : '';
    if (tag === 'A' && /^(https?:|mailto:)/.test(n.getAttribute('href') || '')) return `[${dentro}](${n.getAttribute('href')})`;
    if (tag === 'BR') return '';
    return dentro;
  }
  function leerBloque(el) {
    const t = el.dataset.t || 'p', sangria = Number(el.dataset.s || 0);
    if (t === 'table') return { t, sangria: 0, texto: '', filas: [...el.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => enLinea(c).trim())) };
    if (t === 'hr') return { t, texto: '', sangria: 0 };
    const b = { t, sangria, texto: t === 'code' ? el.innerText.replace(/\n$/, '') : enLinea(el) };
    if (t === 'todo') b.hecho = el.dataset.hecho === '1';
    if (t === 'ol') b.num = Number(el.dataset.num) || null;
    if (el.dataset.lengua) b.lengua = el.dataset.lengua;
    return b;
  }
  const hijos = () => [...raiz.children];
  const leer = () => aMarkdown(renumerar(hijos().map(leerBloque)));
  function numerar() {
    const xs = hijos(), bs = renumerar(xs.map(leerBloque));
    xs.forEach((el, i) => { if (el.dataset.t === 'ol') el.dataset.num = bs[i].num; });
  }
  function pintar(md) { raiz.replaceChildren(...aBloques(md).map(crear)); numerar(); }

  // El navegador puede dejar texto suelto o bloques metidos dentro de otros al borrar una selección: se ordena.
  function ordenar() {
    for (const n of [...raiz.childNodes]) {
      if (n.nodeType === 1 && n.classList.contains('nt-b')) {
        if (esTexto(n)) for (const x of [...n.querySelectorAll('.nt-b, div, p')]) x.replaceWith(...x.childNodes);
        continue;
      }
      const el = crear({ t: 'p', texto: '', sangria: 0 });
      n.replaceWith(el); el.replaceChildren(n);
    }
    if (!raiz.firstChild) { raiz.append(crear({ t: 'p', texto: '', sangria: 0 })); caret(raiz.firstChild, 0); }
  }

  // ---------- El cursor ----------
  const bloqueDe = (n) => { while (n && n.parentNode !== raiz) n = n.parentNode; return n; };
  // «Seleccionar todo» deja los extremos en la raíz: se pasan a los bloques de las orillas.
  const seleccion = () => {
    const s = getSelection(); if (!s.rangeCount || !raiz.contains(s.anchorNode)) return null;
    const r = s.getRangeAt(0).cloneRange(), n = raiz.children.length;
    if (r.startContainer === raiz && n) { const i = r.startOffset; if (i < n) r.setStart(raiz.children[i], 0); else r.setStart(raiz.children[n - 1], raiz.children[n - 1].childNodes.length); }
    if (r.endContainer === raiz && n) { const i = r.endOffset; if (i > 0) r.setEnd(raiz.children[i - 1], raiz.children[i - 1].childNodes.length); else r.setEnd(raiz.children[0], 0); }
    return r;
  };
  const largo = (el) => el.textContent.length;
  function posicion(el, r = seleccion()) {
    if (!r || !el.contains(r.startContainer)) return 0;
    const x = document.createRange(); x.selectNodeContents(el); x.setEnd(r.startContainer, r.startOffset); return x.toString().length;
  }
  function caret(el, pos = largo(el)) {
    if (!el) return;
    const destino = el.dataset.t === 'table' ? el.querySelector('th,td') : el;
    if (el.dataset.t === 'hr') return caret(el.nextElementSibling || el.previousElementSibling, 0);
    raiz.focus({ preventScroll: true });
    const w = document.createTreeWalker(destino, NodeFilter.SHOW_TEXT), r = document.createRange();
    let n, resto = pos, ultimo = null;
    while ((n = w.nextNode())) { ultimo = n; if (resto <= n.length) { r.setStart(n, resto); break; } resto -= n.length; }
    if (!n) { if (ultimo) r.setStart(ultimo, ultimo.length); else r.setStart(destino, 0); }
    r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }

  // ---------- Deshacer ----------
  let pasos = [], rehechos = [], marca = 0;
  const foto = () => { const el = bloqueDe(getSelection().anchorNode); return { md: leer(), i: el ? hijos().indexOf(el) : 0, pos: el ? posicion(el) : 0 }; };
  let actual = null;
  function cambio(estructural = false) {
    numerar();
    const nueva = foto();
    if (nueva.md === actual.md) return;
    if (estructural || Date.now() - marca > 700) { pasos.push(actual); if (pasos.length > 200) pasos.shift(); }
    marca = Date.now(); rehechos = []; actual = nueva; alCambiar(nueva.md);
  }
  function viajar(de, a) {
    cerrar();
    const x = de.pop(); if (!x) return;
    a.push(foto()); pintar(x.md); actual = x; marca = 0; caret(hijos()[Math.min(x.i, hijos().length - 1)], x.pos); alCambiar(x.md);
  }

  // ---------- Operaciones ----------
  function convertir(el, b) {
    const nuevo = crear({ sangria: Number(el.dataset.s || 0), ...b });
    el.replaceWith(nuevo);
    if (b.t === 'hr') { const p = crear({ t: 'p', texto: '', sangria: 0 }); nuevo.after(p); caret(p, 0); } else caret(nuevo);
    return nuevo;
  }
  function tipo(el, t) {
    const texto = t === 'code' ? el.textContent : el.dataset.t === 'code' ? el.textContent : enLinea(el);
    convertir(el, { t, texto, ...(t === 'ol' ? { num: null } : {}), sangria: LISTAS.includes(t) ? Number(el.dataset.s || 0) : 0 });
  }
  // Borra lo seleccionado aunque cruce varios bloques; deja el cursor en la unión.
  function borrarSeleccion() {
    const r = seleccion(); if (!r || r.collapsed) return false;
    const a = bloqueDe(r.startContainer), b = bloqueDe(r.endContainer);
    if (!a || !b || a === b) {
      r.deleteContents();
      if (a && esTexto(a) && !a.textContent && a.dataset.t !== 'p') { const p = crear({ t: 'p', texto: '', sangria: 0 }); a.replaceWith(p); caret(p, 0); }
      return true;
    }
    const pos = esTexto(a) ? posicion(a, r) : 0;
    const cola = document.createRange(); cola.selectNodeContents(b); if (esTexto(b)) cola.setStart(r.endContainer, r.endOffset);
    const resto = esTexto(b) ? cola.extractContents() : null;
    while (a.nextElementSibling && a.nextElementSibling !== b) a.nextElementSibling.remove();
    b.remove();
    if (!esTexto(a)) { const p = crear({ t: 'p', texto: '', sangria: 0 }); a.replaceWith(p); if (resto) p.replaceChildren(resto); caret(p, 0); return true; }
    const fin = document.createRange(); fin.selectNodeContents(a); fin.setStart(r.startContainer, r.startOffset); fin.deleteContents();
    if (resto) a.append(resto);
    a.querySelectorAll(':scope > br:not(:last-child)').forEach((x) => x.remove());
    // Si no quedó nada del renglón, vuelve a ser texto normal (p. ej. «seleccionar todo» y borrar).
    if (!pos && !a.textContent) { const p = crear({ t: 'p', texto: '', sangria: 0 }); a.replaceWith(p); caret(p, 0); return true; }
    caret(a, pos); return true;
  }
  function entrar() {
    borrarSeleccion();
    const r = seleccion(), el = r && bloqueDe(r.startContainer); if (!el) return;
    const b = leerBloque(el);
    if (!el.textContent && b.t !== 'p' && b.t !== 'code') return void convertir(el, { t: 'p', texto: '', sangria: 0 });
    const cola = document.createRange(); cola.selectNodeContents(el); cola.setStart(r.startContainer, r.startOffset);
    const resto = cola.extractContents();
    const sigue = LISTAS.includes(b.t) ? b.t : 'p';
    const nuevo = crear({ t: sigue, texto: '', sangria: b.sangria, ...(sigue === 'todo' ? { hecho: false } : {}), ...(sigue === 'ol' ? { num: null } : {}) });
    if (resto.textContent) nuevo.replaceChildren(resto);
    if (!el.firstChild || !el.textContent) el.replaceChildren(document.createElement('br'));
    // Con el cursor al principio, el renglón nuevo queda arriba y el texto se queda donde estaba, con su tipo.
    el.after(nuevo); caret(nuevo, 0);
  }
  function unir(arriba, abajo) {
    if (!arriba || !abajo) return;
    if (arriba.dataset.t === 'hr') return void arriba.remove();
    if (abajo.dataset.t === 'hr') return void abajo.remove();
    if (!esTexto(arriba) || !esTexto(abajo)) { if (!abajo.textContent) abajo.remove(); return caret(arriba); }
    const pos = largo(arriba);
    arriba.querySelector(':scope > br:last-child')?.remove();
    arriba.append(...abajo.childNodes); abajo.remove();
    if (!arriba.firstChild) arriba.append(document.createElement('br'));
    caret(arriba, pos);
  }

  // ---------- El menú «/» ----------
  // El cursor se queda en el texto: lo que se escribe después de «/» filtra; ↑ ↓ eligen, Enter o Tab ponen, Esc cierra.
  let menu = null, ignorado = null;
  function cerrar() { menu?.caja.remove(); menu = null; raiz.removeAttribute('aria-activedescendant'); }
  function revisar() {
    const r = seleccion(), el = r && r.collapsed && bloqueDe(r.startContainer);
    if (soloLeer || !el || !esTexto(el) || el.dataset.t === 'code') return cerrar();
    const c = consultaSlash(el.textContent.slice(0, posicion(el, r)));
    if (!c) { ignorado = null; return cerrar(); }
    if (ignorado && ignorado.el === el && ignorado.desde === c.desde) return cerrar();
    const opciones = filtrarTipos(c.q); if (!opciones.length) return cerrar();
    if (!menu) {
      const caja = document.createElement('div');
      caja.className = 'nt-menu'; caja.setAttribute('role', 'listbox'); caja.setAttribute('aria-label', 'Formato');
      caja.addEventListener('pointerdown', (e) => { e.preventDefault(); const b = e.target.closest('[data-i]'); if (b) elegir(Number(b.dataset.i)); });
      document.body.append(caja); menu = { caja, i: 0 };
    }
    Object.assign(menu, { el, desde: c.desde, hasta: c.desde + c.q.length + 1, opciones, i: c.q === menu.q ? menu.i : 0, q: c.q });
    pintarMenu();
    const donde = r.getClientRects()[0] || el.getBoundingClientRect(), { offsetWidth: w, offsetHeight: h } = menu.caja;
    menu.caja.style.left = `${Math.max(8, Math.min(donde.left, innerWidth - w - 8))}px`;
    menu.caja.style.top = `${donde.bottom + h + 12 > innerHeight && donde.top > h + 12 ? donde.top - h - 6 : donde.bottom + 6}px`;
  }
  function pintarMenu() {
    menu.caja.replaceChildren(...menu.opciones.map((o, i) => {
      const b = document.createElement('div'), marca = document.createElement('span'), nombre = document.createElement('span');
      b.className = 'nt-op'; b.id = `nt-op-${o.t}`; b.dataset.i = i; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(i === menu.i));
      marca.className = 'nt-marca'; marca.textContent = o.marca; marca.setAttribute('aria-hidden', 'true'); nombre.textContent = o.nombre;
      b.append(marca, nombre); return b;
    }));
    raiz.setAttribute('aria-activedescendant', `nt-op-${menu.opciones[menu.i].t}`);
    menu.caja.children[menu.i].scrollIntoView({ block: 'nearest' });
  }
  // Un punto del renglón, contado en caracteres, como (nodo, desplazamiento).
  function punto(el, pos) {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n, resto = pos;
    while ((n = w.nextNode())) { if (resto <= n.length) return [n, resto]; resto -= n.length; }
    return [el, el.childNodes.length];
  }
  function elegir(i) {
    const { el, desde, hasta, opciones } = menu, { t } = opciones[i]; cerrar();
    const t0 = el.textContent, ini = hasta === t0.length && /\s/.test(t0[desde - 1] || '') ? desde - 1 : desde; // sin el espacio que quedaría colgando
    const r = document.createRange(); r.setStart(...punto(el, ini)); r.setEnd(...punto(el, hasta)); r.deleteContents(); el.normalize();
    const vacio = !el.textContent.trim();
    if (t === 'table' || t === 'hr') {
      const nuevo = crear(t === 'table' ? { t, texto: '', sangria: 0, filas: [['', ''], ['', '']] } : { t, texto: '', sangria: 0 });
      if (vacio) el.replaceWith(nuevo); else el.after(nuevo);
      if (!nuevo.nextElementSibling) nuevo.after(crear({ t: 'p', texto: '', sangria: 0 }));
      caret(t === 'table' ? nuevo : nuevo.nextElementSibling, 0);
    } else {
      if (vacio) el.replaceChildren(document.createElement('br'));
      caret(el, Math.min(ini, largo(el)));
      if (el.dataset.t !== t) tipo(el, t);
    }
    cambio(true);
  }
  function teclaMenu(e) {
    const n = menu.opciones.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { menu.i = (menu.i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; pintarMenu(); }
    else if (e.key === 'Enter' || e.key === 'Tab') elegir(menu.i);
    else if (e.key === 'Escape') { ignorado = { el: menu.el, desde: menu.desde }; cerrar(); }
    else return false;
    e.preventDefault(); e.stopPropagation(); return true;
  }
  raiz.addEventListener('keyup', (e) => { if (menu && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) revisar(); });
  raiz.addEventListener('pointerup', () => { if (menu) setTimeout(revisar); });
  raiz.addEventListener('focusout', () => setTimeout(() => { if (menu && !raiz.contains(document.activeElement)) cerrar(); }));
  const alRodar = (e) => { if (!raiz.isConnected) removeEventListener('scroll', alRodar, true); if (menu && !menu.caja.contains(e.target)) cerrar(); };
  addEventListener('scroll', alRodar, true);
  addEventListener('hashchange', cerrar, { once: true });

  // ---------- Eventos ----------
  raiz.addEventListener('keydown', (e) => {
    if (soloLeer || e.isComposing) return;
    if (menu && teclaMenu(e)) return;
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if (mod && k === 'z') { e.preventDefault(); return viajar(e.shiftKey ? rehechos : pasos, e.shiftKey ? pasos : rehechos); }
    if (mod && (k === 'b' || k === 'i')) { e.preventDefault(); document.execCommand(k === 'b' ? 'bold' : 'italic'); return cambio(true); }
    const celda = e.target !== raiz ? e.target.closest?.('td,th') : getSelection().anchorNode?.parentElement?.closest('td,th');
    if (celda) { if (e.key === 'Enter') e.preventDefault(); return; }
    const r = seleccion(), el = r && bloqueDe(r.startContainer); if (!el) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (el.dataset.t === 'code' && !mod) { document.execCommand('insertText', false, '\n'); return cambio(); }
      if (el.dataset.t === 'code') { const p = crear({ t: 'p', texto: '', sangria: 0 }); el.after(p); caret(p, 0); } else entrar();
      return cambio(true);
    }
    if (e.key === 'Tab' && LISTAS.includes(el.dataset.t)) {
      e.preventDefault();
      const s = Math.max(0, Math.min(9, Number(el.dataset.s) + (e.shiftKey ? -3 : 3))), pos = posicion(el);
      el.dataset.s = s; el.style.setProperty('--s', s); caret(el, pos); return cambio(true);
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      if (!r.collapsed) { e.preventDefault(); borrarSeleccion(); ordenar(); return cambio(true); }
      const pos = posicion(el, r);
      if (e.key === 'Backspace' && pos === 0) {
        e.preventDefault();
        if (el.dataset.t !== 'p') tipo(el, 'p');
        else if (Number(el.dataset.s)) { el.dataset.s = 0; el.style.setProperty('--s', 0); }
        else unir(el.previousElementSibling, el);
        return cambio(true);
      }
      if (e.key === 'Delete' && pos === largo(el)) { e.preventDefault(); unir(el, el.nextElementSibling); return cambio(true); }
    }
  });
  // Escribir encima de una selección que cruza bloques.
  raiz.addEventListener('beforeinput', (e) => {
    if (soloLeer) return;
    if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); return viajar(e.inputType === 'historyUndo' ? pasos : rehechos, e.inputType === 'historyUndo' ? rehechos : pasos); }
    const r = seleccion();
    if (e.inputType === 'insertText' && r && !r.collapsed && bloqueDe(r.startContainer) !== bloqueDe(r.endContainer)) {
      e.preventDefault(); borrarSeleccion(); document.execCommand('insertText', false, e.data);
    }
    if (e.inputType === 'insertParagraph') { e.preventDefault(); entrar(); cambio(true); } // teclados del teléfono
  });
  raiz.addEventListener('input', () => {
    ordenar();
    const r = seleccion(), el = r && bloqueDe(r.startContainer);
    if (el && el.dataset.t === 'p') {
      const antes = el.textContent.slice(0, posicion(el, r)), a = atajo(antes);
      if (a && (a.t !== 'hr' || el.textContent === '---')) {
        const resto = document.createRange(); resto.selectNodeContents(el); resto.setStart(r.startContainer, r.startOffset);
        const texto = a.t === 'hr' ? '' : enLinea(resto.cloneContents());
        caret(convertir(el, { ...a, texto }), 0);
        return cambio(true);
      }
    }
    cambio();
    revisar();
  });
  // La casilla se toca en el margen del renglón.
  raiz.addEventListener('pointerdown', (e) => {
    const el = e.target.closest?.('.nt-b[data-t="todo"]'); if (!el || soloLeer) return;
    const x = e.clientX - el.getBoundingClientRect().left - parseFloat(getComputedStyle(el).marginLeft || 0);
    if (x > MARGEN) return;
    e.preventDefault(); el.dataset.hecho = el.dataset.hecho === '1' ? '' : '1'; cambio(true);
  });
  // Pegar: siempre texto; varios renglones se leen como Markdown.
  raiz.addEventListener('paste', (e) => {
    if (soloLeer) return;
    e.preventDefault();
    const texto = (e.clipboardData?.getData('text/plain') || '').replace(/\r\n?/g, '\n'); if (!texto) return;
    borrarSeleccion();
    const r = seleccion(), el = r && bloqueDe(r.startContainer);
    if (!texto.includes('\n') || !el || !esTexto(el) || el.dataset.t === 'code' || getSelection().anchorNode?.parentElement?.closest('td,th')) { document.execCommand('insertText', false, texto.includes('\n') && el?.dataset.t !== 'code' ? texto.replace(/\n+/g, ' ') : texto); return cambio(true); }
    const nuevos = aBloques(texto).map(crear);
    el.after(...nuevos);
    if (!el.textContent) el.remove();
    caret(nuevos[nuevos.length - 1]); cambio(true);
  });
  raiz.addEventListener('cut', (e) => {
    const r = seleccion(); if (soloLeer || !r || r.collapsed || bloqueDe(r.startContainer) === bloqueDe(r.endContainer)) return;
    e.preventDefault(); e.clipboardData.setData('text/plain', getSelection().toString()); borrarSeleccion(); ordenar(); cambio(true);
  });
  raiz.addEventListener('drop', (e) => e.preventDefault());
  // Las ligas se abren con ⌘ o Ctrl + clic (un clic normal pone el cursor para editar).
  raiz.addEventListener('click', (e) => { const a = e.target.closest('a'); if (a && (e.metaKey || e.ctrlKey || soloLeer)) { e.preventDefault(); window.open(a.href, '_blank', 'noopener'); } });

  pintar(markdown);
  actual = { md: leer(), i: 0, pos: 0 };
  return { leer, enfocar: () => caret(raiz.firstElementChild, 0) };
}
