// ¿Quién responde? Primero lo que se elige casi siempre (Automático y tus cuentas) en tarjetas con logo;
// debajo, los gratuitos más rápidos; el resto, detrás de «Todos los modelos».
import { useEffect, useState } from 'react'
import { ESFUERZOS, useChat } from './almacen'
import { motor, enviar } from './puente'
import { LogoProveedor } from './Logos'
import { Ic, IC } from './Tarjetas'
import { colocar } from './colocar'

type Medida = { ref: string; total: number; sirve?: boolean }
const CUENTAS = [['claude-cuenta', 'Claude', 'claude-cuenta:sonnet'], ['chatgpt-cuenta', 'ChatGPT', 'chatgpt-cuenta:predeterminado']] as const

export function SelectorModelo({ cerrar, ajustar }: { cerrar: () => void; ajustar: (p: Record<string, string>) => void }) {
  const s = useChat()
  const [q, setQ] = useState('')
  const [todos, setTodos] = useState(false)
  const [medidas, setMedidas] = useState<Medida[]>([])
  useEffect(() => { motor('modelos.medir', { ver: true }).then((r) => setMedidas(r.filas || [])).catch(() => {}) }, [])
  const elegir = (ref: string) => { ajustar({ modelo: ref }); cerrar() }
  const actual = s.modelos.find((m) => m.ref === s.modelo)
  const propios = s.modelos.filter((m) => m.grupo !== 'cuenta')
  const rapidos = medidas.filter((x) => x.sirve).map((x) => ({ ...x, m: propios.find((m) => m.ref === x.ref) })).filter((x) => x.m).slice(0, 4)
  const hallados = propios.filter((m) => (m.nombre + m.proveedor + m.ref).toLowerCase().includes(q.toLowerCase()))
  const grupos = [...new Set(hallados.map((m) => m.proveedor))]
  const cuenta = CUENTAS.find(([id]) => s.modelo.startsWith(`${id}:`))
  const fila = (m: (typeof propios)[number], seg?: number) => (
    <button key={m.ref} className={`fila-menu ${s.modelo === m.ref ? 'sel' : ''}`} onClick={() => elegir(m.ref)}>
      <LogoProveedor prov={m.prov} modelo={m.ref} tam={26} />
      <div><div>{m.nombre}</div><small>{m.proveedor}</small></div>
      {seg != null && <span className="sm-seg">{(seg / 1000).toFixed(1)} s</span>}
      {s.modelo === m.ref && <Ic d={IC.check} />}
    </button>
  )
  return (
    <div className="menu-flotante selector sm" ref={colocar}>
      <div className="sm-titulo">¿Quién responde?</div>
      <div className="sm-tarjetas">
        <button aria-pressed={s.modelo === 'auto'} onClick={() => elegir('auto')}><LogoProveedor prov="auto" tam={34} /><b>Automático</b><small>El más rápido que sirva</small></button>
        {CUENTAS.map(([id, nombre, ref]) => {
          const lista = s.modelos.filter((m) => m.prov === id)
          return (
            <button key={id} aria-pressed={s.modelo.startsWith(`${id}:`)} className={lista.length ? '' : 'apagada'}
              onClick={() => { if (lista.length) elegir(lista.find((m) => m.ref === ref)?.ref || lista[0].ref); else { enviar({ tipo: 'navegar', id: 'ajustes:modelos' }); cerrar() } }}>
              <LogoProveedor prov={id} tam={34} /><b>{nombre}</b><small>{lista.length ? 'Tu cuenta' : 'Conectar'}</small>
            </button>
          )
        })}
      </div>
      {cuenta && s.modelos.filter((m) => m.prov === cuenta[0]).length > 1 && (
        <div className="sm-variantes">{s.modelos.filter((m) => m.prov === cuenta[0]).map((m) => <button key={m.ref} aria-pressed={s.modelo === m.ref} onClick={() => elegir(m.ref)}>{m.nombre.replace(/^Claude /, '')}</button>)}</div>
      )}
      {rapidos.length > 0 && !todos && <><div className="grupo">Gratis y rápidos</div>{rapidos.map((x) => fila(x.m!, x.total))}</>}
      {todos ? (
        <>
          <input className="buscador" autoFocus placeholder="Buscar modelo" value={q} onChange={(e) => setQ(e.target.value)} />
          {!hallados.length && <div className="vacio-texto">{propios.length ? 'Sin resultados' : 'Conecta un proveedor en Ajustes › Modelos'}</div>}
          {grupos.map((g) => <div key={g}><div className="grupo">{g}</div>{hallados.filter((m) => m.proveedor === g).map((m) => fila(m))}</div>)}
        </>
      ) : (
        <button className="fila-menu sm-mas" onClick={() => setTodos(true)}><Ic d={IC.lista} /><div><div>Todos los modelos</div><small>{propios.length ? `${propios.length} disponibles` : 'Ninguno conectado todavía'}</small></div><Ic d={IC.flecha} /></button>
      )}
      <div className="sm-pie">
        {(actual?.esfuerzo ?? true) && !cuenta && (
          <div className="esfuerzo"><span>Esfuerzo</span><div className="segmentado chico">{ESFUERZOS.map(([id, t]) => <button key={id} className={s.esfuerzo === id ? 'sel' : ''} onClick={() => ajustar({ esfuerzo: id })}>{t}</button>)}</div></div>
        )}
        <button className="boton-texto" onClick={() => { enviar({ tipo: 'navegar', id: 'ajustes:modelos' }); cerrar() }}>Conectar proveedores…</button>
      </div>
    </div>
  )
}
