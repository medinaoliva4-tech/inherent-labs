// Cuánto queda en cada fuente de modelos. Las cuentas personales lo reportan sus programas oficiales;
// los gratuitos se cuentan aquí contra su tope diario conocido. Nada se inventa: sin dato, se dice.
import fs from 'node:fs'
import path from 'node:path'
import { LIMITES } from './enrutador.mjs'
import { Codex, binario } from './cuentas.mjs'

const VENTANAS = { five_hour: '5 horas', seven_day: 'semana', seven_day_opus: 'semana (Opus)', seven_day_sonnet: 'semana (Sonnet)', overage: 'extra' }
const hora = (ms) => new Date(ms).toLocaleString('es', { weekday: 'short', hour: '2-digit', minute: '2-digit' })
const aMs = (t) => (!t ? null : t < 1e12 ? t * 1000 : t)

export function anotarLimiteClaude(carpeta, info) {
  if (!carpeta || !info?.status) return
  const f = path.join(carpeta, 'limite-claude.json')
  let d = {}
  try { d = JSON.parse(fs.readFileSync(f, 'utf8')) } catch {}
  const u = info.utilization
  d[info.rateLimitType || 'five_hour'] = { usado: u == null ? null : Math.round(u <= 1 ? u * 100 : u), estado: info.status, reinicia: aMs(info.resetsAt), t: Date.now() }
  try { fs.writeFileSync(f, JSON.stringify(d), { mode: 0o600 }) } catch {}
}

function deClaude(carpeta) {
  let d = {}
  try { d = JSON.parse(fs.readFileSync(path.join(carpeta, 'limite-claude.json'), 'utf8')) } catch {}
  // Una ventana que ya se reinició no cuenta.
  const vivas = Object.entries(d).filter(([, v]) => !v.reinicia || v.reinicia > Date.now())
  if (!vivas.length) return { usado: null, detalle: 'Se conoce al usarla: Claude avisa su límite en cada respuesta.' }
  const peor = vivas.sort((a, b) => (b[1].estado === 'rejected') - (a[1].estado === 'rejected') || (b[1].usado ?? 0) - (a[1].usado ?? 0))[0]
  const [k, v] = peor
  const usado = v.estado === 'rejected' ? 100 : v.usado
  const cuanto = usado != null ? `${usado}% usado` : v.estado === 'allowed_warning' ? 'cerca del límite' : 'con margen'
  return { usado, aviso: v.estado !== 'allowed', reinicia: v.reinicia, detalle: `Ventana de ${VENTANAS[k] || k}: ${cuanto}${v.reinicia ? ` · se reinicia ${hora(v.reinicia)}` : ''}` }
}

let chatgpt = null
async function deChatGPT() {
  if (chatgpt && Date.now() - chatgpt.t < 60000) return chatgpt.v
  let c, v = { usado: null, detalle: 'ChatGPT no reportó su límite.' }
  try {
    c = await new Codex().iniciar()
    const { rateLimits: r } = await c.pedir('account/rateLimits/read', {}, 12000)
    const peor = [r?.primary, r?.secondary].filter(Boolean).sort((a, b) => b.usedPercent - a.usedPercent)[0]
    if (peor) {
      const reinicia = aMs(peor.resetsAt)
      v = { usado: Math.round(peor.usedPercent), aviso: peor.usedPercent >= 80, reinicia, detalle: `${Math.round(peor.usedPercent)}% usado${reinicia ? ` · se reinicia ${hora(reinicia)}` : ''}` }
    }
  } catch {} finally { c?.cerrar() }
  chatgpt = { t: Date.now(), v }
  return v
}

/** Estado de un proveedor de llave: peticiones de hoy contra el tope conocido. */
export function deProveedor(prov, cuotas) {
  const pausa = cuotas.motivo(prov)
  const tope = LIMITES[prov]?.dia
  const hechas = cuotas.de(prov).n
  if (pausa) return { usado: 100, aviso: true, detalle: `En pausa: ${pausa}` }
  if (tope) return { usado: Math.min(100, Math.round((hechas / tope) * 100)), aviso: hechas >= tope * 0.8, quedan: Math.max(0, tope - hechas), detalle: `Quedan ${Math.max(0, tope - hechas)} de ${tope} peticiones de hoy` }
  return { usado: null, detalle: `${hechas} peticiones hoy · sin tope diario publicado` }
}

export async function fuente(prov, proveedores) {
  if (prov === 'claude-cuenta') return deClaude(proveedores.carpeta)
  if (prov === 'chatgpt-cuenta') return binario('codex') ? deChatGPT() : { usado: null, detalle: 'Codex no está instalado.' }
  return deProveedor(prov, proveedores.cuotas)
}

/** Para el círculo: la fuente del modelo elegido, el orden de respaldo y las cuentas personales. */
export async function vista(proveedores, pedido = 'auto', privado = false) {
  const modelos = proveedores.modelos()
  const nombre = (ref) => modelos.find((m) => m.ref === ref)
  const cadena = proveedores.cadena(pedido, { privado, modo: 'construir' }).slice(0, 5)
  const filas = await Promise.all(cadena.map(async (ref) => {
    const prov = ref.slice(0, ref.indexOf(':'))
    return { ref, nombre: nombre(ref)?.nombre || ref.split('/').pop(), proveedor: nombre(ref)?.proveedor || prov, ...(await fuente(prov, proveedores)) }
  }))
  const cuentas = await Promise.all(['claude-cuenta', 'chatgpt-cuenta'].filter((id) => proveedores.listo(id)).map(async (id) => ({ id, nombre: id === 'claude-cuenta' ? 'Tu cuenta de Claude' : 'Tu cuenta de ChatGPT', ...(await fuente(id, proveedores)) })))
  // El actual es el primero que no esté en pausa ni agotado.
  const i = Math.max(0, filas.findIndex((f) => f.usado !== 100))
  return { actual: filas[i] || null, siguiente: filas.slice(i + 1).find((f) => f.usado !== 100) || null, orden: filas, cuentas }
}

/** Lo mismo en texto, para que el coordinador reparta el trabajo. */
export async function resumen(proveedores, privado) {
  const v = await vista(proveedores, 'auto', privado)
  return [...v.cuentas.map((c) => `- ${c.nombre}: ${c.detalle}`), 'Modelos de apoyo, en orden:', ...v.orden.map((f) => `- ${f.nombre} (${f.proveedor}): ${f.detalle}`)].join('\n')
}
