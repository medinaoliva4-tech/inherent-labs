// Conversación por voz. El audio lo maneja la app (micrófono y altavoz nativos); aquí solo se ve.
import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { escuchar, enviar } from './puente'

export function Voz() {
  const [v, setV] = useState<{ estado: string; yo?: string; ia?: string; nivel?: number; error?: string } | null>(null)
  useEffect(() => { const quitar = escuchar((m) => { if (m.tipo === 'voz') setV((x) => (m.estado === 'cerrada' && !m.error ? null : { ...x, ...(m as any) })) }); return () => { quitar() } }, [])
  const colgar = () => { enviar({ tipo: 'voz', activo: false }); setV(null) }
  useEffect(() => { if (!v) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') colgar() }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [!!v])
  const texto = { conectando: 'Conectando…', escuchando: 'Te escucho', hablando: 'Hablando', cerrada: 'Se cortó' }[v?.estado || 'conectando']
  return (
    <AnimatePresence>
      {v && (
        <motion.div className="voz-capa" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className={`voz-orbe ${v.estado}`} style={{ transform: `scale(${1 + Math.min(0.35, (v.nivel || 0) * 1.4)})` }} />
          <div className="voz-estado">{v.error || texto}</div>
          <div className="voz-texto">{v.estado === 'hablando' ? v.ia : v.yo || v.ia}</div>
          <button className="boton contorno" onClick={colgar}>Terminar</button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
