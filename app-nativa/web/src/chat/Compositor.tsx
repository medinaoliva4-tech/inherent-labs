import { ir } from './nav'
// Compositor (435:4306 y R3): texto con @ (archivos y agentes) y / (apps, comandos y skills),
// ＋ adjuntar, modo Preguntar / Construir / Planear, modelo con esfuerzo, micrófono y enviar / detener.
import { Uso } from './Uso'
import { SelectorModelo } from './SelectorModelo'
import { colocar } from './colocar'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Command } from 'cmdk'
import { AnimatePresence, motion } from 'motion/react'
import { enviar, motor, escuchar } from './puente'
import { nombreModelo, useChat } from './almacen'
import { Ic, IC } from './Tarjetas'
import { LogoProveedor } from './Logos'
import { useIA } from './ia'
import { leerAdjunto, type Adjunto } from './adjuntos'

type Mencion = { tipo: 'archivo' | 'agente' | 'skill'; nombre: string; ruta?: string }
const MODOS: [string, string, string][] = [['automatico', 'Automático', 'Lee, planea o construye según lo que pidas; pide permiso antes de cambiar algo'], ['preguntar', 'Preguntar', 'Solo lee y responde'], ['construir', 'Construir', 'Edita y ejecuta con tu permiso'], ['planear', 'Planear', 'Investiga y propone un plan antes de tocar nada']]
const ICONO_MODO: Record<string, string> = { automatico: IC.destello, preguntar: IC.lupa, construir: IC.lapiz, planear: IC.lista }
const COMANDOS = [
  { id: 'nuevo', titulo: 'Nuevo chat', detalle: 'Empieza una conversación en este proyecto' },
  { id: 'terminal', titulo: 'Terminal', detalle: 'Abre la terminal del proyecto' },
  { id: 'cambios', titulo: 'Cambios', detalle: 'Ver y revertir lo que editó el agente' },
  { id: 'archivos', titulo: 'Archivos', detalle: 'Árbol del proyecto' },
  { id: 'modelos', titulo: 'Modelos', detalle: 'Conectar proveedores y llaves' },
  { id: 'conexiones', titulo: 'Conexiones MCP', detalle: 'Servidores y herramientas' },
]
const APPS = [['tareas', 'Tareas'], ['calendario', 'Calendario'], ['proyectos', 'Proyectos'], ['mensajes', 'Mensajes']]

