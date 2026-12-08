// Puente de la superficie del chat con la app nativa. Mismas reglas que la paleta: un solo canal,
// tipos de una lista cerrada, solo el marco principal. La web nunca ve llaves: se piden en una hoja nativa.
export type Saliente =
  | { tipo: 'listo' }
  | { tipo: 'motor'; rid: number; comando: string; datos: Record<string, unknown> }
  | { tipo: 'config.guardar'; config: Config }
  | { tipo: 'llave.pedir'; cuenta: string; titulo: string; detalle?: string }
  | { tipo: 'llave.borrar'; cuenta: string }
  | { tipo: 'carpeta.elegir' }
  | { tipo: 'proyecto.nuevo'; cliente: string; nombre: string }
  | { tipo: 'contexto.abrir'; cliente?: string; ruta?: string; general?: 'EMPRESA' | 'PERSONAL' }
  | { tipo: 'guardar.archivo'; nombre: string; texto: string }
  | { tipo: 'terminal'; abrir: boolean }
  | { tipo: 'navegar'; id: string }
  | { tipo: 'cuenta.cambiar'; id: string }
  | { tipo: 'abrir.archivo'; ruta: string }
  | { tipo: 'registro'; texto: string }
  | { tipo: 'dictado'; activo: boolean }
  | { tipo: 'voz'; activo: boolean; sesion?: string | null; cliente?: string | null; privado?: boolean }
  | { tipo: 'cuenta.abrirTerminal'; comando: string }
  | { tipo: 'enlace.abrir'; url: string }
  | { tipo: 'biblioteca.importar' }
  | { tipo: 'acento'; valor: string }

export type ProveedorConf = { id: string; base?: string; modelos?: string[]; activo: boolean }
export type ServidorMcp = {
  nombre: string; tipo: 'stdio' | 'http'; comando?: string; args?: string[]; url?: string; activo: boolean
  permisos?: Record<string, 'permitir' | 'preguntar' | 'negar'>; secretos?: string[]; herramientas?: { nombre: string; descripcion: string }[]
  estado?: string; error?: string
}
export type Config = {
  proveedores: ProveedorConf[]
  niveles: { alto: string[]; medio: string[]; bajo: string[] }
  mcp: ServidorMcp[]
  modeloPorDefecto: string
  esfuerzoPorDefecto: string
  clientes?: string[]
  /** Memoria automática (encendida si no se dice otra cosa). */
  memoria?: boolean
  /** Capas y marcas de datos privados (Ajustes › IA y datos); el motor las aplica. */
  ia?: { capas: Record<string, string[]>; privado: Record<string, boolean> }
  /** Uso del computador: apagado salvo que se encienda, y solo en las apps marcadas. */
  computador?: { activo: boolean; apps: string[] }
}

// La ventana tiene el canal de WebKit; se tipa aquí sin chocar con la paleta.
const w = window as unknown as { webkit?: { messageHandlers?: { inherent?: { postMessage: (m: unknown) => void } } }; inherent?: { recibir: (m: Record<string, any>) => void } }

export function enviar(m: Saliente) {
  w.webkit?.messageHandlers?.inherent?.postMessage(m)
}

let n = 0
const esperando = new Map<number, { res: (d: any) => void; rej: (e: Error) => void }>()

/** Pide algo al motor (la app filtra qué comandos se permiten desde la web). */
export function motor<T = any>(comando: string, datos: Record<string, unknown> = {}): Promise<T> {
  const rid = ++n
  return new Promise<T>((res, rej) => {
    esperando.set(rid, { res, rej })
    enviar({ tipo: 'motor', rid, comando, datos })
    setTimeout(() => { if (esperando.has(rid)) { esperando.delete(rid); rej(new Error('El motor no respondió')) } }, comando === 'modelos.medir' ? 180000 : comando === 'proveedor.probar' || comando === 'mcp.probar' ? 120000 : 30000)
  })
}

type Oyente = (m: Record<string, any>) => void
const oyentes = new Set<Oyente>()
// Lo que llega antes de que React se suscriba se guarda y se entrega al primer oyente.
const cola: Record<string, any>[] = []
export const escuchar = (f: Oyente) => {
  oyentes.add(f)
  while (cola.length) f(cola.shift()!)
  return () => oyentes.delete(f)
}

export function instalarPuente() {
  w.inherent = {
    recibir(m: Record<string, any>) {
      if (m.tipo === 'respuesta') {
        const w = esperando.get(m.rid as number)
        if (!w) return
        esperando.delete(m.rid as number)
        m.ok ? w.res(m.datos) : w.rej(new Error(String(m.error)))
        return
      }
      if (!oyentes.size) { cola.push(m); return }
      for (const f of oyentes) f(m)
    },
  }
  window.addEventListener('error', (e) => enviar({ tipo: 'registro', texto: `${e.message} · ${e.filename}:${e.lineno}` }))
  enviar({ tipo: 'listo' })
}
