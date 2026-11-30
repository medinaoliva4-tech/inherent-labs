// Pruebas de Creative · marca (public/js/creative): Brand DNA Studio (dna.js) y Moodboard Studio (moodboard.js):
// limpiar, faltas, prompt, leer, aMd, radar y las reglas de https, ojo y citas.
// node scripts/test-creative-marca.mjs
import assert from 'node:assert/strict';
import * as dna from '../public/js/creative/dna.js';
let ok = 0; const t = (n, f) => { f(); ok++; console.log('✓', n); };
const F = '```';
const ctx = { hoy: '2026-10-27', cliente: { slug: 'demo', nombre: 'Demo' }, ficha: null, estrategia: {}, entradas: [], aprendizajes: [], aprobada: 'Meta: 40K al mes', imagenes: [] };

const dnaLleno = () => ({
  territorio: { territorio: 'Comida real, sin prisa', arquetipo: 'El cuidador', es: ['cálida'], no_es: ['gritona'] },
  personalidad: dna.EJES.map((e) => ({ eje: e.id, valor: 6 })),
  voz: { tono: ['cercano', 'claro', 'directo'], pares: [{ bien: 'Pídelo hoy', mal: 'Aproveche ya' }], si: ['hoy'], no: ['oferta'] },
  activos: [1, 2, 3].map((i) => ({ nombre: `Activo ${i}`, que: 'algo', prueba: 'se ve sin logo' })),
});

t('dna.vacio: 6 ejes en null, sin activos', () => { const v = dna.vacio(); assert.equal(v.personalidad.length, 6); assert(v.personalidad.every((p) => p.valor === null)); assert.deepEqual(v.activos, []); });
t('dna.limpiar: tipos, tope y HTML queda texto', () => {
  const c = dna.limpiar({ territorio: { territorio: '<b>x</b>', es: ['a', 5, null] }, personalidad: [{ eje: 'humor', valor: 99 }, { eje: 'raro', valor: 3 }, { eje: 'acceso', valor: '7' }], voz: { tono: ['a', 'b', 'c', 'd'] }, activos: Array.from({ length: 9 }, (_, i) => ({ nombre: 'n' + i })), extra: 1 });
  assert.equal(c.territorio.territorio, '<b>x</b>'); assert.equal(c.personalidad.find((p) => p.eje === 'humor').valor, null);
  assert.equal(c.personalidad.find((p) => p.eje === 'acceso').valor, 7); assert.equal(c.voz.tono.length, 3); assert.equal(c.activos.length, 5); assert(!('extra' in c));
  assert.deepEqual(dna.limpiar(null), dna.vacio());
});
t('dna.faltas: < 3 activos no valida; completo sí; sin ficha bloquea', () => {
  const c = dnaLleno(); assert.deepEqual(dna.faltas(c, { ficha: true }), []);
  c.activos = c.activos.slice(0, 2); assert(dna.faltas(c).some((f) => /menos de 3 activos/.test(f)));
  assert(dna.faltas(dnaLleno(), { ficha: false })[0].includes('ficha'));
  assert(dna.faltas(dna.vacio()).length >= 6);
});
t('dna.radar: valores null no cuentan; con menos de 3 no hay polígono', () => {
  assert.equal(dna.radar(dna.vacio()).poligono, ''); const r = dna.radar(dnaLleno()); assert.equal(r.ubicados, 6); assert.equal(r.poligono.split(' ').length, 6);
  const c = dna.vacio(); c.personalidad[0].valor = 0; assert.equal(dna.radar(c).ejes[0].punta.join(), '0,0');
});
t('dna.mezclar: solo cambia la sección aceptada', () => {
  const a = dnaLleno(), n = dna.vacio(); n.voz.tono = ['x']; const m = dna.mezclar(a, n, 'voz');
  assert.deepEqual(m.voz.tono, ['x']); assert.equal(m.activos.length, 3); assert(dna.seccionLlena(n, 'voz')); assert(!dna.seccionLlena(n, 'activos'));
});
t('dna.prompt: < 5000, pide dna y criterios, sin economía de Inherent', () => {
  const p = dna.prompt(ctx); assert(p.length < 5000); assert(p.includes(F + 'dna')); assert(p.includes(F + 'criterios')); assert(p.includes('Meta: 40K')); assert(/nada de costos/i.test(p));
  assert(!/Q\d|tarifa de/i.test(p)); assert(dna.prompt({ ...ctx, seccion: 'voz' }).includes('br-territorio-voz'));
  assert(dna.prompt({ ...ctx, aprobada: '' }).includes('SIN DATOS')); assert(dna.prompt({ ...ctx, aprobada: 'x'.repeat(9000), dna: dnaLleno() }).length < 5000);
});
t('dna.leer: bloque + criterios; roto → null', () => {
  const txt = `ok\n${F}dna\n${JSON.stringify(dnaLleno())}\n${F}\n${F}criterios\n{"entregable":"Brand DNA","cumple":["a"],"falta":[]}\n${F}`;
  const r = dna.leer(txt); assert.equal(r.contenido.activos.length, 3); assert.deepEqual(r.criterios.cumple, ['a']);
  assert.equal(dna.leer(`${F}dna\n{roto\n${F}`), null); assert.equal(dna.leer('nada'), null);
});
t('dna.aMd: sin datos dice SIN DATOS, nunca 0', () => { const md = dna.aMd(dna.vacio(), { cliente: 'Demo' }); assert(md.includes('SIN DATOS')); assert(!/\| 0 \|/.test(md)); assert(dna.aMd(dnaLleno()).includes('Activo 3')); });

const imgs = () => [{ url: 'https://x.com/a.jpg', zona: 'Color', note: 'vieja' }, { url: 'http://x.com/b.jpg' }, { url: 'javascript:alert(1)' }, { url: 'https://x.com/c.jpg', zona: 'tipografía', nota: 'serif', ojo: { parecido: 0, refs: 3 } }, { url: 'https://x.com/d.jpg', zona: 'otra', ojo: { parecido: 0.82, refs: 4, at: 'hoy' }, fijada: true }];
console.log(`\n${ok} pruebas bien`);
