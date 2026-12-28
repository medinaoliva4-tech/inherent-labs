import { create } from 'zustand'
import { motor, type Config } from './puente'

export type Bloque = { inicioAntes: number; inicioDespues: number; lineas: string[] }
export type Paso = { id: string; nombre: string; entrada: any; estado: 'corriendo' | 'ok' | 'error'; resultado?: string; agente?: string | null }
export type Tarea = { id: string; titulo: string; activo?: string; estado: string }
export type Item =
  | { k: 'usuario'; id: string; n: number; texto: string; menciones?: any[]; adjuntos?: { nombre: string; imagen?: string }[] }
  | { k: 'respuesta'; id: string; texto: string; agente?: string | null; modelo?: string; vivo: boolean }
  | { k: 'pensamiento'; id: string; texto: string; vivo: boolean; t0: number; ms?: number }
  | { k: 'pasos'; id: string; pasos: Paso[] }
  | { k: 'comando'; id: string; comando: string; descripcion?: string; salida: string; estado: 'espera' | 'corriendo' | 'ok' | 'error' | 'cancelado'; ms?: number; codigo?: number; t0?: number }
  | { k: 'tareas'; id: string; lista: Tarea[] }
  | { k: 'peticion'; id: string; e: any; resuelta?: any }
  | { k: 'aviso'; id: string; texto: string; tono: 'info' | 'error' | 'respaldo' | 'memoria'; donde?: string }
  | { k: 'fin'; id: string; texto: string }
/** El motivo de un respaldo en palabras, sin volcar el error técnico. */
function corto(m: string) {
  if (/cr[eé]ditos|saldo|402/i.test(m)) return 'no tiene créditos'
  if (/429|límite|cuota|esperar/i.test(m)) return 'llegó a su límite'
  if (/lento|a tiempo|sin responder|demasiado/i.test(m)) return 'tardó demasiado'
  return 'no respondió'
}
export type VistaPrevia = { codigo: string; lenguaje: string }

export type Modelo = { ref: string; nombre: string; proveedor: string; prov: string; frontier: boolean; grupo: string; esfuerzo: boolean; vision: boolean }
export type Proveedor = { id: string; nombre: string; grupo: string; formato: string; base: string; pideBase: boolean; llaveUrl: string; sinLlave: boolean; tieneLlave: boolean; activo: boolean; listo: boolean; modelos: string[] }
export type Cambio = { ruta: string; nuevo: boolean; borrado: boolean; mas: number; menos: number; bloques: Bloque[] }
export type Archivo = { ruta: string; nombre: string; carpeta: boolean; nivel: number; mtime?: number }

type Estado = {
  vista: 'chat' | 'ajustes' | 'biblioteca-os'
  persona: string
  cuenta: string
  rol: string
  nombre: string
  equipo: { nombre: string; rol: string }[]
  privado: boolean
  /** Chat «sin censura» (solo si el CEO lo habilitó para ti; lo confirma el servidor al empezar). */
  sinCensura: boolean
  /** Este chat puede usar el computador (si está encendido en Ajustes). */
  computador: boolean
  proyecto: { ruta: string; nombre: string; cliente?: string } | null
  proyectos: { ruta: string; nombre: string; cliente?: string }[]
  cliente: string | null
  avisoSelectores: boolean
  sesion: string | null
  titulo: string
  items: Item[]
  ocupada: boolean
  modelo: string
  modeloActual: string
  esfuerzo: string
  modo: 'automatico' | 'preguntar' | 'construir' | 'planear'
  uso: { costo: number; entrada: number; salida: number }
  cambios: Cambio[]
  archivos: Archivo[]
  agentes: { nombre: string; descripcion: string }[]
  skills: { nombre: string; descripcion: string }[]
  proveedores: Proveedor[]
  modelos: Modelo[]
  config: Config | null
  motorVivo: boolean
  /** Texto que una sugerencia deja en el compositor. */
  borrador: string
  previa: VistaPrevia | null
  panel: 'ninguno' | 'archivos' | 'cambios'
  set: (p: Partial<Estado>) => void
  abrir: (sesion: string | null, proyecto: { ruta: string; nombre: string; cliente?: string } | null) => Promise<void>
  evento: (e: any, reproduciendo?: boolean) => void
  cargarProyecto: () => Promise<void>
}

