// Biblioteca · el documento: Markdown ↔ bloques. Puro (sin DOM ni red). Lo que se guarda sigue siendo Markdown; el editor
// (library-editor.js) trabaja con bloques: { t, texto, sangria, num?, hecho?, filas? }.
export const LISTAS = ['ul', 'ol', 'todo', 'quote'];
const bloque = (t, texto = '', sangria = 0, mas = {}) => ({ t, texto, sangria, ...mas });
const celdas = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function aBloques(md) {
  const L = String(md || '').replace(/\r\n?/g, '\n').split('\n'), out = [];
  let vacias = 0;
  for (let i = 0; i < L.length; i++) {
    const l = L[i];
    if (!l.trim()) { vacias++; continue; }
    // Un renglón en blanco separa; los de más son párrafos vacíos que la persona dejó.
    if (out.length) for (let k = 1; k < vacias; k++) out.push(bloque('p'));
    vacias = 0;
    let m;
    if ((m = /^(\s*)```(.*)$/.exec(l))) {
      const cuerpo = []; while (++i < L.length && !/^\s*```\s*$/.test(L[i])) cuerpo.push(L[i]);
      out.push(bloque('code', cuerpo.join('\n'), m[1].length, m[2].trim() ? { lengua: m[2].trim() } : {}));
    } else if (/^\s*\|.*\|\s*$/.test(l)) {
      const filas = [celdas(l)];
      while (/^\s*\|.*\|\s*$/.test(L[i + 1] || '')) { const s = L[++i]; if (!/^\s*\|(\s*:?-{3,}:?\s*\|)+\s*$/.test(s)) filas.push(celdas(s)); }
      out.push(bloque('table', '', 0, { filas }));
    } else if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) out.push(bloque('hr'));
    else if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) out.push(bloque(`h${m[1].length}`, m[2].trim()));
    else if ((m = /^(\s*)[-*]\s+\[( |x|X)\]\s?(.*)$/.exec(l))) out.push(bloque('todo', m[3], m[1].length, { hecho: m[2] !== ' ' }));
    else if ((m = /^(\s*)[-*•]\s+(.*)$/.exec(l))) out.push(bloque('ul', m[2], m[1].length));
    else if ((m = /^(\s*)(\d+)[.)]\s+(.*)$/.exec(l))) out.push(bloque('ol', m[3], m[1].length, { num: Number(m[2]) }));
    else if ((m = /^(\s*)>\s?(.*)$/.exec(l))) out.push(bloque('quote', m[2], m[1].length));
    else { m = /^(\s*)(.*)$/.exec(l); out.push(bloque('p', m[2].trimEnd(), m[1].length)); }
  }
  return out.length ? out : [bloque('p')];
}

function lineas(b) {
  const s = ' '.repeat(b.sangria || 0);
  if (b.t === 'code') return `${s}\`\`\`${b.lengua || ''}\n${b.texto}\n${s}\`\`\``;
  if (b.t === 'table') { const [h = [], ...r] = b.filas || []; const f = (x) => `|${x.map((c) => (c ? ` ${String(c).replace(/\|/g, '/')} ` : ' ')).join('|')}|`; return [f(h), `|${h.map(() => '---').join('|')}|`, ...r.map(f)].join('\n'); }
  if (b.t === 'hr') return '---';
  if (/^h[1-6]$/.test(b.t)) return `${'#'.repeat(+b.t[1])} ${b.texto}`;
  if (b.t === 'todo') return `${s}- [${b.hecho ? 'x' : ' '}] ${b.texto}`;
  if (b.t === 'ul') return `${s}- ${b.texto}`;
  if (b.t === 'ol') return `${s}${b.num || 1}. ${b.texto}`;
  if (b.t === 'quote') return `${s}> ${b.texto}`.trimEnd();
  return b.texto ? s + b.texto : '';
}
export function aMarkdown(bloques) {
  const xs = [...bloques], vacio = (b) => b.t === 'p' && !b.texto;
  while (xs.length && vacio(xs[xs.length - 1])) xs.pop();
  while (xs.length && vacio(xs[0])) xs.shift();
  return xs.map((b, i) => {
    if (!i) return lineas(b);
    const a = xs[i - 1];
    const junto = vacio(a) || (vacio(b) ? false : LISTAS.includes(a.t) && LISTAS.includes(b.t));
    return (junto ? '\n' : '\n\n') + lineas(b);
  }).join('');
}

