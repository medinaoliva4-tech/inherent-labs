import { ir } from './nav'
// Página del Chat Interface (R3): migas, conversación (Virtuoso), compositor y panel de archivos y cambios.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Virtuoso, type VirtuosoHandle } from 'react-virtuoso'
import { AnimatePresence, motion } from 'motion/react'
import { useChat, type Item } from './almacen'
import { enviar, motor } from './puente'
import { Compositor } from './Compositor'
import { Comando, Ic, IC, Pasos, Pensamiento, Permiso, Plan, Pregunta, Propuesta, Respuesta, Tareas } from './Tarjetas'
import { Codigo, Copiar } from './Markdown'
import { Inicio } from './Inicio'
import { AiStatus } from '@/rareui/ai-status'

export function Chat() {
  const s = useChat()
  const lista = useRef<VirtuosoHandle>(null)
  const esperando = useMemo(() => new Set(s.items.filter((i) => i.k === 'peticion' && !i.resuelta && i.e.toolUseID).map((i: any) => i.e.toolUseID as string)), [s.items])
  const pendientes = s.cambios.length
  // Al abrir una conversación, se ve el final (lo último que pasó), como en R3.
  const n = s.items.length > 0
  useEffect(() => { if (!n) return; const ir = () => lista.current?.scrollToIndex({ index: 'LAST', align: 'end' }); const ts = [60, 400, 1200].map((ms) => setTimeout(ir, ms)); return () => ts.forEach(clearTimeout) }, [n, s.sesion])

  return (
    <div className="chat">
      <div className="migas">
        <span>Chat Interface</span>
        {s.proyecto && <><span className="sep">›</span><span>{s.proyecto.nombre}</span></>}
        {s.cliente && <><span className="sep">·</span><span>{s.cliente}</span></>}
        {s.titulo && <><span className="sep">›</span><span className="migas-titulo">{s.titulo}</span></>}
      </div>
      <div className="herramientas" data-zona="herramientas">
        {s.uso.entrada + s.uso.salida > 0 && <span className="uso" title="Tokens de esta conversación">{fmt(s.uso.entrada + s.uso.salida)} tokens{s.uso.costo ? ` · US$${s.uso.costo.toFixed(3)}` : ''}</span>}
        {/* Solo aparece lo que sirve en esta conversación. */}
        {s.items.length > 0 && <button className="boton-barra" onClick={() => enviar({ tipo: 'navegar', id: 'chat:nuevo' })}><Ic d={IC.mas} />Nuevo chat</button>}
        {s.proyecto && <button className={`boton-barra ${s.panel === 'archivos' ? 'sel' : ''}`} onClick={() => s.set({ previa: null, panel: s.panel === 'archivos' ? 'ninguno' : 'archivos' })}><Ic d="M2.5 4.5h4.5l1.5 1.5h7v8.5h-13z" />Archivos</button>}
        {pendientes > 0 && <button className={`boton-barra ${s.panel === 'cambios' ? 'sel' : ''}`} onClick={() => s.set({ previa: null, panel: s.panel === 'cambios' ? 'ninguno' : 'cambios' })}><Ic d={IC.lapiz} />Cambios<span className="insignia">{pendientes}</span></button>}
        {s.proyecto && <button className="boton-barra" onClick={() => enviar({ tipo: 'terminal', abrir: true })}><Ic d={IC.terminal} />Terminal</button>}
      </div>

      <div className={`columna ${s.previa ? 'con-previa' : s.panel !== 'ninguno' ? 'con-panel' : ''}`}>
        {s.items.length === 0 ? (
          <Inicio />
        ) : (
          <Virtuoso
            ref={lista}
            className="lista"
            data={s.items}
            followOutput={(abajo) => (abajo ? 'smooth' : false)}
            initialTopMostItemIndex={{ index: 'LAST', align: 'end' }}
            atBottomThreshold={120}
            increaseViewportBy={600}
            computeItemKey={(_, it) => it.k + it.id}
            components={{ Header: () => <div style={{ height: 64 }} />, Footer: () => <div style={{ height: 170 }}>{s.ocupada && <Trabajando />}</div> }}
            itemContent={(_, it) => <div className="fila-item"><Pieza it={it} esperando={esperando} /></div>}
          />
        )}
        {s.items.length > 0 && <div className="pie-compositor"><Compositor /></div>}
      </div>

      <AnimatePresence>{s.previa ? <Previa key="previa" /> : s.panel !== 'ninguno' && <Panel key="panel" />}</AnimatePresence>
    </div>
  )
}

