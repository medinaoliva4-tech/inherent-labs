// Ajustes › IA y datos (plan 32): tres capas con cuota y costo (se arrastran entre capas), regla de datos privados,
// «sin censura» por persona (solo el CEO lo habilita) y uso del computador (apagado por defecto; permiso por app).
import { useEffect, useState } from 'react'
import { guardar } from './Ajustes'
import { AnimatePresence, motion } from 'motion/react'
import { useChat } from './almacen'
import { motor } from './puente'
import { CAPAS, INFO, USO_PRUEBA, puedeSerPrivado, useIA, type Capa } from './ia'
import { LogoProveedor } from './Logos'

const LOGO: Record<string, string> = { google: 'gemini' }

export function AjustesIA() {
  return (
    <>
      <Capas />
      <SinCensura />
      <UsoComputador />
    </>
  )
}

function Capas() {
  const { capas, privado, mover, marcarPrivado, aviso, servidor } = useIA()
  const { cuenta, proveedores } = useChat()
  const [arrastrando, setArrastrando] = useState<string | null>(null)
  const [sobre, setSobre] = useState<Capa | null>(null)
  const prueba = cuenta === 'prueba'
  const config = useChat((s) => s.config)
  // El motor recibe las capas y las marcas: es quien aplica la regla en cada turno.
  useEffect(() => {
    const ia = { capas, privado }
    if (config && JSON.stringify(config.ia) !== JSON.stringify(ia)) guardar({ ...config, ia })
  }, [capas, privado, config])
  const conectado = (id: string) => proveedores.find((p) => p.id === id)?.listo
  const costoTotal = prueba ? Object.values(USO_PRUEBA).reduce((a, u) => a + u.costoMes, 0) : 0
  return (
    <section className="seccion-ajustes">
      <h2>Tres capas · el enrutador decide primero por sensibilidad del dato y después por dificultad</h2>
      <div className="regla-privada">
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3.5" y="8" width="11" height="7.5" rx="2" /><path d="M6 8V5.8a3 3 0 0 1 6 0V8" /></svg>
        <div><b>Datos privados</b> (contratos, finanzas, NDA, datos personales) nunca van a un nivel gratuito: solo modelo propio o proveedor de pago con contrato de no entrenamiento. Lo impide el motor del chat, no solo esta pantalla.</div>
      </div>
      <div className="capas">
        {CAPAS.map((c) => (
          <div key={c.id} className={`capa ${sobre === c.id ? 'sobre' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setSobre(c.id) }} onDragLeave={() => setSobre(null)}
            onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (id) mover(id, c.id); setSobre(null); setArrastrando(null) }}>
            <div className="capa-titulo">{c.titulo}</div>
            <div className="capa-para">{c.para}</div>
            <AnimatePresence initial={false}>
              {capas[c.id].map((id, i) => {
                const info = INFO[id]
                if (!info) return null
                const uso = prueba ? USO_PRUEBA[id] : undefined
                const f = uso && info.limite ? Math.min(1, uso.hoy / info.limite) : 0
                const esPrivado = !!privado[id] && puedeSerPrivado(id)
                return (
                  <motion.div key={id} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: arrastrando === id ? 0.4 : 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ type: 'spring', duration: 0.38, bounce: 0.15 }}
                    className="capa-prov" draggable onDragStart={(e: any) => { e.dataTransfer.setData('text/plain', id); setArrastrando(id) }} onDragEnd={() => { setArrastrando(null); setSobre(null) }}
                    onDragOver={(e: any) => { e.preventDefault(); e.stopPropagation(); setSobre(c.id) }}
                    onDrop={(e: any) => { e.preventDefault(); e.stopPropagation(); const otro = e.dataTransfer.getData('text/plain'); if (otro && otro !== id) mover(otro, c.id, id); setSobre(null); setArrastrando(null) }}>
                    <div className="capa-prov-cabeza">
                      <span className="orden">{i + 1}</span>
                      <LogoProveedor prov={LOGO[id] || id} tam={24} />
                      <div className="capa-prov-nombre"><div>{info.nombre}</div><small title={info.nota}>{info.cuota}</small></div>
                      <button className={`candado ${esPrivado ? 'si' : ''}`} disabled={!puedeSerPrivado(id)} title={puedeSerPrivado(id) ? (esPrivado ? 'Apto para datos privados' : 'Marcar apto para datos privados') : info.entrena ? 'Entrena con tus prompts: nunca datos privados' : 'Nivel gratuito: nunca datos privados'} onClick={() => marcarPrivado(id, !esPrivado)}>
                        <svg width="13" height="13" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="3.5" y="8" width="11" height="7.5" rx="2" /><path d={esPrivado ? 'M6 8V5.8a3 3 0 0 1 6 0V8' : 'M6 8V5.8a3 3 0 0 1 5.6-1.5'} /></svg>
                      </button>
                    </div>
                    <div className="capa-prov-pie">
                      <span className={`etiqueta ${info.plan}`}>{{ gratis: 'Gratis', pago: 'De pago', propio: 'Propio' }[info.plan]}</span>
                      {info.entrena && <span className="etiqueta aviso">Entrena con los prompts</span>}
                      {!info.enMotor ? <span className="etiqueta tenue">Falta en el motor</span> : conectado(id) ? <span className="etiqueta ok">Conectado</span> : <span className="etiqueta tenue">Sin llave</span>}
                      <span className="espacio" />
                      <span className="tenue">{uso ? (info.limite ? `${uso.hoy.toLocaleString('es-MX')} / ${info.limite.toLocaleString('es-MX')} hoy` : `${uso.hoy} hoy`) : 'cuota: espera al motor'}{uso && uso.costoMes > 0 ? ` · $${uso.costoMes.toFixed(1)}` : ''}</span>
                    </div>
                    {info.limite ? <div className="cuota"><i style={{ width: `${Math.max(2, f * 100)}%`, background: f > 0.8 ? 'var(--naranja)' : 'var(--azul)' }} /></div> : null}
                  </motion.div>
                )
              })}
            </AnimatePresence>
            {!capas[c.id].length && <div className="vacio-texto">Arrastra un proveedor aquí</div>}
          </div>
        ))}
      </div>
      <p className="ayuda">Arrastra para cambiar de capa o de orden: si uno se acaba (cuota, saldo, caída), el enrutador salta al siguiente de la misma capa y registra el costo. {prueba ? `Costo del mes (ejemplo): $${costoTotal.toFixed(1)} USD.` : 'Las cuotas consumidas y el costo llegan cuando el motor los reporte.'} Laya no es proveedor: decide en el servidor sin aparecer aquí.{servidor ? ' Las capas se guardan en el servidor (solo Management las cambia).' : ''}</p>
      {aviso && <p className="ayuda" style={{ color: 'var(--naranja, #ff9f0a)' }}>{aviso}</p>}
    </section>
  )
}

function SinCensura() {
  const { rol, equipo, nombre } = useChat()
  const { sinCensura, alternarSinCensura, servidor, personas, yoSinCensura, aviso } = useIA()
  const ceo = rol === 'ceo'
  // Con servidor, la lista y el estado son los del servidor (el permiso se guarda por persona allí).
  const gente = servidor && personas.length ? personas.filter((p) => p.nombre !== nombre).map((p) => ({ nombre: p.nombre, rol: equipo.find((x) => x.nombre === p.nombre)?.rol ?? '' })) : equipo
  const mio = servidor ? yoSinCensura : sinCensura.includes(nombre)
  return (
    <section className="tarjeta seccion-ajustes">
      <h2>Sin censura · lo habilita el CEO por persona</h2>
      <p className="ayuda">Modelos abiertos sin filtros, propios o vía OpenRouter, en una opción aparte y etiquetada. Siguen aplicando la ley y las reglas de cada proveedor, y no usa herramientas que envíen o publiquen sin aprobación.</p>
      {ceo ? (
        gente.length ? gente.map((p) => (
          <div key={p.nombre} className="fila-ajuste">
            <span>{p.nombre}</span><span className="tenue">{p.rol}</span><div className="espacio" />
            {sinCensura.includes(p.nombre) && <span className="estado naranja-suave">Habilitado</span>}
            <label className="interruptor"><input type="checkbox" checked={sinCensura.includes(p.nombre)} onChange={() => alternarSinCensura(p.nombre)} /><span /></label>
          </div>
        )) : <div className="vacio-texto">Cuando agregues personas al equipo podrás habilitarlo para cada una.</div>
      ) : (
        <div className="fila-ajuste"><span>{nombre || 'Tú'}</span><div className="espacio" /><span className={`estado ${mio ? 'naranja-suave' : ''}`}>{mio ? 'Habilitado por el CEO · elígelo en el + del chat' : 'No habilitado · lo decide el CEO'}</span></div>
      )}
      <p className="ayuda">{servidor ? 'Guardado en el servidor: aplica en todos tus dispositivos.' : 'Sin servidor: se guarda solo en este Mac y el motor no lo concede (necesita tu sesión).'}</p>
      {aviso && <p className="ayuda" style={{ color: 'var(--naranja, #ff9f0a)' }}>{aviso}</p>}
    </section>
  )
}

function UsoComputador() {
  const config = useChat((s) => s.config)
  const [abiertas, setAbiertas] = useState<{ id: string; nombre: string }[]>([])
  const [estado, setEstado] = useState<{ accesibilidad?: boolean; pantalla?: boolean; error?: string }>({})
  const actual = config?.computador ?? { activo: false, apps: [] }
  const poner = (computador: { activo: boolean; apps: string[] }) => config && guardar({ ...config, computador })
  useEffect(() => {
    if (!actual.activo) return
    motor('computador.apps').then((r) => setAbiertas(r.apps)).catch(() => {})
    motor('computador.estado').then(setEstado).catch(() => {})
  }, [actual.activo])
  const apps = [...abiertas, ...actual.apps.filter((id) => !abiertas.some((a) => a.id === id)).map((id) => ({ id, nombre: id }))]
  return (
    <section className="tarjeta seccion-ajustes">
      <div className="fila-ajuste" style={{ marginBottom: 6 }}>
        <h2 style={{ margin: 0 }}>Uso del computador</h2><div className="espacio" />
        <span className="estado">{actual.activo ? 'Encendido' : 'Apagado'}</span>
        <label className="interruptor"><input type="checkbox" checked={actual.activo} disabled={!config} onChange={() => poner({ ...actual, activo: !actual.activo })} /><span /></label>
      </div>
      <p className="ayuda">El agente puede ver y usar las apps que marques, por accesibilidad. Cada acción la apruebas, el botón de detener la corta y queda registrada. Nunca escribe contraseñas ni hace pagos.</p>
      {actual.activo && estado.accesibilidad === false && <p className="ayuda">Falta dar permiso de Accesibilidad a Inherent labs en Ajustes del Sistema › Privacidad y seguridad.</p>}
      {actual.activo && apps.map((a) => (
        <div key={a.id} className="fila-ajuste">
          <span>{a.nombre}</span><div className="espacio" />
          <label className="interruptor"><input type="checkbox" checked={actual.apps.includes(a.id)} onChange={() => poner({ ...actual, apps: actual.apps.includes(a.id) ? actual.apps.filter((x) => x !== a.id) : [...actual.apps, a.id] })} /><span /></label>
        </div>
      ))}
      <div className="chips">{['Permiso por app', 'Detener en cualquier momento', 'Registro de acciones', 'Sin contraseñas ni pagos'].map((t) => <span key={t} className="chip neutro">{t}</span>)}</div>
    </section>
  )
}
