// El círculo de uso: cuánto queda del modelo que va a contestar y cuál sigue. Al abrirlo, el orden completo.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useChat } from './almacen'
import { motor } from './puente'
import { colocar } from './colocar'
import { LogoProveedor } from './Logos'

type Fuente = { ref?: string; id?: string; nombre: string; proveedor?: string; usado: number | null; aviso?: boolean; detalle: string }
type Vista = { actual: Fuente | null; siguiente: Fuente | null; orden: Fuente[]; cuentas: Fuente[] }

export function Uso() {
  const modelo = useChat((s) => s.modelo)
  const privado = useChat((s) => s.privado)
  const ocupada = useChat((s) => s.ocupada)
  const config = useChat((s) => s.config)
  const [v, setV] = useState<Vista | null>(null)
  const [abierto, setAbierto] = useState(false)
  const caja = useRef<HTMLDivElement>(null)
  const cargar = useCallback(() => { motor('capacidad.vista', { modelo, privado }).then((r) => setV(r as Vista)).catch(() => {}) }, [modelo, privado])
  useEffect(() => { if (!ocupada) cargar() }, [cargar, ocupada, config])
  useEffect(() => {
    if (!abierto) return
    cargar()
    const fuera = (e: PointerEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    window.addEventListener('pointerdown', fuera); window.addEventListener('keydown', esc)
    return () => { window.removeEventListener('pointerdown', fuera); window.removeEventListener('keydown', esc) }
  }, [abierto, cargar])
  if (!v?.actual) return null
  const a = v.actual
  const queda = a.usado == null ? null : 100 - a.usado
  const tono = a.usado == null ? '' : a.usado >= 90 ? 'rojo' : a.usado >= 75 || a.aviso ? 'naranja' : ''
  const fila = (f: Fuente, i?: number) => (
    <div key={f.ref || f.id} className="uso-fila">
      <div className="uso-nombre">{i != null && <i>{i + 1}</i>}<LogoProveedor prov={f.id || f.ref!.split(':')[0]} modelo={f.ref || ''} tam={20} />{f.nombre}<small>{f.proveedor}</small></div>
      <div className="uso-detalle">{f.detalle}</div>
      {f.usado != null && <div className="uso-barra"><b style={{ width: `${f.usado}%` }} className={f.usado >= 90 ? 'rojo' : f.usado >= 75 ? 'naranja' : ''} /></div>}
    </div>
  )
  return (
    <div className="ancla" ref={caja}>
      <button className="texto-boton uso-boton" title={`${a.nombre}: ${a.detalle}`} aria-label="Límite de uso" onClick={() => setAbierto(!abierto)}>
        <svg width="18" height="18" viewBox="0 0 18 18" className={`anillo ${tono}`}>
          <circle cx="9" cy="9" r="7" className="riel" />
          {queda != null ? <circle cx="9" cy="9" r="7" className="arco" pathLength={100} strokeDasharray={`${queda} 100`} transform="rotate(-90 9 9)" /> : <path d="M9 9 12 6.4" className="aguja" />}
        </svg>
        {queda != null && <span className={`uso-num ${tono}`}>{queda}%</span>}
      </button>
      {abierto && (
        <div className="menu-flotante menu-uso" ref={colocar}>
          <div className="uso-titulo">{queda == null ? `${a.nombre} responde ahora` : `Queda ${queda}% de ${a.nombre}`}</div>
          <div className="uso-sigue">{v.siguiente ? `Si se acaba o falla, sigue ${v.siguiente.nombre} (${v.siguiente.proveedor}).` : 'No hay otro modelo de respaldo para esta elección.'}</div>
          {v.orden.map((f, i) => fila(f, i))}
          {v.cuentas.length > 0 && <><div className="grupo">Tus cuentas</div>{v.cuentas.map((c) => fila(c))}</>}
          <div className="uso-nota">Antes de un trabajo grande con Claude, dile la fecha límite: revisa lo que queda, reparte a los gratuitos y avisa si no alcanza.</div>
        </div>
      )}
    </div>
  )
}