function Pieza({ it, esperando }: { it: Item; esperando: Set<string> }) {
  switch (it.k) {
    case 'usuario': return <Mensaje it={it} />
    case 'respuesta': return <Respuesta it={it} />
    case 'pensamiento': return <Pensamiento it={it} />
    case 'pasos': return <Pasos it={it} esperando={esperando} />
    case 'comando': return <Comando it={it} />
    case 'tareas': return <Tareas lista={it.lista} />
    case 'aviso': return it.tono === 'memoria' ? <button className="aviso memoria" title="Ver o corregir en la Biblioteca" onClick={() => ir('biblioteca', { doc: it.donde })}>✦ Recordaré: {it.texto}</button> : <div className={`aviso ${it.tono}`}>{it.texto}</div>
    case 'fin': return <Cierre id={it.id} texto={it.texto} />
    case 'peticion':
      if (it.e.tipo === 'permiso') return <Permiso e={it.e} resuelta={it.resuelta} />
      if (it.e.tipo === 'pregunta') return <Pregunta e={it.e} resuelta={it.resuelta} />
      if (it.e.tipo === 'plan') return <Plan e={it.e} resuelta={it.resuelta} />
      if (it.e.tipo === 'propuesta') return <Propuesta e={it.e} resuelta={it.resuelta} />
      return null
  }
}

