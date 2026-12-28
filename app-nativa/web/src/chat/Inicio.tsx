// Estado de espera (chat nuevo): saludo en serif con la «i» de Inherent, compositor al centro,
// con Cliente y Proyecto en una bandeja debajo y los trabajos frecuentes.
import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { useChat } from './almacen'
import { enviar } from './puente'
import { Compositor } from './Compositor'
import { Ic, IC } from './Tarjetas'
import { saludo, T } from './textos'

/** Marca «i» de Inherent (óvalo con la I partida), redibujada en vector desde diseno/marca/logo-i-ovalo.png. */
export function MarcaI({ alto = 54 }: { alto?: number }) {
  return (
    <svg height={alto} width={(alto * 218) / 280} viewBox="40 83 218 280" fill="none" aria-label="Inherent labs" className="marca-i">
      <ellipse cx="149" cy="223" rx="103" ry="134" stroke="currentColor" strokeWidth="5" />
      <path fill="currentColor" d="M104 125H139V319H102V314C128 291 135 259.4 134 223C135 189.8 128 157 104 140Z" />
      <path fill="currentColor" d="M195 125H160V319H197V314C171 291 164 259.4 165 223C164 189.8 171 157 195 140Z" />
    </svg>
  )
}

/** Trabajos frecuentes de Inherent: dejan el comienzo escrito para completarlo. */
const SUGERENCIAS: [string, string, string][] = [
  ['Propuesta', 'Redacta una propuesta para ', IC.doc],
  ['Calendario', 'Arma el calendario de contenido del próximo mes para ', IC.lista],
  ['Resumir', 'Resume el documento adjunto en puntos y dime qué decisiones pide: ', IC.lupa],
  ['Diseñar', 'Diseña en HTML una pieza para ', IC.destello],
]

export function Inicio() {
  const s = useChat()
  const texto = useMemo(() => saludo(s.persona || ''), [s.persona, s.sesion, s.proyecto?.ruta])
  return (
    <div className="inicio">
      <motion.h1 className="saludo" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <MarcaI /><span>{texto}</span>
      </motion.h1>
      <div className="hogar-compositor">
        <Compositor />
        <Selectores />
      </div>
      <div className="sugerencias">
        {SUGERENCIAS.map(([titulo, texto, icono]) => <button key={titulo} onClick={() => s.set({ borrador: texto })}><Ic d={icono} tam={14} />{titulo}</button>)}
      </div>
      {!s.modelos.length && (
        <div className="acciones-inicio">
          <button className="boton principal solo-mac" onClick={() => enviar({ tipo: 'navegar', id: 'ajustes:modelos' })}>{T.inicio.conectar}</button>
        </div>
      )}
    </div>
  )
}

