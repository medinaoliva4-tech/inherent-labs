// La Biblioteca se edita como un documento: el texto guardado sigue siendo Markdown y no se pierde nada al abrir y guardar.
import assert from 'node:assert/strict';
import { aBloques, aMarkdown, inlineHtml, atajo, renumerar, consultaSlash, filtrarTipos, TIPOS } from '../public/js/library-md.js';
let ok = 0; const t = (n, f) => { f(); ok++; console.log('✓', n); };
const llenas = (s) => s.split('\n').filter((l) => l.trim()).map((l) => l.trimEnd());
const DOC = `> **Para:** el equipo
> **Objetivo:** probar

## Lo que sabemos

- **Qué hacen:** espacios \`[web]\`
- [ ] pendiente
- [x] hecho
   - sub punto

1. ⭐ ¿Qué quieres?
   > Lo ideal: una frase.
   > Segunda línea.

2. Otra pregunta

| Tema | Dato |
|---|---|
| Países | 14 |

---

Un párrafo con [liga](https://ejemplo.com) y *cursiva*.

\`\`\`
const a = 1;

  # no es título
\`\`\``;

t('cada línea con contenido sobrevive a abrir y guardar', () => assert.deepEqual(llenas(aMarkdown(aBloques(DOC))), llenas(DOC)));
t('guardar dos veces da lo mismo', () => { const una = aMarkdown(aBloques(DOC)); assert.equal(aMarkdown(aBloques(una)), una); });
t('reconoce los tipos de bloque', () => {
  const b = aBloques(DOC);
  assert.deepEqual([...new Set(b.map((x) => x.t))].sort(), ['code', 'h2', 'hr', 'ol', 'p', 'quote', 'table', 'todo', 'ul'].sort());
  assert.equal(b.find((x) => x.t === 'todo' && x.hecho).texto, 'hecho');
  assert.equal(b.find((x) => x.texto === 'sub punto').sangria, 3);
  assert.deepEqual(b.find((x) => x.t === 'table').filas, [['Tema', 'Dato'], ['Países', '14']]);
});
t('un documento vacío es un párrafo vacío y se guarda vacío', () => { assert.deepEqual(aBloques(''), [{ t: 'p', texto: '', sangria: 0 }]); assert.equal(aMarkdown(aBloques('')), ''); });
t('el texto en línea se pinta sin dejar pasar HTML ni ligas peligrosas', () => {
  assert.equal(inlineHtml('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
  assert.equal(inlineHtml('**a** *b* `c*d*`'), '<b>a</b> <i>b</i> <code>c*d*</code>');
  assert.equal(inlineHtml('[x](javascript:alert(1))'), '[x](javascript:alert(1))');
  assert.match(inlineHtml('[x](https://a.com/?q="1")'), /^<a href="https:\/\/a\.com\/\?q=&quot;1&quot;"/);
});
t('los atajos de escritura convierten el renglón, como en un editor de notas', () => {
  assert.deepEqual(atajo('# '), { t: 'h1', texto: '' }); assert.deepEqual(atajo('### '), { t: 'h3', texto: '' });
  assert.deepEqual(atajo('- '), { t: 'ul', texto: '' }); assert.deepEqual(atajo('1. '), { t: 'ol', texto: '', num: 1 });
  assert.deepEqual(atajo('[] '), { t: 'todo', texto: '', hecho: false }); assert.deepEqual(atajo('> '), { t: 'quote', texto: '' });
  assert.deepEqual(atajo('---'), { t: 'hr', texto: '' }); assert.equal(atajo('hola '), null); assert.equal(atajo('#hola'), null);
});
t('una lista numerada se renumera al insertar, sin cambiar la que sigue después de un título', () => {
  const b = renumerar([{ t: 'ol', num: 4, sangria: 0 }, { t: 'quote', sangria: 3 }, { t: 'ol', num: null, sangria: 0 }, { t: 'ol', num: 5, sangria: 0 }, { t: 'h2', sangria: 0 }, { t: 'ol', num: 9, sangria: 0 }]);
  assert.deepEqual(b.filter((x) => x.t === 'ol').map((x) => x.num), [4, 5, 6, 9]);
});
t('«/» abre los formatos al empezar un renglón o después de un espacio, no dentro de una liga', () => {
  assert.deepEqual(consultaSlash('/'), { q: '', desde: 0 }); assert.deepEqual(consultaSlash('/tit'), { q: 'tit', desde: 0 });
  assert.deepEqual(consultaSlash('hola /lis'), { q: 'lis', desde: 5 });
  for (const x of ['https://', 'y/o', 'hola', '/con espacio', 'a / b']) assert.equal(consultaSlash(x), null, x);
});
t('lo escrito después de «/» filtra los formatos, con o sin acentos', () => {
  const tipos = (q) => filtrarTipos(q).map((x) => x.t);
  assert.equal(tipos('').length, TIPOS.length);
  assert.deepEqual(tipos('titulo'), ['h1', 'h2', 'h3']); assert.deepEqual(tipos('NUM'), ['ol']);
  assert.deepEqual(tipos('todo'), ['todo']); assert.deepEqual(tipos('codi'), ['code']); assert.deepEqual(tipos('tabla'), ['table']);
  assert.deepEqual(tipos('zzz'), []);
});
t('una negrita partida entre dos renglones y una celda vacía se guardan tal cual', () => {
  const md = 'Growth Partnership.** El detalle sale de la **ficha de\n\n| | Área |\n|---|---|\n| a | |';
  assert.equal(inlineHtml('P.** El detalle **ficha'), 'P.** El detalle **ficha');
  assert.equal(inlineHtml('a * b * c'), 'a * b * c');
  assert.deepEqual(llenas(aMarkdown(aBloques(md))), llenas(md));
});
console.log(`${ok} pruebas de la Biblioteca pasaron`);