// Numeración: se respeta la que trae el documento; lo recién insertado sigue la cuenta y empuja a lo que venía.
export function renumerar(bloques) {
  const cuenta = new Map();
  return bloques.map((b) => {
    if (/^h[1-6]$/.test(b.t) || b.t === 'hr' || (b.t === 'p' && !b.sangria && b.texto)) { cuenta.clear(); return b; }
    if (b.t !== 'ol') return b;
    const antes = cuenta.get(b.sangria || 0);
    const num = antes == null ? b.num || 1 : !b.num || b.num <= antes ? antes + 1 : b.num;
    for (const k of cuenta.keys()) if (k > (b.sangria || 0)) cuenta.delete(k);
    cuenta.set(b.sangria || 0, num);
    return { ...b, num };
  });
}

// Lo que se escribe al principio de un renglón y lo convierte (como en un editor de notas).
export function atajo(s) {
  const t = String(s).replace(/ /g, ' ');
  let m;
  if ((m = /^(#{1,3}) $/.exec(t))) return { t: `h${m[1].length}`, texto: '' };
  if (/^[-*] $/.test(t)) return { t: 'ul', texto: '' };
  if ((m = /^(\d+)[.)] $/.exec(t))) return { t: 'ol', texto: '', num: Number(m[1]) };
  if (/^\[ ?\] $/.test(t)) return { t: 'todo', texto: '', hecho: false };
  if (/^> $/.test(t)) return { t: 'quote', texto: '' };
  if (t === '---') return { t: 'hr', texto: '' };
  return null;
}

// Texto en línea → HTML seguro: **negrita**, *cursiva*, `código` y ligas https/mailto. Todo lo demás se escapa.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function inlineHtml(texto) {
  const codigos = [];
  return esc(texto)
    .replace(/`([^`]+)`/g, (_, c) => `\u0001${codigos.push(c) - 1}\u0001`)
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g, (_, t, u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`)
    .replace(/\*\*(?!\s)([^*]+?)(?<!\s)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*(?![*\s])([^*]*?)(?<!\s)\*(?!\*)/g, '$1<i>$2</i>')
    .replace(/\u0001(\d+)\u0001/g, (_, i) => `<code>${codigos[i]}</code>`);
}

// El menú «/»: los formatos que se pueden elegir y cómo se buscan.
export const TIPOS = [
  { t: 'p', nombre: 'Texto', marca: 'Aa', busca: 'parrafo normal' },
  { t: 'h1', nombre: 'Título grande', marca: 'H1', busca: 'encabezado' },
  { t: 'h2', nombre: 'Título', marca: 'H2', busca: 'encabezado' },
  { t: 'h3', nombre: 'Subtítulo', marca: 'H3', busca: 'subtitulo titulo encabezado' },
  { t: 'ul', nombre: 'Lista', marca: '•', busca: 'vinetas puntos' },
  { t: 'ol', nombre: 'Lista numerada', marca: '1.', busca: 'numeros pasos' },
  { t: 'todo', nombre: 'Casilla', marca: '☐', busca: 'todo checklist tarea pendiente' },
  { t: 'quote', nombre: 'Cita', marca: '❝', busca: 'nota' },
  { t: 'table', nombre: 'Tabla', marca: '▦', busca: 'columnas filas' },
  { t: 'code', nombre: 'Código', marca: '<>', busca: 'bloque mermaid' },
  { t: 'hr', nombre: 'Separador', marca: '—', busca: 'linea divisor' },
];
const llano = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const filtrarTipos = (q) => { const x = llano(q); return TIPOS.filter((o) => !x || `${llano(o.nombre)} ${o.busca}`.split(' ').some((p) => p.startsWith(x))); };
// Lo escrito antes del cursor: ¿termina en «/algo» al empezar el renglón o después de un espacio?
export function consultaSlash(antes) {
  const m = /(^|[\s\u00a0])\/([\p{L}\p{N}]{0,20})$/u.exec(String(antes));
  return m ? { q: m[2], desde: m.index + m[1].length } : null;
}
