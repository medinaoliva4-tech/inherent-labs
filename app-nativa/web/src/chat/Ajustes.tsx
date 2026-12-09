import { Cuentas as CuentasPersonales } from './Cuentas'
// Ajustes › Modelos (proveedores, llaves en el Llavero, probar conexión, niveles con respaldo),
// Conexiones (servidores MCP) y Permisos (reglas «siempre» y registro de lo ejecutado).
import { useEffect, useState } from 'react'
import { enviar, motor, type Config, type ServidorMcp } from './puente'
import { nombreModelo, useChat, ESFUERZOS } from './almacen'
import { LogoProveedor } from './Logos'
import { AjustesIA } from './AjustesIA'

const GRUPOS: [string, string][] = [['propio', 'Servidor propio'], ['frontier', 'Frontier'], ['abierto', 'Modelos abiertos'], ['local', 'En este Mac']]

export function Ajustes({ seccion, setSeccion }: { seccion: string; setSeccion: (s: string) => void }) {
  return (
    <div className="ajustes">
      <div className="ajustes-cabeza">
        <div className="migas"><span>Ajustes</span><span className="sep">›</span><span>{{ modelos: 'Modelos', ia: 'IA y datos', conexiones: 'Conexiones', avisos: 'Avisos', permisos: 'Permisos y registro', cuenta: 'Cuenta', apariencia: 'Apariencia' }[seccion]}</span></div>
        <h1>Ajustes</h1>
        <div className="segmentado grande" data-zona="pestanas">
          {[['modelos', 'Modelos'], ['ia', 'IA y datos'], ['conexiones', 'Conexiones'], ['avisos', 'Avisos'], ['permisos', 'Permisos y registro'], ['apariencia', 'Apariencia'], ['cuenta', 'Cuenta']].map(([id, t]) => <button key={id} className={seccion === id ? 'sel' : ''} onClick={() => setSeccion(id)}>{t}</button>)}
        </div>
      </div>
      <div className="ajustes-cuerpo" data-zona="ajustes">
        {seccion === 'modelos' && <><CuentasPersonales /><Modelos /></>}
        {seccion === 'ia' && <AjustesIA />}
        {seccion === 'conexiones' && <Conexiones />}
        {seccion === 'avisos' && <AvisosCelular />}
        {seccion === 'permisos' && <Permisos />}
        {seccion === 'cuenta' && <Cuentas />}
        {seccion === 'apariencia' && <Apariencia />}
        <p className="ayuda creditos">Componentes animados de <a onClick={(e) => e.preventDefault()} title="https://rareui.com">Rare UI (rareui.com)</a> · tipografías 42dot Sans y Newsreader (SIL OFL).</p>
      </div>
    </div>
  )
}

function Apariencia() {
  const [acento, setAcento] = useState(document.documentElement.dataset.acento || 'azul')
  return (
    <section>
      <h2>Color de acento</h2>
      <p className="ayuda">El color de botones, selección, carpetas y brillos en todo Inherent labs, en este Mac. Verde, naranja y rojo siguen significando listo, urgente y error.</p>
      <div className="muestras">
        {[['azul', 'Azul', '#0a84ff'], ['beige', 'Beige', '#d8c3a5'], ['gris', 'Gris', '#b4b2aa'], ['cafe', 'Café', '#97694a']].map(([id, t, c]) => (
          <button key={id} aria-pressed={acento === id} onClick={() => { setAcento(id); document.documentElement.dataset.acento = id; enviar({ tipo: 'acento', valor: id }) }}><i style={{ background: c }} />{t}</button>
        ))}
      </div>
    </section>
  )
}

function Cuentas() {
  const actual = useChat((s) => s.cuenta)
  return (
    <section>
      <h2>Cuentas de este Mac</h2>
      <p className="ayuda">Cada cuenta guarda sus tareas, widgets, proyectos, clientes, chats y ajustes por separado. Las llaves de API se comparten.</p>
      {[['real', 'Rodrigo Medina · CEO', 'Tu cuenta'], ['prueba', 'Cuenta de prueba', 'Datos de ejemplo']].map(([id, t, d]) => (
        <button key={id} className={`fila-menu ${actual === id ? 'sel' : ''}`} onClick={() => actual !== id && enviar({ tipo: 'cuenta.cambiar', id })}>
          <div><div>{t}</div><small>{d}</small></div>{actual === id && <span style={{ marginLeft: 'auto' }}>✓</span>}
        </button>
      ))}
    </section>
  )
}

