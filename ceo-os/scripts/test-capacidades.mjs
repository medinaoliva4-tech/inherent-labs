// activación por intención (casos en español), los presets planifica/ejecuta, el gasto aprobado y la caída al chat de siempre.
// npm run test:capacidades
import assert from 'node:assert/strict';
import { detectarCapacidades, rutear } from '../public/js/llm/router-code.js';
import { COCINA, MODELOS_RESPALDO, PRESETS_RESPALDO } from '../public/js/llm/modelos-tabla.js';
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('✓', n); };
const ids = (s) => detectarCapacidades(s).map((x) => x.id);

// Un catálogo como el que mandará el puente (contrato real).
await t('intención: Figma y Figwright, en español y sin falsos positivos', () => {
  assert.deepEqual(ids('Entra a Figma y hazme este diseño'), ['figwright']);
  assert.deepEqual(ids('diseña en figma la portada del carrusel'), ['figwright']);
  assert.deepEqual(ids('usa Figwright para armar las stories'), ['figwright']);
  assert.deepEqual(ids('hazlo sin Figma, solo descríbelo'), [], 'una negación no prende nada');
  assert.deepEqual(ids('no uses figwright esta vez'), []);
  assert.deepEqual(ids('¿Qué opinas del plan de marketing de octubre?'), []);
});
await t('intención: imágenes, video, código, radar y herramientas', () => {
  assert.deepEqual(ids('Genera una imagen del platillo con luz de tarde'), ['imagen']);
  assert.deepEqual(ids('hazme unas imágenes para el post'), ['imagen']);
  assert.deepEqual(ids('crea un archivo con la lista de precios'), ['codigo']);
  assert.deepEqual(ids('corre las pruebas del OS'), ['codigo']);
  assert.deepEqual(ids('Corre npm test y dime qué falla'), ['codigo']);
  assert.deepEqual(ids('edita el video del lanzamiento'), ['video']);
  assert.deepEqual(ids('qué está funcionando en TikTok para restaurantes, mira el radar'), ['radar']);
  assert.deepEqual(ids('investiga la competencia de Akai'), ['radar']);
  assert.deepEqual(ids('usa tus herramientas para agendarlo'), ['herramientas']);
  assert.deepEqual(ids('entra a Figma y genera una imagen para la portada'), ['figwright', 'imagen'], 'varias a la vez, en orden');
  assert.deepEqual(ids('un reel sobre el menú'), [], 'hablar de un reel no es editar video');
});
await t('rutear sigue igual y además trae capacidades y preset (Auto)', () => {
  const r = rutear('Planea cómo construir el módulo de reportes y crea los archivos');
  assert.equal(r.cocinero, 'chef'); assert.equal(r.nivel, 'nivel-alto');
  assert.deepEqual(r.capacidades.map((x) => x.id), ['codigo']);
  assert.equal(r.preset, 'planifica-fuerte', 'trabajo fuerte con capacidades: planifica fuerte, ejecuta barato');
  assert.equal(rutear('Renombra la variable cliente y crea el archivo de constantes').preset, 'rapido-gratis', 'lo mecánico va rápido y gratis');
  assert.equal(rutear('Haz una auditoría de seguridad del login').preset, 'maxima-calidad');
  assert.equal(rutear('¿Cómo va la semana?').preset, null, 'una plática no se planifica');
});

console.log(`\n${ok} pruebas de capacidades OK`);
