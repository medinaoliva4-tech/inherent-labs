// Biblioteca: carpetas y documentos Markdown en la raíz de contexto (~/Documents/Inherent labs).
// Es la memoria escrita de la empresa: cada carpeta de primer nivel puede ser un cliente (CONTEXTO.md, MEMORIA.md).
// Todo queda dentro de la raíz; borrar mueve a .papelera.
import fs from 'node:fs'
import path from 'node:path'
import { createSdkMcpServer, tool } from '@anthropic-ai/claude-agent-sdk'
import { z } from 'zod'

export const nombreSeguro = (n) => String(n ?? '').replace(/[\/:\\\u0000-\u001f]/g, '-').trim().replace(/^\.+/, '').slice(0, 80)

function ruta(raiz, rel = '') {
  if (!raiz) throw new Error('La Biblioteca aún no está lista')
  fs.mkdirSync(raiz, { recursive: true })
  const base = fs.realpathSync(raiz)
  const partes = String(rel).split('/').filter(Boolean)
  if (partes.some((p) => p === '..' || p.startsWith('.'))) throw new Error('Ruta no válida')
  const abs = path.join(base, ...partes)
  // Un enlace simbólico no puede sacar de la raíz.
  let existe = abs
  while (!fs.existsSync(existe)) existe = path.dirname(existe)
  const real = fs.realpathSync(existe)
  if (real !== base && !real.startsWith(base + path.sep)) throw new Error('Fuera de la Biblioteca')
  return abs
}

const relativa = (raiz, abs) => path.relative(fs.realpathSync(raiz), abs).split(path.sep).join('/')

export function arbol(raiz, rel = '', nivel = 0) {
  const dir = ruta(raiz, rel)
  const out = []
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (d.name.startsWith('.')) continue
    const hija = rel ? `${rel}/${d.name}` : d.name
    if (d.isDirectory() && nivel < 5) out.push({ ruta: hija, nombre: d.name, tipo: 'carpeta', hijos: arbol(raiz, hija, nivel + 1) })
    else if (d.isFile() && d.name.endsWith('.md')) out.push({ ruta: hija, nombre: d.name.slice(0, -3), tipo: 'doc', mtime: fs.statSync(path.join(dir, d.name)).mtimeMs })
  }
  return out.sort((a, b) => (a.tipo === b.tipo ? a.nombre.localeCompare(b.nombre, 'es') : a.tipo === 'carpeta' ? -1 : 1))
}

const doc = (r) => { if (!String(r).endsWith('.md')) throw new Error('Solo documentos .md'); return r }

export function leer(raiz, rel) {
  const abs = ruta(raiz, doc(rel))
  if (!fs.existsSync(abs)) return { ruta: rel, texto: '', mtime: 0, existe: false }
  return { ruta: rel, texto: fs.readFileSync(abs, 'utf8'), mtime: fs.statSync(abs).mtimeMs, existe: true }
}

export function guardar(raiz, rel, texto) {
  const abs = ruta(raiz, doc(rel))
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  fs.writeFileSync(abs, String(texto ?? '').slice(0, 1_000_000))
  return { ruta: relativa(raiz, abs), mtime: fs.statSync(abs).mtimeMs }
}

function libre(abs) {
  if (!fs.existsSync(abs)) return abs
  const ext = abs.endsWith('.md') ? '.md' : '', base = ext ? abs.slice(0, -3) : abs
  for (let i = 2; ; i++) if (!fs.existsSync(`${base} ${i}${ext}`)) return `${base} ${i}${ext}`
}

export function crear(raiz, { carpeta = '', nombre, clase = 'doc', texto }) {
  const n = nombreSeguro(nombre) || (clase === 'doc' ? 'Sin título' : 'Carpeta')
  const abs = libre(ruta(raiz, [carpeta, clase === 'doc' ? `${n}.md` : n].filter(Boolean).join('/')))
  if (clase === 'doc') { fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.writeFileSync(abs, texto ?? '') }
  else fs.mkdirSync(abs, { recursive: true })
  return { ruta: relativa(raiz, abs) }
}

