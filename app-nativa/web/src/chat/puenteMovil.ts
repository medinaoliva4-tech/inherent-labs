// En el teléfono no hay app nativa detrás: los mismos mensajes viajan al servidor propio.
const w = window as unknown as { webkit?: { messageHandlers?: { inherent?: { postMessage: (m: unknown) => void } } }; inherent?: { recibir: (m: unknown) => void } }

export const enTelefono = !w.webkit?.messageHandlers?.inherent && location.protocol.startsWith('http')
/** Dentro de la app de iPhone (que pone el menú del OS). */
export const enAppNativa = enTelefono && new URLSearchParams(location.search).has('nativo')
export const abrirMenuNativo = () => { location.href = 'inherent-nativo://menu' }
let mandarAlServidor: (m: unknown) => void = () => {}

export function instalarPuenteMovil() {
  if (!enTelefono) return
  document.documentElement.classList.add('movil')
  const id = (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 36)
  const cola: unknown[] = []
  let abierto = false
  const post = (m: unknown) => fetch(`/m?c=${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(m) }).catch(() => {})
  mandarAlServidor = (m) => { if (abierto) post(m); else cola.push(m) }
  const es = new EventSource(`/s?c=${id}`)
  es.onopen = () => { abierto = true; while (cola.length) post(cola.shift()) }
  es.onerror = () => { abierto = false }
  es.onmessage = (e) => w.inherent?.recibir(JSON.parse(e.data))
  w.webkit = { messageHandlers: { inherent: { postMessage: (m: unknown) => mandarAlServidor(m) } } }
}

/** Mensajes propios del teléfono (lista de chats, inicio de sesión). */
export const pedirMovil = (m: Record<string, unknown>) => mandarAlServidor(m)
