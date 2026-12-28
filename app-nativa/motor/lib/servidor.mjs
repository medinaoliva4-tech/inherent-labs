// El servidor de Inherent manda sobre gasto y datos privados: se le pregunta antes y se le reporta después.
// Sin sesión en el servidor rigen las reglas locales (que son iguales o más estrictas).
export async function pedirPermiso(servidor, { proveedor, modelo, privado, sinCensura }) {
  if (!servidor?.url || !servidor?.token) return sinCensura ? { permitido: false, motivo: '«Sin censura» necesita tu sesión: lo habilita el CEO por persona' } : { permitido: true, sinServidor: true }
  const q = new URLSearchParams({ proveedor, modelo })
  if (privado) q.set('privado', '1')
  if (sinCensura) q.set('sinCensura', '1')
  try {
    const r = await fetch(`${servidor.url}/v1/uso/permiso?${q}`, { headers: { authorization: `Bearer ${servidor.token}` }, signal: AbortSignal.timeout(4000) })
    if (!r.ok) throw new Error(String(r.status))
    return await r.json()
  } catch {
    return sinCensura ? { permitido: false, motivo: 'Sin conexión: no se puede comprobar el permiso' } : { permitido: true, sinServidor: true }
  }
}

export async function reportar(servidor, cuerpo, log = () => {}) {
  if (!servidor?.url || !servidor?.token) return false
  try {
    const r = await fetch(`${servidor.url}/v1/uso`, { method: 'POST', headers: { authorization: `Bearer ${servidor.token}`, 'content-type': 'application/json' }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(5000) })
    if (!r.ok) log(`el servidor rechazó el reporte de uso: ${r.status}`)
    return r.ok
  } catch { return false }
}

// Ajustes › IA y datos leen y guardan en el servidor a través del motor (el token no pasa por la web).
// Solo estas rutas: capas, datos privados, «sin censura» por persona, la lista de personas y el consumo.
const PERMITIDAS = [
  ['GET', /^\/v1\/ia\/ajustes$/], ['PUT', /^\/v1\/ia\/ajustes$/], ['GET', /^\/v1\/ia\/consumo$/],
  ['PUT', /^\/v1\/ia\/sin-censura\/[0-9a-f-]{36}$/], ['GET', /^\/v1\/personas$/],
]
export function rutaPermitida(metodo, ruta) { return PERMITIDAS.some(([m, r]) => m === metodo && r.test(ruta)) }

export async function pedirServidor(servidor, { metodo = 'GET', ruta, cuerpo }) {
  if (!rutaPermitida(metodo, ruta)) throw new Error('Ruta no permitida')
  if (!servidor?.url || !servidor?.token) return { sinServidor: true }
  const r = await fetch(`${servidor.url}${ruta}`, { method: metodo, headers: { authorization: `Bearer ${servidor.token}`, ...(cuerpo ? { 'content-type': 'application/json' } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: AbortSignal.timeout(6000) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.mensaje || `El servidor respondió ${r.status}`)
  return { datos: j }
}
