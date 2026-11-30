// Carga en la Biblioteca LOCAL la carpeta «Cerantola» (tres entrevistas y el brief), leída del historial de git
// (commit c9f5788a; no se copia al repo). Solo agrega lo que falta y nunca toca la base real. Corre con el servidor apagado:
//   node scripts/biblioteca-original.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
delete process.env.DATABASE_URL; delete process.env.POSTGRES_URL; delete process.env.VERCEL;
process.env.LOCAL_DB ||= path.join(raiz, '.devdb');
const db = await import('../api/_lib/db.js');
const git = (ref) => execFileSync('git', ['show', ref], { cwd: raiz, encoding: 'utf8', maxBuffer: 20e6 });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'biblioteca-'));
const modulo = (nombre, texto) => { const f = path.join(tmp, nombre); fs.writeFileSync(f, texto); return import(pathToFileURL(f).href); };
fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');

const QUIEN = 'biblioteca-original';
const carpetas = await db.list('folders'), docs = await db.list('docs');
let nuevos = 0;
async function carpeta(datos) {
  let f = carpetas.find((x) => x.name.trim().toLowerCase() === datos.name.toLowerCase());
  if (!f) { f = await db.create('folders', { parent_id: null, ...datos }, QUIEN); carpetas.push(f); }
  return f;
}
async function documento(f, title, kind, body) {
  if (docs.some((x) => x.folder_id === f.id && x.title === title)) return;
  docs.push(await db.create('docs', { title, kind, url: '', folder_id: f.id, roles: [], body }, QUIEN)); nuevos++;
}

const { CERANTOLA } = await modulo('cerantola.js', git('c9f5788a:ceo-os/public/js/screens/library-cerantola.js'));
const cer = await carpeta(CERANTOLA.folder);
for (const d of CERANTOLA.docs) await documento(cer, d.title, d.kind, d.body);

fs.rmSync(tmp, { recursive: true, force: true });
const por = carpetas.map((f) => `${f.name} (${docs.filter((d) => d.folder_id === f.id).length})`);
console.log(`Biblioteca local: ${nuevos} documentos agregados. Carpetas: ${por.join(', ')}`);
process.exit(0);
