// Biblioteca: la de Inherent, como una app de notas. Carpetas a la izquierda, páginas con editor de bloques
// («/», «# », «- », casillas, tablas). Todo es Markdown en tu carpeta y el asistente lo lee y lo escribe.
import { useEffect, useRef, useState } from 'react'
import { motor, enviar, escuchar } from './puente'
import { useChat } from './almacen'
import { ir, useNav } from './nav'
import { Ic } from './Tarjetas'
import { editor } from '../biblioteca/editor.js'
import { PLANTILLAS } from './plantillas'

export type Nodo = { ruta: string; nombre: string; tipo: 'carpeta' | 'doc'; hijos?: Nodo[]; mtime?: number }

export const IP = {
  carpeta: 'M2.5 4.5h4.5l1.5 1.5h7v8.5h-13z',
  pagina: 'M4 2.5h6l4 4v9H4zM10 2.5v4h4M6.5 9.5h5M6.5 12h5',
  mas: 'M9 3.5v11M3.5 9h11',
  puntos: 'M4 9h.01M9 9h.01M14 9h.01',
  flecha: 'M7 4.5 11.5 9 7 13.5',
  lupa: 'M8 3a5 5 0 1 1 0 10A5 5 0 0 1 8 3zM11.8 11.8l3.4 3.4',
}
export const aplanar = (nodos: Nodo[]): Nodo[] => nodos.flatMap((n) => [n, ...aplanar(n.hijos || [])])
const carpetaDe = (r: string) => r.split('/').slice(0, -1).join('/')

/** Para dejar Notion: se elige el .zip exportado y sus páginas entran aquí. */
export function Importar({ alTerminar }: { alTerminar: () => void }) {
  const [nota, setNota] = useState('')
  useEffect(() => {
    const quitar = escuchar((m: Record<string, any>) => {
      if (m.tipo !== 'biblioteca.importada') return
      setNota(m.error ? String(m.error) : `Entraron ${m.paginas} páginas en «${m.carpeta}»${m.omitidos ? `; ${m.omitidos} archivos que no son texto se quedaron fuera` : ''}.`)
      alTerminar()
    })
    return () => { quitar() }
  }, [])
  return (
    <div className="bib-importar">
      <button onClick={() => { setNota(''); enviar({ tipo: 'biblioteca.importar' }) }}>Importar de Notion</button>
      {nota ? <small>{nota}</small> : <small>En Notion: Ajustes › Exportar › «Markdown &amp; CSV».</small>}
    </div>
  )
}

