// Página «Conexiones»: servidores MCP, directorio para encontrar más y skills (archivos con el método para hacer algo).
import { useEffect, useState } from 'react'
import { motor } from './puente'
import { useChat } from './almacen'
import { Conexiones as Servidores, guardar } from './Ajustes'

type Skill = { skillId: string; nombre: string; fuente: string; instalaciones: number }
type Dir = { nombre: string; descripcion: string; url: string | null; npm: string | null }
const MCPMARKET = { nombre: 'mcpmarket', tipo: 'http' as const, url: 'https://link.mcpmarket.com/mcp', activo: false, permisos: {} }

export function ConexionesPagina() {
  const [pestana, setPestana] = useState<'servidores' | 'directorio' | 'skills'>('servidores')
  return (
    <div className="pagina">
      <header className="pag-cabeza"><div><h1>Conexiones</h1><p>Herramientas que tus agentes pueden usar (MCP) y skills que les enseñan a trabajar.</p></div></header>
      <div className="segmentado" style={{ marginBottom: 16 }}>
        {([['servidores', 'Mis conexiones'], ['directorio', 'Buscar herramientas'], ['skills', 'Skills']] as const).map(([id, t]) => <button key={id} className={pestana === id ? 'sel' : ''} onClick={() => setPestana(id)}>{t}</button>)}
      </div>
      {pestana === 'servidores' && <><Mercado /><Servidores /></>}
      {pestana === 'directorio' && <Directorio />}
      {pestana === 'skills' && <Skills />}
    </div>
  )
}

/** mcpmarket: catálogo de skills y herramientas. Se conecta como servidor; pide iniciar sesión en su sitio. */
function Mercado() {
  const config = useChat((s) => s.config)
  if (!config) return null
  const puesto = config.mcp.some((s) => s.nombre === 'mcpmarket')
  return (
    <section className="tarjeta seccion-ajustes">
      <h2>mcpmarket</h2>
      <p className="ayuda">Catálogo con miles de skills y servidores. Se conecta como una herramienta más; al probarla te pide iniciar sesión en su sitio.</p>
      {puesto ? <span className="chip neutro">Ya está en tus conexiones: pruébala abajo</span>
        : <button className="boton principal" onClick={() => guardar({ ...config, mcp: [...config.mcp, MCPMARKET] })}>Conectar mcpmarket</button>}
    </section>
  )
}

function Directorio() {
  const config = useChat((s) => s.config)
  const [q, setQ] = useState('')
  const [res, setRes] = useState<Dir[]>([])
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)
  const buscar = async () => {
    if (!q.trim()) return
    setCargando(true); setError('')
    try { setRes((await motor('directorio.mcp', { q })).servidores) } catch (e: any) { setError(String(e.message)) }
    setCargando(false)
  }
  const agregar = (d: Dir) => {
    if (!config) return
    const nombre = (d.nombre.split('/').pop() || 'mcp').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 40)
    if (config.mcp.some((s) => s.nombre === nombre)) return
    guardar({ ...config, mcp: [...config.mcp, d.url ? { nombre, tipo: 'http', url: d.url, activo: false, permisos: {} } : { nombre, tipo: 'stdio', comando: 'npx', args: ['-y', d.npm!], activo: false, permisos: {} }] })
  }
  return (
    <section className="tarjeta seccion-ajustes">
      <h2>Registro oficial de MCP</h2>
      <div className="proveedor-fila"><input className="campo" placeholder="Gmail, Notion, Stripe, GitHub…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && buscar()} /><button className="boton principal chico" disabled={cargando} onClick={buscar}>{cargando ? 'Buscando…' : 'Buscar'}</button></div>
      {error && <div className="resultado mal">{error}</div>}
      {res.map((d) => {
        const ya = config?.mcp.some((s) => s.url === d.url && d.url)
        return (
          <div key={d.nombre} className="fila-ajuste">
            <div><div>{d.nombre}</div><small>{d.descripcion}</small></div><div className="espacio" />
            <span className="chip neutro">{d.url ? 'remoto' : 'npm'}</span>
            <button className="boton chico" disabled={!!ya} onClick={() => agregar(d)}>{ya ? 'Agregado' : 'Agregar'}</button>
          </div>
        )
      })}
      <p className="ayuda">Se agregan apagadas: pruébalas en «Mis conexiones» y actívalas. Cada herramienta sigue pidiendo permiso.</p>
    </section>
  )
}

function Skills() {
  const [instaladas, setInstaladas] = useState<any[]>([])
  const [q, setQ] = useState('')
  const [res, setRes] = useState<Skill[]>([])
  const [vista, setVista] = useState<{ s: Skill; texto: string } | null>(null)
  const [error, setError] = useState('')
  const cargar = () => motor('skills.lista').then((r) => setInstaladas(r.skills)).catch(() => {})
  useEffect(() => { cargar() }, [])
  const buscar = async () => { setError(''); try { setRes((await motor('directorio.skills', { q })).skills) } catch (e: any) { setError(String(e.message)) } }
  const ver = async (s: Skill) => { setError(''); try { setVista({ s, texto: (await motor('directorio.skillTexto', { fuente: s.fuente, skillId: s.skillId })).texto }) } catch (e: any) { setError(String(e.message)) } }
  const instalar = async () => { if (!vista) return; try { await motor('skills.guardar', { id: vista.s.skillId, texto: vista.texto }); setVista(null); cargar() } catch (e: any) { setError(String(e.message)) } }
  return (
    <>
      <section className="tarjeta seccion-ajustes">
        <h2>Instaladas</h2>
        {!instaladas.length && <div className="vacio-texto">Aún no hay skills. Busca abajo.</div>}
        {instaladas.map((s) => <div key={s.id} className="fila-ajuste"><div><div>{s.nombre}</div><small>{s.descripcion}</small></div></div>)}
      </section>
      <section className="tarjeta seccion-ajustes">
        <h2>Buscar skills</h2>
        <div className="proveedor-fila"><input className="campo" placeholder="pdf, SEO, prospección…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && buscar()} /><button className="boton principal chico" onClick={buscar}>Buscar</button></div>
        {error && <div className="resultado mal">{error}</div>}
        {res.map((s) => <div key={s.fuente + s.skillId} className="fila-ajuste"><div><div>{s.nombre}</div><small>{s.fuente} · {s.instalaciones} instalaciones</small></div><div className="espacio" /><button className="boton chico" onClick={() => ver(s)}>Ver</button></div>)}
        {vista && (
          <div className="resultado">
            <strong>Revisa antes de instalar: una skill puede traer instrucciones o scripts.</strong>
            <pre style={{ maxHeight: 220, overflow: 'auto', whiteSpace: 'pre-wrap' }}>{vista.texto.slice(0, 2500)}</pre>
            <button className="boton principal chico" onClick={instalar}>Instalar</button> <button className="boton-texto" onClick={() => setVista(null)}>Cancelar</button>
          </div>
        )}
      </section>
    </>
  )
}
