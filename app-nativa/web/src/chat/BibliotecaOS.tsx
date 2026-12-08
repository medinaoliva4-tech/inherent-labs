// Biblioteca del OS, con el formato de inherent work: árbol a la izquierda, buscador grande, carpetas en
// tarjetas y documentos en filas. Los mismos archivos que la del Chat; solo cambia cómo se ven.
import { useEffect, useState } from 'react'
import { motor } from './puente'
import { ir, useNav } from './nav'
import { Ic } from './Tarjetas'
import { Hoja, Importar, IP, aplanar, type Nodo } from './Biblioteca'
import { PLANTILLAS } from './plantillas'
import { Carpeta } from '../rareui/carpeta'

const padre = (r: string) => r.split('/').slice(0, -1).join('/')
const abrir = (ruta: string) => ir('biblioteca', ruta ? { doc: ruta } : {})
const cuando = (t?: number) => (t ? new Date(t < 1e12 ? t * 1000 : t).toLocaleDateString('es', { day: 'numeric', month: 'short' }) : '')
const cuenta = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
const contenido = (n: Nodo) => {
  const c = (n.hijos || []).filter((h) => h.tipo === 'carpeta').length, d = aplanar(n.hijos || []).filter((h) => h.tipo === 'doc').length
  return [c ? cuenta(c, 'carpeta', 'carpetas') : '', cuenta(d, 'documento', 'documentos')].filter(Boolean).join(' · ')
}