export function Biblioteca() {
  const foco = useNav((s) => s.foco)
  const [nodos, setNodos] = useState<Nodo[]>([])
  const doc = foco.doc || null
  const setDoc = (r: string | null) => ir('biblioteca', r ? { doc: r } : {})
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set())
  const [q, setQ] = useState('')
  const [hallados, setHallados] = useState<{ ruta: string; titulo: string; trozo: string }[]>([])
  const [menu, setMenu] = useState<{ n: Nodo; x: number; y: number } | null>(null)
  const [editando, setEditando] = useState<{ ruta: string; nombre: string } | null>(null)
  const [error, setError] = useState('')

  const cargar = () => motor('biblioteca.arbol').then((r) => setNodos(r.nodos)).catch((e) => setError(String(e.message)))
  useEffect(() => { cargar() }, [])
  useEffect(() => { if (foco.doc) desplegar(foco.doc) }, [foco.doc])
  useEffect(() => {
    if (!q.trim()) { setHallados([]); return }
    const t = setTimeout(() => motor('biblioteca.buscar', { q }).then((r) => setHallados(r.resultados)).catch(() => {}), 200)
    return () => clearTimeout(t)
  }, [q])

  const desplegar = (ruta: string) => setAbiertas((a) => new Set([...a, ...ruta.split('/').map((_, i, p) => p.slice(0, i).join('/')).filter(Boolean)]))
  const abrir = (ruta: string) => { setDoc(ruta); setQ('') }
  const hacer = async (comando: string, datos: Record<string, unknown>) => {
    try { const r = await motor(comando, datos); await cargar(); setError(''); return r } catch (e) { setError(String((e as Error).message)) }
  }
  const nueva = async (carpeta = '', clase: 'doc' | 'carpeta' = 'doc', nombre?: string, texto?: string) => {
    const r = await hacer('biblioteca.crear', { carpeta, clase, nombre: nombre || (clase === 'doc' ? 'Sin título' : 'Carpeta nueva'), texto })
    if (!r) return
    setAbiertas((a) => new Set([...a, carpeta]))
    if (clase === 'doc') abrir(r.ruta); else setEditando({ ruta: r.ruta, nombre: r.ruta.split('/').pop()! })
  }
  const renombrar = async (ruta: string, nombre: string) => {
    setEditando(null)
    if (!nombre.trim()) return
    const r = await hacer('biblioteca.renombrar', { ruta, nombre })
    if (r && doc && (doc === ruta || doc.startsWith(ruta + '/'))) setDoc(doc.replace(ruta, r.ruta))
  }

  const fila = (n: Nodo, nivel: number): React.ReactNode => {
    const abierta = abiertas.has(n.ruta)
    return (
      <div key={n.ruta}>
        <div className={`bib-fila ${doc === n.ruta ? 'sel' : ''}`} style={{ paddingLeft: 8 + nivel * 14 }}
          draggable onDragStart={(e) => e.dataTransfer.setData('text/ruta', n.ruta)}
          onDragOver={(e) => { if (n.tipo === 'carpeta') e.preventDefault() }}
          onDrop={(e) => { e.stopPropagation(); const r = e.dataTransfer.getData('text/ruta'); if (r && n.tipo === 'carpeta') hacer('biblioteca.mover', { ruta: r, carpeta: n.ruta }) }}
          onClick={() => { if (n.tipo === 'doc') abrir(n.ruta); else { const s = new Set(abiertas); abierta ? s.delete(n.ruta) : s.add(n.ruta); setAbiertas(s) } }}
          onContextMenu={(e) => { e.preventDefault(); setMenu({ n, x: e.clientX, y: e.clientY }) }}>
          <span className={`bib-giro ${abierta ? 'abierta' : ''}`}>{n.tipo === 'carpeta' && <Ic d={IP.flecha} tam={11} />}</span>
          <Ic d={n.tipo === 'carpeta' ? IP.carpeta : IP.pagina} tam={14} />
          {editando?.ruta === n.ruta
            ? <input autoFocus className="bib-nombre-campo" defaultValue={editando.nombre} onClick={(e) => e.stopPropagation()} onBlur={(e) => renombrar(n.ruta, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setEditando(null) }} />
            : <span className="bib-nombre">{n.nombre}</span>}
          <button className="bib-mas" title="Opciones" onClick={(e) => { e.stopPropagation(); setMenu({ n, x: e.clientX, y: e.clientY }) }}><Ic d={IP.puntos} tam={14} /></button>
        </div>
        {n.tipo === 'carpeta' && abierta && n.hijos!.map((h) => fila(h, nivel + 1))}
      </div>
    )
  }

  const recientes = aplanar(nodos).filter((n) => n.tipo === 'doc').sort((a, b) => (b.mtime || 0) - (a.mtime || 0)).slice(0, 6)

  return (
    <div className="bib" onClick={() => setMenu(null)}>
      <aside className="bib-arbol" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const r = e.dataTransfer.getData('text/ruta'); if (r) hacer('biblioteca.mover', { ruta: r, carpeta: '' }) }}>
        <button className="bib-titulo" onClick={() => setDoc(null)}>Biblioteca</button>
        <div className="bib-buscar"><Ic d={IP.lupa} tam={14} /><input placeholder="Buscar en todo" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="bib-botones">
          <button onClick={() => nueva(doc ? carpetaDe(doc) : '')}><Ic d={IP.mas} tam={13} /> Página</button>
          <button onClick={() => nueva('', 'carpeta')}><Ic d={IP.mas} tam={13} /> Carpeta</button>
        </div>
        <Importar alTerminar={cargar} />
        <div className="bib-lista">
          {q.trim()
            ? (hallados.length ? hallados.map((h) => <button key={h.ruta} className="bib-hallado" onClick={() => abrir(h.ruta)}><b>{h.titulo}</b><small>{h.trozo}</small></button>) : <div className="vacio-texto">Nada con «{q}»</div>)
            : nodos.map((n) => fila(n, 0))}
        </div>
      </aside>
      <main className="bib-hoja">
        {error && <div className="aviso-error">{error}</div>}
        {doc ? <Hoja key={doc} ruta={doc} alRenombrar={(n) => renombrar(doc, n)} /> : (
          <div className="bib-inicio">
            <h1>Lo que Inherent sabe</h1>
            <p>Clientes, procesos y decisiones en un solo lugar. El asistente busca aquí antes de responder y guarda aquí lo que pidas.</p>
            <h2>Empezar una página</h2>
            <div className="rejilla">
              {PLANTILLAS.map((p) => <button key={p.nombre} className="ficha" onClick={() => nueva('', 'doc', p.nombre, p.texto)}><b>{p.nombre}</b><small>{p.para}</small></button>)}
            </div>
            {recientes.length > 0 && <><h2>Editado hace poco</h2><div className="rejilla">
              {recientes.map((r) => <button key={r.ruta} className="ficha" onClick={() => abrir(r.ruta)}><b>{r.nombre}</b><small>{carpetaDe(r.ruta) || 'Biblioteca'}</small></button>)}
            </div></>}
          </div>
        )}
      </main>
      {menu && (
        <div className="menu-flotante bib-menu" style={{ left: Math.min(menu.x, window.innerWidth - 230), top: Math.min(menu.y, window.innerHeight - 200) }} onClick={(e) => e.stopPropagation()}>
          {menu.n.tipo === 'carpeta' && <><button className="fila-menu" onClick={() => { setMenu(null); nueva(menu.n.ruta) }}>Nueva página dentro</button>
            <button className="fila-menu" onClick={() => { setMenu(null); nueva(menu.n.ruta, 'carpeta') }}>Nueva carpeta dentro</button></>}
          <button className="fila-menu" onClick={() => { setEditando({ ruta: menu.n.ruta, nombre: menu.n.nombre }); setMenu(null) }}>Renombrar</button>
          <button className="fila-menu peligro" onClick={() => { const r = menu.n.ruta; setMenu(null); hacer('biblioteca.borrar', { ruta: r }).then(() => { if (doc && (doc === r || doc.startsWith(r + '/'))) setDoc(null) }) }}>Mover a la papelera</button>
        </div>
      )}
    </div>
  )
}