/** Mensaje propio: copiar, o editarlo y volver a responder desde ahí. */
function Mensaje({ it }: { it: Extract<Item, { k: 'usuario' }> }) {
  const ocupada = useChat((s) => s.ocupada)
  const [editando, setEditando] = useState<string | null>(null)
  const mandar = () => { const t = editando?.trim(); if (t) rehacer(it.n, t); setEditando(null) }
  return (
    <div className="usuario">
      {!!it.adjuntos?.length && (
        <div className="adjuntos-mensaje">
          {it.adjuntos.map((a, i) => (a.imagen ? <img key={i} src={a.imagen} alt={a.nombre} /> : <span key={i} className="adjunto-chip"><Ic d={IC.doc} tam={13} />{a.nombre}</span>))}
        </div>
      )}
      {editando === null ? <div className="burbuja">{it.texto}</div> : (
        <div className="editar-mensaje">
          <textarea autoFocus value={editando} rows={Math.min(8, editando.split('\n').length + 1)} onChange={(e) => setEditando(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') setEditando(null); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); mandar() } }} />
          <div className="botones"><button className="boton contorno chico" onClick={() => setEditando(null)}>Cancelar</button><button className="boton principal chico" onClick={mandar}>Enviar</button></div>
        </div>
      )}
      {editando === null && <div className="acciones-mensaje"><Copiar texto={it.texto} />{!ocupada && <button onClick={() => setEditando(it.texto)}>Editar</button>}</div>}
    </div>
  )
}

/** Debajo de cada respuesta: copiarla, repetirla y con qué se hizo. */
function Cierre({ id, texto }: { id: string; texto: string }) {
  const items = useChat((s) => s.items)
  const ocupada = useChat((s) => s.ocupada)
  const fin = items.findIndex((x) => x.k === 'fin' && x.id === id)
  let i = fin - 1
  const partes: string[] = []
  while (i >= 0 && items[i].k !== 'usuario') { const x = items[i]; if (x.k === 'respuesta') partes.unshift(x.texto); i-- }
  const mio = items[i]
  return (
    <div className="acciones-respuesta">
      {partes.length > 0 && <Copiar texto={partes.join('\n\n')} />}
      {mio?.k === 'usuario' && !ocupada && <button onClick={() => rehacer(mio.n)}>Reintentar</button>}
      <span>{texto}</span>
    </div>
  )
}

function rehacer(n: number, texto?: string) {
  const s = useChat.getState()
  if (!s.sesion || s.ocupada) return
  const corte = s.items.findIndex((x) => x.k === 'usuario' && x.n === n)
  if (corte < 0) return
  useChat.setState({ items: s.items.slice(0, corte), ocupada: true, previa: null })
  motor('sesion.rehacer', { id: s.sesion, desde: n, ...(texto ? { texto } : {}) }).catch((e) => {
    useChat.getState().evento({ tipo: 'error', texto: String((e as Error).message) })
    useChat.setState({ ocupada: false })
  })
}

/** Vista previa de una pieza HTML o SVG: aislada, sin scripts ni red. */
export function Previa() {
  const previa = useChat((s) => s.previa)!
  const doc = previa.lenguaje === 'svg' ? `<style>body{margin:0;display:grid;place-items:center;min-height:100vh;background:#fff}svg{max-width:100%;height:auto}</style>${previa.codigo}` : previa.codigo
  return (
    <motion.aside className="panel previa" data-zona="panel" initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ type: 'spring', duration: 0.35, bounce: 0.1 }}>
      <div className="panel-cabeza">
        <span>Vista previa</span>
        <div className="previa-botones">
          <button className="boton-texto" onClick={() => enviar({ tipo: 'guardar.archivo', nombre: `pieza.${previa.lenguaje}`, texto: previa.codigo })}>Guardar</button>
          <Copiar texto={previa.codigo} clase="boton-texto" />
          <button className="cerrar" onClick={() => useChat.setState({ previa: null })}>✕</button>
        </div>
      </div>
      <iframe title="Vista previa" sandbox="" srcDoc={doc} />
    </motion.aside>
  )
}

/** Estado de IA (Rare UI · ai-status) a partir de lo último que pasó en la conversación. */
function Trabajando() {
  const items = useChat((s) => s.items)
  const ultimo = items[items.length - 1]
  let estado = 'thinking', detalle: string | undefined
  if (ultimo?.k === 'respuesta') estado = 'writing'
  else if (ultimo?.k === 'pasos') { const p = ultimo.pasos[ultimo.pasos.length - 1]; estado = /Read|Grep|Glob/.test(p?.nombre || '') ? 'researching' : 'analyzing'; detalle = p?.entrada?.file_path?.split('/').pop() || p?.entrada?.pattern }
  else if (ultimo?.k === 'comando') { estado = 'analyzing'; detalle = ultimo.comando.slice(0, 40) }
  else if (ultimo?.k === 'peticion' && !ultimo.resuelta) return null
  return (
    <div className="trabajando">
      <AiStatus state={estado} detail={detalle} states={{ thinking: { label: 'Pensando' }, researching: { label: 'Investigando' }, analyzing: { label: 'Trabajando' }, writing: { label: 'Escribiendo' } }} />
    </div>
  )
}

