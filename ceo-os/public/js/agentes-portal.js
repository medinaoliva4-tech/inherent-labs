// Agent Area · el portal de un agente (#/ai/agentes/<agente>[/<pestaña>]): arriba la ruta (Agentes › Área), el nombre con su
// estado y las pestañas Resumen · Flujo · Configuración.
//   · Resumen: qué hace, sus etapas en orden (paso 1 → paso N) y su ficha.
//   · Flujo: el editor (agentes-editor.js).
//   · Configuración: secciones con su explicación a la izquierda y los campos a la derecha. Se guarda sola (con su v: si
//     alguien lo cambió, el 409 avisa).
import { html, raw, mount, ico, skel, toast, api, confirmAsk } from './core.js';
import { AREAS_AGENTE, ESTADOS_AGENTE, CONEXIONES, tipoDe } from './agentes-flujos.js';
import { areaNombre, colorArea, avatarAgente, chipEstado, rutaAgente } from './agentes-ui.js';
import { pintarEditor } from './agentes-editor.js';
import { pintarMemoria } from './agentes-memoria.js';
import { iaDeUso, proveedorDe } from './ia-proveedores.js';
import { CONECTORES, logoConector } from './conectores.js';
import { fallo } from './visual.js';

const TABS = [['overview', 'Resumen'], ['workflow', 'Flujo'], ['settings', 'Configuración']];
const AYUDA_ESTADO = { borrador: 'Lo estás armando; todavía no está listo para el equipo.', activo: 'Listo para trabajar.', pausado: 'En pausa.' };

