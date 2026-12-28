// Un menú nunca se sale de la ventana: abre hacia donde haya espacio y, si no cabe entero, se desplaza dentro.
const vigilados = new WeakSet<HTMLElement>()
export function colocar(el: HTMLElement | null) {
  // Si el contenido crece después (datos que llegan, una opción que se abre), se vuelve a acomodar.
  if (el && !vigilados.has(el)) { vigilados.add(el); new MutationObserver(() => { if (!document.documentElement.classList.contains('movil')) acomodar(el) }).observe(el, { childList: true, subtree: true }) }
  // En el teléfono los menús son hojas desde abajo (lo decide el CSS).
  if (el && !document.documentElement.classList.contains('movil')) acomodar(el)
}

function acomodar(el: HTMLElement) {
  const ancla = el?.parentElement
  if (!ancla) return
  const a = ancla.getBoundingClientRect()
  const arriba = a.top - 18, abajo = window.innerHeight - a.bottom - 18
  el.style.maxHeight = 'none'
  const alto = el.scrollHeight
  const haciaAbajo = alto > arriba && abajo > arriba
  el.style.top = haciaAbajo ? 'calc(100% + 8px)' : 'auto'
  el.style.bottom = haciaAbajo ? 'auto' : 'calc(100% + 8px)'
  el.style.maxHeight = `${Math.max(160, haciaAbajo ? abajo : arriba)}px`
  el.style.overflowY = 'auto'
  // Si no cabe ni arriba ni abajo pero sí en la ventana, se muestra entero encima del cuadro.
  if (alto > arriba && alto > abajo && alto <= window.innerHeight - 24) {
    el.style.bottom = 'auto'
    el.style.top = `${Math.max(12, Math.min(a.bottom - alto / 2, window.innerHeight - alto - 12)) - a.top}px`
    el.style.maxHeight = 'none'
  }
  el.style.transformOrigin = haciaAbajo ? 'top' : 'bottom'
}
