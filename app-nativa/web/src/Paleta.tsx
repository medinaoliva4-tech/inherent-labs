// Paleta ⌘K con cmdk: se abre sobre «Buscar cualquier cosa». Solo ofrece lo que la persona puede ver
// (el nativo manda el contexto con las mismas reglas que la barra lateral).
import { Command } from 'cmdk'
import { AnimatePresence, motion } from 'motion/react'
import NumberFlow from '@number-flow/react'
import { Separator } from '@base-ui/react/separator'
import { cva } from 'class-variance-authority'
import clsx from 'clsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from './almacen'
import { enviar } from './puente'
import { remedir } from './zonas'
import { Icono } from './Iconos'

const fila = cva('fila', { variants: { tono: { normal: '', hecha: 'fila-hecha' } }, defaultVariants: { tono: 'normal' } })


export function Paleta() {
  const { contexto, paletaAbierta } = useApp()
  const [busqueda, setBusqueda] = useState('')
  const [visibles, setVisibles] = useState(0)
  const entrada = useRef<HTMLInputElement>(null)
  const lista = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (paletaAbierta) { setBusqueda(''); setTimeout(() => entrada.current?.focus(), 30) }
    remedir(600)
  }, [paletaAbierta])

  // Cuenta lo que queda visible tras filtrar (NumberFlow lo anima).
  useEffect(() => {
    const t = setTimeout(() => setVisibles(lista.current?.querySelectorAll('[cmdk-item]').length ?? 0), 0)
    return () => clearTimeout(t)
  }, [busqueda, contexto, paletaAbierta])

  const grupos = useMemo(() => {
    const g = new Map<string, typeof contexto.paginas>()
    contexto.paginas.forEach((p) => g.set(p.grupo, [...(g.get(p.grupo) ?? []), p]))
    return [...g.entries()]
  }, [contexto])

  const cerrar = () => enviar({ tipo: 'cerrarPaleta' })

  return (
    <AnimatePresence onExitComplete={() => remedir(100)}>
      {paletaAbierta && (
        <motion.div
          key="paleta"
          className="paleta"
          data-zona="paleta"
          data-vidrio="si"
          data-radio="18"
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.98 }}
          transition={{ type: 'spring', duration: 0.34, bounce: 0.14 }}
          onAnimationComplete={() => remedir(60)}
        >
          <Command label="Buscar cualquier cosa" loop onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); cerrar() } }}>
            <div className="entrada">
              <span className="lupa" aria-hidden><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="8.5" cy="8.5" r="5.5" /><path d="m13 13 4 4" /></svg></span>
              <Command.Input ref={entrada} value={busqueda} onValueChange={setBusqueda} placeholder="Buscar cualquier cosa" />
              <kbd>esc</kbd>
            </div>
            <Separator className="separador" />
            <Command.List ref={lista}>
              <Command.Empty>Nada con «{busqueda}». Prueba con una página, un workspace o una tarea.</Command.Empty>
              {grupos.map(([grupo, paginas]) => (
                <Command.Group key={grupo} heading={grupo === 'General' ? 'Ir a' : grupo}>
                  {paginas.map((p) => (
                    <Command.Item key={p.id} value={`${p.titulo} ${grupo}`} onSelect={() => enviar({ tipo: 'navegar', id: p.id })} className={fila()}>
                      <span className="icono"><Icono nombre={p.icono} /></span>{p.titulo}
                    </Command.Item>
                  ))}
                </Command.Group>
              ))}
              {contexto.tareas.length > 0 && (
                <Command.Group heading="Tareas de hoy">
                  {contexto.tareas.map((t) => (
                    <Command.Item key={t.id} value={`tarea ${t.titulo} ${t.origen}`} onSelect={() => enviar({ tipo: 'accion', nombre: 'tarea', valor: t.id })} className={fila({ tono: t.hecha ? 'hecha' : 'normal' })}>
                      <span className={clsx('casilla', t.hecha && 'casilla-hecha')}>{t.hecha ? '✓' : ''}</span>{t.titulo}
                      <span className="pista">{t.hecha ? 'Hecha · Enter la reabre' : t.origen}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {contexto.espacios.length > 1 && (
                <Command.Group heading="Workspaces">
                  {contexto.espacios.map((e) => (
                    <Command.Item key={e.id} value={`workspace ${e.titulo}`} onSelect={() => enviar({ tipo: 'accion', nombre: 'espacio', valor: e.id })} className={fila()}>
                      <span className="icono"><Icono nombre="empresa" /></span>{e.titulo}
                      <span className="pista">{e.titulo === contexto.espacio ? 'Actual' : 'Cambiar'}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              <Command.Group heading="Acciones">
                <Command.Item value="agregar widget galería" onSelect={() => enviar({ tipo: 'accion', nombre: 'galeria' })} className={fila()}><span className="icono"><Icono nombre="mas" /></span>Agregar widget</Command.Item>
                <Command.Item value="editar widgets ordenar quitar" onSelect={() => enviar({ tipo: 'accion', nombre: 'editar' })} className={fila()}><span className="icono"><Icono nombre="lapiz" /></span>Editar widgets<span className="pista">⌘E</span></Command.Item>
                <Command.Item value="chat interface agente" onSelect={() => enviar({ tipo: 'accion', nombre: 'workspace', valor: 'chat' })} className={fila()}><span className="icono"><Icono nombre="chat" /></span>Abrir Chat Interface<span className="pista">⌘2</span></Command.Item>
              </Command.Group>
            </Command.List>
            <div className="pie">
              <span><NumberFlow value={visibles} /> resultados · {contexto.espacio}</span>
              <span><kbd>↑</kbd><kbd>↓</kbd> moverse · <kbd>↵</kbd> abrir</span>
            </div>
          </Command>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
