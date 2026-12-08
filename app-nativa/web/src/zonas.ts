// Informa al nativo dónde hay algo interactivo: fuera de esas zonas los clics pasan a la app,
// y bajo las zonas con data-vidrio el nativo pinta Liquid Glass real.
import { enviar, type Zona } from './puente'

let ultimo = ''
let animando = 0

function medir() {
  const zonas: Zona[] = []
  document.querySelectorAll<HTMLElement>('[data-zona]').forEach((el) => {
    const r = el.getBoundingClientRect()
    if (r.width < 1 || r.height < 1) return
    zonas.push({
      id: el.dataset.zona!,
      x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height),
      r: Number(el.dataset.radio ?? 16), vidrio: el.dataset.vidrio === 'si',
    })
  })
  const s = JSON.stringify(zonas)
  if (s !== ultimo) { ultimo = s; enviar({ tipo: 'zonas', zonas }) }
}

function bucle(hasta: number) {
  medir()
  if (performance.now() < hasta) animando = requestAnimationFrame(() => bucle(hasta))
  else animando = 0
}

/** Mide durante un rato (las animaciones mueven las zonas) y luego se detiene. */
export function remedir(ms = 500) {
  if (animando) cancelAnimationFrame(animando)
  bucle(performance.now() + ms)
}

export function vigilarZonas() {
  new MutationObserver(() => remedir()).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-zona', 'style', 'data-expanded', 'data-visible'] })
  new ResizeObserver(() => remedir()).observe(document.body)
  window.addEventListener('resize', () => remedir())
  remedir()
}
