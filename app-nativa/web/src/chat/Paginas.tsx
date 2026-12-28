// Proyectos (clientes y sus proyectos), Programadas y Artefactos.
import { useEffect, useState } from 'react'
import { useChat } from './almacen'
import { motor, enviar } from './puente'
import { ir, useNav } from './nav'
import { Ic, IC } from './Tarjetas'
import { Compositor } from './Compositor'
import { Hoja, IP, aplanar, type Nodo } from './Biblioteca'
import { TAREAS } from './plantillas'

export type Chat = { id: string; titulo: string; carpeta: string; cliente?: string; actualizada: number; fijada?: number }
export const useChats = () => {
  const [lista, setLista] = useState<Chat[]>([])
  useEffect(() => { motor('sesion.lista').then((r) => setLista(r.sesiones)).catch(() => {}) }, [])
  return lista
}
export const abrirChat = (id: string) => { ir('chat'); enviar({ tipo: 'navegar', id: `abrir:${id}` }) }
export function hace(ms?: number) {
  if (!ms) return ''
  const m = Math.round((Date.now() - ms) / 60000)
  if (m < 60) return `hace ${Math.max(1, m)} min`
  if (m < 1440) return `hace ${Math.round(m / 60)} h`
  return `hace ${Math.round(m / 1440)} d`
}
const seguro = (n: string) => n.replace(/[/:\\]/g, '-').trim().replace(/^\.+/, '').slice(0, 80)

function Cabeza({ titulo, detalle, children }: { titulo: string; detalle?: string; children?: React.ReactNode }) {
  return <header className="pag-cabeza"><div><h1>{titulo}</h1>{detalle && <p>{detalle}</p>}</div><div className="botones">{children}</div></header>
}

// ---------- Proyectos ----------