export function guardar(c: Config) {
  useChat.setState({ config: c })
  enviar({ tipo: 'config.guardar', config: c })
}

const enPalabras = (e?: string) => (!e ? 'no sirve' : /402|credits/i.test(e) ? 'sin créditos' : /429/.test(e) ? 'límite alcanzado' : /401|403/.test(e) ? 'llave rechazada' : /a tiempo|responder|demasiado/.test(e) ? 'no contestó a tiempo' : /herramientas/.test(e) ? 'no usa la web' : 'no respondió')

function Velocidad() {
  const [filas, setFilas] = useState<any[]>([])
  const [midiendo, setMidiendo] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { motor('modelos.medir', { ver: true }).then((r: any) => setFilas(r.filas || [])).catch(() => {}) }, [])
  const medir = async () => {
    setMidiendo(true); setError('')
    try { setFilas(((await motor('modelos.medir', {})) as any).filas || []) } catch (e) { setError(String((e as Error).message)) }
    setMidiendo(false)
  }
  return (
    <section className="tarjeta seccion-ajustes">
      <h2>Velocidad real</h2>
      <p className="ayuda">«Auto» usa primero el modelo más rápido que sirve (contesta en español y sabe usar la web). Se mide solo una vez al día.</p>
      <button className="boton principal chico" disabled={midiendo} onClick={medir}>{midiendo ? 'Midiendo… (hasta 1 minuto)' : 'Medir ahora'}</button>
      {error && <p className="ayuda">{error}</p>}
      {filas.length > 0 && (
        <div className="medidas">
          {filas.map((f) => (
            <div key={f.ref} className={'medida' + (f.sirve ? '' : ' no')}>
              <span className="medida-nombre">{f.nombre}<small>{f.proveedor}</small></span>
              <span className="medida-dato">{f.sirve ? `${(f.total / 1000).toFixed(1)} s` : enPalabras(f.error)}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function Modelos() {
  const { proveedores: todos, modelos, config } = useChat()
  const proveedores = todos.filter((p) => p.grupo !== 'cuenta')
  const [pruebas, setPruebas] = useState<Record<string, any>>({})
  if (!config) return <div className="vacio-texto">Cargando…</div>
  const conf = (id: string) => config.proveedores.find((p) => p.id === id) || { id, activo: false }
  const cambiar = (id: string, p: Partial<{ base: string; modelos: string[]; activo: boolean }>) => {
    const resto = config.proveedores.filter((x) => x.id !== id)
    guardar({ ...config, proveedores: [...resto, { ...conf(id), ...p }] })
  }
  const probar = async (id: string) => {
    setPruebas({ ...pruebas, [id]: { probando: true } })
    try { setPruebas((x) => ({ ...x, [id]: null })); const r = await motor('proveedor.probar', { proveedor: id }); setPruebas((x) => ({ ...x, [id]: r })) } catch (e) { setPruebas((x) => ({ ...x, [id]: { ok: false, error: String((e as Error).message) } })) }
  }
  const nivel = (k: 'alto' | 'medio' | 'bajo', lista: string[]) => guardar({ ...config, niveles: { ...config.niveles, [k]: lista } })

  return (
    <>
      <p className="ayuda">Las llaves de API se guardan en el Llavero de este Mac y se comparten entre tus dos cuentas (la tuya y la de prueba).</p>
      <Velocidad />
      <section className="tarjeta seccion-ajustes">
        <h2>Unlimited AI · niveles con respaldo</h2>
        <p className="ayuda">Cada nivel prueba sus modelos en orden. Si uno se acaba (límite, saldo, caída), el chat avisa y sigue con el siguiente. «Auto» usa el nivel medio y el alto para planear.</p>
        <div className="niveles">
          {(['alto', 'medio', 'bajo'] as const).map((k) => (
            <div key={k} className="nivel">
              <div className="nivel-titulo">Nivel {k}</div>
              {config.niveles[k].map((r, i) => (
                <div key={r + i} className="nivel-fila">
                  <span className="n">{i + 1}</span><LogoProveedor prov={r.split(':')[0]} modelo={r} tam={18} /><span className="nivel-nombre" title={r}>{nombreModelo(r, modelos)}</span>
                  <button disabled={i === 0} onClick={() => { const l = [...config.niveles[k]]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; nivel(k, l) }}>↑</button>
                  <button onClick={() => nivel(k, config.niveles[k].filter((_, j) => j !== i))}>✕</button>
                </div>
              ))}
              <select value="" onChange={(e) => e.target.value && nivel(k, [...config.niveles[k], e.target.value])}>
                <option value="">+ Agregar modelo</option>
                {modelos.filter((m) => !config.niveles[k].includes(m.ref)).map((m) => <option key={m.ref} value={m.ref}>{m.nombre} · {m.proveedor}</option>)}
              </select>
            </div>
          ))}
        </div>
        <div className="fila-ajuste">
          <span>Para chats nuevos</span>
          <select value={config.modeloPorDefecto} onChange={(e) => guardar({ ...config, modeloPorDefecto: e.target.value })}>
            <option value="auto">Auto</option>
            {['alto', 'medio', 'bajo'].map((k) => <option key={k} value={`nivel:${k}`}>Nivel {k}</option>)}
            {modelos.map((m) => <option key={m.ref} value={m.ref}>{m.nombre} · {m.proveedor}</option>)}
          </select>
          <select value={config.esfuerzoPorDefecto} onChange={(e) => guardar({ ...config, esfuerzoPorDefecto: e.target.value })}>
            {ESFUERZOS.map(([id, t]) => <option key={id} value={id}>Esfuerzo {t.toLowerCase()}</option>)}
          </select>
        </div>
      </section>

      {GRUPOS.map(([g, titulo]) => (
        <section key={g} className="seccion-ajustes">
          <h2>{titulo}</h2>
          {proveedores.filter((p) => p.grupo === g).map((p) => {
            const c = conf(p.id), r = pruebas[p.id]
            return (
              <div key={p.id} className={`tarjeta proveedor ${p.listo ? 'listo' : ''}`}>
                <div className="proveedor-cabeza">
                  <LogoProveedor prov={p.id} tam={32} />
                  <div className="proveedor-nombre">
                    <div>{p.nombre}</div>
                    <small>{p.formato === 'anthropic' ? 'Directo' : 'Por la pasarela local'} · {p.sinLlave ? 'sin llave' : p.tieneLlave ? 'llave en el Llavero' : 'sin llave'} · <span className="url">{p.llaveUrl}</span></small>
                  </div>
                  <span className={`estado ${p.listo ? 'verde' : p.tieneLlave || p.sinLlave ? 'gris' : 'gris'}`}>{p.listo ? 'Conectado' : p.tieneLlave || p.sinLlave ? (c.activo ? 'Falta dirección' : 'Apagado') : 'Sin conectar'}</span>
                  <label className="interruptor"><input type="checkbox" checked={!!c.activo} onChange={(e) => cambiar(p.id, { activo: e.target.checked })} /><span /></label>
                </div>
                <div className="proveedor-fila">
                  {!p.sinLlave && <button className="boton contorno chico" onClick={() => { if (!c.activo) cambiar(p.id, { activo: true }); enviar({ tipo: 'llave.pedir', cuenta: `proveedor:${p.id}`, titulo: `Llave de ${p.nombre}`, detalle: `Pégala aquí. Se guarda en el Llavero de macOS y nunca se muestra. Dónde crearla: ${p.llaveUrl}` }) }}>{p.tieneLlave ? 'Cambiar llave' : 'Pegar llave'}</button>}
                  {p.tieneLlave && <button className="boton-texto" onClick={() => enviar({ tipo: 'llave.borrar', cuenta: `proveedor:${p.id}` })}>Quitar llave</button>}
                  {(p.pideBase || p.id === 'ollama' || p.id === 'inherent') && (
                    <input className="campo" defaultValue={c.base || p.base} placeholder="Dirección base (https://…)" onBlur={(e) => e.target.value !== (c.base || p.base) && cambiar(p.id, { base: e.target.value.trim() })} />
                  )}
                  <div className="espacio" />
                  <button className="boton principal chico" disabled={!p.listo || r?.probando} onClick={() => probar(p.id)}>{r?.probando ? 'Probando…' : 'Probar conexión'}</button>
                </div>
                {r && !r.probando && (
                  <div className={`resultado ${r.ok ? 'ok' : 'mal'}`}>
                    {r.ok ? `Funciona · ${r.modelo} respondió «${r.texto}» en ${(r.ms / 1000).toFixed(1)} s (${r.via})` : `No funcionó (${r.paso || 'error'}): ${r.error}`}
                    {r.disponibles?.length > 0 && <div className="disponibles">El proveedor ofrece {r.disponibles.length} modelos. <select value="" onChange={(e) => e.target.value && cambiar(p.id, { modelos: [...new Set([...(c.modelos || p.modelos), e.target.value])] })}><option value="">+ Agregar uno</option>{r.disponibles.map((m: string) => <option key={m} value={m}>{/^claude/i.test(m) ? nombreModelo(m, []) : m}</option>)}</select></div>}
                  </div>
                )}
                <div className="chips modelos-prov">
                  {(c.modelos || p.modelos).map((m) => <span key={m} className="chip neutro">{/^claude/i.test(m) ? nombreModelo(m, []) : m}<button onClick={() => cambiar(p.id, { modelos: (c.modelos || p.modelos).filter((x) => x !== m) })}>✕</button></span>)}
                  <input className="campo chico" placeholder="+ modelo" onKeyDown={(e) => { const v = (e.target as HTMLInputElement).value.trim(); if (e.key === 'Enter' && v) { cambiar(p.id, { modelos: [...(c.modelos || p.modelos), v] }); (e.target as HTMLInputElement).value = '' } }} />
                </div>
              </div>
            )
          })}
        </section>
      ))}
    </>
  )
}

function AvisosCelular() {
  const [e, setE] = useState<{ activo: boolean; tema: string; detalle: 'generico' | 'completo'; servidor: string; hoy: number } | null>(null)
  const [msg, setMsg] = useState('')
  const cargar = () => motor('avisos.estado').then(setE).catch((x) => setMsg(String(x.message)))
  useEffect(() => { cargar() }, [])
  const cambiar = async (p: Record<string, unknown>) => { setMsg(''); try { setE(await motor('avisos.configurar', p)) } catch (x: any) { setMsg(String(x.message)) } }
  const probar = async () => { setMsg('Enviando…'); try { await motor('avisos.probar'); setMsg('Enviado. Debe llegarte en unos segundos.') } catch (x: any) { setMsg(String(x.message)) } }
  if (!e) return <section className="seccion-ajustes"><p className="ayuda">{msg || 'Cargando…'}</p></section>
  return (
    <section className="seccion-ajustes">
      <h2>Avisos en el iPhone</h2>
      <p className="ayuda">Cuando un empleado agéntico te avisa, el aviso también puede llegar a tu teléfono con la app cerrada, por ntfy (gratis). Funciona mientras este Mac esté encendido.</p>
      <label className="fila-menu" style={{ cursor: 'pointer' }}>
        <div><div>Mandar avisos al teléfono</div><small>Hasta 40 al día</small></div>
        <input type="checkbox" checked={e.activo} onChange={(ev) => cambiar({ activo: ev.target.checked })} style={{ marginLeft: 'auto' }} />
      </label>
      {e.activo && (
        <>
          <h3>Conecta tu teléfono</h3>
          <ol className="ayuda">
            <li>Instala <b>ntfy</b> desde la App Store (gratis) y ábrela.</li>
            <li>Toca <b>+</b> y escribe este tema exactamente (déjalo en el servidor ntfy.sh):</li>
          </ol>
          <code className="codigo-tema" style={{ display: 'block', userSelect: 'all', padding: '10px 12px', borderRadius: 10, background: 'rgba(127,127,127,.15)', wordBreak: 'break-all' }}>{e.tema}</code>
          <p className="ayuda">Este tema es un secreto: quien lo conozca puede leer tus avisos. Si lo compartiste sin querer, cámbialo.</p>
          <h3>Qué dice el aviso</h3>
          {([['generico', 'Genérico (recomendado)', 'Solo dice que Sofía tiene un aviso. El detalle lo lees dentro de Inherent labs.'], ['completo', 'Con el texto', 'El texto del aviso pasa por ntfy.sh, un servicio de terceros.']] as const).map(([id, t, d]) => (
            <button key={id} className={`fila-menu ${e.detalle === id ? 'sel' : ''}`} onClick={() => cambiar({ detalle: id })}>
              <div><div>{t}</div><small>{d}</small></div>{e.detalle === id && <span style={{ marginLeft: 'auto' }}>✓</span>}
            </button>
          ))}
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button className="boton principal chico" onClick={probar}>Enviar prueba</button>
            <button className="boton contorno chico" onClick={() => cambiar({ nuevoTema: true })}>Cambiar tema</button>
          </div>
        </>
      )}
      {msg && <p className="ayuda">{msg}</p>}
    </section>
  )
}

export function Conexiones() {
  const { config } = useChat()
  const [nuevo, setNuevo] = useState<ServidorMcp>({ nombre: '', tipo: 'stdio', comando: '', args: [], url: '', activo: true })
  const [pruebas, setPruebas] = useState<Record<string, any>>({})
  if (!config) return null
  const actualizar = (nombre: string, p: Partial<ServidorMcp>) => guardar({ ...config, mcp: config.mcp.map((s) => (s.nombre === nombre ? { ...s, ...p } : s)) })
  const probar = async (s: ServidorMcp) => {
    setPruebas({ ...pruebas, [s.nombre]: { probando: true } })
    const r = await motor('mcp.probar', { servidor: { nombre: s.nombre } }).catch((e) => ({ ok: false, error: String(e.message) }))
    setPruebas((x) => ({ ...x, [s.nombre]: r }))
    if (r.ok) actualizar(s.nombre, { herramientas: r.herramientas, estado: 'conectado', error: undefined })
    else actualizar(s.nombre, { estado: 'error', error: r.error })
  }
  return (
    <>
      <section className="seccion-ajustes">
        <h2>Servidores MCP</h2>
        <p className="ayuda">Herramientas externas para el agente (archivos, GitHub, bases de datos…). Cada herramienta pide permiso salvo que la marques como permitida. Los secretos se guardan en el Llavero.</p>
        {!config.mcp.length && <div className="vacio-texto">Aún no hay servidores.</div>}
        {config.mcp.map((s) => {
          const r = pruebas[s.nombre]
          return (
            <div key={s.nombre} className="tarjeta proveedor">
              <div className="proveedor-cabeza">
                <span className="logo sigla" style={{ width: 32, height: 32 }}>MCP</span>
                <div className="proveedor-nombre"><div>{s.nombre}</div><small className="mono">{s.tipo === 'http' ? s.url : `${s.comando} ${(s.args || []).join(' ')}`}</small></div>
                <span className={`estado ${s.estado === 'conectado' ? 'verde' : s.estado === 'error' ? 'rojo' : 'gris'}`}>{s.estado === 'conectado' ? `${s.herramientas?.length || 0} herramientas` : s.estado === 'error' ? 'Error' : 'Sin probar'}</span>
                <label className="interruptor"><input type="checkbox" checked={s.activo} onChange={(e) => actualizar(s.nombre, { activo: e.target.checked })} /><span /></label>
              </div>
              {s.error && <div className="resultado mal">{s.error}</div>}
              {s.tipo === 'http' && (s.estado === 'error' || !s.estado) && /401|unauthor|sesi|auth/i.test(s.error || '') && <div className="proveedor-fila"><button className="boton principal chico" onClick={() => motor('mcp.iniciarSesion', { nombre: s.nombre, url: s.url }).catch((e) => actualizar(s.nombre, { error: String(e.message) }))}>Iniciar sesión en {s.nombre}</button><small>Se abre tu navegador; vuelve aquí al terminar.</small></div>}
              <div className="proveedor-fila">
                <button className="boton principal chico" disabled={r?.probando} onClick={() => probar(s)}>{r?.probando ? 'Probando…' : 'Probar y ver herramientas'}</button>
                <input className="campo chico mono" placeholder="+ secreto (GITHUB_TOKEN, Authorization…)" onKeyDown={(e) => { const v = (e.target as HTMLInputElement).value.trim(); if (e.key === 'Enter' && /^[A-Za-z0-9_-]+$/.test(v)) { (e.target as HTMLInputElement).value = ''; actualizar(s.nombre, { secretos: [...new Set([...(s.secretos || []), v])] }); enviar({ tipo: 'llave.pedir', cuenta: `mcp:${s.nombre}:${v}`, titulo: `${v} para ${s.nombre}`, detalle: 'Se guarda en el Llavero y se pasa solo a este servidor (variable de entorno en stdio, cabecera en http).' }) } }} />
                {(s.secretos || []).map((v) => <span key={v} className="chip neutro">{v}</span>)}
                <div className="espacio" />
                <button className="boton-texto" onClick={() => guardar({ ...config, mcp: config.mcp.filter((x) => x.nombre !== s.nombre) })}>Quitar</button>
              </div>
              {s.herramientas?.length ? (
                <div className="herramientas-mcp">
                  {s.herramientas.map((h) => (
                    <div key={h.nombre} className="herramienta-mcp">
                      <div><div className="mono">{h.nombre}</div><small>{h.descripcion}</small></div>
                      <select value={s.permisos?.[h.nombre] || 'preguntar'} onChange={(e) => actualizar(s.nombre, { permisos: { ...(s.permisos || {}), [h.nombre]: e.target.value as any } })}>
                        <option value="preguntar">Preguntar</option><option value="permitir">Permitir siempre</option><option value="negar">Bloquear</option>
                      </select>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          )
        })}
      </section>
      <section className="tarjeta seccion-ajustes">
        <h2>Agregar servidor</h2>
        <div className="formulario">
          <input className="campo" placeholder="Nombre (por ejemplo github)" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
          <div className="segmentado">{(['stdio', 'http'] as const).map((t) => <button key={t} className={nuevo.tipo === t ? 'sel' : ''} onClick={() => setNuevo({ ...nuevo, tipo: t })}>{t === 'stdio' ? 'Comando (stdio)' : 'Dirección (http)'}</button>)}</div>
          {nuevo.tipo === 'stdio' ? (
            <>
              <input className="campo mono" placeholder="Comando (npx, node, uvx…)" value={nuevo.comando} onChange={(e) => setNuevo({ ...nuevo, comando: e.target.value })} />
              <input className="campo mono" placeholder="Argumentos separados por espacios" value={(nuevo.args || []).join(' ')} onChange={(e) => setNuevo({ ...nuevo, args: e.target.value.split(' ').filter(Boolean) })} />
            </>
          ) : <input className="campo mono" placeholder="https://servidor/mcp" value={nuevo.url} onChange={(e) => setNuevo({ ...nuevo, url: e.target.value })} />}
          <button className="boton principal" disabled={!nuevo.nombre.trim() || (nuevo.tipo === 'stdio' ? !nuevo.comando : !nuevo.url) || config.mcp.some((s) => s.nombre === nuevo.nombre.trim())}
            onClick={() => { guardar({ ...config, mcp: [...config.mcp, { ...nuevo, nombre: nuevo.nombre.trim(), permisos: {} }] }); setNuevo({ nombre: '', tipo: 'stdio', comando: '', args: [], url: '', activo: true }) }}>Agregar</button>
        </div>
      </section>
    </>
  )
}

function Permisos() {
  const { proyecto } = useChat()
  const [reglas, setReglas] = useState<string[]>([])
  const [registro, setRegistro] = useState<any[]>([])
  const cargar = () => {
    if (proyecto) motor('reglas.lista', { carpeta: proyecto.ruta }).then((r) => setReglas(r.reglas)).catch(() => {})
    motor('registro.lista', { limite: 150 }).then((r) => setRegistro(r.registro)).catch(() => {})
  }
  useEffect(cargar, [proyecto?.ruta])
  const nombreRegla = (k: string) => (k === 'escritura' ? 'Editar y crear archivos' : k.startsWith('bash:') ? `Comando «${k.slice(5)}»` : k.replace('herramienta:mcp__', 'MCP ').replace('__', ' › '))
  return (
    <>
      <section className="tarjeta seccion-ajustes">
        <h2>Siempre permitido en {proyecto?.nombre || 'este proyecto'}</h2>
        <p className="ayuda">Todo pregunta por defecto. Aquí está lo que marcaste con «Siempre en este proyecto».</p>
        {!reglas.length && <div className="vacio-texto">Nada: todo pregunta.</div>}
        {reglas.map((k) => <div key={k} className="fila-ajuste"><span>{nombreRegla(k)}</span><div className="espacio" /><button className="boton-texto" onClick={() => motor('reglas.quitar', { carpeta: proyecto!.ruta, clave: k }).then(cargar)}>Quitar</button></div>)}
      </section>
      <section className="tarjeta seccion-ajustes">
        <h2>Registro de lo ejecutado</h2>
        <div className="registro">
          {registro.map((r) => (
            <div key={r.n} className="registro-fila">
              <span className="tenue">{new Date(r.ts).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })}</span>
              <span className="mono">{r.herramienta.replace('mcp__terminal__bash', 'terminal')}</span>
              <span className="registro-entrada mono" title={r.entrada}>{resumir(r.entrada)}</span>
              <span className={/negado|rechazado/.test(r.decision) ? 'rojo' : 'verde'}>{r.decision}</span>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

function resumir(s: string) {
  try { const o = JSON.parse(s); return o.command || o.file_path || o.path || o.pattern || s.slice(0, 80) } catch { return s.slice(0, 80) }
}