/** Cliente y Proyecto, opcionales. Cada uno aporta su CONTEXTO.md al chat. */
export function Selectores() {
  const s = useChat()
  const [abierto, setAbierto] = useState<null | 'cliente' | 'proyecto'>(null)
  const [nuevo, setNuevo] = useState('')
  const caja = useRef<HTMLDivElement>(null)
  const clientes = s.config?.clientes || []
  // Proyectos del cliente elegido y carpetas sueltas.
  const proyectos = s.proyectos.filter((p) => !s.cliente || !p.cliente || p.cliente === s.cliente)

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: PointerEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(null) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(null) }
    window.addEventListener('pointerdown', fuera); window.addEventListener('keydown', esc)
    return () => { window.removeEventListener('pointerdown', fuera); window.removeEventListener('keydown', esc) }
  }, [abierto])
  const abrir = (cual: 'cliente' | 'proyecto') => { setNuevo(''); setAbierto(abierto === cual ? null : cual) }

  const elegirCliente = (c: string) => {
    s.set({ cliente: c, avisoSelectores: false, ...(s.proyecto?.cliente && s.proyecto.cliente !== c ? { proyecto: null, archivos: [] } : {}) })
    setAbierto(null)
  }
  const agregarCliente = () => {
    const c = nuevo.trim()
    if (!c || !s.config) return
    const cfg = { ...s.config, clientes: [...new Set([...clientes, c])] }
    s.set({ config: cfg }); enviar({ tipo: 'config.guardar', config: cfg }); elegirCliente(c)
  }
  const elegirProyecto = (p: { ruta: string; nombre: string; cliente?: string }) => {
    if (p.cliente) s.set({ cliente: p.cliente })
    s.set({ avisoSelectores: false })
    if (p.ruta) enviar({ tipo: 'navegar', id: `proyecto:${p.ruta}` })
    else enviar({ tipo: 'proyecto.nuevo', cliente: p.cliente || s.cliente || '', nombre: p.nombre })
    setAbierto(null)
  }
  const crearProyecto = () => {
    const n = nuevo.trim()
    if (!n || !s.cliente) return
    enviar({ tipo: 'proyecto.nuevo', cliente: s.cliente, nombre: n }); setAbierto(null)
  }

  return (
    <div ref={caja} className="selectores">
      <div className="ancla">
        <button className="selector-pildora" onClick={() => abrir('cliente')}>
          <Ic d={IC.persona} tam={14} /><span className="tenue">{T.selector.cliente}</span><span>{s.cliente || 'Elegir'}</span>
        </button>
        {abierto === 'cliente' && (
          <div className="menu-flotante menu-selector">
            {clientes.map((c) => <button key={c} className={`fila-menu ${s.cliente === c ? 'sel' : ''}`} onClick={() => elegirCliente(c)}><div>{c}</div>{s.cliente === c && <Ic d={IC.check} />}</button>)}
            <div className="fila-nueva">
              <input className="campo chico" placeholder={T.selector.agregarCliente} value={nuevo} autoFocus={!clientes.length} onChange={(e) => setNuevo(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') agregarCliente() }} />
            </div>
            {s.cliente && <button className="fila-menu pie" onClick={() => { enviar({ tipo: 'contexto.abrir', cliente: s.cliente! }); setAbierto(null) }}>Editar contexto de {s.cliente}</button>}
          </div>
        )}
      </div>
      <div className="ancla">
        <button className="selector-pildora" onClick={() => abrir('proyecto')}>
          <Ic d="M2.5 4.5h4.5l1.5 1.5h7v8.5h-13z" tam={14} /><span className="tenue">{T.selector.proyecto}</span><span>{s.proyecto?.nombre || 'Elegir'}</span>
        </button>
        {abierto === 'proyecto' && (
          <div className="menu-flotante menu-selector">
            {proyectos.map((p) => (
              <button key={`${p.cliente}/${p.nombre}/${p.ruta}`} className={`fila-menu ${p.ruta && s.proyecto?.ruta === p.ruta ? 'sel' : ''}`} onClick={() => elegirProyecto(p)}>
                <div><div>{p.nombre}</div><small>{p.cliente || p.ruta}</small></div>{p.ruta && s.proyecto?.ruta === p.ruta && <Ic d={IC.check} />}
              </button>
            ))}
            <div className="fila-nueva">
              <input className="campo chico" placeholder={s.cliente ? `Nuevo proyecto de ${s.cliente}` : 'Elige primero un cliente'} disabled={!s.cliente} value={nuevo} onChange={(e) => setNuevo(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') crearProyecto() }} />
            </div>
            <button className="fila-menu pie" onClick={() => { enviar({ tipo: 'carpeta.elegir' }); setAbierto(null) }}>{T.selector.elegirCarpeta}</button>
            {s.proyecto && <button className="fila-menu pie" onClick={() => { enviar({ tipo: 'contexto.abrir', cliente: s.cliente || '', ruta: s.proyecto!.ruta }); setAbierto(null) }}>Editar contexto del proyecto</button>}
          </div>
        )}
      </div>
    </div>
  )
}
