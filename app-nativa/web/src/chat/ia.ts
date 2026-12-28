// Tres capas de IA, regla de datos privados, «sin censura» y uso del computador (plan 32 §1–4, §6).
// Interfaz de la etapa 1: se guarda por cuenta en este Mac. El enrutador del servidor (etapa 2) aplica la regla:
// contratos, finanzas, NDA y datos personales nunca van a un nivel gratuito.
import { create } from 'zustand'
import { motor } from './puente'

export type Capa = 'simple' | 'dificil' | 'importante'
export const CAPAS: { id: Capa; titulo: string; para: string }[] = [
  { id: 'simple', titulo: 'Simple y repetible', para: 'Volumen, barato y rápido: APIs gratuitas o baratas.' },
  { id: 'dificil', titulo: 'Difícil y repetible', para: 'Trabajo fuerte coordinado: los mejores modelos abiertos, dirigidos y revisados por uno frontier.' },
  { id: 'importante', titulo: 'Lo más importante', para: 'Dirige, revisa y hace lo pesado: frontier más el modelo propio para lo privado.' },
]

/** Datos verificados el 8 de diciembre (plan 32 §2). `limite` es diario en peticiones o unidades; null = sin límite fijo. */
export type InfoProveedor = { nombre: string; plan: 'gratis' | 'pago' | 'propio'; cuota: string; limite: number | null; unidad: string; entrena: boolean; enMotor: boolean; nota?: string }
export const INFO: Record<string, InfoProveedor> = {
  openrouter: { nombre: 'OpenRouter', plan: 'gratis', cuota: '20/min · 50/día (1000/día con 10 créditos)', limite: 50, unidad: 'peticiones', entrena: false, enMotor: true, nota: 'Una llave, muchos modelos; se puede excluir a quienes entrenan' },
  google: { nombre: 'Gemini API', plan: 'gratis', cuota: 'Algunos Flash gratis', limite: 250, unidad: 'peticiones', entrena: true, enMotor: true, nota: 'El nivel gratis entrena con los prompts y puede haber revisión humana' },
  nvidia: { nombre: 'NVIDIA Build', plan: 'gratis', cuota: 'Servicio de prueba · límites sin verificar', limite: null, unidad: 'peticiones', entrena: false, enMotor: true, nota: 'Solo pruebas; no depender' },
  cloudflare: { nombre: 'Cloudflare Workers AI', plan: 'gratis', cuota: '10,000 neurons/día', limite: 10000, unidad: 'neurons', entrena: false, enMotor: true, nota: 'Respaldo y tareas chicas (voz, embeddings)' },
  cerebras: { nombre: 'Cerebras', plan: 'pago', cuota: 'Sin gratis permanente: US$5 por 30 días', limite: null, unidad: 'peticiones', entrena: false, enMotor: true, nota: 'Cuando importe la velocidad' },
  deepseek: { nombre: 'DeepSeek', plan: 'pago', cuota: 'Por uso', limite: null, unidad: 'peticiones', entrena: false, enMotor: true },
  moonshot: { nombre: 'Moonshot (Kimi)', plan: 'pago', cuota: 'Por uso', limite: null, unidad: 'peticiones', entrena: false, enMotor: true },
  zhipu: { nombre: 'Zhipu (GLM)', plan: 'pago', cuota: 'Por uso', limite: null, unidad: 'peticiones', entrena: false, enMotor: true },
  mistral: { nombre: 'Mistral', plan: 'pago', cuota: 'Por uso', limite: null, unidad: 'peticiones', entrena: false, enMotor: true },
  together: { nombre: 'Together', plan: 'pago', cuota: 'Por uso', limite: null, unidad: 'peticiones', entrena: false, enMotor: true },
  fireworks: { nombre: 'Fireworks', plan: 'pago', cuota: 'Por uso', limite: null, unidad: 'peticiones', entrena: false, enMotor: true },
  anthropic: { nombre: 'Frontier · API oficial', plan: 'pago', cuota: 'Por uso · caché y lotes', limite: null, unidad: 'peticiones', entrena: false, enMotor: true },
  openai: { nombre: 'OpenAI', plan: 'pago', cuota: 'Por uso · caché y lotes', limite: null, unidad: 'peticiones', entrena: false, enMotor: true },
  inherent: { nombre: 'Servidor Inherent', plan: 'propio', cuota: 'Tope por persona (LiteLLM)', limite: null, unidad: 'peticiones', entrena: false, enMotor: true },
  ollama: { nombre: 'Modelo propio en este Mac', plan: 'propio', cuota: 'Sin límite: tu máquina', limite: null, unidad: 'peticiones', entrena: false, enMotor: true },
  otro: { nombre: 'Modelo propio (URL compatible con OpenAI)', plan: 'propio', cuota: 'Ollama o MLX hoy; GPU alquilada después', limite: null, unidad: 'peticiones', entrena: false, enMotor: true },
}

