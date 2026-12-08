// Terminal del agente: reemplaza el Bash interno por una herramienta propia para tener
// permiso con el comando visible, salida en vivo, tiempo, cancelar y un entorno limpio (sin llaves).
import { spawn } from 'node:child_process'
import { createSdkMcpServer, tool } from '@anthropic-ai/claude-agent-sdk'
import { z } from 'zod'

export const NOMBRE_TERMINAL = 'mcp__terminal__bash'
const MAX_SALIDA = 30000

/** Entorno para los comandos: el del usuario sin variables de proveedores ni del motor. */
export function entornoLimpio() {
  const e = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (/^(ANTHROPIC|CLAUDE|OPENAI|LITELLM|LLAVE_|INHERENT_PRUEBA)/i.test(k) || /(_API_KEY|_TOKEN|_SECRET)$/i.test(k)) continue
    e[k] = v
  }
  return e
}

export class Terminal {
  constructor({ carpeta, alSalir, alSalida }) {
    this.carpeta = carpeta
    this.alSalida = alSalida // (id, texto)
    this.alSalir = alSalir // (id, { codigo, ms, cancelado })
    this.procesos = new Map()
    this.esperando = new Map() // comando → [toolUseID] (lo llena el permiso)
  }

  anotar(comando, toolUseID) {
    const l = this.esperando.get(comando) || []
    l.push(toolUseID)
    this.esperando.set(comando, l)
  }

  cancelar(id) {
    const p = this.procesos.get(id)
    if (!p) return false
    p.cancelado = true
    try { process.kill(-p.proc.pid, 'SIGTERM') } catch { try { p.proc.kill('SIGTERM') } catch {} }
    setTimeout(() => { try { process.kill(-p.proc.pid, 'SIGKILL') } catch {} }, 2000)
    return true
  }

  cancelarTodo() { for (const id of this.procesos.keys()) this.cancelar(id) }

  servidor() {
    return createSdkMcpServer({
      name: 'terminal',
      version: '1.0.0',
      tools: [
        tool('bash',
          'Ejecuta un comando de shell (zsh) en la carpeta del proyecto y devuelve la salida. Úsala para compilar, probar, git, listar, etc. ' +
          'El usuario ve el comando y aprueba cada ejecución.',
          { command: z.string().describe('Comando a ejecutar'), description: z.string().optional().describe('Qué hace, en pocas palabras'), timeout_ms: z.number().optional().describe('Tope en ms (máx. 600000)') },
          async (args) => this.ejecutar(args)),
      ],
    })
  }

  ejecutar({ command, timeout_ms }) {
    const id = (this.esperando.get(command) || []).shift() || `t-${Date.now()}`
    const tope = Math.min(Math.max(Number(timeout_ms) || 120000, 1000), 600000)
    return new Promise((resolve) => {
      const t0 = Date.now()
      const proc = spawn('/bin/zsh', ['-lc', command], { cwd: this.carpeta, env: entornoLimpio(), detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
      const reg = { proc, cancelado: false }
      this.procesos.set(id, reg)
      let salida = ''
      const recibir = (d) => {
        const s = d.toString()
        salida += s
        if (salida.length > MAX_SALIDA * 2) salida = salida.slice(-MAX_SALIDA * 2)
        this.alSalida?.(id, s)
      }
      proc.stdout.on('data', recibir)
      proc.stderr.on('data', recibir)
      const reloj = setTimeout(() => { reg.porTiempo = true; this.cancelar(id) }, tope)
      proc.on('close', (codigo) => {
        clearTimeout(reloj)
        this.procesos.delete(id)
        const ms = Date.now() - t0
        this.alSalir?.(id, { codigo, ms, cancelado: reg.cancelado })
        let texto = salida.length > MAX_SALIDA ? '…(recortado)\n' + salida.slice(-MAX_SALIDA) : salida
        if (reg.porTiempo) texto += `\n[se detuvo: pasó el tope de ${tope} ms]`
        else if (reg.cancelado) texto += '\n[el usuario canceló el comando]'
        resolve({ content: [{ type: 'text', text: `${texto}\n[código de salida ${codigo ?? 'sin código'} · ${Math.round(ms / 100) / 10} s]` }], isError: codigo !== 0 })
      })
      proc.on('error', (e) => { clearTimeout(reloj); this.procesos.delete(id); resolve({ content: [{ type: 'text', text: `No se pudo ejecutar: ${e.message}` }], isError: true }) })
    })
  }
}
