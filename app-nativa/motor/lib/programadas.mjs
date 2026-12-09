// Tareas programadas: corren solas mientras la app está abierta; si estaba cerrada a la hora, corren al abrir.
// Cada ejecución es una conversación normal (queda en Recientes). Nada que pida permiso se ejecuta sin la persona.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

/** Próxima vez que toca, estrictamente después de `desde`. cadencia: diaria | habiles | semanal | una. */
export function proxima({ cadencia, hora = '08:00', dia = 1, fecha, minutos }, desde = new Date()) {
  if (cadencia === 'cada') return desde.getTime() + Math.max(60, Number(minutos || 60)) * 60000
  const [h, m] = String(hora).split(':').map(Number)
  if (cadencia === 'una') {
    const d = new Date(`${fecha}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`)
    return d > desde ? d.getTime() : null
  }
  const d = new Date(desde)
  d.setHours(h, m, 0, 0)
  for (let i = 0; i < 9; i++) {
    const sirve = cadencia === 'diaria' || (cadencia === 'habiles' && d.getDay() >= 1 && d.getDay() <= 5) || (cadencia === 'semanal' && d.getDay() === Number(dia))
    if (d > desde && sirve) return d.getTime()
    d.setDate(d.getDate() + 1)
  }
  return null
}

export class Programadas {
  constructor(carpeta, ejecutar) {
    this.archivo = path.join(carpeta, 'programadas.json')
    this.ejecutar = ejecutar
    try { this.lista = JSON.parse(fs.readFileSync(this.archivo, 'utf8')) } catch { this.lista = [] }
    this.corriendo = new Set()
  }

  escribir() { fs.writeFileSync(this.archivo, JSON.stringify(this.lista, null, 1)) }
  vista() { return this.lista.map((t) => ({ ...t, corriendo: this.corriendo.has(t.id) })) }

  guardar(t) {
    const nombre = String(t.nombre || '').trim().slice(0, 80), instruccion = String(t.instruccion || '').trim().slice(0, 8000)
    if (!nombre || !instruccion) throw new Error('Ponle nombre y qué debe hacer')
    if (!['diaria', 'habiles', 'semanal', 'una', 'cada'].includes(t.cadencia) || !/^\d{2}:\d{2}$/.test(t.hora || '')) throw new Error('Elige cuándo')
    const limpio = { id: t.id || crypto.randomUUID(), nombre, instruccion, cadencia: t.cadencia, hora: t.hora, dia: Number(t.dia ?? 1), fecha: t.fecha || null,
      minutos: t.cadencia === 'cada' ? Math.max(60, Number(t.minutos || 60)) : null, empleado: t.empleado || null, creadaPor: t.creadaPor || 'persona',
      cliente: t.cliente || null, activa: t.activa !== false }
    const i = this.lista.findIndex((x) => x.id === limpio.id)
    const completo = { corridas: [], ...(i >= 0 ? this.lista[i] : {}), ...limpio, siguiente: limpio.activa ? proxima(limpio) : null }
    if (i >= 0) this.lista[i] = completo; else this.lista.unshift(completo)
    this.escribir()
    return completo
  }

  borrar(id) { this.lista = this.lista.filter((t) => t.id !== id); this.escribir() }

  async correr(id) {
    const t = this.lista.find((x) => x.id === id)
    if (!t) throw new Error('No existe esa tarea')
    if (this.corriendo.has(id)) return null
    this.corriendo.add(id)
    t.siguiente = t.activa && t.cadencia !== 'una' ? proxima(t) : null
    this.escribir()
    try {
      await this.ejecutar(t, (sesion) => { t.corridas = [{ sesion, ts: Date.now() }, ...(t.corridas || [])].slice(0, 10); this.escribir() })
    } finally { this.corriendo.delete(id) }
    return t
  }

  /** Lo que ya tocaba. Se llama al arrancar y cada medio minuto. */
  async revisar(ahora = Date.now()) {
    for (const t of this.lista.filter((t) => t.activa && t.siguiente && t.siguiente <= ahora)) await this.correr(t.id).catch(() => {})
  }
}
