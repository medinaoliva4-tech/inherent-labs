// Puente con la app nativa. Un solo canal («inherent») y tipos de una lista cerrada:
// el nativo descarta cualquier otro tipo y todo lo que no venga del marco principal.
import { toast } from 'sonner'
import { useApp, type Contexto } from './almacen'

type Saliente =
  | { tipo: 'listo' }
  | { tipo: 'zonas'; zonas: Zona[] }
  | { tipo: 'navegar'; id: string }
  | { tipo: 'cerrarPaleta' }
  | { tipo: 'accion'; nombre: string; valor?: string }
  | { tipo: 'registro'; texto: string }

export type Zona = { id: string; x: number; y: number; w: number; h: number; r: number; vidrio: boolean }

type Entrante =
  | ({ tipo: 'contexto' } & Contexto)
  | { tipo: 'paleta'; abierta: boolean }
  | { tipo: 'acento'; valor: string }
  | { tipo: 'aviso'; titulo: string; detalle?: string; deshacer?: string }

declare global {
  interface Window {
    webkit?: { messageHandlers?: { inherent?: { postMessage: (m: unknown) => void } } }
    inherent?: { recibir: (m: Entrante) => void }
  }
}

export function enviar(m: Saliente) {
  window.webkit?.messageHandlers?.inherent?.postMessage(m)
}

export function instalarPuente() {
  window.inherent = {
    recibir(m) {
      switch (m.tipo) {
        case 'contexto': {
          const { tipo: _t, ...ctx } = m
          useApp.getState().ponerContexto(ctx)
          break
        }
        case 'paleta':
          useApp.getState().abrirPaleta(m.abierta)
          break
        case 'acento':
          document.documentElement.dataset.acento = m.valor || 'azul'
          break
        case 'aviso':
          toast(m.titulo, {
            description: m.detalle || undefined,
            action: m.deshacer ? { label: 'Deshacer', onClick: () => enviar({ tipo: 'accion', nombre: 'deshacer', valor: m.deshacer }) } : undefined,
          })
          break
      }
    },
  }
  enviar({ tipo: 'listo' })
}
