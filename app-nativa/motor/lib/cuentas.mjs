// Cuentas personales: usa los programas oficiales que la persona ya tiene en su Mac, con la sesión que
// inició ahí. Inherent nunca ve, guarda ni reenvía credenciales ni ofrece su propio inicio de sesión.
//  · ChatGPT: «codex app-server» (protocolo oficial de OpenAI para integrar Codex).
//  · Claude: el binario sin modificar de Claude Code, que se lanza desde sesion.mjs.
import { spawn, execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { entornoLimpio } from './terminal.mjs'

export function binario(nombre) {
  const forzado = process.env[`INHERENT_${nombre.toUpperCase()}`]
  if (forzado) return fs.existsSync(forzado) ? forzado : null
  const casa = os.homedir()
  return [`${casa}/.local/bin/${nombre}`, `/opt/homebrew/bin/${nombre}`, `/usr/local/bin/${nombre}`, `${casa}/.npm-global/bin/${nombre}`, `${casa}/.claude/local/${nombre}`]
    .find((f) => fs.existsSync(f)) || null
}

const entorno = () => ({ ...entornoLimpio(), PATH: `${process.env.PATH || ''}:/opt/homebrew/bin:/usr/local/bin:${os.homedir()}/.local/bin` })

const salida = (bin, args) => new Promise((res) => execFile(bin, args, { env: entorno(), timeout: 15000 }, (e, out, err) => res({ ok: !e, out: `${out}${err}` })))

export async function estadoClaude() {
  const bin = binario('claude')
  if (!bin) return { instalado: false, conectado: false }
  const r = await salida(bin, ['auth', 'status'])
  let j = null
  try { j = JSON.parse(r.out.slice(r.out.indexOf('{'), r.out.lastIndexOf('}') + 1)) } catch {}
  return { instalado: true, conectado: !!j?.loggedIn, plan: j?.subscriptionType || null, correo: j?.email || null }
}

/** Cliente mínimo de «codex app-server» por líneas JSON. */
export class Codex {
  constructor(bin = binario('codex'), alAviso = () => {}) {
    if (!bin) throw new Error('No está instalado Codex en este Mac')
    this.n = 0
    this.espera = new Map()
    this.alAviso = alAviso
    // Sin servidores MCP del usuario: la conversación usa solo lo propio de Codex.
    this.proc = spawn(bin, ['app-server', '-c', 'mcp_servers={}'], { env: entorno(), stdio: ['pipe', 'pipe', 'ignore'] })
    this.proc.on('error', (e) => this.cerrar(e))
    this.proc.on('exit', () => this.cerrar(new Error('Codex se cerró')))
    readline.createInterface({ input: this.proc.stdout }).on('line', (l) => {
      let m
      try { m = JSON.parse(l) } catch { return }
      if (m.id != null && m.method) return this.escribir({ id: m.id, result: { decision: 'decline' } }) // aprobaciones: nunca sin la persona
      if (m.id != null) {
        const w = this.espera.get(m.id)
        this.espera.delete(m.id)
        if (w) m.error ? w.rej(new Error(m.error.message || 'Codex devolvió un error')) : w.res(m.result)
      } else if (m.method) this.alAviso(m.method, m.params || {})
    })
  }

  escribir(o) { if (this.proc.stdin.writable) this.proc.stdin.write(JSON.stringify(o) + '\n') }
  pedir(method, params = {}, tope = 30000) {
    const id = ++this.n
    return new Promise((res, rej) => {
      const t = setTimeout(() => { this.espera.delete(id); rej(new Error('Codex no respondió')) }, tope)
      this.espera.set(id, { res: (r) => { clearTimeout(t); res(r) }, rej: (e) => { clearTimeout(t); rej(e) } })
      this.escribir({ id, method, params })
    })
  }
  async iniciar() {
    await this.pedir('initialize', { clientInfo: { name: 'inherent-labs', title: 'Inherent labs', version: '0.3.0' }, capabilities: null })
    this.escribir({ method: 'initialized' })
    return this
  }
  cerrar(error = new Error('Cerrado')) {
    for (const [, w] of this.espera) w.rej(error)
    this.espera.clear()
    this.alAviso('cerrado', { error: error.message })
    this.proc.kill()
  }
}

export async function estadoChatGPT() {
  if (!binario('codex')) return { instalado: false, conectado: false, modelos: [] }
  let c
  try {
    c = await new Codex().iniciar()
    const { account } = await c.pedir('account/read', { refreshToken: false })
    if (account?.type !== 'chatgpt') return { instalado: true, conectado: false, modelos: [] }
    const lista = await c.pedir('model/list', {}).catch(() => ({ data: [] }))
    return { instalado: true, conectado: true, plan: account.planType, correo: account.email, modelos: (lista.data || []).filter((m) => !m.hidden).map((m) => m.model || m.id).slice(0, 6) }
  } catch (e) {
    return { instalado: true, conectado: false, modelos: [], error: String(e.message || e) }
  } finally { c?.cerrar() }
}

/** Un turno con la suscripción de ChatGPT. `hilo` retoma la conversación de Codex. */
export async function turnoCodex({ hilo, modelo, carpeta, texto, imagenes = [], instrucciones, escribe, esfuerzo, senal, alDelta, alPensar, bin }) {
  let terminar, fallar
  const fin = new Promise((res, rej) => { terminar = res; fallar = rej })
  const c = new Codex(bin, (metodo, p) => {
    if (metodo === 'item/agentMessage/delta') alDelta(p.itemId, p.delta)
    else if (metodo === 'item/reasoning/summaryTextDelta') alPensar?.(p.itemId, p.delta)
    else if (metodo === 'turn/completed') p.turn?.status === 'failed' ? fallar(new Error(p.turn.error?.message || 'ChatGPT no pudo responder')) : terminar(p.turn)
    else if (metodo === 'cerrado') fallar(new Error(p.error))
  })
  const abortar = () => fallar(new Error('cancelado'))
  senal?.addEventListener('abort', abortar)
  fin.catch(() => {})
  try {
    await c.iniciar()
    // El modelo de la configuración del usuario puede no estar en su plan: se usa uno de la lista que sí tiene.
    if (!modelo) {
      const { data = [] } = await c.pedir('model/list', {}).catch(() => ({}))
      const m = data.find((x) => x.isDefault && !x.hidden) || data.find((x) => !x.hidden)
      modelo = m?.model || m?.id || null
    }
    const base = { cwd: carpeta, approvalPolicy: 'never', sandbox: escribe ? 'workspace-write' : 'read-only', developerInstructions: instrucciones, ...(modelo ? { model: modelo } : {}) }
    let r = null
    if (hilo) r = await c.pedir('thread/resume', { threadId: hilo, ...base }).catch(() => null)
    const nuevo = !r
    r ||= await c.pedir('thread/start', base)
    const id = r.thread.id
    await c.pedir('turn/start', { threadId: id, effort: ['low', 'medium', 'high'].includes(esfuerzo) ? esfuerzo : 'high',
      input: [{ type: 'text', text: texto, text_elements: [] }, ...imagenes.map((url) => ({ type: 'image', url }))] })
    await fin
    return { hilo: id, nuevo }
  } finally {
    senal?.removeEventListener('abort', abortar)
    c.alAviso = () => {}
    c.cerrar()
  }
}
