// Servidores MCP configurados por el usuario (pantalla «Conexiones»): stdio y http.
// Se prueban con el cliente oficial de MCP (MIT) y se pasan al Agent SDK solo si están activos.
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { entornoLimpio } from './terminal.mjs'

/** Nombre seguro para el SDK (mcp__<nombre>__<herramienta>). */
export const nombreSeguro = (s) => String(s).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'mcp'

export function paraSdk(servidores = []) {
  const r = {}
  for (const s of servidores) {
    if (!s.activo) continue
    const n = nombreSeguro(s.nombre)
    if (s.tipo === 'http') r[n] = { type: 'http', url: s.url, headers: s.cabeceras || {} }
    else r[n] = { type: 'stdio', command: s.comando, args: s.args || [], env: { ...entornoLimpio(), ...(s.entorno || {}) } }
  }
  return r
}

export async function probar(s) {
  const t0 = Date.now()
  const cliente = new Client({ name: 'inherent-labs', version: '0.1.0' })
  const transporte = s.tipo === 'http'
    ? new StreamableHTTPClientTransport(new URL(s.url), { requestInit: { headers: s.cabeceras || {} } })
    : new StdioClientTransport({ command: s.comando, args: s.args || [], env: { ...entornoLimpio(), ...(s.entorno || {}) }, stderr: 'pipe' })
  const tope = new Promise((_, rej) => setTimeout(() => rej(new Error('Sin respuesta en 25 s')), 25000))
  try {
    await Promise.race([cliente.connect(transporte), tope])
    const { tools } = await Promise.race([cliente.listTools(), tope])
    return { ok: true, ms: Date.now() - t0, servidor: cliente.getServerVersion(), herramientas: tools.map((t) => ({ nombre: t.name, descripcion: (t.description || '').slice(0, 200) })) }
  } catch (e) {
    return { ok: false, error: String(e.message || e).slice(0, 400) }
  } finally {
    try { await cliente.close() } catch {}
  }
}