/** Ejemplo solo para la Cuenta de prueba: lo consumido hoy y el costo del mes. La cuenta real espera al motor. */
export const USO_PRUEBA: Record<string, { hoy: number; costoMes: number }> = {
  openrouter: { hoy: 31, costoMes: 0 }, google: { hoy: 112, costoMes: 0 }, cloudflare: { hoy: 4200, costoMes: 0 }, nvidia: { hoy: 6, costoMes: 0 },
  deepseek: { hoy: 220, costoMes: 4.1 }, moonshot: { hoy: 140, costoMes: 6.8 }, anthropic: { hoy: 64, costoMes: 41.5 }, openai: { hoy: 12, costoMes: 7.2 }, inherent: { hoy: 380, costoMes: 12 }, ollama: { hoy: 95, costoMes: 0 },
}

/** Un proveedor gratuito o que entrena nunca es apto para datos privados, aunque se marque. */
export const puedeSerPrivado = (id: string) => { const i = INFO[id]; return !!i && i.plan !== 'gratis' && !i.entrena }

type Estado = {
  capas: Record<Capa, string[]>
  privado: Record<string, boolean>
  sinCensura: string[]
  computador: { pedido: boolean; apps: string[] }
  /** Con sesión en el servidor, capas, marcas y «sin censura» se leen y guardan allí (manda el servidor). */
  servidor: boolean
  personas: { id: string; nombre: string }[]
  yoSinCensura: boolean
  aviso: string
  mover: (id: string, a: Capa, antesDe?: string) => void
  marcarPrivado: (id: string, v: boolean) => void
  alternarSinCensura: (persona: string) => void
  set: (p: Partial<Estado>) => void
}

const inicial = {
  capas: { simple: ['google', 'nvidia', 'openrouter', 'cloudflare', 'cerebras'], dificil: ['deepseek', 'moonshot', 'zhipu', 'together', 'fireworks', 'mistral', 'google', 'nvidia', 'openrouter'], importante: ['anthropic', 'openai', 'inherent', 'ollama', 'otro'] } as Record<Capa, string[]>,
  privado: { inherent: true, ollama: true, otro: true, anthropic: true, openai: true } as Record<string, boolean>,
  sinCensura: [] as string[],
  computador: { pedido: false, apps: [] as string[] },
  servidor: false, personas: [] as { id: string; nombre: string }[], yoSinCensura: false, aviso: '',
}