export function Proyectos() {
  const s = useChat()
  const chats = useChats()
  const [nuevo, setNuevo] = useState('')
  const clientes = s.config?.clientes || []
  const crearCliente = () => {
    const c = nuevo.trim()
    if (!c || !s.config) return
    const cfg = { ...s.config, clientes: [...new Set([...clientes, c])] }
    s.set({ config: cfg }); enviar({ tipo: 'config.guardar', config: cfg }); setNuevo('')
    motor('biblioteca.crear', { carpeta: seguro(c), clase: 'doc', nombre: 'CONTEXTO', texto: `> **Cliente:** ${c}\n\n## Qué hace\n\n## Público\n\n## Tono y marca\n\n## Objetivos\n\n## Restricciones\n` }).catch(() => {})
    ir('proyecto', { cliente: c })
  }
  const sueltos = s.proyectos.filter((p) => !p.cliente)
  return (
    <div className="pagina">
      <Cabeza titulo="Proyectos" detalle="Cada cliente guarda sus instrucciones, documentos y memoria. El asistente los usa en todos sus chats.">
        <button className="boton contorno solo-mac" onClick={() => { enviar({ tipo: 'carpeta.elegir' }); ir('chat') }}>Abrir carpeta del Mac</button>
        <input className="campo" placeholder="Nuevo cliente" value={nuevo} onChange={(e) => setNuevo(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') crearCliente() }} />
        <button className="boton principal" disabled={!nuevo.trim()} onClick={crearCliente}>Crear</button>
      </Cabeza>
      {!clientes.length && <div className="vacio-grande">Crea tu primer cliente para juntar su contexto.</div>}
      <div className="rejilla ancha">
        {clientes.map((c) => {
          const ps = s.proyectos.filter((p) => p.cliente === c)
          const n = chats.filter((x) => x.cliente === c).length
          return (
            <button key={c} className="ficha cliente" onClick={() => ir('proyecto', { cliente: c })}>
              <span className="monograma">{c.slice(0, 2).toUpperCase()}</span>
              <b>{c}</b>
              <small>{ps.length ? ps.map((p) => p.nombre).join(' · ') : 'Sin proyectos todavía'}</small>
              <em>{n} {n === 1 ? 'chat' : 'chats'}</em>
            </button>
          )
        })}
      </div>
      {sueltos.length > 0 && <><h2>Carpetas del Mac</h2><div className="rejilla">
        {sueltos.map((p) => <button key={p.ruta} className="ficha" onClick={() => { enviar({ tipo: 'navegar', id: `proyecto:${p.ruta}` }); ir('chat') }}><b>{p.nombre}</b><small>{p.ruta}</small></button>)}
      </div></>}
    </div>
  )
}

export function Proyecto() {
  const cliente = useNav((n) => n.foco.cliente) || ''
  const s = useChat()
  const chats = useChats().filter((c) => c.cliente === cliente)
  const [docs, setDocs] = useState<Nodo[]>([])
  const [abierto, setAbierto] = useState<string | null>(null)
  const [nuevo, setNuevo] = useState('')
  const carpeta = seguro(cliente)
  const cargar = () => motor('biblioteca.arbol').then((r) => setDocs(aplanar((r.nodos as Nodo[]).find((n) => n.nombre === carpeta)?.hijos || []).filter((n) => n.tipo === 'doc'))).catch(() => {})
  useEffect(() => { cargar() }, [cliente, abierto])
  // Un chat que se empieza aquí es de este cliente.
  useEffect(() => { enviar({ tipo: 'navegar', id: 'chat:nuevo' }); s.set({ cliente, proyecto: null, sesion: null, items: [], titulo: '' }) }, [cliente])
  const proyectos = s.proyectos.filter((p) => p.cliente === cliente)
  const especial = (nombre: string, titulo: string, detalle: string) => {
    const existe = docs.some((d) => d.ruta === `${carpeta}/${nombre}.md`)
    return <button className="lado-fila" onClick={() => setAbierto(`${carpeta}/${nombre}.md`)}><div><b>{titulo}</b><small>{detalle}</small></div><span className="tenue">{existe ? 'Editar' : 'Agregar'}</span></button>
  }
  const otros = docs.filter((d) => !/\/(CONTEXTO|MEMORIA)\.md$/.test(d.ruta))
  return (
    <div className="pagina dos">
      <div className="principal">
        <button className="boton-texto atras" onClick={() => ir('proyectos')}>‹ Proyectos</button>
        <h1 className="serif">{cliente}</h1>
        {abierto ? (
          <div className="panel-doc">
            <button className="boton-texto" onClick={() => setAbierto(null)}>‹ Volver al cliente</button>
            <Hoja key={abierto} ruta={abierto} sinTitulo />
          </div>
        ) : (
          <>
            <div className="compositor-incrustado"><Compositor /></div>
            <h2>Chats de {cliente}</h2>
            {!chats.length && <div className="tenue">Lo que escribas arriba usa su contexto y queda aquí.</div>}
            {chats.map((c) => <button key={c.id} className="fila-lista" onClick={() => abrirChat(c.id)}><Ic d={IC.doc} /><span>{c.titulo}</span><small>{hace(c.actualizada)}</small></button>)}
          </>
        )}
      </div>
      <aside className="lado">
        {especial('CONTEXTO', 'Instrucciones y contexto', 'Marca, tono, objetivos y reglas')}
        {especial('MEMORIA', 'Memoria', 'Lo que el asistente ha ido aprendiendo')}
        <div className="lado-titulo">Documentos</div>
        {otros.map((d) => <button key={d.ruta} className="fila-lista" onClick={() => ir('biblioteca', { doc: d.ruta })}><Ic d={IP.pagina} /><span>{d.nombre}</span></button>)}
        <button className="boton-texto" onClick={() => motor('biblioteca.crear', { carpeta, clase: 'doc', nombre: 'Sin título' }).then((r) => ir('biblioteca', { doc: r.ruta }))}>+ Página en la Biblioteca</button>
        <div className="lado-titulo">Proyectos</div>
        {proyectos.map((p) => (
          <button key={p.nombre} className="fila-lista" onClick={() => { if (p.ruta) enviar({ tipo: 'navegar', id: `proyecto:${p.ruta}` }); else enviar({ tipo: 'proyecto.nuevo', cliente, nombre: p.nombre }); s.set({ cliente }); ir('chat') }}><Ic d={IP.carpeta} /><span>{p.nombre}</span></button>
        ))}
        <input className="campo chico" placeholder="Nuevo proyecto ↵" value={nuevo} onChange={(e) => setNuevo(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && nuevo.trim()) { enviar({ tipo: 'proyecto.nuevo', cliente, nombre: nuevo.trim() }); setNuevo('') } }} />
        <div className="lado-titulo">Programadas</div>
        <button className="boton-texto" onClick={() => ir('programadas', { cliente })}>+ Tarea para {cliente}</button>
      </aside>
    </div>
  )
}

// ---------- Programadas ----------

type Tarea = { id?: string; nombre: string; instruccion: string; cadencia: string; hora: string; dia?: number; fecha?: string; cliente?: string | null; activa?: boolean; siguiente?: number; corriendo?: boolean; corridas?: { sesion: string; ts: number }[] }
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const cuando = (t: Tarea) => ({ diaria: 'Todos los días', habiles: 'Días hábiles', semanal: `Cada ${DIAS[t.dia ?? 1]}`, una: `El ${t.fecha}` }[t.cadencia]) + ` a las ${t.hora}`
const proxima = (ms?: number) => (ms ? new Date(ms).toLocaleString('es', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')

export function Programadas() {
  const cliente = useNav((n) => n.foco.cliente)
  const s = useChat()
  const [tareas, setTareas] = useState<Tarea[]>([])
  const [pestana, setPestana] = useState<'tuyas' | 'plantillas'>('plantillas')
  const [forma, setForma] = useState<Tarea | null>(null)
  const [error, setError] = useState('')
  const cargar = () => motor('programadas.lista').then((r) => { setTareas(r.tareas); return r.tareas as Tarea[] }).catch(() => [] as Tarea[])
  useEffect(() => { cargar().then((t) => { if (t.length) setPestana('tuyas') }); const i = setInterval(cargar, 5000); return () => clearInterval(i) }, [])
  useEffect(() => { if (cliente) setForma({ nombre: '', instruccion: '', cadencia: 'semanal', dia: 1, hora: '09:00', cliente }) }, [cliente])
  const hacer = (comando: string, datos: Record<string, unknown>) => motor(comando, datos).then((r) => { setTareas(r.tareas); setError(''); return true }).catch((e) => { setError(String(e.message)); return false })
  const guardar = async () => { if (forma && (await hacer('programadas.guardar', { tarea: forma }))) { setForma(null); setPestana('tuyas') } }

  return (
    <div className="pagina">
      <Cabeza titulo="Programadas" detalle="El asistente trabaja solo a la hora que digas. Corren con la app abierta; si estaba cerrada, corren al abrirla.">
        <button className="boton principal" onClick={() => setForma({ nombre: '', instruccion: '', cadencia: 'habiles', hora: '08:00', cliente: cliente || null })}>Nueva tarea</button>
      </Cabeza>
      <div className="pestanas-linea">
        <button className={pestana === 'tuyas' ? 'sel' : ''} onClick={() => setPestana('tuyas')}>Tuyas {tareas.length > 0 && <span>{tareas.length}</span>}</button>
        <button className={pestana === 'plantillas' ? 'sel' : ''} onClick={() => setPestana('plantillas')}>Plantillas</button>
      </div>
      {error && <div className="aviso-error">{error}</div>}
      {pestana === 'plantillas' ? (
        <div className="rejilla ancha">
          {TAREAS.map((p) => <button key={p.nombre} className="ficha" onClick={() => setForma({ nombre: p.nombre, instruccion: p.instruccion, cadencia: p.cadencia, hora: p.hora, dia: (p as Tarea).dia, cliente: cliente || null })}><b>{p.nombre}</b><small>{p.texto}</small><em>{cuando(p as Tarea)}</em></button>)}
        </div>
      ) : !tareas.length ? <div className="vacio-grande">Aún no hay tareas. Empieza con una plantilla.</div> : (
        <div className="lista-tareas">
          {tareas.map((t) => (
            <div key={t.id} className="tarea-prog">
              <button className={`interruptor-v3 ${t.activa ? 'si' : ''}`} title={t.activa ? 'Pausar' : 'Activar'} onClick={() => hacer('programadas.guardar', { tarea: { ...t, activa: !t.activa } })}><i /></button>
              <div className="datos">
                <b>{t.nombre}</b>
                <small>{cuando(t)}{t.cliente ? ` · ${t.cliente}` : ''}{t.corriendo ? ' · trabajando…' : t.activa && t.siguiente ? ` · próxima ${proxima(t.siguiente)}` : ' · en pausa'}</small>
                {!!t.corridas?.length && <div className="corridas">{t.corridas.slice(0, 4).map((c) => <button key={c.sesion} onClick={() => abrirChat(c.sesion)}>{hace(c.ts)}</button>)}</div>}
              </div>
              <button className="boton contorno chico" disabled={t.corriendo} onClick={() => hacer('programadas.correr', { id: t.id })}>Correr ahora</button>
              <button className="boton-texto" onClick={() => setForma(t)}>Editar</button>
              <button className="boton-texto" onClick={() => hacer('programadas.borrar', { id: t.id })}>Quitar</button>
            </div>
          ))}
        </div>
      )}
      {forma && (
        <div className="velo" onClick={() => setForma(null)}>
          <div className="hoja-forma" onClick={(e) => e.stopPropagation()}>
            <h2>{forma.id ? 'Editar tarea' : 'Nueva tarea'}</h2>
            <input className="campo" placeholder="Nombre" autoFocus value={forma.nombre} onChange={(e) => setForma({ ...forma, nombre: e.target.value })} />
            <textarea className="campo" rows={5} placeholder="Qué debe hacer, como se lo pedirías en el chat" value={forma.instruccion} onChange={(e) => setForma({ ...forma, instruccion: e.target.value })} />
            <div className="fila-forma">
              <select className="campo" value={forma.cadencia} onChange={(e) => setForma({ ...forma, cadencia: e.target.value })}><option value="diaria">Todos los días</option><option value="habiles">Días hábiles</option><option value="semanal">Cada semana</option><option value="una">Una vez</option></select>
              {forma.cadencia === 'semanal' && <select className="campo" value={forma.dia ?? 1} onChange={(e) => setForma({ ...forma, dia: Number(e.target.value) })}>{DIAS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>}
              {forma.cadencia === 'una' && <input className="campo" type="date" value={forma.fecha || ''} onChange={(e) => setForma({ ...forma, fecha: e.target.value })} />}
              <input className="campo" type="time" value={forma.hora} onChange={(e) => setForma({ ...forma, hora: e.target.value })} />
              <select className="campo" value={forma.cliente || ''} onChange={(e) => setForma({ ...forma, cliente: e.target.value || null })}><option value="">Sin cliente</option>{(s.config?.clientes || []).map((c) => <option key={c}>{c}</option>)}</select>
            </div>
            {error && <div className="aviso-error">{error}</div>}
            <div className="botones"><span className="espacio" /><button className="boton contorno" onClick={() => setForma(null)}>Cancelar</button><button className="boton principal" onClick={guardar}>Guardar</button></div>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------- Artefactos ----------

type Artefacto = { sesion: string; titulo: string; nombre: string; ruta: string; tamano: number; mtime: number }

export function Artefactos() {
  const [lista, setLista] = useState<Artefacto[] | null>(null)
  useEffect(() => { motor('artefactos.lista').then((r) => setLista(r.artefactos)).catch(() => setLista([])) }, [])
  const ver = async (a: Artefacto) => {
    const ext = a.nombre.split('.').pop()!.toLowerCase()
    if (ext === 'html' || ext === 'svg') {
      const r = await motor('proyecto.leer', { carpeta: a.ruta.slice(0, -a.nombre.length - 1), ruta: a.nombre }).catch(() => null)
      if (r?.texto) return useChat.getState().set({ previa: { codigo: r.texto, lenguaje: ext } })
    }
    abrirChat(a.sesion)
  }
  return (
    <div className="pagina">
      <Cabeza titulo="Artefactos" detalle="Todo lo que el asistente ha creado para ti: documentos, diseños y archivos." />
      {lista && !lista.length && <div className="vacio-grande">Pide un documento o un diseño en el chat y aparece aquí.</div>}
      <div className="rejilla ancha">
        {lista?.map((a) => (
          <button key={a.ruta} className="ficha artefacto" onClick={() => ver(a)}>
            <span className="monograma">{a.nombre.split('.').pop()!.slice(0, 4).toUpperCase()}</span>
            <b>{a.nombre}</b><small>{a.titulo}</small><em>{hace(a.mtime)}</em>
          </button>
        ))}
      </div>
    </div>
  )
}
