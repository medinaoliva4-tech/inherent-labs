// Lo exportado de Notion entra limpio a la Biblioteca y no pisa nada.
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import { importar } from '../lib/importar.mjs'
let bien = 0, mal = 0
const ver = (ok, q) => { ok ? bien++ : (mal++, console.log('✗', q)) }
const t = fs.mkdtempSync(path.join(os.tmpdir(), 'imp-')), bib = path.join(t, 'bib'), exp = path.join(t, 'exp'), id = 'a'.repeat(32)
fs.mkdirSync(path.join(exp, `Clientes ${id}`), { recursive: true }); fs.mkdirSync(bib)
fs.writeFileSync(path.join(exp, `Clientes ${id}`, `Brief ${id}.md`), '# Brief\nhola')
fs.writeFileSync(path.join(exp, `Tareas ${id}.csv`), 'Nombre,Estado\n"Uno, dos",listo\n')
fs.writeFileSync(path.join(exp, `Tareas ${id}_all.csv`), 'Nombre,Estado\n"Uno, dos",listo\n')
fs.writeFileSync(path.join(exp, 'foto.png'), 'x')
execFileSync('/usr/bin/ditto', ['-c', '-k', exp, path.join(t, 'e.zip')])
const r = importar(bib, path.join(t, 'e.zip'))
ver(r.paginas === 2 && r.omitidos === 1, `cuenta páginas (${r.paginas}/${r.omitidos})`)
ver(fs.existsSync(path.join(bib, 'Notion', 'Clientes', 'Brief.md')), 'quita el identificador de Notion')
ver(fs.readFileSync(path.join(bib, 'Notion', 'Tareas (tabla).md'), 'utf8').includes('| Uno, dos | listo |'), 'la base de datos entra como tabla')
ver(importar(bib, exp).carpeta === 'Notion 2', 'la segunda vez no pisa la primera')
fs.rmSync(t, { recursive: true, force: true })
console.log(`${bien} pasan, ${mal} fallan`); process.exit(mal ? 1 : 0)