export function BibliotecaOS() {
  const foco = useNav((s) => s.foco)
  const [nodos, setNodos] = useState<Nodo[]>([])
  const [q, setQ] = useState('')
  const [hallados, setHallados] = useState<{ ruta: string; titulo: string; trozo: string }[]>([])
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set())
  const [encima, setEncima] = useState('')
  const [menu, setMenu] = useState<{ n: Nodo; x: number; y: number } | null>(null)
  const [renombrando, setRenombrando] = useState('')
  const [error, setError] = useState('')

  const cargar = () => motor('biblioteca.arbol').then((r) => { setNodos(r.nodos); setError('') }).catch((e) => setError(String(e.message)))
  useEffect(() => {
    cargar(); setQ(''); setMenu(null)
    if (foco.doc) setAbiertas((a) => new Set([...a, ...foco.doc!.split('/').map((_, i, p) => p.slice(0, i + 1).join('/'))]))
  }, [foco])
  useEffect(() => {
    if (!q.trim()) { setHallados([]); return }
    const t = setTimeout(() => motor('biblioteca.buscar', { q }).then((r) => setHallados(r.resultados)).catch(() => {}), 200)
    return () => clearTimeout(t)
  }, [q])

  const todos = aplanar(nodos)
  const actual = todos.find((n) => n.ruta === foco.doc)
  const aqui = actual?.tipo === 'carpeta' ? actual.ruta : ''
  const hijos = actual?.tipo === 'carpeta' ? actual.hijos || [] : nodos
  const carpetas = hijos.filter((n) => n.tipo === 'carpeta')
  const docs = actual ? hijos.filter((n) => n.tipo === 'doc') : todos.filter((n) => n.tipo === 'doc').sort((a, b) => (b.mtime || 0) - (a.mtime || 0)).slice(0, 12)

  const hacer = async (comando: string, datos: Record<string, unknown>) => {
    try { const r = await motor(comando, datos); await cargar(); return r } catch (e) { setError(String((e as Error).message)) }
  }
  const nueva = async (clase: 'doc' | 'carpeta', carpeta = aqui, nombre?: string, texto?: string) => {
    const r = await hacer('biblioteca.crear', { carpeta, clase, nombre: nombre || (clase === 'doc' ? 'Sin título' : 'Carpeta nueva'), texto })
    if (!r) return
    if (clase === 'doc') abrir(r.ruta); else { if (carpeta !== aqui) abrir(carpeta); setRenombrando(r.ruta) }
  }
  const renombrar = async (ruta: string, nombre: string) => {
    setRenombrando('')
    if (!nombre.trim()) return
    const r = await hacer('biblioteca.renombrar', { ruta, nombre })
    if (r && foco.doc && (foco.doc === ruta || foco.doc.startsWith(ruta + '/'))) abrir(foco.doc.replace(ruta, r.ruta))
  }
  // Arrastrar a una carpeta mueve; soltar en «Biblioteca» devuelve a la raíz.
  const soltar = (carpeta: string) => ({
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation() },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault(); e.stopPropagation()
      const r = e.dataTransfer.getData('text/ruta')
      if (r && r !== carpeta && padre(r) !== carpeta && !carpeta.startsWith(r + '/')) hacer('biblioteca.mover', { ruta: r, carpeta })
    },
  })
  const arrastrar = (n: Nodo) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => e.dataTransfer.setData('text/ruta', n.ruta),
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); setMenu({ n, x: e.clientX, y: e.clientY }) },
  })
  const nombre = (n: Nodo) => renombrando === n.ruta
    ? <input autoFocus className="bo-campo" defaultValue={n.nombre} onFocus={(e) => e.target.select()} onClick={(e) => e.stopPropagation()}
        onBlur={(e) => renombrar(n.ruta, e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setRenombrando('') }} />
    : <b>{n.nombre}</b>
  const mas = (n: Nodo) => <button className="bo-mas" aria-label="Más acciones" onClick={(e) => { e.stopPropagation(); setMenu({ n, x: e.clientX, y: e.clientY }) }}><Ic d={IP.puntos} tam={16} /></button>
  const tecla = (f: () => void) => (e: React.KeyboardEvent) => { if (e.key === 'Enter' && e.target === e.currentTarget) f() }

  const rama = (n: Nodo, nivel: number): React.ReactNode => {
    if (n.tipo !== 'carpeta') return null
    const abierta = abiertas.has(n.ruta), conHijas = (n.hijos || []).some((h) => h.tipo === 'carpeta')
    return (
      <div key={n.ruta}>
        <div className={`bo-rama ${foco.doc === n.ruta ? 'sel' : ''}`} style={{ paddingLeft: nivel * 14 }} {...arrastrar(n)} {...soltar(n.ruta)}>
          <button className={`bo-giro ${abierta ? 'abierta' : ''}`} aria-label={abierta ? 'Cerrar' : 'Abrir'} onClick={() => { const s = new Set(abiertas); abierta ? s.delete(n.ruta) : s.add(n.ruta); setAbiertas(s) }}>{conHijas && <Ic d={IP.flecha} tam={11} />}</button>
          <button className="bo-rama-nombre" onClick={() => abrir(n.ruta)}><Ic d={IP.carpeta} tam={14} /><span>{n.nombre}</span></button>
        </div>
        {abierta && n.hijos!.map((h) => rama(h, nivel + 1))}
      </div>
    )
  }
  const fila = (ruta: string, titulo: React.ReactNode, detalle: string, fecha: string, n?: Nodo) => (
    <div key={ruta} className="bo-fila" role="button" tabIndex={0} onClick={() => abrir(ruta)} onKeyDown={tecla(() => abrir(ruta))} {...(n ? arrastrar(n) : {})}>
      <span className="bo-icono"><Ic d={IP.pagina} tam={17} /></span>
      <span className="bo-texto">{titulo}<small>{detalle}</small></span>
      <span className="bo-fecha">{fecha}</span>
      {n && mas(n)}
    </div>
  )
  const pasos = foco.doc ? foco.doc.split('/') : []

  return (
    <div className="bo" onClick={() => setMenu(null)}>
      <aside className="bo-arbol" aria-label="Carpetas">
        <div className={`bo-rama ${!foco.doc ? 'sel' : ''}`} {...soltar('')}><span className="bo-giro" /><button className="bo-rama-nombre" onClick={() => abrir('')}><Ic d={IP.carpeta} tam={14} /><span>Biblioteca</span></button></div>
        {nodos.map((n) => rama(n, 0))}
        <button className="bo-agregar" onClick={() => nueva('carpeta')}>+ Nueva carpeta</button>
        <Importar alTerminar={cargar} />
      </aside>
      <main className="bo-centro">
        <nav className="bo-migas" aria-label="Ruta">
          <button onClick={() => abrir('')} {...soltar('')}>Biblioteca</button>
          {pasos.map((p, i) => { const r = pasos.slice(0, i + 1).join('/'); return <span key={r}><Ic d={IP.flecha} tam={10} /><button aria-current={i === pasos.length - 1 ? 'page' : undefined} onClick={() => abrir(r)}>{p.replace(/\.md$/, '')}</button></span> })}
        </nav>
        {error && <div className="aviso-error">{error}</div>}
        {actual?.tipo === 'doc' ? (
          <div className="bo-lectura"><Hoja key={actual.ruta} ruta={actual.ruta} alRenombrar={(n) => renombrar(actual.ruta, n)} /></div>
        ) : (
          <>
            <header className="bo-cabeza">
              {actual && <Carpeta ancho={108} abierta hojas={Math.min(3, docs.length)} />}
              <div><h1>{actual ? actual.nombre : 'Biblioteca'}</h1><p>{actual ? contenido(actual) : 'Clientes, procesos y decisiones de Inherent, en un solo lugar.'}</p></div>
              <span className="espacio" />
              <button className="bo-boton" onClick={() => nueva('carpeta')}>Nueva carpeta</button>
              <button className="bo-boton principal" onClick={() => nueva('doc')}>Nueva página</button>
            </header>
            <label className="bo-buscar"><Ic d={IP.lupa} tam={18} /><input placeholder="Buscar en la Biblioteca" value={q} onChange={(e) => setQ(e.target.value)} /><span>{cuenta(todos.filter((n) => n.tipo === 'doc').length, 'documento', 'documentos')}</span></label>
            {q.trim() ? (
              <section className="bo-panel"><h2>Resultados <small>{hallados.length}</small></h2>
                {hallados.map((h) => fila(h.ruta, <b>{h.titulo}</b>, h.trozo, ''))}
                {!hallados.length && <p className="bo-vacio">Nada con «{q}»</p>}
              </section>
            ) : (
              <>
                {carpetas.length > 0 && <div className="bo-carpetas">
                  {carpetas.map((c) => (
                    <div key={c.ruta} className="bo-tarjeta" role="link" tabIndex={0} onClick={() => abrir(c.ruta)} onKeyDown={tecla(() => abrir(c.ruta))}
                      onMouseEnter={() => setEncima(c.ruta)} onMouseLeave={() => setEncima('')} onFocus={() => setEncima(c.ruta)} onBlur={() => setEncima('')} {...arrastrar(c)} {...soltar(c.ruta)}>
                      <div className="bo-arriba"><Carpeta ancho={78} abierta={encima === c.ruta} hojas={Math.min(3, aplanar(c.hijos || []).filter((h) => h.tipo === 'doc').length)} />{mas(c)}</div>
                      {nombre(c)}<small>{contenido(c)}</small>
                    </div>
                  ))}
                </div>}
                <section className="bo-panel"><h2>{actual ? 'Documentos' : 'Editado hace poco'} <small>{docs.length}</small></h2>
                  {docs.map((d) => fila(d.ruta, nombre(d), padre(d.ruta).replaceAll('/', ' › ') || 'Biblioteca', cuando(d.mtime), d))}
                  {!docs.length && <p className="bo-vacio">Aún no hay documentos aquí. Empieza con una plantilla:</p>}
                  {!docs.length && <div className="bo-plantillas">{PLANTILLAS.map((p) => <button key={p.nombre} onClick={() => nueva('doc', aqui, p.nombre, p.texto)}>{p.nombre}</button>)}</div>}
                </section>
              </>
            )}
          </>
        )}
      </main>
      {menu && (
        <div className="menu-flotante bib-menu" style={{ left: Math.min(menu.x, window.innerWidth - 230), top: Math.min(menu.y, window.innerHeight - 200) }} onClick={(e) => e.stopPropagation()}>
          {menu.n.tipo === 'carpeta' && <><button className="fila-menu" onClick={() => { setMenu(null); nueva('doc', menu.n.ruta) }}>Nueva página dentro</button>
            <button className="fila-menu" onClick={() => { setMenu(null); nueva('carpeta', menu.n.ruta) }}>Nueva carpeta dentro</button></>}
          <button className="fila-menu" onClick={() => { setRenombrando(menu.n.ruta); setMenu(null) }}>Renombrar</button>
          <button className="fila-menu peligro" onClick={() => { const r = menu.n.ruta; setMenu(null); hacer('biblioteca.borrar', { ruta: r }).then(() => { if (foco.doc && (foco.doc === r || foco.doc.startsWith(r + '/'))) abrir(padre(r)) }) }}>Mover a la papelera</button>
        </div>
      )}
    </div>
  )
}
