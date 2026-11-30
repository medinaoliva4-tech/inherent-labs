// El puente de compatibilidad Code OS conserva su contrato; el Chat monta las herramientas nativas del OS.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { urlUi, urlCode } from '../api/_lib/code.js';
import { MAPA_TRABAJO } from '../public/js/llm/mapa-trabajo.js';
import { herramientaDe } from '../public/js/herramientas.js';

let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('✓', n); };
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const VERCEL = JSON.parse(fs.readFileSync(path.join(AQUI, '..', 'vercel.json'), 'utf8'));
const CODE = 'https://code.inherentglobal.com';

await t('las ocho vistas se mapean a herramientas reales o declaran pendiente', () => {
  assert.equal(MAPA_TRABAJO.length, 8);
  assert.equal(new Set(MAPA_TRABAJO.map((x) => x.id)).size, 8);
  for (const vista of MAPA_TRABAJO) {
    assert.ok(vista.herramientas.length || vista.pendiente, vista.id);
    for (const id of vista.herramientas) assert.equal(herramientaDe(id)?.ws, vista.area, `${vista.id} → ${id}`);
  }
});

await t('CSP del OS: frame-src y connect-src permiten Code OS; el OS sigue sin dejarse enmarcar', () => {
  const csp = VERCEL.headers.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy').value;
  assert.match(csp, /frame-src [^;]*https:\/\/code\.inherentglobal\.com/);
  assert.match(csp, /connect-src [^;]*https:\/\/code\.inherentglobal\.com/);
  assert.match(csp, /frame-ancestors 'none'/);
});
await t('la URL de la interfaz: CODEOS_UI_URL si es https o localhost; si no, la del puente', () => {
  assert.equal(urlUi({}), urlCode({}));
  assert.equal(urlUi({ CODEOS_UI_URL: 'https://code-staging.inherentglobal.com/' }), 'https://code-staging.inherentglobal.com');
  assert.equal(urlUi({ CODEOS_UI_URL: 'http://localhost:5173' }), 'http://localhost:5173');
  assert.equal(urlUi({ CODEOS_UI_URL: 'http://evil.example' }), urlCode({}));
  assert.equal(urlUi({ CODEOS_UI_URL: 'https://x.example/ruta' }), urlCode({}), 'sin rutas: solo el origen');
});
console.log(`\n${ok} pruebas de Herramientas OK`);
