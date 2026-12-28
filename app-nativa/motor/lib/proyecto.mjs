// Carpeta del proyecto: límite de seguridad, árbol de archivos, agentes y skills, y diferencias.
import fs from 'node:fs'
import path from 'node:path'
import { structuredPatch } from 'diff'

const IGNORAR = new Set(['.git', 'node_modules', '.build', 'dist', '.next', '.venv', '__pycache__', '.DS_Store', 'DerivedData', '.swiftpm'])

/** ¿La ruta queda dentro de la carpeta? (resuelve «..» y enlaces simbólicos existentes). */
export function dentro(carpeta, ruta) {
  if (!ruta) return true
  const raiz = real(path.resolve(carpeta))
  const abs = real(path.resolve(raiz, String(ruta)))
  return abs === raiz || abs.startsWith(raiz + path.sep)
}

function real(p) {
  // Si no existe (archivo nuevo), se resuelve la carpeta que sí existe más cercana.
  let actual = p, resto = []
  while (!fs.existsSync(actual) && actual !== path.dirname(actual)) { resto.unshift(path.basename(actual)); actual = path.dirname(actual) }
  try { return path.join(fs.realpathSync(actual), ...resto) } catch { return p }
}

/** Rutas que toca una herramienta (para el límite de la carpeta). */
export function rutasDe(herramienta, entrada = {}) {
  const r = [entrada.file_path, entrada.path, entrada.notebook_path].filter((x) => typeof x === 'string')
  if (herramienta === 'Glob' || herramienta === 'Grep') { if (!entrada.path) r.push('.') }
  return r
}

export function arbol(carpeta, { max = 4000 } = {}) {
  const lista = []
  const recorrer = (dir, nivel) => {
    if (lista.length >= max || nivel > 12) return
    let hijos = []
    try { hijos = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
    hijos.sort((a, b) => (b.isDirectory() - a.isDirectory()) || a.name.localeCompare(b.name))
    for (const h of hijos) {
      if (IGNORAR.has(h.name) || (h.name.startsWith('.') && !['.claude', '.github', '.gitignore', '.env.example'].includes(h.name))) continue
      const abs = path.join(dir, h.name)
      const rel = path.relative(carpeta, abs)
      let mtime = 0
      try { mtime = fs.statSync(abs).mtimeMs } catch {}
      lista.push({ ruta: rel, nombre: h.name, carpeta: h.isDirectory(), nivel, mtime })
      if (h.isDirectory()) recorrer(abs, nivel + 1)
      if (lista.length >= max) return
    }
  }
  recorrer(carpeta, 0)
  return lista
}

export function leer(carpeta, ruta, limite = 400_000) {
  if (!dentro(carpeta, ruta)) throw new Error('Fuera de la carpeta del proyecto')
  const abs = path.resolve(carpeta, ruta)
  const st = fs.statSync(abs)
  if (st.size > limite) return { ruta, grande: true, tam: st.size, texto: '' }
  return { ruta, texto: fs.readFileSync(abs, 'utf8'), tam: st.size }
}

/** Frontmatter simple (clave: valor) + cuerpo. */
function frontmatter(texto) {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(texto)
  if (!m) return { datos: {}, cuerpo: texto }
  const datos = {}
  for (const linea of m[1].split('\n')) { const i = linea.indexOf(':'); if (i > 0) datos[linea.slice(0, i).trim()] = linea.slice(i + 1).trim().replace(/^["']|["']$/g, '') }
  return { datos, cuerpo: m[2] }
}

/** Agentes de .claude/agents/*.md (o agents/*.md) y skills de .claude/skills/<nombre>/SKILL.md. */
export function agentesYSkills(carpeta) {
  const agentes = [], skills = []
  for (const dir of ['.claude/agents', 'agents']) {
    const d = path.join(carpeta, dir)
    if (!fs.existsSync(d)) continue
    for (const f of fs.readdirSync(d)) {
      if (!f.endsWith('.md')) continue
      try {
        const { datos, cuerpo } = frontmatter(fs.readFileSync(path.join(d, f), 'utf8'))
        const nombre = datos.name || f.replace(/\.md$/, '')
        if (agentes.some((a) => a.nombre === nombre)) continue
        agentes.push({ nombre, descripcion: datos.description || '', herramientas: datos.tools ? datos.tools.split(',').map((s) => s.trim()).filter(Boolean) : undefined, prompt: cuerpo.trim(), ruta: path.join(dir, f) })
      } catch {}
    }
  }
  for (const dir of ['.claude/skills', 'skills']) {
    const d = path.join(carpeta, dir)
    if (!fs.existsSync(d)) continue
    for (const s of fs.readdirSync(d)) {
      const f = path.join(d, s, 'SKILL.md')
      if (!fs.existsSync(f)) continue
      try {
        const { datos, cuerpo } = frontmatter(fs.readFileSync(f, 'utf8'))
        skills.push({ nombre: datos.name || s, descripcion: datos.description || '', cuerpo: cuerpo.trim(), ruta: path.join(dir, s, 'SKILL.md') })
      } catch {}
    }
  }
  return { agentes, skills }
}

/** Contenido antes y después de una edición propuesta (para la tarjeta de permiso). */
export function propuesta(carpeta, herramienta, entrada) {
  const ruta = entrada.file_path || entrada.notebook_path
  if (!ruta) return null
  const abs = path.resolve(carpeta, ruta)
  const existe = fs.existsSync(abs)
  const antes = existe ? fs.readFileSync(abs, 'utf8') : null
  let despues = antes ?? ''
  if (herramienta === 'Write') despues = String(entrada.content ?? '')
  else if (herramienta === 'Edit') despues = reemplazar(antes ?? '', entrada.old_string, entrada.new_string, entrada.replace_all)
  else if (herramienta === 'MultiEdit') for (const e of entrada.edits || []) despues = reemplazar(despues, e.old_string, e.new_string, e.replace_all)
  return { ruta: path.relative(carpeta, abs), abs, antes, despues, nuevo: !existe, ...resumen(antes ?? '', despues) }
}

function reemplazar(texto, viejo = '', nuevo = '', todos = false) {
  if (!viejo) return texto
  return todos ? texto.split(viejo).join(nuevo) : texto.replace(viejo, () => nuevo)
}

/** Parche por bloques (para pintar el diff) y conteo de líneas. */
export function resumen(antes, despues) {
  const p = structuredPatch('antes', 'despues', antes ?? '', despues ?? '', '', '', { context: 3 })
  let mas = 0, menos = 0
  const bloques = p.hunks.map((h) => {
    for (const l of h.lines) { if (l[0] === '+') mas++; else if (l[0] === '-') menos++ }
    return { inicioAntes: h.oldStart, inicioDespues: h.newStart, lineas: h.lines.slice(0, 400) }
  })
  return { mas, menos, bloques: bloques.slice(0, 40) }
}

export function revertir(carpeta, cambio) {
  const abs = path.resolve(carpeta, cambio.ruta)
  if (!dentro(carpeta, abs)) throw new Error('Fuera de la carpeta del proyecto')
  if (cambio.nuevo) { if (fs.existsSync(abs)) fs.rmSync(abs) }
  else fs.writeFileSync(abs, cambio.antes ?? '')
}