export function Compositor() {
  const s = useChat()
  const yoSinCensura = useIA((x) => x.yoSinCensura)
  const [texto, setTexto] = useState('')
  const [menciones, setMenciones] = useState<Mencion[]>([])
  const [menu, setMenu] = useState<null | { tipo: '@' | '/'; desde: number; filtro: string }>(null)
  const [abierto, setAbierto] = useState<null | 'modo' | 'modelo' | 'mas'>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const [adjuntos, setAdjuntos] = useState<Adjunto[]>([])
  const [encima, setEncima] = useState(false)
  const selector = useRef<HTMLInputElement>(null)
  const adjuntar = async (lista: Iterable<File>) => {
    for (const f of lista) {
      try { const a = await leerAdjunto(f); setAdjuntos((x) => [...x, a].slice(0, 10)) }
      catch (e) { useChat.getState().evento({ tipo: 'error', texto: String((e as Error).message) }) }
    }
  }
  useEffect(() => { if (s.borrador) { setTexto(s.borrador); s.set({ borrador: '' }); area.current?.focus() } }, [s.borrador])
  // Soltar archivos en cualquier parte de la ventana los adjunta.
  useEffect(() => {
    const sobre = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); setEncima(true) } }
    const fuera = (e: DragEvent) => { if (!e.relatedTarget) setEncima(false) }
    const soltar = (e: DragEvent) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); setEncima(false); adjuntar(Array.from(e.dataTransfer.files)) }
    window.addEventListener('dragover', sobre); window.addEventListener('dragleave', fuera); window.addEventListener('drop', soltar)
    return () => { window.removeEventListener('dragover', sobre); window.removeEventListener('dragleave', fuera); window.removeEventListener('drop', soltar) }
  }, [])
  // Cola: mientras responde, ⌘↩ guarda el mensaje y sale solo al terminar.
  const [cola, setCola] = useState<string[]>([])
  // Dictado real: reconocimiento de voz de macOS (SFSpeechRecognizer) por el puente nativo.
  const [dictando, setDictando] = useState(false)
  const baseDictado = useRef('')
  useEffect(() => { const quitar = escuchar((m: any) => {
    if (m.tipo !== 'dictado') return
    if (m.error) { setDictando(false); useChat.getState().evento({ tipo: 'error', texto: m.error }); return }
    if (typeof m.texto === 'string') setTexto((baseDictado.current ? baseDictado.current + ' ' : '') + m.texto)
    if (m.final || m.activo === false) setDictando(false)
  }); return () => { quitar() } }, [])
  const alternarDictado = () => {
    const activo = !dictando
    if (activo) baseDictado.current = texto.trim()
    setDictando(activo)
    enviar({ tipo: 'dictado', activo })
  }
  useEffect(() => {
    if (!s.ocupada && cola.length) { const [sig, ...resto] = cola; setCola(resto); mandar(sig) }
  }, [s.ocupada])

  useEffect(() => { area.current?.focus() }, [s.sesion])
  // Una línea en vacío; crece con el texto hasta 8 y después se desplaza.
  useLayoutEffect(() => {
    const a = area.current
    if (!a) return
    const medir = () => {
      // Vacío no se mide: con la vista web aún sin ancho, el texto de ayuda partido estiraba la caja.
      a.style.height = '24px'
      const alto = a.value ? a.scrollHeight : 24
      a.style.height = Math.min(192, Math.max(24, alto)) + 'px'
      a.style.overflowY = alto > 192 ? 'auto' : 'hidden'
    }
    medir()
    let ancho = a.clientWidth
    const o = new ResizeObserver(() => { if (a.clientWidth !== ancho) { ancho = a.clientWidth; medir() } })
    o.observe(a)
    return () => o.disconnect()
  }, [texto])

  const detectar = (valor: string, cursor: number) => {
    const antes = valor.slice(0, cursor)
    const m = /(^|\s)([@/])([^\s@/]*)$/.exec(antes)
    if (m && (m[2] === '@' || antes.trimStart().startsWith('/') || m[1] !== '' || m.index === 0)) setMenu({ tipo: m[2] as '@' | '/', desde: cursor - m[3].length - 1, filtro: m[3] })
    else setMenu(null)
  }

  const insertar = (m: Mencion, etiqueta: string) => {
    if (!menu) return
    const fin = menu.desde + 1 + menu.filtro.length
    setTexto(texto.slice(0, menu.desde) + etiqueta + ' ' + texto.slice(fin))
    setMenciones([...menciones.filter((x) => x.nombre !== m.nombre), m])
    setMenu(null)
    area.current?.focus()
  }

  const comando = (id: string) => {
    setMenu(null)
    setTexto(menu ? texto.slice(0, menu.desde) : texto)
    if (id === 'nuevo') enviar({ tipo: 'navegar', id: 'chat:nuevo' })
    else if (id === 'terminal') enviar({ tipo: 'terminal', abrir: true })
    else if (id === 'cambios' || id === 'archivos') s.set({ panel: id })
    else if (id === 'modelos' || id === 'conexiones') enviar({ tipo: 'navegar', id: `ajustes:${id}` })
    else enviar({ tipo: 'navegar', id })
  }

  async function mandar(desdeCola?: string) {
    const t = (desdeCola ?? texto).trim()
    const conmigo = desdeCola ? [] : adjuntos
    if (!t && !conmigo.length) return
    if (s.ocupada) { if (t) { setCola((c) => [...c, t]); setTexto('') } return }
    let id = s.sesion
    try {
      if (!id) {
        const r = await motor('sesion.crear', { carpeta: s.proyecto?.ruta ?? null, cliente: s.cliente, privado: s.privado, sinCensura: s.sinCensura, computador: s.computador && !s.sinCensura, modelo: s.modelo, esfuerzo: s.esfuerzo, modo: s.modo === 'automatico' ? 'construir' : s.modo })
        id = r.id as string
        useChat.setState({ sesion: id })
        enviar({ tipo: 'navegar', id: `chat:${id}` })
        ir('chat')
      }
      const usadas = menciones.filter((m) => t.includes(m.tipo === 'skill' ? `/${m.nombre}` : `@${m.nombre}`)).map((m) => ({ tipo: m.tipo, nombre: m.nombre, ruta: m.ruta }))
      if (!desdeCola) { setTexto(''); setMenciones([]); setAdjuntos([]) }
      useChat.setState({ ocupada: true })
      await motor('sesion.enviar', { id, texto: t, menciones: usadas, adjuntos: conmigo })
    } catch (e) {
      useChat.getState().evento({ tipo: 'error', texto: String((e as Error).message) })
      useChat.setState({ ocupada: false })
    }
  }

  const ajustar = (p: Record<string, string>) => {
    s.set(p as any)
    const q = p.modo === 'automatico' ? { ...p, modo: 'construir' } : p
    if (s.sesion) motor('sesion.ajustar', { id: s.sesion, ...q }).catch(() => {})
  }

  const archivos = useMemo(() => s.archivos.filter((a) => !a.carpeta), [s.archivos])
  const actual = s.modelos.find((m) => m.ref === s.modelo)

  return (
    <div className={`compositor ${encima ? 'soltando' : ''}`} data-zona="compositor">
      <input ref={selector} type="file" multiple hidden onChange={(e) => { adjuntar(Array.from(e.target.files || [])); e.target.value = '' }} />
      <AnimatePresence>
        {menu && (
          <motion.div ref={colocar} className="menu-flotante menu-arroba" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: 0.16 }}>
            <Command shouldFilter label={menu.tipo === '@' ? 'Contexto' : 'Comandos'} onKeyDown={(e) => { if (e.key === 'Escape') setMenu(null) }}>
              <Command.Input value={menu.filtro} onValueChange={(v) => setMenu({ ...menu, filtro: v })} className="oculto" autoFocus={false} />
              <Command.List>
                <Command.Empty>Nada con «{menu.filtro}»</Command.Empty>
                {menu.tipo === '@' ? (
                  <>
                    {s.agentes.length > 0 && (
                      <Command.Group heading="Agentes · escribe para filtrar">
                        {s.agentes.map((a) => (
                          <Command.Item key={a.nombre} value={`agente ${a.nombre} ${a.descripcion}`} onSelect={() => insertar({ tipo: 'agente', nombre: a.nombre }, `@${a.nombre}`)}>
                            <span className="avatar-agente" /><div><div>@{a.nombre}</div><small>{a.descripcion.slice(0, 70)}</small></div>
                          </Command.Item>
                        ))}
                      </Command.Group>
                    )}
                    <Command.Group heading="Archivos del proyecto">
                      {archivos.slice(0, 400).map((a) => (
                        <Command.Item key={a.ruta} value={`archivo ${a.ruta}`} onSelect={() => insertar({ tipo: 'archivo', nombre: a.nombre, ruta: a.ruta }, `@${a.nombre}`)}>
                          <Ic d={IC.doc} /><div><div>{a.nombre}</div><small>{a.ruta}</small></div>
                        </Command.Item>
                      ))}
                    </Command.Group>
                  </>
                ) : (
                  <>
                    <Command.Group heading="Comandos">
                      {COMANDOS.map((c) => <Command.Item key={c.id} value={`${c.id} ${c.titulo}`} onSelect={() => comando(c.id)}><span className="barra-cmd">/</span><div><div>{c.titulo}</div><small>{c.detalle}</small></div></Command.Item>)}
                    </Command.Group>
                    {s.skills.length > 0 && (
                      <Command.Group heading="Skills del proyecto">
                        {s.skills.map((k) => <Command.Item key={k.nombre} value={`skill ${k.nombre} ${k.descripcion}`} onSelect={() => insertar({ tipo: 'skill', nombre: k.nombre }, `/${k.nombre}`)}><Ic d={IC.destello} /><div><div>/{k.nombre}</div><small>{k.descripcion.slice(0, 70)}</small></div></Command.Item>)}
                      </Command.Group>
                    )}
                    <Command.Group heading="Apps">
                      {APPS.map(([id, t]) => <Command.Item key={id} value={`app ${t}`} onSelect={() => comando(id)}><Ic d={IC.lista} /><div><div>{t}</div><small>Abrir en el Lab</small></div></Command.Item>)}
                    </Command.Group>
                  </>
                )}
              </Command.List>
            </Command>
          </motion.div>
        )}
      </AnimatePresence>

      {cola.length > 0 && (
        <div className="cola">
          {cola.map((c, i) => <span key={i} className="en-cola" title={c}>En cola · {c.slice(0, 40)}{c.length > 40 ? '…' : ''}<button onClick={() => setCola(cola.filter((_, j) => j !== i))}>×</button></span>)}
        </div>
      )}
      {adjuntos.length > 0 && (
        <div className="adjuntos">
          {adjuntos.map((a, i) => (
            <span key={i} className="adjunto-chip">
              {a.imagen ? <img src={a.imagen} alt="" /> : <Ic d={IC.doc} tam={13} />}{a.nombre}
              <button title="Quitar" onClick={() => setAdjuntos(adjuntos.filter((_, j) => j !== i))}>×</button>
            </span>
          ))}
        </div>
      )}
      <div className="caja">
        <textarea
          ref={area}
          value={texto}
          rows={1}
          onPaste={(e) => { const f = Array.from(e.clipboardData.files); if (f.length) { e.preventDefault(); adjuntar(f) } }}
          placeholder={dictando ? 'Escuchando… habla y lo escribo' : s.ocupada ? '⌘↩ para poner en cola' : s.items.length ? 'Responde o pide un cambio…' : '¿En qué trabajamos hoy?'}
          onChange={(e) => { setTexto(e.target.value); detectar(e.target.value, e.target.selectionStart) }}
          onKeyDown={(e) => {
            if (menu && ['ArrowDown', 'ArrowUp', 'Enter', 'Tab'].includes(e.key)) {
              e.preventDefault()
              const lista = document.querySelector('.menu-arroba [cmdk-root]')
              lista?.dispatchEvent(new KeyboardEvent('keydown', { key: e.key === 'Tab' ? 'Enter' : e.key, bubbles: true }))
              return
            }
            if (e.key === 'Escape') { setMenu(null); setAbierto(null); if (dictando) alternarDictado() }
            if (e.key === 'Enter' && e.metaKey) { e.preventDefault(); if (texto.trim()) { if (s.ocupada) { setCola([...cola, texto.trim()]); setTexto('') } else mandar() } return }
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!s.ocupada) mandar() }
          }}
        />
        <div className="barra-compositor">
        <div className="ancla">
          <button className="redondo mas" title="Adjuntar, carpeta, datos privados y herramientas" onClick={() => setAbierto(abierto === 'mas' ? null : 'mas')}><Ic d={IC.mas} tam={20} /></button>
          <AnimatePresence>
            {abierto === 'mas' && (
              <motion.div ref={colocar} className="menu-flotante menu-mas" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ type: 'spring', duration: 0.28, bounce: 0 }}>
                <div className="mm-mosaico">
                  <button onClick={() => { setAbierto(null); selector.current?.click() }}><i><Ic d={IC.doc} tam={20} /></i><b>Adjuntar</b><small>Fotos o archivos</small></button>
                  <button className="solo-mac" onClick={() => { setAbierto(null); enviar({ tipo: 'carpeta.elegir' }) }}><i><Ic d={IC.carpeta} tam={20} /></i><b>Carpeta</b><small>Del proyecto</small></button>
                  <button className="solo-mac" disabled={!s.proyecto} title={s.proyecto ? 'También con @ en el texto' : 'Elige antes una carpeta'} onClick={() => {
                    setAbierto(null)
                    const pos = area.current?.selectionStart ?? texto.length
                    const nuevo = texto.slice(0, pos) + (pos && !/\s$/.test(texto.slice(0, pos)) ? ' @' : '@') + texto.slice(pos)
                    setTexto(nuevo); setMenu({ tipo: '@', desde: nuevo.indexOf('@', pos), filtro: '' }); area.current?.focus()
                  }}><i>@</i><b>Mencionar</b><small>Un archivo</small></button>
                  <button onClick={() => { setAbierto(null); enviar({ tipo: 'contexto.abrir', general: 'PERSONAL' }) }}><i><Ic d={IC.persona} tam={20} /></i><b>Mis reglas</b><small>Cómo trabajar</small></button>
                  <button onClick={() => { setAbierto(null); enviar({ tipo: 'contexto.abrir', general: 'EMPRESA' }) }}><i><Ic d={IC.destello} tam={20} /></i><b>La empresa</b><small>Lo que sabe</small></button>
                  <button onClick={() => { setAbierto(null); ir('biblioteca') }}><i><Ic d={IC.libro} tam={20} /></i><b>Biblioteca</b><small>Tus páginas</small></button>
                </div>
                <div className="sep" />
                <button className="fila-menu" disabled={!!s.sesion} onClick={() => s.set({ privado: !s.privado })} title={s.sesion ? 'Se decide al empezar el chat' : 'Solo modelo propio o de pago sin entrenamiento'}>
                  <Candado /><div><div>Datos privados</div></div>
                  <label className="interruptor" onClick={(e) => e.preventDefault()}><input type="checkbox" checked={s.privado} readOnly /><span /></label>
                </button>
                <button className="fila-menu solo-mac" disabled={!s.config?.computador?.activo} title={s.config?.computador?.activo ? 'Ver la pantalla y usar apps, con permiso por app' : 'Está apagado: se enciende en Ajustes › IA y datos'}
                  onClick={() => { const v = !s.computador; s.set({ computador: v, ...(v ? { privado: true } : {}) }); if (s.sesion) motor('sesion.ajustar', { id: s.sesion, computador: v }).catch(() => {}) }}>
                  <Pantalla /><div><div>Usar el computador</div></div>
                  <label className="interruptor" onClick={(e) => e.preventDefault()}><input type="checkbox" checked={s.computador && !!s.config?.computador?.activo} readOnly /><span /></label>
                </button>
                {yoSinCensura && (
                  <button className="fila-menu" disabled={!!s.sesion} onClick={() => s.set({ sinCensura: !s.sinCensura, ...(!s.sinCensura ? { computador: false } : {}) })} title="Modelos abiertos sin filtros · modo Preguntar, sin herramientas">
                    <Ic d={IC.destello} /><div><div>Sin censura</div></div>
                    <label className="interruptor" onClick={(e) => e.preventDefault()}><input type="checkbox" checked={s.sinCensura} readOnly /><span /></label>
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="debajo">
        <div className="ancla">
          <button className="texto-boton pastilla" title="Modo de trabajo" onClick={() => setAbierto(abierto === 'modo' ? null : 'modo')}><Ic d={ICONO_MODO[s.modo] || IC.destello} tam={15} /><span>{MODOS.find((m) => m[0] === s.modo)?.[1]}</span><Ic d={IC.abajo} tam={10} /></button>
          {abierto === 'modo' && (
            <div className="menu-flotante menu-modo" ref={colocar}>
              {MODOS.map(([id, t, d]) => <button key={id} className={`fila-menu ${s.modo === id ? 'sel' : ''}`} onClick={() => { ajustar({ modo: id }); setAbierto(null) }}><i className="modo-icono"><Ic d={ICONO_MODO[id]} tam={16} /></i><div><div>{t}</div><small>{d}</small></div>{s.modo === id && <Ic d={IC.check} />}</button>)}
            </div>
          )}
        </div>
        {s.sinCensura && <span className="privado-chip" title="Modelos sin filtros; modo Preguntar, sin terminal ni conexiones">Sin censura</span>}
        {s.privado && <span className="privado-chip" title="Este chat solo usa modelos aptos para datos privados"><Candado /> Privado</span>}
        <div className="espacio" />
        {s.modeloActual && s.ocupada && <span className="en-uso">Responde {s.modeloActual}</span>}
        <Uso />
        <div className="ancla">
          <button className="texto-boton pastilla modelo" title="Elegir quién responde" onClick={() => setAbierto(abierto === 'modelo' ? null : 'modelo')}>
            <LogoProveedor prov={actual?.prov || s.modelo.split(':')[0]} modelo={s.modelo} tam={20} />
            <span>{s.modelo === 'auto' ? 'Automático' : nombreModelo(s.modelo, s.modelos)}</span>
            <Ic d={IC.abajo} tam={10} />
          </button>
          {abierto === 'modelo' && <SelectorModelo cerrar={() => setAbierto(null)} ajustar={ajustar} />}
        </div>
        </div>
        <button className={`redondo dictado ${dictando ? 'activo' : ''}`} title={dictando ? 'Detener dictado (Esc)' : 'Dictar: transcribe tu voz con el reconocimiento de macOS'} onClick={alternarDictado}>
          {dictando ? <span className="ondas"><i /><i /><i /></span> : <Microfono />}
        </button>
        <button className="redondo voz" title="Conversar por voz" onClick={() => enviar({ tipo: 'voz', activo: true, sesion: s.sesion, cliente: s.cliente, privado: s.privado || s.sinCensura })}><Ondas /></button>
        {s.ocupada ? (
          <button className="enviar detener" title="Detener" onClick={() => s.sesion && motor('sesion.cancelar', { id: s.sesion })}><span className="cuadro" /></button>
        ) : (
          <button className="enviar" title="Enviar (↵)" disabled={!texto.trim() && !adjuntos.length} onClick={() => mandar()}><Ic d="M9 14.5V3.5M4.5 8 9 3.5 13.5 8" tam={18} /></button>
        )}
        </div>
      </div>
    </div>
  )
}

const Candado = () => <Ic d={IC.candado} tam={16} />
const Pantalla = () => <Ic d={IC.pantalla} tam={16} />
const Ondas = () => <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M3 7.5v3M6 5v8M9 3v12M12 5.5v7M15 7.5v3" /></svg>
const Microfono = () => <Ic d={IC.microfono} tam={18} />
