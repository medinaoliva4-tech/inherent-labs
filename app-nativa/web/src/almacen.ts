import { create } from 'zustand'

export type PaginaWeb = { id: string; titulo: string; grupo: string; icono: string }
export type Contexto = {
  persona: string
  espacio: string
  paginas: PaginaWeb[]
  espacios: { id: string; titulo: string }[]
  tareas: { id: string; titulo: string; origen: string; hecha: string }[]
}

type Estado = {
  contexto: Contexto
  paletaAbierta: boolean
  ponerContexto: (c: Contexto) => void
  abrirPaleta: (v: boolean) => void
}

export const useApp = create<Estado>((set) => ({
  contexto: { persona: '', espacio: '', paginas: [], espacios: [], tareas: [] },
  paletaAbierta: false,
  ponerContexto: (contexto) => set({ contexto }),
  abrirPaleta: (paletaAbierta) => set({ paletaAbierta }),
}))
