// Conecta tu cuenta: usa tu propia suscripción a través del programa oficial instalado en tu Mac.
// Inherent no pide contraseña ni guarda tu sesión; solo vale en este Mac y para ti.
import { useEffect, useState } from 'react'
import { useChat } from './almacen'
import { motor, enviar } from './puente'
import { LogoProveedor } from './Logos'

type Estado = { instalado: boolean; conectado: boolean; plan?: string | null; correo?: string | null; error?: string }
const FICHAS = [
  { id: 'claude-cuenta', clave: 'claude', nombre: 'Claude (Pro o Max)', programa: 'Claude Code', entrar: 'claude auth login', instalar: 'curl -fsSL https://claude.ai/install.sh | bash' },
  { id: 'chatgpt-cuenta', clave: 'chatgpt', nombre: 'ChatGPT', programa: 'Codex', entrar: 'codex login', instalar: 'npm install -g @openai/codex' },
] as const

export function Cuentas() {
  const s = useChat()
  const [estado, setEstado] = useState<Record<string, Estado> | null>(null)
  const [copiado, setCopiado] = useState('')
  const revisar = () => { setEstado(null); motor('cuentas.estado').then(setEstado).catch(() => setEstado({})) }
  useEffect(revisar, [])
  const activa = (id: string) => !!s.config?.proveedores.find((p) => p.id === id)?.activo
  const alternar = (id: string) => {
    if (!s.config) return
    const resto = s.config.proveedores.filter((p) => p.id !== id)
    const cfg = { ...s.config, proveedores: [...resto, { id, activo: !activa(id) }] }
    s.set({ config: cfg }); enviar({ tipo: 'config.guardar', config: cfg })
  }
  return (
    <section className="cuentas">
      <div className="cuentas-cabeza"><h2>Conecta tu cuenta</h2><button className="boton-texto" onClick={revisar}>Volver a revisar</button></div>
      <p className="tenue">Si ya pagas una suscripción, úsala aquí. Es personal: solo en este Mac, no la usan tus compañeros ni las tareas programadas, y «Auto» nunca la gasta sola.</p>
      <div className="cuentas-fila">
        {FICHAS.map((f) => {
          const e = estado?.[f.clave]
          const comando = e && !e.instalado ? f.instalar : f.entrar
          return (
            <div key={f.id} className="cuenta">
              <div className="cuenta-marca"><LogoProveedor prov={f.id} tam={38} /><b>{f.nombre}</b>{activa(f.id) && e?.conectado && <span className="cuenta-lista">✓ En el chat</span>}</div>
              <small>{!estado ? 'Revisando…' : e?.conectado ? `Sesión iniciada en ${f.programa}${e.plan ? ` · plan ${e.plan}` : ''}` : e?.instalado ? `${f.programa} está instalado, falta iniciar sesión` : `Falta instalar ${f.programa}`}</small>
              {e?.conectado ? (
                <div className="cuenta-botones">
                  <button className="boton principal chico" onClick={() => { if (!activa(f.id)) alternar(f.id); enviar({ tipo: 'navegar', id: `usar:${f.id}:${f.id === 'claude-cuenta' ? 'sonnet' : 'predeterminado'}` }) }}>Chatear con {f.clave === 'claude' ? 'Claude' : 'ChatGPT'}</button>
                  {activa(f.id) && <button className="boton-texto" onClick={() => alternar(f.id)}>Desconectar</button>}
                </div>
              ) : estado && (
                <>
                  <code>{comando}</code>
                  <button className="boton contorno chico" onClick={() => { enviar({ tipo: 'cuenta.abrirTerminal', comando }); setCopiado(f.id) }}>Copiar y abrir Terminal</button>
                  {copiado === f.id && <small>Pégalo en Terminal y vuelve a revisar.</small>}
                </>
              )}
            </div>
          )
        })}
      </div>
      <label className="memoria-opcion">
        <button className={`interruptor-v3 ${s.config?.memoria !== false ? 'si' : ''}`} onClick={() => { if (!s.config) return; const cfg = { ...s.config, memoria: s.config.memoria === false }; s.set({ config: cfg }); enviar({ tipo: 'config.guardar', config: cfg }) }}><i /></button>
        <div><b>Memoria automática</b><small>Aprende preferencias y decisiones, y las anota en la Biblioteca. No guarda nada de chats privados.</small></div>
      </label>
    </section>
  )
}
