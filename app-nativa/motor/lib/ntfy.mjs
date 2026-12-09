// Avisos al celular por ntfy (gratis, push real con la app ntfy). El aviso sale del motor del Mac.
// Privacidad: el tema es un secreto largo (quien lo conozca puede leer los avisos), y por defecto el texto es
// genérico («Sofía tiene un aviso»): el detalle se lee dentro de Inherent labs, no en un servicio de terceros.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const SERVIDOR = 'https://ntfy.sh'
const MAX_DIA = 40            // el plan gratis de ntfy.sh permite 250/día; aquí somos mucho más prudentes
const MODOS = ['generico', 'completo']

export class Avisos {
  constructor(carpeta, http = (url, init) => fetch(url, init)) {
    this.archivo = path.join(carpeta, 'ntfy.json')
    this.http = http
    this.d = { activo: false, tema: '', detalle: 'generico' }
    this.hoy = { dia: '', n: 0 }
    try { Object.assign(this.d, JSON.parse(fs.readFileSync(this.archivo, 'utf8'))) } catch {}
  }

  estado() { return { activo: !!this.d.activo, tema: this.d.tema, detalle: this.d.detalle, servidor: SERVIDOR, hoy: this.hoy.n } }

  configurar({ activo, detalle, nuevoTema } = {}) {
    if (detalle !== undefined) { if (!MODOS.includes(detalle)) throw new Error('detalle no válido'); this.d.detalle = detalle }
    if (nuevoTema || (activo && !this.d.tema)) this.d.tema = 'inherent-' + crypto.randomBytes(18).toString('base64url')
    if (activo !== undefined) this.d.activo = !!activo
    fs.mkdirSync(path.dirname(this.archivo), { recursive: true })
    fs.writeFileSync(this.archivo, JSON.stringify(this.d), { mode: 0o600 })
    return this.estado()
  }

  /** Manda un aviso. Nunca lanza: un fallo de red no debe romper al empleado. Devuelve {ok, motivo}. */
  async enviar({ nombre, texto, urgente = false, prueba = false }) {
    if (!this.d.activo || !this.d.tema) return { ok: false, motivo: 'apagado' }
    const dia = new Date().toISOString().slice(0, 10)
    if (this.hoy.dia !== dia) this.hoy = { dia, n: 0 }
    if (this.hoy.n >= MAX_DIA) return { ok: false, motivo: 'tope diario' }
    const completo = this.d.detalle === 'completo'
    const cuerpo = prueba ? 'Prueba: los avisos de Inherent labs llegan a este teléfono.'
      : completo ? String(texto || '').slice(0, 240)
      : `${nombre || 'Un empleado'} tiene ${urgente ? 'un aviso urgente' : 'un aviso'}. Ábrelo en Inherent labs.`
    try {
      const r = await this.http(SERVIDOR, {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({ topic: this.d.tema, title: prueba ? 'Inherent labs' : (completo ? nombre : 'Inherent labs') || 'Inherent labs', message: cuerpo, priority: urgente ? 4 : 3, tags: [urgente ? 'warning' : 'bell'] }),
      })
      if (!r.ok) return { ok: false, motivo: `ntfy respondió ${r.status}` }
      this.hoy.n++
      return { ok: true }
    } catch (e) { return { ok: false, motivo: String(e.message || e).slice(0, 80) } }
  }
}