export async function pintarPortal(el, me, id, tab, alive) {
  mount(el, skel('pagina'));
  let wf, editor, ia;
  try {
    [{ workflow: wf, editor }, ia] = await Promise.all([api('agentes/workflows/' + encodeURIComponent(id)), api('ia/estado').catch(() => null)]);
  } catch (e) { if (alive()) mount(el, html`${fallo({ titulo: 'No pude abrir este agente', linea: e.message, boton: { texto: 'Volver a Agentes', href: '#/ai/agentes' } })}`); return; }
  if (!alive()) return;
  if (!TABS.some(([k]) => k === tab)) tab = 'overview';

  const iaDe = () => (wf.ia?.proveedor ? { ...wf.ia, propia: true } : iaDeUso(ia, 'agents'));
  const iaTexto = () => { const p = iaDe(); return p?.proveedor ? `${proveedorDe(p.proveedor)?.nombre || p.proveedor}${p.modelo ? ` · ${p.modelo}` : ''}` : 'Sin IA configurada'; };
  const cabeza = () => html`<header class="agp-top">
      <div class="agp-id">
        <nav class="agp-crumb" aria-label="Ruta"><a href="#/ai/agentes">Agentes</a>${ico('chevron-right', 12)}<span>${areaNombre(wf.area)}</span></nav>
        <div class="agp-name">${avatarAgente(wf)}<h1>${wf.nombre}</h1>${chipEstado(wf.estado)}</div>
      </div></header>
    <nav class="tabs" aria-label="Secciones del agente">${TABS.map(([k, l]) => html`<a href="${rutaAgente(wf.id, k === 'overview' ? '' : k)}" class="${tab === k ? 'on' : ''}" ${tab === k ? raw('aria-current="page"') : ''}>${l}</a>`)}</nav>`;

  // ---------- Resumen ----------
  const overview = () => {
    const ids = [...new Set(wf.etapas.flatMap((e) => e.herramientas || []))];
    const cons = ids.map((h) => { const c = CONECTORES.find((x) => x.id === h); return { nombre: c?.nombre || CONEXIONES.find((x) => x.id === h)?.nombre || h, logo: c ? logoConector(c) : '' }; });
    const ia1 = iaDe();
    return html`<div class="agp-ov">
      <section class="agp-what"><p class="agp-obj">${wf.objetivo || wf.descripcion || html`<span class="mut">Todavía no dice qué hace. ${editor ? html`<a href="${rutaAgente(wf.id, 'settings')}">Escríbelo en Configuración</a>.` : ''}</span>`}</p>
        ${wf.objetivo && wf.descripcion && wf.descripcion.trim() !== wf.objetivo.trim() ? html`<p class="mut sm">${wf.descripcion}</p>` : ''}</section>
      <section class="agp-card">
        <div class="agp-card-h"><div><b>Cómo trabaja</b><small>Sus etapas, en orden.</small></div><a class="btn ghost" href="${rutaAgente(wf.id, 'workflow')}">${editor ? 'Editar flujo' : 'Ver flujo'}</a></div>
        <ol class="agp-steps">${wf.etapas.map((e, i) => { const t = tipoDe(e.tipo); return html`<li data-tt="${t.id}"><a href="${rutaAgente(wf.id, 'workflow')}">
          <span class="agp-step-n">${i + 1}</span><span class="agp-step-k">${ico(t.icono, 12)} ${t.nombre}</span><b>${e.nombre}</b>
          ${e.gate ? html`<span class="kf-gate">${ico('lock', 10)} Aprueba el CEO</span>` : ''}</a></li>`; })}</ol>
      </section>
      <div class="agp-grid">
        <section class="agp-card agp-ficha"><div class="agp-card-h"><div><b>Ficha</b></div></div>
          <dl>
            <div><dt>Área</dt><dd><span class="agx-area" style="--c:var(${colorArea(wf.area)})">${areaNombre(wf.area)}</span></dd></div>
            <div><dt>IA</dt><dd>${ia1?.proveedor ? html`${iaTexto()}<small>${ia1.propia ? 'Propia de este agente' : 'La de Ajustes → IA'}</small>` : 'Sin IA conectada'}</dd></div>
            <div><dt>Conexiones</dt><dd>${cons.length ? html`<span class="agp-cons">${cons.map((c) => html`<span>${c.logo ? html`<img src="${c.logo}" alt="">` : ico('link', 12)} ${c.nombre}</span>`)}</span>` : 'Ninguna'}</dd></div>
            <div><dt>Límites</dt><dd>${(wf.limites || []).length ? `${wf.limites.length} reglas que nunca rompe` : 'Sin límites escritos'}</dd></div>
            ${wf.origen?.fuente ? html`<div><dt>Origen</dt><dd><code>${wf.origen.fuente}</code></dd></div>` : ''}
          </dl></section>
      </div></div>`;
  };

  // ---------- Configuración ----------
  const seccion = (titulo, ayuda, cuerpo, extra = '') => html`<section class="agp-sec ${extra}"><div class="agp-sec-l"><b>${titulo}</b><p>${ayuda}</p></div><div class="agp-sec-r">${cuerpo}</div></section>`;
  const settings = () => {
    const dis = editor ? '' : raw('disabled');
    const conectados = (ia?.proveedores || []).filter((p) => p.conectado);
    const def = iaDeUso(ia, 'agents');
    return html`<div class="agp-set">
      <div class="agp-set-h"><span class="agp-auto sm"><i></i> ${editor ? 'Los cambios se guardan solos' : 'Solo el CEO o el COO lo editan'}</span></div>
      ${seccion('Imagen del agente', 'Elige una imagen propia; aparece en la lista y el portal del agente.', html`<div class="agp-avatar-edit">${avatarAgente(wf)}${editor ? html`<label class="btn ghost sm">Subir imagen<input type="file" accept="image/png,image/jpeg,image/webp" data-avatar hidden></label>${wf.avatar ? html`<button type="button" class="btn ghost sm" data-act="quitar-avatar">Quitar</button>` : ''}` : ''}</div>`)}
      ${seccion('General', 'Cómo se llama y qué tiene que lograr. El objetivo es lo primero que ve el equipo.', html`
        <label class="kf-f"><span>Nombre</span><input class="in" data-s="nombre" value="${wf.nombre}" ${dis}></label>
        <label class="kf-f"><span>Objetivo</span><input class="in" data-s="objetivo" value="${wf.objetivo || ''}" placeholder="Ej.: Entregar la estrategia de crecimiento aprobada" ${dis}></label>
        <label class="kf-f"><span>Descripción</span><textarea class="in" rows="3" data-s="descripcion" ${dis}>${wf.descripcion || ''}</textarea></label>
        <label class="kf-f"><span>Área</span><select class="in" data-s="area" ${dis}>${AREAS_AGENTE.map(([k, n]) => html`<option value="${k}" ${wf.area === k ? raw('selected') : ''}>${n}</option>`)}</select></label>`)}
      ${seccion('Estado', 'En qué punto está.', html`
        <div class="seg">${ESTADOS_AGENTE.map(([k, n]) => html`<button type="button" data-act="estado" data-e="${k}" class="${wf.estado === k ? 'on' : ''}" ${dis}>${n}</button>`)}</div>
        <p class="mut sm agp-est-ayuda">${AYUDA_ESTADO[wf.estado] || ''}</p>`)}
      ${seccion('IA', 'Con qué IA trabaja por defecto. Cada etapa del Flujo puede usar otra (por ejemplo, una gratis para preparar y una fuerte para decidir).', html`
        <label class="kf-f"><span>IA del agente</span><select class="in" data-s="ia" ${dis}>
          <option value="">La de Ajustes · ${def?.proveedor ? `${proveedorDe(def.proveedor)?.nombre || def.proveedor}${def.modelo ? ` · ${def.modelo}` : ''}` : 'sin configurar'}</option>
          ${conectados.map((p) => html`<optgroup label="${proveedorDe(p.id)?.nombre || p.id}">${(p.modelos || []).slice(0, 60).map((m) => html`<option value="${p.id}|${m}" ${wf.ia?.proveedor === p.id && wf.ia?.modelo === m ? raw('selected') : ''}>${m}</option>`)}</optgroup>`)}
        </select></label>`)}
      ${seccion('Límites', 'Lo que este agente nunca hace. Viaja en cada pedido a la IA.', html`
        <label class="kf-f"><span>Uno por línea</span><textarea class="in" rows="5" data-s="limites" ${dis}>${(wf.limites || []).join('\n')}</textarea></label>`)}
      ${editor ? seccion('Más', 'Duplicar crea una copia independiente. Archivar lo esconde; nada se borra.', html`
        <div class="agp-more"><button class="btn ghost" data-act="duplicar">${ico('copy', 13)} Duplicar agente</button><button class="btn ghost agp-danger" data-act="archivar">Archivar agente</button></div>`, 'agp-sec-more') : ''}
    </div>`;
  };

  const pinta = () => {
    if (tab === 'workflow') {
      mount(el, html`${cabeza()}<div class="agp-mem"></div><div class="agp-wf"></div>`);
      pintarMemoria(el.querySelector('.agp-mem'), wf, editor, (nuevo) => { wf = nuevo; });
      return pintarEditor(el.querySelector('.agp-wf'), me, wf, editor, (nuevo) => { wf = nuevo; });
    }
    mount(el, html`${cabeza()}${tab === 'overview' ? overview() : tab === 'settings' ? settings() : ''}`);
  };

  // Configuración: guarda sola, medio segundo después de dejar de escribir.
  let t = null, pendiente = {};
  const guardar = (cambio, ya = false) => {
    Object.assign(pendiente, cambio); clearTimeout(t);
    const ir = async () => {
      const body = { ...pendiente, v: wf.v }; pendiente = {};
      try { ({ workflow: wf } = await api(`agentes/workflows/${wf.id}/guardar`, { method: 'POST', body })); el.querySelector('.agp-auto')?.classList.add('ok'); setTimeout(() => el.querySelector('.agp-auto')?.classList.remove('ok'), 1200); }
      catch (e) { toast(e.message, true); }
    };
    if (ya) ir(); else t = setTimeout(ir, 600);
  };
  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-act]'); if (!b || !el.contains(b) || b.closest('.agp-wf')) return;
    const a = b.dataset.act;
    if (a === 'quitar-avatar' && editor) { wf.avatar = ''; guardar({ avatar: '' }, true); pinta(); return; }
    if (a === 'estado') {
      wf.estado = b.dataset.e; guardar({ estado: wf.estado }, true);
      el.querySelectorAll('[data-act="estado"]').forEach((x) => x.classList.toggle('on', x === b));
      const ay = el.querySelector('.agp-est-ayuda'); if (ay) ay.textContent = AYUDA_ESTADO[wf.estado] || '';
      el.querySelector('.agp-name .agx-est')?.replaceWith(Object.assign(document.createElement('span'), { className: `agx-est ${wf.estado}`, textContent: ESTADOS_AGENTE.find(([k]) => k === wf.estado)[1] }));
      return;
    }
    if (a === 'duplicar') { try { const { workflow } = await api('agentes/workflows', { method: 'POST', body: { desde: wf.id } }); location.hash = rutaAgente(workflow.id, 'settings'); } catch (e) { toast(e.message, true); } return; }
    if (a === 'archivar') { if (!(await confirmAsk('¿Archivar este agente? Nada se borra.'))) return; try { await api(`agentes/workflows/${wf.id}/archivar`, { method: 'POST', body: { archivado: true } }); location.hash = '#/ai/agentes'; } catch (e) { toast(e.message, true); } }
  });
  el.addEventListener('input', (ev) => {
    const k = ev.target.dataset.s; if (!k || !editor) return;
    const v = ev.target.value;
    if (k === 'limites') return guardar({ limites: v.split('\n').map((x) => x.trim()).filter(Boolean) });
    if (k === 'ia') { const [proveedor, ...m] = v.split('|'); wf.ia = { proveedor: proveedor || '', modelo: m.join('|') }; return guardar({ ia: wf.ia }, true); }
    if (k === 'area') { wf.area = v; return guardar({ area: v }, true); }
    wf[k] = v; guardar({ [k]: v });
    if (k === 'nombre') { const h = el.querySelector('.agp-name h1'); if (h) h.textContent = v; }
  });
  el.addEventListener('change', async (ev) => {
    if (!ev.target.matches('[data-avatar]') || !editor) return;
    const file = ev.target.files?.[0];
    if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 3_000_000) return toast('Usa PNG, JPG o WebP de hasta 3 MB', true);
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode();
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 160;
      const ctx = canvas.getContext('2d'); const side = Math.min(img.naturalWidth, img.naturalHeight);
      ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 160, 160);
      const avatar = canvas.toDataURL('image/webp', .78);
      if (avatar.length >= 120000) throw new Error('La imagen comprimida sigue siendo muy grande');
      wf.avatar = avatar; guardar({ avatar }, true); pinta();
    } catch (e) { toast(e.message || 'No pude leer la imagen', true); }
    finally { URL.revokeObjectURL(url); }
  });
  pinta();
}