export function renombrar(raiz, rel, nombre) {
  const abs = ruta(raiz, rel)
  const n = nombreSeguro(nombre)
  if (!n || !rel || !fs.existsSync(abs)) throw new Error('No se puede renombrar')
  const nuevo = path.join(path.dirname(abs), abs.endsWith('.md') && fs.statSync(abs).isFile() ? `${n}.md` : n)
  if (nuevo === abs) return { ruta: rel }
  const destino = libre(nuevo)
  fs.renameSync(abs, destino)
  return { ruta: relativa(raiz, destino) }
}

export function mover(raiz, rel, carpeta = '') {
  const abs = ruta(raiz, rel), dir = ruta(raiz, carpeta)
  if (!rel || !fs.existsSync(abs) || dir === abs || dir.startsWith(abs + path.sep)) throw new Error('No se puede mover ahí')
  if (path.dirname(abs) === dir) return { ruta: rel }
  const destino = libre(path.join(dir, path.basename(abs)))
  fs.renameSync(abs, destino)
  return { ruta: relativa(raiz, destino) }
}

export function borrar(raiz, rel) {
  const abs = ruta(raiz, rel)
  if (!rel || !fs.existsSync(abs)) throw new Error('No existe')
  const papelera = path.join(fs.realpathSync(raiz), '.papelera')
  fs.mkdirSync(papelera, { recursive: true })
  fs.renameSync(abs, path.join(papelera, `${Date.now()} ${path.basename(abs)}`))
  return {}
}

const llano = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function buscar(raiz, q, tope = 20) {
  const palabras = llano(q).split(/\s+/).filter((w) => w.length > 1)
  if (!palabras.length) return []
  const docs = []
  const andar = (nodos) => nodos.forEach((n) => (n.tipo === 'carpeta' ? andar(n.hijos) : docs.push(n)))
  andar(arbol(raiz))
  return docs.map((d) => {
    const texto = leer(raiz, d.ruta).texto.slice(0, 200000), t = llano(texto), r = llano(d.ruta)
    const puntos = palabras.reduce((s, w) => s + (r.includes(w) ? 5 : 0) + (t.includes(w) ? 1 : 0), 0)
    const i = t.indexOf(palabras.find((w) => t.includes(w)) ?? '\u0000')
    return { ruta: d.ruta, titulo: d.nombre, puntos, trozo: texto.slice(Math.max(0, i - 60), Math.max(0, i - 60) + 220).replace(/\s+/g, ' ') }
  }).filter((x) => x.puntos).sort((a, b) => b.puntos - a.puntos).slice(0, tope)
}

/** Herramientas de la Biblioteca para el asistente. */
export function servidorBiblioteca(raiz) {
  const ok = (text) => ({ content: [{ type: 'text', text }] })
  const intentar = (f) => async (a) => { try { return ok(f(a)) } catch (e) { return { ...ok(String(e.message || e)), isError: true } } }
  return createSdkMcpServer({ name: 'biblioteca', version: '1.0.0', tools: [
    tool('buscar', 'Busca en la Biblioteca de la empresa (clientes, procesos, notas). Úsala antes de decir que no sabes algo de la empresa o de un cliente.', { consulta: z.string() },
      intentar(({ consulta }) => buscar(raiz, consulta, 8).map((r) => `- ${r.ruta}: ${r.trozo}`).join('\n') || 'Sin resultados.')),
    tool('leer', 'Lee un documento de la Biblioteca por su ruta (la que devuelve buscar).', { ruta: z.string() },
      intentar(({ ruta: r }) => { const d = leer(raiz, r); return d.existe ? d.texto.slice(0, 30000) || '(vacío)' : 'No existe ese documento.' })),
    tool('guardar', 'Guarda un documento Markdown en la Biblioteca (ruta como «Cliente/Nombre.md»). Para anotar briefs, decisiones o entregables que se deben conservar.', { ruta: z.string(), contenido: z.string() },
      intentar(({ ruta: r, contenido }) => `Guardado en la Biblioteca: ${guardar(raiz, r.endsWith('.md') ? r : `${r}.md`, contenido).ruta}`)),
  ] })
}