let llave = 'inherent.ia.real'
const guardar = (s: Pick<Estado, 'capas' | 'privado' | 'sinCensura' | 'computador'>) => {
  try { localStorage.setItem(llave, JSON.stringify({ capas: s.capas, privado: s.privado, sinCensura: s.sinCensura, computador: s.computador })) } catch {}
}
const pedir = (metodo: string, ruta: string, cuerpo?: unknown) => motor<{ datos?: any; sinServidor?: boolean }>('servidor.pedir', { metodo, ruta, cuerpo })
/** Guarda en el servidor; si lo rechaza (permisos o regla), vuelve a lo que dice el servidor y lo avisa. */
async function alServidor(metodo: string, ruta: string, cuerpo?: unknown) {
  if (!useIA.getState().servidor) return
  try { await pedir(metodo, ruta, cuerpo); useIA.setState({ aviso: '' }) }
  catch (e) { useIA.setState({ aviso: String((e as Error).message || e) }); await sincronizarIA() }
}

export const useIA = create<Estado>((set, get) => ({
  ...inicial,
  mover(id, a, antesDe) {
    const capas = Object.fromEntries(Object.entries(get().capas).map(([k, v]) => [k, v.filter((x) => x !== id)])) as Record<Capa, string[]>
    const l = capas[a], i = antesDe ? l.indexOf(antesDe) : -1
    i >= 0 ? l.splice(i, 0, id) : l.push(id)
    set({ capas }); guardar({ ...get(), capas })
    alServidor('PUT', '/v1/ia/ajustes', { capas: { simple: capas.simple, dificil: capas.dificil, importante: capas.importante } })
  },
  marcarPrivado(id, v) {
    if (v && !puedeSerPrivado(id)) return
    const privado = { ...get().privado, [id]: v }; set({ privado }); guardar({ ...get(), privado })
    alServidor('PUT', '/v1/ia/ajustes', { privado: { [id]: v } })
  },
  alternarSinCensura(p) {
    const l = get().sinCensura, habilitado = !l.includes(p)
    const sinCensura = habilitado ? [...l, p] : l.filter((x) => x !== p); set({ sinCensura }); guardar({ ...get(), sinCensura })
    const persona = get().personas.find((x) => x.nombre === p)
    if (persona) alServidor('PUT', `/v1/ia/sin-censura/${persona.id}`, { habilitado })
  },
  set(p) { set(p); guardar({ ...get(), ...p }) },
}))

/** Cada cuenta (real y de prueba) guarda sus capas por separado. */
export function cargarIA(cuenta: string) {
  llave = `inherent.ia.${cuenta || 'real'}`
  try { const d = JSON.parse(localStorage.getItem(llave) || 'null'); useIA.setState(d ? { ...inicial, ...d } : inicial) } catch { useIA.setState(inicial) }
  sincronizarIA()
}

/** Lo que dice el servidor reemplaza lo de este Mac. Sin servidor, queda lo local. */
export async function sincronizarIA() {
  try {
    const r = await pedir('GET', '/v1/ia/ajustes')
    if (!r.datos) { useIA.setState({ servidor: false }); return }
    const d = r.datos as { capas: Record<Capa, string[]>; aptos: string[]; sinCensura: boolean; sinCensuraPersonas: string[] }
    const personas = ((await pedir('GET', '/v1/personas').catch(() => ({ datos: [] }))).datos ?? []) as { id: string; nombre: string }[]
    const privado = Object.fromEntries(Object.keys(INFO).map((k) => [k, d.aptos.includes(k)]))
    const capas = { simple: d.capas.simple ?? [], dificil: d.capas.dificil ?? [], importante: d.capas.importante ?? [] }
    // Un proveedor que el servidor no conoce sigue visible en su capa inicial.
    for (const c of Object.keys(inicial.capas) as Capa[]) for (const id of inicial.capas[c]) if (!Object.values(capas).some((l) => l.includes(id))) capas[c].push(id)
    const sinCensura = personas.filter((p) => d.sinCensuraPersonas.includes(p.id)).map((p) => p.nombre)
    useIA.setState({ servidor: true, capas, privado, personas: personas.map(({ id, nombre }) => ({ id, nombre })), sinCensura, yoSinCensura: d.sinCensura })
    guardar(useIA.getState())
  } catch { useIA.setState({ servidor: false }) }
}