function Panel() {
  const s = useChat()
  const [ver, setVer] = useState<{ ruta: string; texto: string } | null>(null)
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set())
  useEffect(() => { if (s.panel === 'archivos') s.cargarProyecto(); if (s.panel === 'cambios' && s.sesion) motor('cambios.lista', { id: s.sesion }).then((r) => s.set({ cambios: r.cambios })).catch(() => {}) }, [s.panel])
  const visibles = s.archivos.filter((a) => {
    const partes = a.ruta.split('/')
    for (let i = 1; i < partes.length; i++) if (!abiertas.has(partes.slice(0, i).join('/'))) return false
    return true
  })
  return (
    <motion.aside className="panel" data-zona="panel" initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ type: 'spring', duration: 0.35, bounce: 0.1 }}>
      <div className="panel-cabeza">
        <div className="segmentado">
          <button className={s.panel === 'archivos' ? 'sel' : ''} onClick={() => s.set({ panel: 'archivos' })}>Archivos</button>
          <button className={s.panel === 'cambios' ? 'sel' : ''} onClick={() => s.set({ panel: 'cambios' })}>Cambios {s.cambios.length ? `(${s.cambios.length})` : ''}</button>
        </div>
        <button className="cerrar" onClick={() => s.set({ panel: 'ninguno' })}>✕</button>
      </div>
      {s.panel === 'archivos' ? (
        ver ? (
          <div className="panel-cuerpo">
            <button className="boton-texto" onClick={() => setVer(null)}>‹ {ver.ruta}</button>
            <Codigo codigo={ver.texto} lenguaje={ver.ruta.split('.').pop()} />
          </div>
        ) : (
          <div className="panel-cuerpo arbol">
            {visibles.map((a) => (
              <button key={a.ruta} className="nodo" style={{ paddingLeft: 10 + a.nivel * 14 }} onClick={async () => {
                if (a.carpeta) { const n = new Set(abiertas); n.has(a.ruta) ? n.delete(a.ruta) : n.add(a.ruta); setAbiertas(n); return }
                try { const r = await motor('proyecto.leer', { carpeta: s.proyecto!.ruta, ruta: a.ruta }); setVer({ ruta: a.ruta, texto: r.grande ? `(archivo de ${fmt(r.tam)} bytes: demasiado grande para mostrar)` : r.texto }) } catch {}
              }}>
                <span className="nodo-ic">{a.carpeta ? (abiertas.has(a.ruta) ? '▾' : '▸') : ''}</span>{a.nombre}
              </button>
            ))}
            {!s.archivos.length && <div className="vacio-texto">Sin archivos</div>}
          </div>
        )
      ) : (
        <div className="panel-cuerpo">
          {!s.cambios.length && <div className="vacio-texto">Sin cambios pendientes. Lo que edite el agente aparece aquí para aceptarlo o revertirlo.</div>}
          {s.cambios.length > 1 && <button className="boton contorno ancho" onClick={() => motor('cambios.aceptar', { id: s.sesion }).then((r) => s.set({ cambios: r.cambios }))}>Aceptar todo</button>}
          {s.cambios.map((c) => (
            <div key={c.ruta} className="cambio">
              <div className="cambio-cabeza">
                <span className="cambio-ruta" title={c.ruta}>{c.ruta}</span>
                <span className="mas">+{c.mas}</span><span className="menos">−{c.menos}</span>
                {c.nuevo && <span className="chip azul">nuevo</span>}
              </div>
              <div className="diff">
                {c.bloques.map((b, i) => <div key={i} className="diff-bloque">{b.lineas.map((l, j) => <div key={j} className={`diff-linea ${l[0] === '+' ? 'mas' : l[0] === '-' ? 'menos' : 'igual'}`}><span className="diff-t">{l.slice(1) || ' '}</span></div>)}</div>)}
              </div>
              <div className="botones">
                <button className="boton principal chico" onClick={() => motor('cambios.aceptar', { id: s.sesion, ruta: c.ruta }).then((r) => s.set({ cambios: r.cambios }))}>Aceptar</button>
                <button className="boton contorno chico" onClick={() => motor('cambios.revertir', { id: s.sesion, ruta: c.ruta }).then((r) => s.set({ cambios: r.cambios }))}>Revertir</button>
                <button className="boton-texto" onClick={() => enviar({ tipo: 'abrir.archivo', ruta: c.ruta })}>Abrir</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </motion.aside>
  )
}

const fmt = (n: number) => (n > 999999 ? `${(n / 1e6).toFixed(1)} M` : n > 999 ? `${(n / 1000).toFixed(1)} k` : String(n)).replace('.', ',')
