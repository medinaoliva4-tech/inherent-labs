// Galería de prueba (solo desarrollo, no viaja en el .app): cada componente propuesto, aislado y con datos nuestros,
// para verlo, capturarlo y decidir si aporta antes de integrarlo. `?c=<id>` muestra uno solo (para capturas).
import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '../tokens.css'
import './galeria.css'
import FolderComponent from './terceros/folder-component'
import WebSearch from './terceros/web-search'
import ThemeSelector from './terceros/theme-selector'
import DeleteButton from './terceros/delete-button'
import EmojiReaction from './terceros/emoji-reaction'
import NotificationBell from './terceros/notification-bell'
import RecommendationCard from './terceros/recommendation-card'
import { FloatingDock } from './terceros/floating-dock'
import StepPlayer from '../rareui/step-player'
import AiStatus from '../rareui/ai-status'
import TaskList from '../rareui/task-list'
import { Calendar, Sparkles, LayoutGrid, BarChart3, Share } from 'lucide-react'

type Pieza = { id: string; nombre: string; fuente: string; nodo: ReactNode }

const piezas: Pieza[] = [
  { id: 'folder-component', nombre: 'folder-component', fuente: 'Rare UI', nodo: <div style={{ display: 'flex', gap: 32 }}><FolderComponent color="blue" size="md" /><FolderComponent color="black" size="md" /></div> },
  { id: 'step-player', nombre: 'step-player', fuente: 'Rare UI (ya en el chat)', nodo: <StepPlayer steps={6} defaultValue={2} defaultPlaying /> },
  { id: 'web-search', nombre: 'web-search', fuente: 'Rare UI', nodo: <div style={{ width: 420 }}><WebSearch status="done" query="tendencias de reels gastronómicos" defaultOpen sources={[
    { id: '1', title: 'Formatos que funcionan en restaurantes', url: 'https://ejemplo.com/a', snippet: 'Ganchos de 2 segundos y manos en cocina.' },
    { id: '2', title: 'Stories con encuesta', url: 'https://ejemplo.com/b', snippet: 'La encuesta sube respuestas.' },
  ]} /></div> },
  { id: 'ai-status', nombre: 'ai-status', fuente: 'Rare UI (ya en el chat)', nodo: <AiStatus state="researching" timer /> },
  { id: 'theme-selector', nombre: 'theme-selector', fuente: 'Rare UI', nodo: <ThemeSelector defaultValue="dark" /> },
  { id: 'delete-button', nombre: 'delete-button', fuente: 'Rare UI', nodo: <DeleteButton /> },
  { id: 'task-list', nombre: 'task-list', fuente: 'Rare UI (ya en el chat)', nodo: <div style={{ width: 360 }}><TaskList defaultTasks={[
    { id: '1', label: 'Aprobar guion del reel', checked: true }, { id: '2', label: 'Shot list de la sesión' }, { id: '3', label: 'Responder brief' },
  ] as never} /></div> },
  { id: 'emoji-reaction', nombre: 'emoji-reaction', fuente: 'Rare UI (emojis del sistema; sin las imágenes de Apple)', nodo: <EmojiReaction /> },
  { id: 'notification-bell', nombre: 'notification-bell', fuente: 'Rare UI', nodo: <div style={{ display: 'flex', gap: 24 }}><NotificationBell count={3} /><NotificationBell variant="dot" /></div> },
  { id: 'recommendation-card', nombre: 'recommendation-card', fuente: 'beautifului (TurboKach, MIT)', nodo: <div style={{ width: 460 }}><RecommendationCard /></div> },
  { id: 'agent-screen', nombre: 'agent-screen', fuente: 'beautifului', nodo: <p style={{ color: 'var(--texto-2, #C2C0B6)', maxWidth: 380 }}>No existe en las fuentes abiertas de beautifului (repositorio MIT de TurboKach ni el registro de ansh). No se genera.</p> },
  { id: 'floating-dock', nombre: 'floating-dock', fuente: 'Aceternity (copia pública; licencia no OSI)', nodo: <FloatingDock items={[
    { title: 'Planificador', icon: <Calendar />, href: '#' }, { title: 'Estudio', icon: <Sparkles />, href: '#' },
    { title: 'Moodboards', icon: <LayoutGrid />, href: '#' }, { title: 'Competencia', icon: <BarChart3 />, href: '#' }, { title: 'Outbound', icon: <Share />, href: '#' },
  ]} /> },
]

function Galeria() {
  const solo = new URLSearchParams(location.search).get('c')
  const lista = solo ? piezas.filter((p) => p.id === solo) : piezas
  return (
    <main className="dark" style={{ minHeight: '100vh', background: '#262624', color: '#FAF9F5', fontFamily: '42dot Sans, system-ui', padding: 32 }}>
      {!solo && <h1 style={{ fontSize: 28, fontWeight: 600, margin: '0 0 24px' }}>Galería de prueba · librerías de UI</h1>}
      <div style={{ display: 'grid', gridTemplateColumns: solo ? '1fr' : 'repeat(auto-fill, minmax(520px, 1fr))', gap: 20 }}>
        {lista.map((p) => (
          <section key={p.id} id={p.id} style={{ background: 'linear-gradient(#3C3C39, #282826)', border: '1px solid #4A4A46', borderRadius: 26, padding: 24, minHeight: 260 }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>{p.nombre}</div>
            <div style={{ fontSize: 12, color: '#9C9A92', marginBottom: 28 }}>{p.fuente}</div>
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 170 }}>{p.nodo}</div>
          </section>
        ))}
      </div>
    </main>
  )
}

createRoot(document.getElementById('raiz')!).render(<StrictMode><Galeria /></StrictMode>)
