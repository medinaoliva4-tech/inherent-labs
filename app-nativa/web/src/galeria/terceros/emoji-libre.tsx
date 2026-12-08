// Sustituto de «react-apple-emojis» para la galería: las imágenes de Apple no son libres y vienen de la red.
// Dibuja el emoji del sistema a partir del código del nombre de archivo («..._1f970.png»).
import { createContext, useContext, type ReactNode } from 'react'
export type EmojiData = { baseUrl: string; emojis: Record<string, string> }
const Ctx = createContext<EmojiData | null>(null)
export function EmojiProvider({ data, children }: { data: EmojiData; children: ReactNode }) { return <Ctx.Provider value={data}>{children}</Ctx.Provider> }
export function Emoji({ name, width = 24, className }: { name: string; width?: number; height?: number; draggable?: boolean; className?: string }) {
  const d = useContext(Ctx)
  const hex = d?.emojis[name]?.match(/_([0-9a-f-]+)\.png$/)?.[1] ?? '2753'
  const ch = String.fromCodePoint(...hex.split('-').map((h) => parseInt(h, 16)))
  return <span className={className} style={{ fontSize: width * 0.9, lineHeight: 1, display: 'inline-block', width, textAlign: 'center' }}>{ch}</span>
}
