// Piezas de la conversación (R3 y componentes 435:4306–4497): respuesta con etiqueta del agente,
// pasos, comando con salida en vivo, tareas con barra, pregunta con opciones, permiso con antes/después,
// plan por aprobar y propuesta compacta del orquestador.
import { LogoProveedor } from './Logos'
import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { Markdown } from './Markdown'
import { enviar, motor } from './puente'
import { useChat, type Bloque, type Item, type Paso, type Tarea } from './almacen'
import { StepPlayer } from '@/rareui/step-player'

const t = (ms?: number) => (ms == null ? '' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1).replace('.', ',')} s`)

export function Ic({ d, tam = 16 }: { d: string; tam?: number }) {
  return <svg width={tam} height={tam} viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth={1.45} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
}
// Íconos de línea (lienzo 18) dibujados con Codex.
export const IC = {
  destello: 'M9 2.5l.8 4.7L14.5 9l-4.7.8L9 14.5l-.8-4.7L3.5 9l4.7-.8L9 2.5z',
  escudo: 'M9 2.5l5 2v4.1c0 3.2-2.1 5.7-5 6.9-2.9-1.2-5-3.7-5-6.9V4.5l5-2z',
  doc: 'M5 2.5h5l3 3v10H5zM10 2.5v3h3',
  lupa: 'M8 13a5 5 0 1 1 0-10 5 5 0 0 1 0 10zM11.7 11.7l3.3 3.3',
  lapiz: 'M3 15l.7-3.1L11.9 3.7a1.7 1.7 0 0 1 2.4 2.4l-8.2 8.2L3 15zM10.7 4.9l2.4 2.4',
  mas: 'M9 3v12M3 9h12',
  enchufe: 'M6 3v4M12 3v4M4.5 7h9v1.5a4.5 4.5 0 0 1-9 0V7zM9 12.5V15',
  cerebro: 'M8 3.2a2.5 2.5 0 0 0-2 1.1A2.6 2.6 0 0 0 3.7 7a2.6 2.6 0 0 0 .7 1.8A2.7 2.7 0 0 0 6 13.9c.5 0 .9-.1 1.3-.3M10 3.2a2.5 2.5 0 0 1 2 1.1A2.6 2.6 0 0 1 14.3 7a2.6 2.6 0 0 1-.7 1.8 2.7 2.7 0 0 1-1.6 5.1c-.5 0-.9-.1-1.3-.3M9 3v12M5.9 6.1c.8.1 1.4.6 1.5 1.4M12.1 6.1c-.8.1-1.4.6-1.5 1.4M5.5 10.2c.8-.1 1.5.2 1.9.9M12.5 10.2c-.8-.1-1.5.2-1.9.9',
  terminal: 'M3 4h12v10H3zM5.2 7l2 2-2 2M8.7 11h2.1',
  persona: 'M9 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 15a6 6 0 0 1 12 0',
  lista: 'M5 4h9M5 9h9M5 14h9M2.8 4h.1M2.8 9h.1M2.8 14h.1',
  flecha: 'M6 3.5L11.5 9 6 14.5',
  check: 'M3.5 9.2l3.3 3.3 7.7-7.7',
  abajo: 'M3.5 6L9 11.5 14.5 6',
  libro: 'M9 4.2A4.8 4.8 0 0 0 3.5 3v10.5A4.8 4.8 0 0 1 9 14.8M9 4.2A4.8 4.8 0 0 1 14.5 3v10.5A4.8 4.8 0 0 0 9 14.8M9 4.2v10.6',
  carpeta: 'M2.5 5h5l1.5 2h6.5v7.5h-13z',
  candado: 'M5 8V6a4 4 0 0 1 8 0v2M4 8h10v7H4zM9 11v1.5',
  pantalla: 'M2.5 3.5h13v9h-13zM6.5 15h5M9 12.5V15',
  microfono: 'M9 11a2.5 2.5 0 0 0 2.5-2.5v-4a2.5 2.5 0 0 0-5 0v4A2.5 2.5 0 0 0 9 11zM4.5 8.5a4.5 4.5 0 0 0 9 0M9 13v2M6.5 15h5',
}

export function EtiquetaAgente({ agente, modelo }: { agente?: string | null; modelo?: string }) {
  return (
    <div className="etiqueta-agente">
      {modelo ? <LogoProveedor prov="auto" modelo={modelo} tam={16} /> : <Ic d={IC.destello} tam={11} />}
      <span>{agente ? `Agente ${agente}` : 'Asistente'}{modelo ? ` · ${modelo}` : ''}</span>
    </div>
  )
}

export function Respuesta({ it }: { it: Extract<Item, { k: 'respuesta' }> }) {
  return (
    <div className="respuesta">
      {(it.agente || it.modelo) && <EtiquetaAgente agente={it.agente} modelo={it.modelo} />}
      <Markdown texto={it.texto} />
      {it.vivo && <span className="cursor" />}
    </div>
  )
}

export function Pensamiento({ it }: { it: Extract<Item, { k: 'pensamiento' }> }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <div className="pasos">
      <button className="paso" onClick={() => setAbierto(!abierto)}>
        <span className="paso-ic"><Ic d={IC.cerebro} /></span>
        <span className="paso-texto">{it.vivo ? 'Pensando…' : `Pensó${it.ms ? ` durante ${t(it.ms)}` : ''}`}</span>
        <span className={`paso-flecha ${abierto ? 'abierta' : ''}`}><Ic d={IC.flecha} tam={14} /></span>
      </button>
      {abierto && <div className="pensamiento-texto">{it.texto}</div>}
    </div>
  )
}

const dominio = (u?: string) => { try { return new URL(String(u)).hostname.replace(/^www\./, '') } catch { return '' } }

/** Las direcciones que trajo una búsqueda, como fichas que se abren en el navegador. */
function Fuentes({ texto }: { texto: string }) {
  const vistas = new Set<string>()
  const lista = [...texto.matchAll(/\[([^\]]{1,120})\]\((https?:[^)\s]+)\)/g)].map((m) => ({ titulo: m[1], url: m[2], d: dominio(m[2]) }))
    .filter((f) => f.d && !vistas.has(f.d) && vistas.add(f.d)).slice(0, 4)
  return <div className="fuentes">{lista.map((f) => <button key={f.url} title={f.titulo} onClick={() => enviar({ tipo: 'enlace.abrir', url: f.url })}><i>{f.d[0].toUpperCase()}</i>{f.d}</button>)}</div>
}

/** Cómo se lee cada herramienta en una línea. */
function describir(p: Paso): { icono: string; texto: string } {
  const e = p.entrada || {}
  const base = (s?: string) => (s ? String(s).split('/').slice(-2).join('/') : '')
  switch (p.nombre) {
    case 'Read': return { icono: IC.doc, texto: `Leyó «${base(e.file_path)}»` }
    case 'Glob': return { icono: IC.lupa, texto: `Buscó archivos «${e.pattern}»` }
    case 'Grep': return { icono: IC.lupa, texto: `Buscó «${e.pattern}»${e.path ? ` en ${base(e.path)}` : ''}` }
    case 'Edit': return { icono: IC.lapiz, texto: `Editó «${base(e.file_path)}»` }
    case 'Write': return { icono: IC.mas, texto: `Escribió «${base(e.file_path)}»` }
    case 'NotebookEdit': return { icono: IC.lapiz, texto: `Editó el cuaderno «${base(e.notebook_path)}»` }
    case 'Agent': case 'Task': return { icono: IC.persona, texto: `Delegó a ${e.subagent_type || 'un subagente'}: ${e.description || ''}` }
    case 'mcp__equipo__delegar': return { icono: IC.persona, texto: `${p.estado === 'corriendo' ? 'Encargando al equipo' : p.resultado?.match(/^\[Hecho por ([^\]]+)\]/)?.[1] ? `Lo hizo ${p.resultado.match(/^\[Hecho por ([^\]]+)\]/)![1]}` : 'Encargo al equipo'}: ${String(e.encargo || '').slice(0, 90)}` }
    case 'mcp__equipo__capacidad': return { icono: IC.lista, texto: 'Revisó cuántos créditos quedan' }
    case 'mcp__web__buscar': return { icono: IC.lupa, texto: `${p.estado === 'corriendo' ? 'Buscando' : 'Buscó'} en la web: ${e.consulta || ''}` }
    case 'mcp__web__leer': return { icono: IC.doc, texto: `Leyó ${dominio(e.url)}` }
    case 'mcp__biblioteca__buscar': return { icono: IC.lupa, texto: `Buscó en la Biblioteca: ${e.consulta || ''}` }
    case 'mcp__biblioteca__leer': return { icono: IC.doc, texto: `Abrió «${base(e.ruta)}» de la Biblioteca` }
    case 'mcp__biblioteca__guardar': return { icono: IC.mas, texto: `Guardó «${base(e.ruta)}» en la Biblioteca` }
    default:
      if (p.nombre.startsWith('mcp__')) { const [, s, h] = p.nombre.split('__'); return { icono: IC.enchufe, texto: `Usó ${s} › ${h} (MCP)` } }
      return { icono: IC.lista, texto: p.nombre }
  }
}

export function Pasos({ it, esperando }: { it: Extract<Item, { k: 'pasos' }>; esperando: Set<string> }) {
  const [abierto, setAbierto] = useState<string | null>(null)
  const hechos = it.pasos.filter((p) => p.estado !== 'corriendo').length
  return (
    <div className="pasos">
      {it.pasos.length > 1 && (
        <div className="pasos-avance" title={`${hechos} de ${it.pasos.length} pasos`}>
          <StepPlayer steps={it.pasos.map((p) => ({ label: describir(p).texto }))} value={Math.min(hechos, it.pasos.length - 1)} playing={false} showControl={false} size={14} />
          <span>{hechos} de {it.pasos.length} pasos</span>
        </div>
      )}
      {it.pasos.map((p) => {
        const d = describir(p)
        const espera = esperando.has(p.id)
        return (
          <div key={p.id}>
            <button className={`paso ${p.estado === 'corriendo' && !espera ? 'vivo' : ''}`} onClick={() => setAbierto(abierto === p.id ? null : p.id)}>
              <span className="paso-ic"><Ic d={d.icono} /></span>
              <span className="paso-texto">{p.agente ? <em>{p.agente} · </em> : null}{d.texto}</span>
              {espera ? <span className="paso-estado naranja">Espera permiso</span> : p.estado === 'error' ? <span className="paso-estado rojo">No se hizo</span> : p.estado === 'corriendo' ? <span className="giro" /> : <span className="paso-flecha"><Ic d={IC.flecha} tam={14} /></span>}
            </button>
            {p.nombre === 'Write' && p.estado === 'ok' && p.entrada?.file_path && (
              <button className="archivo-creado" onClick={() => enviar({ tipo: 'abrir.archivo', ruta: p.entrada.file_path })}>
                <Ic d={IC.doc} /><span>{String(p.entrada.file_path).split('/').pop()}</span><em>Abrir</em>
              </button>
            )}
            {p.nombre === 'mcp__web__buscar' && p.estado === 'ok' && p.resultado && <Fuentes texto={p.resultado} />}
            {abierto === p.id && <pre className="paso-detalle">{p.resultado || JSON.stringify(p.entrada, null, 2)}</pre>}
          </div>
        )
      })}
    </div>
  )
}

export function Comando({ it }: { it: Extract<Item, { k: 'comando' }> }) {
  const sesion = useChat((s) => s.sesion)
  const [ahora, setAhora] = useState(Date.now())
  useEffect(() => {
    if (it.estado !== 'corriendo') return
    const r = setInterval(() => setAhora(Date.now()), 200)
    return () => clearInterval(r)
  }, [it.estado])
  const estado = { espera: 'Espera permiso', corriendo: `Corriendo · ${t(ahora - (it.t0 || ahora))}`, ok: `Terminó · ${t(it.ms)}`, error: `Código ${it.codigo ?? '—'} · ${t(it.ms)}`, cancelado: `Cancelado · ${t(it.ms)}` }[it.estado]
  return (
    <div className={`comando ${it.estado}`}>
      <div className="comando-barra">
        <Ic d={IC.terminal} />
        <code>$ {it.comando}</code>
        <span className={`comando-estado ${it.estado}`}>{estado}</span>
        {it.estado === 'corriendo' && <button className="boton-texto" onClick={() => motor('terminal.cancelar', { id: sesion, ejecucion: it.id })}>Cancelar</button>}
      </div>
      {it.salida && <pre className="comando-salida">{it.salida.slice(-8000)}</pre>}
    </div>
  )
}

/** Pasos del agente, en su orden: hecho, en curso y pendiente. Solo lectura, los marca el agente. */
export function Tareas({ lista }: { lista: Tarea[] }) {
  const hechas = lista.filter((x) => x.estado === 'completed').length
  return (
    <div className="tarjeta tareas">
      <div className="tareas-cabeza">
        <span>Pasos · {hechas} de {lista.length}</span>
        <div className="barra"><motion.div className="barra-relleno" animate={{ width: `${lista.length ? (hechas / lista.length) * 100 : 0}%` }} transition={{ type: 'spring', duration: 0.5, bounce: 0.1 }} /></div>
      </div>
      <ol className="pasos-plan">
        {lista.map((x) => (
          <li key={x.id} className={x.estado}>
            <span className="marca-paso">{x.estado === 'completed' ? <Ic d={IC.check} tam={11} /> : null}</span>
            <span>{x.estado === 'in_progress' ? x.activo || x.titulo : x.titulo}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function Diff({ bloques, nuevo }: { bloques: Bloque[]; nuevo?: boolean }) {
  return (
    <div className="diff">
      {bloques.map((b, i) => {
        let a = b.inicioAntes, d = b.inicioDespues
        return (
          <div key={i} className="diff-bloque">
            {b.lineas.map((l, j) => {
              const tipo = l[0] === '+' ? 'mas' : l[0] === '-' ? 'menos' : 'igual'
              const na = tipo !== 'mas' ? a++ : '', nd = tipo !== 'menos' ? d++ : ''
              return <div key={j} className={`diff-linea ${tipo}`}><span className="diff-n">{nuevo ? '' : na}</span><span className="diff-n">{nd}</span><span className="diff-t">{l.slice(1) || ' '}</span></div>
            })}
          </div>
        )
      })}
    </div>
  )
}

function responder(peticion: string, datos: Record<string, unknown>) {
  const id = useChat.getState().sesion
  return motor('sesion.responder', { id, peticion, ...datos })
}

export function Permiso({ e, resuelta }: { e: any; resuelta?: any }) {
  const proyecto = useChat((s) => s.proyecto)
  const [verDiff, setVerDiff] = useState(true)
  const titulo = e.tituloLargo || (e.clase === 'mcp' && /^El agente/.test(e.titulo || '') ? e.titulo : null) || (e.clase === 'archivo' ? `El agente quiere ${e.nuevo ? 'crear' : 'editar'} ${e.ruta}` : e.clase === 'comando' ? 'El agente quiere ejecutar un comando' : `El agente quiere usar ${String(e.herramienta).replace(/^mcp__/, '').replace('__', ' › ')}`)
  const sub = e.sub || (e.clase === 'archivo' ? `${proyecto?.nombre || 'Proyecto'} · +${e.mas} −${e.menos} líneas · se puede revertir en Cambios` : e.clase === 'comando' ? `${proyecto?.nombre || 'Proyecto'} · ${e.titulo || 'en la carpeta del proyecto'}` : 'Conexión MCP · revisa los datos que se envían')
  return (
    <div className={`tarjeta permiso ${resuelta ? 'resuelta' : ''}`}>
      <div className="permiso-cabeza">
        <span className="escudo"><Ic d={IC.escudo} tam={18} /></span>
        <div><div className="permiso-titulo">{titulo}</div><div className="permiso-sub">{sub}</div></div>
      </div>
      {e.clase === 'archivo' && (
        <div className="caja">
          <button className="caja-titulo" onClick={() => setVerDiff(!verDiff)}>{e.nuevo ? 'Antes: no existe · Después: archivo nuevo' : 'Antes / Después'} · <span className="mas">+{e.mas}</span> <span className="menos">−{e.menos}</span></button>
          {verDiff && <Diff bloques={e.bloques || []} nuevo={e.nuevo} />}
        </div>
      )}
      {e.clase === 'comando' && <div className="caja mono">$ {e.comando}</div>}
      {e.clase === 'mcp' && (e.resumen ? <div className="caja">{e.resumen.map((l: string, i: number) => <div key={i}>{l}</div>)}</div> : e.entrada && Object.keys(e.entrada).length > 0 && <pre className="caja mono">{JSON.stringify(e.entrada, null, 2)}</pre>)}
      {resuelta ? (
        <div className="resuelta-texto">{resuelta.decision === 'expirada' ? 'Ya no se puede responder (se cerró el motor).' : resuelta.decision === 'negar' ? (resuelta.cancelado ? 'Cancelado.' : 'No permitido.') : resuelta.decision === 'siempre' ? 'Permitido siempre en este proyecto.' : 'Permitido una vez.'}</div>
      ) : (
        <div className="botones">
          <button className="boton principal" onClick={() => responder(e.peticion, { decision: 'permitir' })}>Permitir una vez</button>
          <button className="boton contorno" onClick={() => responder(e.peticion, { decision: 'siempre' })}>Siempre en este proyecto</button>
          <button className="boton-texto" onClick={() => responder(e.peticion, { decision: 'negar' })}>No permitir</button>
        </div>
      )}
    </div>
  )
}

export function Pregunta({ e, resuelta }: { e: any; resuelta?: any }) {
  const preguntas: any[] = e.preguntas || []
  const [i, setI] = useState(0)
  const [resp, setResp] = useState<Record<string, string>>({})
  const [elegidas, setElegidas] = useState<string[]>([])
  const [otra, setOtra] = useState('')
  const q = preguntas[i]
  if (!q) return null
  if (resuelta) {
    const r = resuelta.respuestas || {}
    return <div className="tarjeta pregunta resuelta"><div className="pregunta-meta">Pregunta respondida</div>{preguntas.map((p, k) => <div key={k} className="resuelta-texto">{p.question} → <b>{r[p.question] || (resuelta.decision === 'expirada' ? 'sin respuesta' : 'saltada')}</b></div>)}</div>
  }
  const siguiente = (valor: string) => {
    const nuevo = { ...resp, [q.question]: valor }
    setResp(nuevo); setElegidas([]); setOtra('')
    if (i + 1 < preguntas.length) setI(i + 1)
    else responder(e.peticion, { decision: 'responder', respuestas: nuevo })
  }
  const enviarActual = () => {
    const v = otra.trim() || elegidas.join(', ')
    if (v) siguiente(v)
  }
  return (
    <div className="tarjeta pregunta">
      <div className="pregunta-meta">PREGUNTA · {i + 1} DE {preguntas.length}{q.header ? ` · ${q.header}` : ''}</div>
      <div className="pregunta-titulo">{q.question}</div>
      {(q.options || []).map((o: any, k: number) => {
        const sel = elegidas.includes(o.label)
        return (
          <button key={k} className={`opcion ${sel ? 'sel' : ''}`} onClick={() => (q.multiSelect ? setElegidas(sel ? elegidas.filter((x) => x !== o.label) : [...elegidas, o.label]) : setElegidas([o.label]))}
            onDoubleClick={() => !q.multiSelect && siguiente(o.label)}>
            <span className="opcion-n">{k + 1}</span>
            <span className="opcion-texto"><span>{o.label}</span>{o.description && <small>{o.description}</small>}</span>
            {k === 0 && /recomend/i.test(o.label + (o.description || '')) && <span className="chip verde">Recomendada</span>}
          </button>
        )
      })}
      <div className="pregunta-pie">
        <input value={otra} onChange={(x) => setOtra(x.target.value)} onKeyDown={(x) => x.key === 'Enter' && enviarActual()} placeholder="Escribe otra respuesta…" />
        <button className="boton-texto" onClick={() => siguiente('')}>Saltar</button>
        <button className="boton principal" disabled={!otra.trim() && !elegidas.length} onClick={enviarActual}>Responder ↵</button>
      </div>
    </div>
  )
}

export function Plan({ e, resuelta }: { e: any; resuelta?: any }) {
  const [nota, setNota] = useState<string | null>(null)
  const pasos = (String(e.plan).match(/^\s*(\d+\.|[-*])\s+/gm) || []).length
  return (
    <div className={`tarjeta plan ${resuelta ? 'resuelta' : ''}`}>
      <div className="plan-cabeza"><Ic d={IC.lista} /><span>Plan{pasos ? ` · ${pasos} pasos` : ''} · {resuelta ? (resuelta.decision === 'aprobar' ? 'aprobado' : 'sin aprobar') : 'espera tu aprobación'}</span></div>
      <Markdown texto={e.plan} />
      {!resuelta && (nota === null ? (
        <div className="botones">
          <button className="boton principal" onClick={() => responder(e.peticion, { decision: 'aprobar' })}>Aprobar y construir</button>
          <button className="boton contorno" onClick={() => setNota('')}>Seguir planeando</button>
          <span className="plan-pie">Responsable: tú · aprueba: tú</span>
        </div>
      ) : (
        <div className="pregunta-pie">
          <input autoFocus value={nota} onChange={(x) => setNota(x.target.value)} onKeyDown={(x) => x.key === 'Enter' && responder(e.peticion, { decision: 'negar', nota })} placeholder="¿Qué cambio en el plan?" />
          <button className="boton principal" onClick={() => responder(e.peticion, { decision: 'negar', nota })}>Enviar</button>
        </div>
      ))}
      {resuelta?.nota && <div className="resuelta-texto">Pediste: {resuelta.nota}</div>}
    </div>
  )
}

export function Propuesta({ e, resuelta }: { e: any; resuelta?: any }) {
  const [quitar, setQuitar] = useState<string[]>([])
  const [cambiando, setCambiando] = useState(false)
  const elegidos = e.agentes.filter((a: any) => !quitar.includes(a.nombre))
  return (
    <div className={`propuesta ${resuelta ? 'resuelta' : ''}`}>
      <span className="propuesta-ic"><Ic d={IC.destello} tam={14} /></span>
      <div className="propuesta-cuerpo">
        <div>{e.texto || 'Para esto propongo activar'}</div>
        <div className="chips">
          {e.agentes.map((a: any) => (
            <button key={a.nombre} title={a.descripcion} className={`chip azul ${quitar.includes(a.nombre) ? 'apagado' : ''}`} onClick={() => cambiando && setQuitar(quitar.includes(a.nombre) ? quitar.filter((x) => x !== a.nombre) : [...quitar, a.nombre])}>{a.nombre}</button>
          ))}
        </div>
      </div>
      {resuelta ? <span className="resuelta-texto">{resuelta.decision === 'activar' ? 'Activado' : 'Sin agentes'}</span> : (
        <div className="botones">
          <button className="boton principal" onClick={() => responder(e.peticion, { decision: elegidos.length ? 'activar' : 'sin', respuestas: { agentes: elegidos.map((a: any) => a.nombre) } })}>Activar</button>
          <button className="boton gris" onClick={() => (cambiando ? responder(e.peticion, { decision: 'sin' }) : setCambiando(true))}>{cambiando ? 'Sin agentes' : 'Cambiar'}</button>
        </div>
      )}
    </div>
  )
}