const rid = () => Math.random().toString(36).slice(2)

export const useChat = create<Estado>((set, get) => ({
  vista: (['ajustes', 'biblioteca-os'] as const).find((v) => v === new URLSearchParams(location.search).get('vista')) || 'chat', persona: '', cuenta: 'real', rol: 'ceo', nombre: '', equipo: [], privado: false, sinCensura: false, computador: false, proyecto: null, proyectos: [], cliente: null, avisoSelectores: false, sesion: null, titulo: '', items: [], ocupada: false,
  modelo: 'auto', modeloActual: '', esfuerzo: 'medium', modo: 'automatico', uso: { costo: 0, entrada: 0, salida: 0 },
  cambios: [], archivos: [], agentes: [], skills: [], proveedores: [], modelos: [], config: null, motorVivo: false, panel: 'ninguno', borrador: '', previa: null,
  set: (p) => set(p),

  async abrir(sesion, proyecto) {
    set({ sesion, proyecto, previa: null, items: [], cambios: [], ocupada: false, titulo: '', uso: { costo: 0, entrada: 0, salida: 0 } })
    if (proyecto) get().cargarProyecto()
    if (!sesion) {
      const c = get().config
      set({ modelo: c?.modeloPorDefecto || 'auto', esfuerzo: c?.esfuerzoPorDefecto || 'medium', modo: 'automatico', avisoSelectores: false })
      return
    }
    try {
      const r = await motor('sesion.abrir', { id: sesion })
      if (get().sesion !== sesion) return
      set({ cliente: r.sesion.cliente || null, titulo: r.sesion.titulo || '', modelo: r.sesion.modelo || 'auto', esfuerzo: r.sesion.esfuerzo || 'medium', modo: r.sesion.modo || 'construir', ocupada: r.ocupada, cambios: r.cambios,
        uso: { costo: r.sesion.costo, entrada: r.sesion.entrada, salida: r.sesion.salida } })
      const vivas = new Set((r.pendientes || []).map((p: any) => p.peticion))
      for (const e of r.eventos) get().evento(e, true)
      // Peticiones que quedaron sin respuesta cuando se cerró el motor ya no se pueden contestar.
      set((s) => ({ items: s.items.map((it) => (it.k === 'peticion' && !it.resuelta && !vivas.has(it.e.peticion) ? { ...it, resuelta: { decision: 'expirada' } } : it)) }))
    } catch (e) {
      get().evento({ tipo: 'error', texto: String((e as Error).message) })
    }
  },

  async cargarProyecto() {
    const p = get().proyecto
    if (!p) return
    try {
      const [a, g] = await Promise.all([motor('proyecto.arbol', { carpeta: p.ruta }), motor('proyecto.agentes', { carpeta: p.ruta })])
      set({ archivos: a.archivos, agentes: g.agentes, skills: g.skills })
    } catch {}
  },

  evento(e, reproduciendo = false) {
    set((s) => {
      const items = [...s.items]
      const ultimo = items[items.length - 1]
      const buscar = (k: Item['k'], id: string) => items.findIndex((x) => x.k === k && x.id === id)
      const pasos = () => {
        if (ultimo?.k === 'pasos') return ultimo
        const nuevo: Item = { k: 'pasos', id: rid(), pasos: [] }
        items.push(nuevo)
        return nuevo
      }
      let extra: Partial<Estado> = {}
      switch (e.tipo) {
        case 'usuario': items.push({ k: 'usuario', id: rid(), n: items.filter((x) => x.k === 'usuario').length, texto: e.texto, menciones: e.menciones, adjuntos: e.adjuntos }); extra = { ocupada: !reproduciendo, titulo: s.titulo || e.texto.slice(0, 60) }; break
        case 'modelo':
          extra = { modeloActual: e.nombre }
          if (e.respaldo) items.push({ k: 'aviso', id: rid(), tono: 'respaldo', texto: `Sigue ${e.nombre}${e.motivo ? ': el anterior ' + corto(String(e.motivo)) : ''}` })
          break
        case 'pensando': {
          const i = buscar('pensamiento', e.id)
          if (i >= 0) items[i] = { ...(items[i] as any), texto: (items[i] as any).texto + e.texto }
          else items.push({ k: 'pensamiento', id: e.id, texto: e.texto, vivo: true, t0: Date.now() })
          break
        }
        case 'pensamiento': {
          const i = buscar('pensamiento', e.id)
          if (i >= 0) { const p = items[i] as any; items[i] = { ...p, texto: e.texto, vivo: false, ms: p.ms ?? Date.now() - p.t0 } }
          else items.push({ k: 'pensamiento', id: e.id, texto: e.texto, vivo: false, t0: 0 })
          break
        }
        case 'delta': {
          const clave = e.id + (e.agente || '')
          const i = buscar('respuesta', clave)
          if (i >= 0) items[i] = { ...(items[i] as any), texto: (items[i] as any).texto + e.texto }
          else items.push({ k: 'respuesta', id: clave, texto: e.texto, agente: e.agente, modelo: s.modeloActual, vivo: true })
          const j = buscar('pensamiento', e.id)
          if (j >= 0 && (items[j] as any).vivo) { const p = items[j] as any; items[j] = { ...p, vivo: false, ms: Date.now() - p.t0 } }
          break
        }
        case 'texto': {
          const clave = e.id + (e.agente || '')
          const i = buscar('respuesta', clave)
          const it: Item = { k: 'respuesta', id: clave, texto: e.texto, agente: e.agente, modelo: e.modelo || s.modeloActual, vivo: false }
          if (i >= 0) items[i] = it; else items.push(it)
          break
        }
        case 'herramienta': {
          if (['AskUserQuestion', 'ExitPlanMode', 'TodoWrite', 'TaskCreate', 'TaskUpdate', 'TaskList'].includes(e.nombre)) break
          if (e.nombre === 'mcp__terminal__bash') {
            const i = buscar('comando', e.id)
            if (i < 0) items.push({ k: 'comando', id: e.id, comando: e.entrada?.command || '', descripcion: e.entrada?.description, salida: '', estado: 'espera' })
            break
          }
          pasos().pasos.push({ id: e.id, nombre: e.nombre, entrada: e.entrada, estado: 'corriendo', agente: e.agente })
          break
        }
        case 'resultado': {
          for (let i = items.length - 1; i >= 0; i--) {
            const it = items[i]
            if (it.k === 'pasos') {
              const j = it.pasos.findIndex((p) => p.id === e.id)
              if (j >= 0) { const ps = [...it.pasos]; ps[j] = { ...ps[j], estado: e.error ? 'error' : 'ok', resultado: e.texto }; items[i] = { ...it, pasos: ps }; break }
            }
            if (it.k === 'comando' && it.id === e.id) {
              items[i] = { ...it, estado: it.estado === 'cancelado' ? 'cancelado' : e.error ? 'error' : 'ok', salida: it.salida || e.texto }
              break
            }
          }
          break
        }
        case 'terminal.salida': {
          const i = buscar('comando', e.id)
          if (i >= 0) { const c = items[i] as any; items[i] = { ...c, estado: 'corriendo', t0: c.t0 || Date.now(), salida: (c.salida + e.texto).slice(-60000) } }
          break
        }
        case 'terminal.fin': {
          const i = buscar('comando', e.id)
          if (i >= 0) items[i] = { ...(items[i] as any), estado: e.cancelado ? 'cancelado' : e.codigo === 0 ? 'ok' : 'error', ms: e.ms, codigo: e.codigo }
          break
        }
        case 'tareas': {
          let i = -1
          for (let j = items.length - 1; j >= 0; j--) if (items[j].k === 'tareas') { i = j; break }
          if (i >= 0) items[i] = { ...(items[i] as any), lista: e.lista }
          else items.push({ k: 'tareas', id: rid(), lista: e.lista })
          break
        }
        case 'permiso': case 'pregunta': case 'plan': case 'propuesta':
          items.push({ k: 'peticion', id: e.peticion, e })
          if (e.tipo === 'permiso' && e.clase === 'comando') {
            // La salida del comando va después de su permiso.
            const i = buscar('comando', e.toolUseID)
            const c = i >= 0 ? items.splice(i, 1)[0] : { k: 'comando', id: e.toolUseID, comando: e.comando, descripcion: e.titulo, salida: '', estado: 'espera' }
            items.push(c as Item)
          }
          break
        case 'decision': {
          const i = buscar('peticion', e.peticion)
          if (i >= 0) items[i] = { ...(items[i] as any), resuelta: e }
          break
        }
        case 'titulo': extra = { titulo: e.titulo }; break
        case 'memoria': items.push({ k: 'aviso', id: rid(), tono: 'memoria', texto: e.nuevos.join(' · '), donde: e.donde }); break
        case 'cambios': extra = { cambios: e.lista }; break
        case 'modo': extra = { modo: e.modo }; break
        case 'error': items.push({ k: 'aviso', id: rid(), tono: 'error', texto: e.texto }); break
        case 'privado': items.push({ k: 'aviso', id: rid(), tono: 'info', texto: e.motivo }); extra = { privado: true }; break
        case 'cancelado': items.push({ k: 'aviso', id: rid(), tono: 'info', texto: 'Detenido.' }); break
        case 'fin': {
          if (e.error && !(e.entrada + e.salida)) break // intento fallido: ya lo dice el aviso del respaldo
          const seg = (e.ms / 1000).toFixed(1).replace('.', ',')
          const tok = e.entrada + e.salida > 999 ? `${((e.entrada + e.salida) / 1000).toFixed(1).replace('.', ',')} k` : `${e.entrada + e.salida}`
          items.push({ k: 'fin', id: rid(), texto: `${s.modeloActual || 'Modelo'} · ${seg} s · ${tok} tokens${e.costo != null ? ` · US$${e.costo.toFixed(4)}` : ''}` })
          extra = { uso: e.total }
          break
        }
        case 'listo': extra = { ocupada: false }; break
      }
      return { items, ...extra }
    })
  },
}))

export const nombreModelo = (ref: string, modelos: Modelo[]) => {
  if (!ref || ref === 'auto') return 'Auto'
  if (ref.startsWith('nivel:')) return `Nivel ${ref.slice(6)}`
  const m = modelos.find((x) => x.ref === ref)
  if (m) return m.nombre
  const base = ref.split(':').pop()!.split('/').pop()!
  if (/^claude/i.test(base)) return /opus/i.test(base) ? 'Frontier alto' : /haiku/i.test(base) ? 'Frontier rápido' : 'Frontier medio'
  return ref.split(':').pop()!.split('/').pop()!.replace(/^cp-/, '').replace(/-/g, ' ').replace(/\b(k\d|glm|gpt)/gi, (x) => x.toUpperCase()).replace(/\b[a-z]/g, (x) => x.toUpperCase())
}
export const ESFUERZOS: [string, string][] = [['low', 'Bajo'], ['medium', 'Medio'], ['high', 'Alto'], ['max', 'Máx']]
export const nombreEsfuerzo = (e: string) => ESFUERZOS.find((x) => x[0] === e)?.[1] || 'Medio'
