// Qué página del Chat Interface se ve. La barra lateral nativa y la propia web pueden cambiarla.
import { create } from 'zustand'
import { enviar } from './puente'

export type Pagina = 'chat' | 'proyectos' | 'proyecto' | 'biblioteca' | 'programadas' | 'artefactos' | 'conexiones'
export type Foco = { cliente?: string; ruta?: string; doc?: string }

export const useNav = create<{ pagina: Pagina; foco: Foco }>(() => ({ pagina: 'chat', foco: {} }))

/** `avisar` en falso cuando es la barra nativa la que pide el cambio. */
export function ir(pagina: Pagina, foco: Foco = {}, avisar = true) {
  useNav.setState({ pagina, foco })
  const donde = pagina === 'biblioteca' ? foco.doc : pagina === 'proyecto' ? foco.cliente : ''
  if (avisar) enviar({ tipo: 'navegar', id: `vista:${pagina}${donde ? `|${donde}` : ''}` })
}
