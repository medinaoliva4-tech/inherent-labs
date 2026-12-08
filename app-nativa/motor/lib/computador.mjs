// «Usar el computador» (plan 32 §6): herramientas del motor para ver y controlar UNA app del Mac por accesibilidad.
// Apagado por defecto, permiso por app, cada acción la aprueba el usuario, se puede detener, y nunca
// contraseñas ni pagos. El control real lo hace el ayudante nativo; en pruebas, una pantalla simulada.
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { createSdkMcpServer, tool } from '@anthropic-ai/claude-agent-sdk'
import { z } from 'zod'

export const NOMBRE_COMPUTADOR = 'mcp__computador__'

// Apps que no se tocan aunque alguien las marque: secretos, dinero, el sistema, terminales (saltarían la
// aprobación de comandos) y esta misma app (podría aprobarse sus propias peticiones).
const APPS_VETADAS = /keychain|passwords|1password|onepassword|bitwarden|lastpass|dashlane|keepass|systempreferences|systemsettings|com\.apple\.terminal|iterm|warp|ghostty|kitty|alacritty|com\.inherent|securityagent|loginwindow|wallet|banco|\bbank|paypal|binance|coinbase|metamask/i
const PANTALLA_SENSIBLE = /contrase[ñn]a|password|passcode|c[oó]digo de verificaci[oó]n|cvv|cvc|n[uú]mero de tarjeta|card number|iniciar sesi[oó]n|sign in|log ?in|pago|pagar|checkout|transferencia|banca en l[ií]nea/i
const BOTON_DE_DINERO = /\b(pagar|pay|comprar|buy|purchase|transferir|transfer|enviar dinero|send money|confirmar (pago|compra)|place order|suscribir|subscribe|donar|donate|retirar|withdraw)\b/i
const BOTON_DE_ENVIO = /\b(enviar|send|publicar|publish|post|borrar|eliminar|delete|vaciar|aceptar t[eé]rminos|agree)\b/i
const TARJETA = /(?:\d[ -]?){13,19}/
const SECRETO = /\b(sk|pk|rk|ghp|gho|xox[abp])[-_][A-Za-z0-9_-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY/

export const appVetada = (id) => !id || APPS_VETADAS.test(id)

/** Motivo para negar una acción, o null. Pura: se prueba sin pantalla. */
export function motivo(accion, args, pantalla, { activo, apps = [] }) {
  if (!activo) return 'El uso del computador está apagado'
  if (appVetada(args.app)) return 'Esa app no se puede controlar (contraseñas, pagos, sistema o terminal)'
  if (!apps.includes(args.app)) return `No has dado permiso para esa app (${args.app}). Se da en Ajustes › IA y datos`
  if (!pantalla) return null
  if (pantalla.app !== args.app) return 'La app al frente no es la permitida'
  if (PANTALLA_SENSIBLE.test(pantalla.ventana || '') || (pantalla.elementos || []).some((e) => e.rol === 'AXSecureTextField')) return 'En pantalla hay contraseñas o pagos: no actúo. Hazlo tú.'
  if (accion === 'escribir' && (TARJETA.test(args.texto) || SECRETO.test(args.texto))) return 'Nunca escribo tarjetas, cuentas ni llaves'
  if (accion === 'clic') {
    const cerca = (pantalla.elementos || []).filter((e) => Math.abs(e.x - args.x) < 60 && Math.abs(e.y - args.y) < 24)
    if (cerca.some((e) => BOTON_DE_DINERO.test(e.nombre))) return 'Ese botón mueve dinero: no lo pulso'
  }
  if (accion === 'tecla' && args.tecla === 'enter' && (pantalla.elementos || []).some((e) => BOTON_DE_DINERO.test(e.nombre))) return 'Enter podría confirmar un pago: no lo pulso'
  return null
}

/** Una acción sobre un botón de enviar, publicar o borrar nunca queda aprobada «siempre». */
export const delicada = (accion, args, pantalla) =>
  (accion === 'tecla' && args.tecla === 'enter') || (accion === 'clic' && (pantalla?.elementos || []).some((e) => Math.abs(e.x - args.x) < 60 && Math.abs(e.y - args.y) < 24 && BOTON_DE_ENVIO.test(e.nombre)))

// ---------- Ejecutores ----------

export function ayudante() {
  const candidatos = [process.env.INHERENT_CONTROL, path.join(import.meta.dirname, '..', 'bin', 'inherent-control'), path.join(import.meta.dirname, '..', '..', '.build', 'release', 'Control'), path.join(import.meta.dirname, '..', '..', '.build', 'debug', 'Control')].filter(Boolean)
  return candidatos.find((f) => fs.existsSync(f))
}

export class Nativo {
  pedir(orden, args = {}) {
    const bin = ayudante()
    if (!bin) return Promise.reject(new Error('Falta el ayudante de control (se arma con ./hacer-app.sh)'))
    return new Promise((res, rej) => {
      this.proceso = execFile(bin, [JSON.stringify({ ...args, orden })], { timeout: 20000, maxBuffer: 20e6 }, (e, salida) => {
        if (e) return rej(new Error(e.killed ? 'Detenido' : String(e.message)))
        const j = JSON.parse(salida || '{}')
        j.error ? rej(new Error(j.error)) : res(j)
      })
    })
  }
  detener() { try { this.proceso?.kill('SIGKILL') } catch {} }
}

/** Pantalla de mentira para probar las reglas sin tocar el escritorio. */
export class Simulado {
  constructor(pantallas = { 'com.apple.TextEdit': { ventana: 'Sin título', elementos: [{ rol: 'AXTextArea', nombre: 'Documento', x: 400, y: 300 }, { rol: 'AXButton', nombre: 'Enviar', x: 700, y: 80 }] } }) {
    this.pantallas = pantallas; this.alFrente = Object.keys(pantallas)[0]; this.hechas = []
  }
  async pedir(orden, args = {}) {
    if (orden === 'estado') return { accesibilidad: true, pantalla: true, simulado: true }
    if (orden === 'apps') return { apps: Object.keys(this.pantallas).map((id) => ({ id, nombre: id.split('.').pop() })) }
    if (orden === 'activar') { if (!this.pantallas[args.app]) throw new Error('Esa app no está abierta'); this.alFrente = args.app; return { ok: true } }
    if (orden === 'frente') return { app: this.alFrente, focoSecreto: false, ...this.pantallas[this.alFrente] }
    if (orden === 'captura') return { jpg: '/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==' }
    this.hechas.push({ orden, ...args })
    return { ok: true }
  }
  detener() {}
}

// ---------- Herramientas ----------

export class Computador {
  constructor({ ejecutor, config = () => ({ activo: false, apps: [] }), registrar = () => {} } = {}) {
    this.ejecutor = ejecutor || (process.env.INHERENT_COMPUTADOR_SIMULADO ? new Simulado() : new Nativo())
    this.config = config
    this.registrar = registrar
    this.detenido = false
  }
  detener() { this.detenido = true; this.ejecutor.detener() }
  reanudar() { this.detenido = false }

  async pantalla(app) {
    await this.ejecutor.pedir('activar', { app })
    return this.ejecutor.pedir('frente', {})
  }

  /** Comprueba, ejecuta y registra. Se vuelve a mirar justo antes de actuar: la pantalla pudo cambiar. */
  async actuar(accion, args) {
    const negar = (m) => { this.registrar(accion, args, `negado: ${m}`); return { content: [{ type: 'text', text: m }], isError: true } }
    if (this.detenido) return negar('El usuario detuvo el control del computador')
    let m = motivo(accion, args, null, this.config())
    if (m) return negar(m)
    try {
      const pantalla = await this.pantalla(args.app)
      m = motivo(accion, args, pantalla, this.config())
      if (m) return negar(m)
      if (this.detenido) return negar('El usuario detuvo el control del computador')
      if (accion === 'mirar') {
        const { jpg } = await this.ejecutor.pedir('captura', { app: args.app })
        this.registrar(accion, args, 'hecho')
        return { content: [{ type: 'image', data: jpg, mimeType: 'image/jpeg' }, { type: 'text', text: `Ventana: ${pantalla.ventana}\n` + (pantalla.elementos || []).slice(0, 150).map((e) => `${e.rol.replace(/^AX/, '')} «${e.nombre}» (${e.x},${e.y})`).join('\n') }] }
      }
      await this.ejecutor.pedir(accion, args)
      this.registrar(accion, args, 'hecho')
      return { content: [{ type: 'text', text: 'Hecho. Usa «mirar» para comprobar el resultado.' }] }
    } catch (e) { return negar(String(e.message || e)) }
  }

  servidor() {
    const app = z.string().describe('Identificador de la app (p. ej. com.apple.TextEdit)')
    return createSdkMcpServer({
      name: 'computador', version: '1.0.0',
      tools: [
        tool('apps', 'Apps abiertas y cuáles tienen permiso', {}, async () => {
          const { activo, apps } = this.config()
          const r = await this.ejecutor.pedir('apps')
          return { content: [{ type: 'text', text: JSON.stringify({ activo, conPermiso: apps, abiertas: r.apps.filter((a) => !appVetada(a.id)) }) }] }
        }),
        tool('mirar', 'Captura y elementos de la ventana de una app permitida', { app }, (a) => this.actuar('mirar', a)),
        tool('clic', 'Clic en un punto de la ventana (coordenadas de «mirar»)', { app, x: z.number(), y: z.number() }, (a) => this.actuar('clic', a)),
        tool('escribir', 'Escribir texto donde está el cursor', { app, texto: z.string().max(2000) }, (a) => this.actuar('escribir', a)),
        tool('tecla', 'Pulsar una tecla: enter, tab, escape, borrar, flechas, cmd+a/c/f/s/z', { app, tecla: z.string() }, (a) => this.actuar('tecla', a)),
      ],
    })
  }
}
