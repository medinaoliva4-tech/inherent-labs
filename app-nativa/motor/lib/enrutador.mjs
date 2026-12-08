// Tres capas (plan 32 §1) y cuotas de los niveles gratuitos. El orden final: primero la sensibilidad del dato
// (filtro), después la dificultad (capa), y siempre con respaldo al siguiente.
import fs from 'node:fs'
import path from 'node:path'

// Entre los gratuitos: primero el más rápido y capaz (Google), después NVIDIA y OpenRouter.
export const CAPAS_INICIALES = {
  simple: ['google', 'nvidia', 'openrouter', 'cloudflare', 'cerebras'],
  dificil: ['deepseek', 'moonshot', 'zhipu', 'together', 'fireworks', 'mistral', 'google', 'nvidia', 'openrouter'],
  importante: ['anthropic', 'openai', 'inherent', 'ollama', 'otro'],
}

/** El orden de fábrica anterior quedó guardado en algunas cuentas: si no se tocó, se usa el nuevo. */
export const capasVigentes = (c) => (!c || c.simple?.join() === 'openrouter,google,cloudflare,nvidia,cerebras' ? CAPAS_INICIALES : c)

/** Capa que le toca a un pedido «auto»: planear es importante; una pregunta corta es simple; lo demás, difícil. */
export function capaDe(texto, modo) {
  if (modo === 'planear') return 'importante'
  if (modo === 'preguntar' && (texto || '').length < 400 && !/arquitectura|estrategia|propuesta|contrato|revisa|depura|diseña/i.test(texto)) return 'simple'
  return 'dificil'
}

// Límites verificados el 8-dic (plan 32 §2). Cloudflare mide «neurons»: aquí se estiman por tokens.
export const LIMITES = { openrouter: { dia: 50, minuto: 20 }, google: { dia: 250 }, cloudflare: { unidadesDia: 10000 } }
export const unidades = (prov, entrada, salida) => (prov === 'cloudflare' ? Math.ceil(((entrada + salida) / 1000) * 20) : 0)

export class Cuotas {
  constructor(carpeta, ahora = () => Date.now()) {
    this.archivo = carpeta ? path.join(carpeta, 'cuotas.json') : null
    this.ahora = ahora
    try { this.d = JSON.parse(fs.readFileSync(this.archivo, 'utf8')) } catch { this.d = {} }
    this.pausas = new Map()
  }
  de(prov) {
    const hoy = new Date(this.ahora()).toISOString().slice(0, 10)
    let c = this.d[prov]
    if (!c || c.dia !== hoy) c = this.d[prov] = { dia: hoy, n: 0, u: 0, recientes: [] }
    c.recientes = c.recientes.filter((t) => this.ahora() - t < 60000)
    return c
  }
  guardar() { if (this.archivo) try { fs.writeFileSync(this.archivo, JSON.stringify(this.d), { mode: 0o600 }) } catch {} }
  /** null si hay cupo; si no, por qué se salta. */
  motivo(prov) {
    const p = this.pausas.get(prov)
    if (p && p.hasta > this.ahora()) return p.motivo
    const l = LIMITES[prov]
    if (!l) return null
    const c = this.de(prov)
    if (l.dia && c.n >= l.dia) return `cuota diaria agotada (${l.dia})`
    if (l.minuto && c.recientes.length >= l.minuto) return `límite por minuto (${l.minuto})`
    if (l.unidadesDia && c.u >= l.unidadesDia) return 'cuota diaria de unidades agotada'
    return null
  }
  contar(prov) { const c = this.de(prov); c.n++; c.recientes.push(this.ahora()); this.guardar() }
  sumar(prov, u) { if (u) { this.de(prov).u += u; this.guardar() } }
  pausar(prov, ms = 60000, motivo = 'pidió esperar (429)') { this.pausas.set(prov, { hasta: this.ahora() + ms, motivo }) }
  vista() { return Object.fromEntries(Object.keys(this.d).map((p) => { const c = this.de(p); return [p, { hoy: c.n, unidades: c.u }] })) }
}