/** Una página: título y bloques, se guarda sola. Si el asistente la cambia mientras tanto, se vuelve a cargar. */
export function Hoja({ ruta, alRenombrar, sinTitulo }: { ruta: string; alRenombrar?: (n: string) => void; sinTitulo?: boolean }) {
  const caja = useRef<HTMLDivElement>(null)
  const [estado, setEstado] = useState('')
  const [vacio, setVacio] = useState(false)
  const [version, setVersion] = useState(0)
  // Si la página ya abre con su propio título, no se repite arriba.
  const [conTitulo, setConTitulo] = useState(false)
  const nombre = ruta.split('/').pop()!.replace(/\.md$/, '')

  useEffect(() => {
    let vivo = true, reloj = 0, pendiente: string | null = null
    const guardar = () => {
      if (pendiente === null) return
      const texto = pendiente; pendiente = null
      motor('biblioteca.guardar', { ruta, texto }).then(() => vivo && setEstado('Guardado')).catch((e) => vivo && setEstado(String(e.message)))
    }
    motor('biblioteca.leer', { ruta }).then((r) => {
      if (!vivo || !caja.current) return
      setVacio(!r.texto.trim())
      setConTitulo(/^\s*# /.test(r.texto))
      const nodo = document.createElement('div')
      caja.current.replaceChildren(nodo)
      const ed = editor(nodo, r.texto, {
        alCambiar: () => { pendiente = ed.leer(); setVacio(!pendiente.trim()); setEstado('Guardando…'); clearTimeout(reloj); reloj = window.setTimeout(guardar, 600) },
        alEnlace: (url) => enviar({ tipo: 'enlace.abrir', url }),
      })
    }).catch((e) => setEstado(String(e.message)))
    return () => { vivo = false; clearTimeout(reloj); guardar() }
  }, [ruta, version])

  const preguntar = () => {
    // Desde la Biblioteca del OS, la conversación vive en otra superficie: la app lleva el borrador.
    if (useChat.getState().vista === 'biblioteca-os') { enviar({ tipo: 'navegar', id: `preguntar:Sobre la página «${ruta}» de la Biblioteca: ` }); return }
    useChat.getState().set({ borrador: `Sobre la página «${ruta}» de la Biblioteca: ` })
    enviar({ tipo: 'navegar', id: 'chat:nuevo' })
    ir('chat')
  }

  return (
    <article className="hoja">
      <div className="hoja-barra">
        <span className="tenue">{carpetaDe(ruta).replaceAll('/', '  ›  ') || 'Biblioteca'}</span>
        <span className="espacio" />
        <span className="tenue">{estado}</span>
        <button className="boton-texto" onClick={preguntar}>Preguntar al asistente</button>
      </div>
      {!sinTitulo && !conTitulo && <input className="hoja-titulo" defaultValue={nombre === 'Sin título' ? '' : nombre} placeholder="Sin título" onBlur={(e) => { if (e.target.value && e.target.value !== nombre) alRenombrar?.(e.target.value) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />}
      {vacio && !sinTitulo && (
        <div className="hoja-plantillas">
          {PLANTILLAS.map((p) => <button key={p.nombre} onClick={() => motor('biblioteca.guardar', { ruta, texto: p.texto }).then(() => setVersion((v) => v + 1))}>{p.nombre}</button>)}
        </div>
      )}
      <div ref={caja} />
    </article>
  )
}
