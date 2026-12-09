// Lo que en la Mac es la barra lateral nativa: barra arriba, cajón con tus chats y tu cuenta.
import { useEffect, useState } from 'react'
import { escuchar } from './puente'
import { abrirMenuNativo, enAppNativa, pedirMovil } from './puenteMovil'
import { useChat } from './almacen'
import { ir, useNav } from './nav'
import { Ic, IC } from './Tarjetas'
import { LogoProveedor } from './Logos'
import './movil.css'

type Chat = { id: string; titulo: string; actualizada: number }
type Cuenta = { conectado: boolean; plan?: string | null; correo?: string | null; enlace?: string; error?: string | null }
const PAGINAS = [['biblioteca', 'Biblioteca', IC.libro], ['proyectos', 'Proyectos', IC.carpeta], ['programadas', 'Programadas', IC.lista], ['artefactos', 'Artefactos', IC.doc], ['conexiones', 'Conexiones', IC.lista]] as const

export function Movil({ children }: { children: React.ReactNode }) {
  const [cajon, setCajon] = useState(false)
  const [cuentaAbierta, setCuentaAbierta] = useState(false)
  const [chats, setChats] = useState<Chat[]>([])
  const [cuenta, setCuenta] = useState<Cuenta | null>(null)
  const [codigo, setCodigo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const pagina = useNav((n) => n.pagina)
  const sesion = useChat((s) => s.sesion)
  const titulo = useChat((s) => s.titulo)

  useEffect(() => {
    const quitar = escuchar((m) => {
      if (m.tipo === 'movil.sesiones') setChats(m.sesiones)
      if (m.tipo === 'movil.claude') { setCuenta((c) => ({ ...m, enlace: m.enlace ?? (m.conectado || m.error ? undefined : c?.enlace) }) as Cuenta); setEnviando(false); if (m.conectado) setCodigo('') }
    })
    // Al volver a la app, se recupera lo que pasó mientras el teléfono dormía.
    const volver = () => { if (document.visibilityState !== 'visible') return; const s = useChat.getState(); if (s.sesion) s.abrir(s.sesion, s.proyecto); pedirMovil({ tipo: 'movil.sesiones' }) }
    document.addEventListener('visibilitychange', volver)
    return () => { quitar(); document.removeEventListener('visibilitychange', volver) }
  }, [])

  const abrir = (id: string | null) => { ir('chat'); useChat.getState().abrir(id, null); setCajon(false) }
  const nombre = pagina === 'chat' ? (sesion ? titulo || 'Chat' : 'Nuevo chat') : PAGINAS.find((p) => p[0] === pagina)?.[1] ?? 'Proyecto'

  return (
    <div className="m-app">
      <header className="m-barra">
        {enAppNativa && <button aria-label="Menú del OS" onClick={abrirMenuNativo}><Ic d={IC.pantalla} tam={21} /></button>}
        <button aria-label="Menú" onClick={() => { setCajon(true); pedirMovil({ tipo: 'movil.sesiones' }) }}><Ic d={IC.lista} tam={22} /></button>
        <b>{nombre}</b>
        <button aria-label="Nuevo chat" onClick={() => abrir(null)}><Ic d={IC.lapiz} tam={21} /></button>
      </header>
      <main className="m-cuerpo">{children}</main>

      {cuenta && !cuenta.conectado && pagina === 'chat' && !cuentaAbierta && (
        <button className="m-aviso" onClick={() => setCuentaAbierta(true)}><LogoProveedor prov="claude-cuenta" tam={26} /><span><b>Conecta tu Claude</b><small>Inicia sesión una vez para empezar</small></span><Ic d={IC.flecha} /></button>
      )}

      {cajon && <div className="m-velo" onClick={() => setCajon(false)} />}
      <nav className={`m-cajon ${cajon ? 'abierto' : ''}`} aria-hidden={!cajon}>
        <div className="m-marca">Inherent <span>labs</span></div>
        <button className="m-fila nuevo" onClick={() => abrir(null)}><Ic d={IC.mas} tam={18} />Nuevo chat</button>
        {PAGINAS.map(([id, t, d]) => <button key={id} className={`m-fila ${pagina === id ? 'sel' : ''}`} onClick={() => { ir(id); setCajon(false) }}><Ic d={d} tam={18} />{t}</button>)}
        <div className="m-titulo">Recientes</div>
        <div className="m-lista">
          {chats.map((c) => <button key={c.id} className={`m-fila ${sesion === c.id && pagina === 'chat' ? 'sel' : ''}`} onClick={() => abrir(c.id)}><span>{c.titulo}</span></button>)}
          {!chats.length && <p className="m-vacio">Aquí quedan tus chats.</p>}
        </div>
        <button className="m-fila m-cuenta" onClick={() => { setCajon(false); setCuentaAbierta(true); pedirMovil({ tipo: 'claude.estado' }) }}>
          <LogoProveedor prov="claude-cuenta" tam={28} /><span>Tu Claude<small>{cuenta?.conectado ? `Conectado${cuenta.plan ? ` · plan ${cuenta.plan}` : ''}` : 'Sin conectar'}</small></span>
        </button>
      </nav>

      {cuentaAbierta && (
        <div className="m-hoja" role="dialog" aria-label="Tu cuenta de Claude">
          <div className="m-velo" onClick={() => setCuentaAbierta(false)} />
          <div className="m-panel">
            <LogoProveedor prov="claude-cuenta" tam={52} />
            <h2>{cuenta?.conectado ? 'Claude está conectado' : 'Conecta tu Claude'}</h2>
            {cuenta?.conectado ? (
              <p>{cuenta.correo}{cuenta.plan ? ` · plan ${cuenta.plan}` : ''}</p>
            ) : cuenta?.enlace ? (
              <>
                <p>1. Abre la página, entra con tu cuenta y copia el código.</p>
                <a className="m-boton" href={cuenta.enlace} target="_blank" rel="noreferrer">Abrir página de inicio de sesión</a>
                <p>2. Pega el código aquí.</p>
                <input value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Código" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
                <button className="m-boton" disabled={codigo.trim().length < 8 || enviando} onClick={() => { setEnviando(true); pedirMovil({ tipo: 'claude.codigo', codigo }) }}>{enviando ? 'Conectando…' : 'Conectar'}</button>
              </>
            ) : (
              <>
                <p>Usa tu plan de Claude desde el teléfono. La sesión queda guardada en tu servidor.</p>
                <button className="m-boton" onClick={() => { setCuenta({ conectado: false }); pedirMovil({ tipo: 'claude.entrar' }) }}>Iniciar sesión</button>
              </>
            )}
            {cuenta?.error && <p className="m-error">{cuenta.error}</p>}
            <button className="m-cerrar" onClick={() => setCuentaAbierta(false)}>Cerrar</button>
          </div>
        </div>
      )}
    </div>
  )
}
