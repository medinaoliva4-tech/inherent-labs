import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'sonner'
import './tokens.css'
import './paleta.css'
import { Paleta } from './Paleta'
import { enviar, instalarPuente } from './puente'
import { vigilarZonas } from './zonas'

function App() {
  return (
    <>
      <Paleta />
      {/* Avisos con Sonner: abajo a la derecha, por encima del dock y con el estilo de los popovers. */}
      <Toaster
        position="bottom-right"
        offset={{ bottom: 104, right: 24 }}
        gap={10}
        visibleToasts={3}
        toastOptions={{ unstyled: true, duration: 5000, classNames: { toast: 'aviso', title: 'aviso-titulo', description: 'aviso-detalle', actionButton: 'aviso-accion' } }}
      />
    </>
  )
}

createRoot(document.getElementById('raiz')!).render(<StrictMode><App /></StrictMode>)
instalarPuente()
vigilarZonas()
// El contenedor de avisos de Sonner también es zona interactiva (sin vidrio nativo: se mueve).
new MutationObserver(() => {
  const t = document.querySelector<HTMLElement>('[data-sonner-toaster]')
  if (t && !t.dataset.zona) { t.dataset.zona = 'avisos'; t.dataset.radio = '16' }
}).observe(document.body, { childList: true, subtree: true })
window.addEventListener('error', (e) => enviar({ tipo: 'registro', texto: `${e.message} · ${e.filename}:${e.lineno}` }))
