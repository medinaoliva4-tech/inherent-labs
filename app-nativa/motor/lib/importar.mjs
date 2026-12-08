// Trae a la Biblioteca lo exportado de Notion (Markdown y CSV), en .zip o ya descomprimido.
// Quita los identificadores que Notion pega a los nombres, respeta las carpetas y nunca reemplaza nada.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const ID = /[ _-]+[0-9a-f]{32}(?=(_all)?$)|[ _-]+[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const limpio = (n) => n.replace(ID, '').replace(/[/:\\]/g, '-').replace(/^\.+/, '').trim().slice(0, 90) || 'Sin título'

function filas(csv) {
  const out = [[]]
  let campo = '', dentro = false
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i]
    if (dentro) { if (c === '"' && csv[i + 1] === '"') { campo += '"'; i++ } else if (c === '"') dentro = false; else campo += c }
    else if (c === '"') dentro = true
    else if (c === ',') { out.at(-1).push(campo); campo = '' }
    else if (c === '\n') { out.at(-1).push(campo); campo = ''; out.push([]) }
    else if (c !== '\r') campo += c
  }
  if (campo || out.at(-1).length) out.at(-1).push(campo); else out.pop()
  return out
}
export function tabla(csv, titulo) {
  const f = filas(csv.replace(/^﻿/, '')).slice(0, 1000)
  if (!f.length) return `# ${titulo}\n`
  const linea = (x) => `| ${f[0].map((_, i) => String(x[i] ?? '').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ')).join(' | ')} |`
  return `# ${titulo}\n\n${linea(f[0])}\n|${f[0].map(() => '---').join('|')}|\n${f.slice(1).map(linea).join('\n')}\n`
}

function libre(abs) {
  const { dir, name, ext } = path.parse(abs)
  let n = abs
  for (let i = 2; fs.existsSync(n); i++) n = path.join(dir, `${name} ${i}${ext}`)
  return n
}

export function importar(raiz, origen) {
  if (!raiz || !origen || !fs.existsSync(origen)) throw new Error('No encontré lo que elegiste')
  const temporales = []
  const abrir = (zip) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'notion-')); temporales.push(d); execFileSync('/usr/bin/ditto', ['-x', '-k', zip, d]); return d }
  let paginas = 0, omitidos = 0
  const destino = libre(path.join(raiz, 'Notion'))
  const andar = (de, a, nivel) => {
    for (const e of fs.readdirSync(de, { withFileTypes: true })) {
      const abs = path.join(de, e.name)
      if (e.name.startsWith('.') || e.name === '__MACOSX' || e.isSymbolicLink()) continue
      if (e.isDirectory()) { if (nivel < 12) andar(abs, path.join(a, limpio(e.name)), nivel + 1); continue }
      const ext = path.extname(e.name).toLowerCase(), nombre = limpio(path.basename(e.name, path.extname(e.name)))
      if (ext === '.zip' && nivel < 2) { andar(abrir(abs), a, nivel + 1); continue } // Notion parte lo grande en varios zip
      if ((ext !== '.md' && ext !== '.csv') || fs.statSync(abs).size > 2_000_000 || paginas >= 5000) { omitidos++; continue }
      // De cada base de datos Notion exporta dos CSV: basta el completo.
      if (ext === '.csv' && !/_all$/.test(path.basename(e.name, '.csv')) && fs.existsSync(path.join(de, `${path.basename(e.name, '.csv')}_all.csv`))) continue
      const texto = fs.readFileSync(abs, 'utf8')
      fs.mkdirSync(a, { recursive: true })
      const titulo = ext === '.csv' ? `${nombre.replace(/_all$/, '')} (tabla)` : nombre
      fs.writeFileSync(libre(path.join(a, `${titulo}.md`)), ext === '.csv' ? tabla(texto, titulo) : texto)
      paginas++
    }
  }
  try {
    andar(fs.statSync(origen).isDirectory() ? origen : abrir(origen), destino, 0)
  } finally { for (const d of temporales) fs.rmSync(d, { recursive: true, force: true }) }
  if (!paginas) throw new Error('No había páginas en Markdown o CSV. En Notion elige exportar como «Markdown & CSV».')
  return { paginas, omitidos, carpeta: path.basename(destino) }
}
