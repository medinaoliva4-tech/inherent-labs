import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/newsreader/opsz.css'
import '../tokens.css'
import './chat.css'
import './v3.css'
import './v4.css'
import './os.css'
import { BibliotecaOS } from './BibliotecaOS'
import { ir, useNav } from './nav'
import { Biblioteca } from './Biblioteca'
import { Artefactos, Programadas, Proyecto, Proyectos } from './Paginas'
import { ConexionesPagina } from './Conexiones'
import { Voz } from './Voz'
import { AnimatePresence } from 'motion/react'
import { escuchar, instalarPuente } from './puente'
import { useChat } from './almacen'
import { Chat, Previa } from './Chat'
import { Ajustes } from './Ajustes'
import { cargarIA } from './ia'
import { enTelefono, instalarPuenteMovil } from './puenteMovil'
import { Movil } from './Movil'

const vistaPedida = enTelefono ? new URLSearchParams(location.search).get('vista') : null

function App() {
  const vista = useChat((s) => s.vista)
  const [seccion, setSeccion] = useState('modelos')
  useEffect(() => { const quitar = escuchar((m) => {
    const s = useChat.getState()
    switch (m.tipo) {
      case 'contexto':
        // Dentro de la app de iPhone la dirección dice qué superficie es (chat o Biblioteca).
        s.set({ vista: vistaPedida ?? m.vista, persona: m.persona ?? s.persona, cuenta: m.cuenta || s.cuenta })
        if (m.cuenta) cargarIA(m.cuenta)
        if (m.seccion) setSeccion(m.seccion)
        break
      case 'perfil':
        s.set({ rol: m.rol || 'ceo', nombre: m.nombre || '', equipo: m.equipo || [] })
        break
      case 'config':
        s.set({ config: m.config, proveedores: m.proveedores || s.proveedores, modelos: m.modelos || s.modelos })
        break
      case 'ir':
        ir(m.pagina, { cliente: m.cliente, doc: m.doc }, false)
        break
      case 'acento':
        document.documentElement.dataset.acento = m.valor
        break
      case 'modelo':
        s.set({ modelo: m.ref })
        break
      case 'borrador':
        s.set({ borrador: m.texto })
        break
      case 'abrir':
        if (m.proyectos) s.set({ proyectos: m.proyectos })
        if (!m.sesion && m.proyecto?.ruta !== s.proyecto?.ruta) s.set({ proyecto: m.proyecto || null })
        if (!m.sesion && m.proyecto?.cliente) s.set({ cliente: m.proyecto.cliente })
        if (m.sesion !== s.sesion || m.proyecto?.ruta !== s.proyecto?.ruta) s.abrir(m.sesion || null, m.proyecto || null)
        break
      case 'evento':
        if (m.e?.tipo === 'motor.listo') { s.set({ motorVivo: true }); break }
        if (m.sesion && m.sesion === s.sesion) s.evento(m.e)
        break
      case 'demo':
        // Escena de fidelidad: eventos de ejemplo por el mismo reductor que una conversación real.
        s.set({ sesion: 'demo', proyecto: m.proyecto, items: [], titulo: m.titulo || '', modelo: 'inherent:cp-kimi-k3', esfuerzo: 'high', modelos: [{ ref: 'inherent:cp-kimi-k3', nombre: 'Kimi K3', proveedor: 'Servidor Inherent', prov: 'moonshot', frontier: false, grupo: 'propio', esfuerzo: true, vision: true }] })
        for (const e of m.eventos) s.evento(e, true)
        s.set({ titulo: m.titulo || '' })
        break
      case 'motor':
        s.set({ motorVivo: !!m.vivo })
        break
    }
  }); return () => { quitar() } }, [])
  const pagina = useNav((n) => n.pagina)
  const foco = useNav((n) => n.foco)
  const previa = useChat((s) => s.previa)
  if (vista === 'biblioteca-os') return <BibliotecaOS />
  if (vista === 'ajustes') return <Ajustes seccion={seccion} setSeccion={setSeccion} />
  const cuerpo = (
    <>
      {pagina === 'chat' ? <Chat />
        : pagina === 'biblioteca' ? <Biblioteca />
          : pagina === 'proyectos' ? <Proyectos />
            : pagina === 'proyecto' ? <Proyecto key={foco.cliente} />
              : pagina === 'programadas' ? <Programadas />
                : pagina === 'conexiones' ? <ConexionesPagina />
                : <Artefactos />}
      {pagina !== 'chat' && <AnimatePresence>{previa && <div className="previa-suelta"><Previa /></div>}</AnimatePresence>}
      <Voz />
    </>
  )
  return enTelefono ? <Movil><div>{cuerpo}</div></Movil> : cuerpo
}

instalarPuenteMovil()
createRoot(document.getElementById('raiz')!).render(<StrictMode><App /></StrictMode>)
instalarPuente()
