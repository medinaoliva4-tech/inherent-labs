// Proveedores de modelos, ruta de cada modelo y pasarela local.
// El Agent SDK habla formato Anthropic (/v1/messages). Los proveedores que ya lo hablan van directo;
// los de formato OpenAI (OpenAI, Google, NVIDIA, Mistral, Together, Fireworks, OpenRouter, Ollama, otro)
// pasan por la pasarela: LiteLLM local (núcleo MIT) en 127.0.0.1, con llave maestra aleatoria por arranque.
// Las llaves solo viven en memoria del motor y en el entorno del proceso de la pasarela; nunca en disco.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import crypto from 'node:crypto'
import { herramientas, pedirModelo } from './directo.mjs'
import { apto } from './privado.mjs'
import { binario, estadoChatGPT } from './cuentas.mjs'
import { CAPAS_INICIALES, Cuotas, capaDe, capasVigentes } from './enrutador.mjs'

// grupo: frontier | abierto | propio | local. formato: anthropic (directo) | pasarela (vía LiteLLM local).
// precio: US$ por millón de tokens [entrada, salida] (aproximado; null = sin precio conocido).
export const CATALOGO = [
  { id: 'claude-cuenta', nombre: 'Tu cuenta de Claude', grupo: 'cuenta', formato: 'cuenta', programa: 'claude', sinLlave: true, base: '', llaveUrl: '', modelos: ['sonnet', 'opus', 'haiku'] },
  { id: 'chatgpt-cuenta', nombre: 'Tu cuenta de ChatGPT', grupo: 'cuenta', formato: 'cuenta', programa: 'codex', sinLlave: true, base: '', llaveUrl: '', modelos: ['predeterminado'] },
  { id: 'inherent', nombre: 'Servidor Inherent', grupo: 'propio', formato: 'anthropic', base: 'http://127.0.0.1:4000', pideBase: true,
    llaveUrl: 'La crea el administrador en el LiteLLM del servidor (llave virtual con tope)',
    modelos: ['nivel-alto', 'nivel-medio', 'nivel-bajo', 'cp-kimi-k3', 'cp-glm-5.3', 'cp-kimi-k3.1-pro', 'cp-deepseek-v4-pro'] },
  { id: 'anthropic', nombre: 'Frontier · API oficial', grupo: 'frontier', formato: 'anthropic', base: 'https://api.anthropic.com',
    llaveUrl: 'La consola del proveedor oficial (sección de llaves)', modelos: ['claude-opus-5-5', 'claude-sonnet-4-5', 'claude-haiku-4-5'] },
  { id: 'openai', nombre: 'OpenAI', grupo: 'frontier', formato: 'pasarela', prefijo: 'openai/', base: 'https://api.openai.com/v1',
    llaveUrl: 'https://platform.openai.com/api-keys', modelos: ['gpt-5.2', 'gpt-5-mini'] },
  // Google va por su API propia (no la «compatible con OpenAI», que rechaza las herramientas del agente).
  { id: 'google', nombre: 'Google Gemini', grupo: 'frontier', formato: 'pasarela', prefijo: 'openai/', nativo: 'gemini/', conBase: true, base: 'https://generativelanguage.googleapis.com/v1beta/openai',
    llaveUrl: 'https://aistudio.google.com/apikey', modelos: ['gemini-3-pro-preview', 'gemini-2.5-flash'] },
  { id: 'nvidia', nombre: 'NVIDIA NIM', grupo: 'abierto', formato: 'pasarela', prefijo: 'openai/', base: 'https://integrate.api.nvidia.com/v1', conBase: true,
    llaveUrl: 'https://build.nvidia.com (perfil › API keys)', modelos: ['z-ai/glm-5.3-flash', 'minimaxai/minimax-m3.1-flash', 'moonshotai/kimi-k3.1-pro', 'nvidia/nemotron-3-ultra-550b-a55b', 'nvidia/nemotron-3.5-lightning-30b-a3b'] },
  { id: 'openrouter', nombre: 'OpenRouter', grupo: 'abierto', formato: 'pasarela', prefijo: 'openrouter/', conBase: true, base: 'https://openrouter.ai/api/v1',
    llaveUrl: 'https://openrouter.ai/settings/keys', modelos: ['nvidia/nemotron-3-ultra-550b-a55b:free', 'google/gemma-4-31b-it:free', 'nvidia/nemotron-3.5-super-vl:free'] },
  { id: 'cloudflare', nombre: 'Cloudflare Workers AI', grupo: 'abierto', formato: 'pasarela', prefijo: 'openai/', conBase: true, pideBase: true, base: 'https://api.cloudflare.com/client/v4/accounts/TU_CUENTA/ai/v1',
    llaveUrl: 'https://dash.cloudflare.com/profile/api-tokens (la dirección lleva tu ID de cuenta)', modelos: ['@cf/meta/llama-3.3-70b-instruct-fp8-fast'] },
  { id: 'cerebras', nombre: 'Cerebras', grupo: 'abierto', formato: 'pasarela', prefijo: 'openai/', conBase: true, base: 'https://api.cerebras.ai/v1',
    llaveUrl: 'https://cloud.cerebras.ai (API keys)', modelos: ['gpt-oss-120b'] },
  { id: 'moonshot', nombre: 'Moonshot (Kimi)', grupo: 'abierto', formato: 'anthropic', base: 'https://api.moonshot.ai/anthropic', listaModelos: 'https://api.moonshot.ai/v1/models',
    llaveUrl: 'https://platform.moonshot.ai/console/api-keys', modelos: ['kimi-k2-turbo-preview', 'kimi-k2-thinking'] },
  { id: 'zhipu', nombre: 'Zhipu (GLM)', grupo: 'abierto', formato: 'anthropic', base: 'https://api.z.ai/api/anthropic', listaModelos: 'https://api.z.ai/api/paas/v4/models',
    llaveUrl: 'https://z.ai/manage-apikey/apikey-list', modelos: ['glm-4.6', 'glm-4.5-air'] },
  { id: 'deepseek', nombre: 'DeepSeek', grupo: 'abierto', formato: 'anthropic', base: 'https://api.deepseek.com/anthropic', listaModelos: 'https://api.deepseek.com/models',
    llaveUrl: 'https://platform.deepseek.com/api_keys', modelos: ['deepseek-chat', 'deepseek-reasoner'] },
  { id: 'mistral', nombre: 'Mistral', grupo: 'abierto', formato: 'pasarela', prefijo: 'mistral/', base: 'https://api.mistral.ai/v1',
    llaveUrl: 'https://console.mistral.ai/api-keys', modelos: ['mistral-large-latest', 'devstral-medium-latest'] },
  { id: 'together', nombre: 'Together', grupo: 'abierto', formato: 'pasarela', prefijo: 'together_ai/', base: 'https://api.together.xyz/v1',
    llaveUrl: 'https://api.together.ai/settings/api-keys', modelos: ['moonshotai/Kimi-K2-Instruct', 'zai-org/GLM-4.6'] },
  { id: 'fireworks', nombre: 'Fireworks', grupo: 'abierto', formato: 'pasarela', prefijo: 'fireworks_ai/', base: 'https://api.fireworks.ai/inference/v1',
    llaveUrl: 'https://app.fireworks.ai/settings/users/api-keys', modelos: ['accounts/fireworks/models/kimi-k2-instruct'] },
  { id: 'ollama', nombre: 'Modelos locales (Ollama)', grupo: 'local', formato: 'pasarela', prefijo: 'ollama_chat/', base: 'http://127.0.0.1:11434', sinLlave: true, conBase: true,
    listaModelos: 'http://127.0.0.1:11434/v1/models', llaveUrl: 'https://ollama.com/download (sin llave)', modelos: [] },
  { id: 'otro', nombre: 'Modelo propio (URL compatible con OpenAI)', grupo: 'propio', formato: 'pasarela', prefijo: 'openai/', base: '', pideBase: true, conBase: true, sinLlave: true,
    llaveUrl: 'Ollama, MLX o tu GPU: la llave solo si tu servidor la pide', modelos: [] },
]

export const PRECIOS = {
  'anthropic:claude-opus-5-5': [5, 25], 'anthropic:claude-sonnet-4-5': [3, 15], 'anthropic:claude-haiku-4-5': [1, 5],
  'openai:gpt-5.2': [1.75, 14], 'openai:gpt-5-mini': [0.25, 2],
}

const porId = Object.fromEntries(CATALOGO.map((p) => [p.id, p]))
export const proveedor = (id) => porId[id]

/** «proveedor:modelo» → partes. El modelo puede llevar «/» (nvidia/…), por eso se corta en el primer «:». */
export function partir(ref) {
  const i = String(ref).indexOf(':')
  return i < 0 ? { prov: 'inherent', modelo: ref } : { prov: ref.slice(0, i), modelo: ref.slice(i + 1) }
}

const nombreCuenta = (id, m) => (id === 'claude-cuenta' ? `Claude ${m[0].toUpperCase()}${m.slice(1)}` : m === 'predeterminado' ? 'ChatGPT' : bonito(m))

export class Proveedores {
  constructor(carpetaDatos, registro = () => {}) {
    this.carpeta = carpetaDatos
    this.log = registro
    this.ajustes = {} // id → { llave, base, modelos, activo }
    this.niveles = { alto: [], medio: [], bajo: [] }
    this.pasarela = null // { proc, puerto, maestra, firma }
    this.capas = CAPAS_INICIALES
    this.marcas = {} // proveedor → apto para datos privados (los gratuitos nunca, se marque o no)
    this.cuotas = new Cuotas(carpetaDatos)
  }

  /** La app manda la configuración con las llaves que leyó del Llavero. */
  configurar({ proveedores = [], niveles, ia }) {
    this.capas = capasVigentes(ia?.capas)
    this.marcas = ia?.privado || {}
    const nuevos = {}
    for (const p of proveedores) if (porId[p.id]) nuevos[p.id] = { llave: p.llave || '', base: p.base || porId[p.id].base, modelos: p.modelos?.length ? p.modelos : porId[p.id].modelos, activo: p.activo !== false }
    // Solo desarrollo: llaves por variable de entorno INHERENT_DEV_LLAVE_<PROVEEDOR> (nunca en disco ni en la app empaquetada).
    for (const [k, v] of Object.entries(process.env)) {
      const m = /^INHERENT_DEV_LLAVE_([A-Z]+)$/.exec(k)
      const id = m?.[1].toLowerCase()
      if (id && porId[id] && v && !nuevos[id]?.llave) nuevos[id] = { base: porId[id].base, modelos: porId[id].modelos, ...nuevos[id], llave: v, activo: true }
    }
    this.ajustes = nuevos
    this.sumarElegidos()
    if (niveles) this.niveles = { alto: niveles.alto || [], medio: niveles.medio || [], bajo: niveles.bajo || [] }
  }

  /** Quita los modelos que el proveedor ya no ofrece y, si no queda ninguno, elige de su lista real. */
  async descubrir() {
    const PREFERIDOS = { google: [/^gemini-[\d.]+-flash$/, /^gemini-[\d.]+-pro(-preview)?$/, /flash/], openrouter: [/:free$/], nvidia: [/glm|kimi|minimax|nemotron.*(ultra|super)/] }
    let cambio = false
    const gpt = this.ajustes['chatgpt-cuenta']
    if (this.listo('chatgpt-cuenta')) {
      const e = await estadoChatGPT()
      if (e.modelos?.length) { gpt.modelos = e.modelos; cambio = true }
    }
    await Promise.all(Object.keys(this.ajustes).filter((id) => this.listo(id) && id !== 'inherent' && id !== 'cloudflare' && porId[id].formato !== 'cuenta').map(async (id) => {
      const a = this.ajustes[id]
      let hay
      try { hay = await this.listarRemotos(porId[id], a) } catch { return }
      if (!hay.length) return
      const set = new Set(hay)
      let modelos = a.modelos.filter((m) => set.has(m))
      if (!modelos.length) {
        const reglas = PREFERIDOS[id] || [/./]
        const orden = [...hay].sort().reverse() // versiones nuevas primero
        modelos = [...new Set(reglas.flatMap((r) => orden.filter((m) => r.test(m))))].slice(0, 4)
      }
      if (modelos.length && modelos.join() !== a.modelos.join()) { a.modelos = modelos; cambio = true }
    }))
    return cambio
  }

  listo(id) {
    const a = this.ajustes[id], c = porId[id]
    if (c?.formato === 'cuenta') return !!(a?.activo && binario(c.programa))
    return !!(a && a.activo && (c.sinLlave || a.llave) && a.base && !a.base.includes('TU_CUENTA'))
  }

  /** Lo que ve la interfaz: nunca la llave, solo si existe. */
  vista() {
    return CATALOGO.map((c) => {
      const a = this.ajustes[c.id]
      return { id: c.id, nombre: c.nombre, grupo: c.grupo, formato: c.formato, base: a?.base ?? c.base, pideBase: !!c.pideBase,
        llaveUrl: c.llaveUrl, sinLlave: !!c.sinLlave, tieneLlave: !!a?.llave, activo: a ? a.activo : false, listo: this.listo(c.id),
        modelos: a?.modelos ?? c.modelos }
    })
  }

  modelos() {
    const lista = []
    for (const c of CATALOGO) if (this.listo(c.id)) for (const m of this.ajustes[c.id].modelos) {
      const ref = `${c.id}:${m}`
      lista.push({ ref, nombre: c.grupo === 'cuenta' ? nombreCuenta(c.id, m) : bonito(m), proveedor: c.nombre, prov: c.id, frontier: c.grupo === 'frontier', grupo: c.grupo,
        esfuerzo: c.id === 'anthropic' || c.id === 'inherent' || c.formato === 'anthropic', vision: !/nemotron|deepseek|lightning/i.test(m) })
    }
    return lista
  }

  aptoPrivado(ref) { const { prov, modelo } = partir(ref); return apto(prov, modelo, this.ajustes[prov]?.base, this.marcas) }

  /** Cadena de respaldo para un modelo pedido («auto», «nivel:alto» o «prov:modelo»). Con datos privados, solo aptos. */
  cadena(pedido, { plan = false, privado = false, texto = '', modo = plan ? 'planear' : 'construir' } = {}) {
    const disp = (refs) => refs.filter((r) => this.listo(partir(r).prov) && porId[partir(r).prov].formato !== 'cuenta')
    const cerrar = (refs) => [...new Set(refs)].filter((r) => !privado || this.aptoPrivado(r))
    if (!pedido || pedido === 'auto') {
      const orden = [capaDe(texto, modo), 'importante', 'dificil', 'simple']
      const primeros = (capa) => (this.capas[capa] || []).filter((p) => this.listo(p)).map((p) => `${p}:${this.ajustes[p].modelos[0]}`).filter((r) => !r.endsWith(':undefined'))
      const n = plan ? ['alto', 'medio', 'bajo'] : ['medio', 'alto', 'bajo']
      const niveles = disp(n.flatMap((k) => this.niveles[k]))
      // Los niveles que ordenaste mandan; las capas ponen lo demás en orden según la dificultad.
      const c = cerrar([...niveles, ...[...new Set(orden)].flatMap(primeros)])
      // Las cuentas personales solo se usan si se eligen a mano: nunca entran solas por «Auto».
      const base = c.length ? c : cerrar(this.modelos().filter((m) => m.grupo !== 'cuenta').map((m) => m.ref)).slice(0, 3)
      // Para conversar mandan los más rápidos que ya se probaron; para planear, el orden por capacidad.
      return plan ? this.porVelocidad(base) : [...new Set([...cerrar(this.rapidos()).slice(0, 4), ...this.porVelocidad(base)])]
    }
    if (pedido.startsWith('nivel:')) {
      const k = pedido.slice(6)
      return cerrar(disp([...(this.niveles[k] || []), ...this.niveles.bajo]))
    }
    const nivel = Object.keys(this.niveles).find((k) => this.niveles[k].includes(pedido))
    return cerrar([pedido, ...disp(nivel ? this.niveles[nivel] : this.niveles.medio)])
  }

  /** Cómo llamar a un modelo desde el Agent SDK: base, token y nombre del modelo. */
  async ruta(ref, { privado = false } = {}) {
    const { prov, modelo } = partir(ref)
    const c = porId[prov], a = this.ajustes[prov]
    if (!c || !this.listo(prov)) throw new Error(`El proveedor ${c?.nombre || prov} no está conectado`)
    if (privado && !this.aptoPrivado(ref)) throw new Error(`Datos privados: ${c.nombre} no es apto (solo modelo propio o de pago sin entrenamiento)`)
    if (c.formato === 'anthropic') return { base: a.base.replace(/\/$/, ''), token: a.llave, modelo, anthropic: prov === 'anthropic', ref }
    const p = await this.asegurarPasarela()
    return { base: `http://127.0.0.1:${p.puerto}`, token: p.maestra, modelo: `${prov}/${modelo}`, anthropic: false, ref, pasarela: true }
  }

  precio(ref) { return PRECIOS[ref] || null }

  /** Proveedores que hablan el formato de OpenAI: el chat les habla directo, sin pasarela. */
  compatible(prov) { return porId[prov]?.formato === 'pasarela' || prov === 'inherent' }

  directo(ref, { privado = false } = {}) {
    const { prov } = partir(ref), c = porId[prov], a = this.ajustes[prov]
    if (!c || !this.listo(prov)) throw new Error(`El proveedor ${c?.nombre || prov} no está conectado`)
    if (privado && !this.aptoPrivado(ref)) throw new Error(`Datos privados: ${c.nombre} no es apto (solo modelo propio o de pago sin entrenamiento)`)
    return { base: a.base, llave: a.llave }
  }

  // ---------- Velocidad medida ----------

  velocidades() {
    if (!this._vel) { try { this._vel = JSON.parse(fs.readFileSync(path.join(this.carpeta, 'velocidad.json'), 'utf8')) } catch { this._vel = {} } }
    return this._vel
  }

  /** `ms` hasta la primera palabra; null = no contestó a tiempo. */
  anotarVelocidad(ref, ms) {
    const v = this.velocidades(), antes = v[ref]?.ms
    v[ref] = { ...v[ref], ms: ms == null ? 60000 : antes && antes < 60000 ? Math.round((antes + ms) / 2) : ms, t: Date.now() }
    if (ms == null) Object.assign(v[ref], { sirve: false, total: 60000 })
    try { fs.writeFileSync(path.join(this.carpeta, 'velocidad.json'), JSON.stringify(v), { mode: 0o600 }) } catch {}
  }

  /** Los modelos que sirven (usan herramientas, contestan en español) y contestan rápido, del más veloz al más lento. */
  rapidos() {
    return Object.entries(this.velocidades())
      .filter(([r, v]) => v.sirve && v.total < 15000 && Date.now() - v.t < 7 * 86400000 && this.listo(partir(r).prov))
      .sort((a, b) => a[1].total - b[1].total).map(([r]) => r)
  }

  sumarElegidos() {
    for (const ref of this.rapidos().reverse()) {
      const { prov, modelo } = partir(ref), a = this.ajustes[prov]
      if (a && !a.modelos.includes(modelo)) a.modelos = [modelo, ...a.modelos]
    }
  }

  /** Candidatos por proveedor: capaces y pensados para contestar rápido. En los de pago, solo los ya elegidos. */
  async candidatos(id) {
    const a = this.ajustes[id]
    const reglas = {
      google: [/^gemini-[\d.]+-flash(-lite)?$/],
      nvidia: [/glm.*flash/, /minimax.*flash/, /gpt-oss/, /nemotron.*(lightning|nano|super)/, /(qwen|deepseek|kimi|llama).*(flash|turbo|instruct|k2)/],
      openrouter: [/(flash|turbo|instant|lightning).*:free$/, /(gpt-oss|nemotron|gemma|llama|qwen|glm).*:free$/, /(muse|flint).*:free$/],
      cerebras: [/./],
    }[id]
    if (!reglas) return a.modelos.slice(0, 3)
    let hay = []
    try { hay = await this.listarRemotos(porId[id], a) } catch {}
    if (!hay.length) return a.modelos.slice(0, 5)
    const orden = [...hay].filter((m) => !/embed|guard|rerank|whisper|tts|image|audio|vision-only|safety|reward/i.test(m)).sort().reverse()
    const porRegla = reglas.map((r) => orden.filter((m) => r.test(m)).slice(0, 2)).flat()
    const set = new Set(hay)
    // Los que ya servían se vuelven a medir siempre: si no, el mejor desaparece de la lista.
    const antes = this.rapidos().filter((r) => partir(r).prov === id).map((r) => partir(r).modelo)
    return [...new Set([...antes, ...a.modelos.filter((m) => set.has(m)).slice(0, 3), ...porRegla])].filter((m) => set.has(m)).slice(0, 9)
  }

  /** ¿Hace falta volver a medir? (una vez al día). */
  medidaVieja() { return !Object.values(this.velocidades()).some((v) => v.total != null && Date.now() - v.t < 86400000) }

  /** Lo ya medido, sin volver a probar. */
  medidas() {
    return Object.entries(this.velocidades()).filter(([, v]) => v.total != null).map(([ref, v]) => { const { prov, modelo } = partir(ref); return { ref, modelo, nombre: bonito(modelo), proveedor: porId[prov]?.nombre || prov, ...v } })
      .sort((a, b) => Number(b.sirve) - Number(a.sirve) || a.total - b.total)
  }

  /** Prueba de verdad cada candidato: que pida la herramienta y que conteste en español, y cuánto tarda. */
  async medir({ soloGratis = false } = {}) {
    if (this.midiendo) return this.midiendo
    const GRATIS = ['google', 'nvidia', 'openrouter', 'cerebras', 'cloudflare', 'ollama']
    const ids = Object.keys(this.ajustes).filter((id) => this.listo(id) && this.compatible(id) && (!soloGratis || (GRATIS.includes(id) && this.ajustes[id].base === porId[id].base)))
    const uno = async (id, modelo) => {
      const ref = `${id}:${modelo}`, { base, llave } = this.directo(ref)
      const tiempos = { primera: 12000, util: 15000, pausa: 10000 }
      const t0 = Date.now()
      let fila
      try {
        const texto = await pedirModelo({ base, llave, modelo, tiempos, mensajes: [{ role: 'user', content: 'Responde en español, en una sola frase: ¿para qué sirve un calendario de contenido?' }] })
        const total = Date.now() - t0
        const h = await pedirModelo({ base, llave, modelo, tiempos, tools: herramientas({ web: true, biblioteca: false }), mensajes: [{ role: 'user', content: 'Busca en la web el precio del café hoy.' }] })
        const sirve = texto.texto.trim().length > 20 && h.llamadas.some((c) => c.function.name === 'web_buscar')
        fila = { ms: texto.primeraMs ?? total, total, sirve, error: sirve ? null : 'no usa bien las herramientas' }
      } catch (e) {
        fila = { ms: 60000, total: 60000, sirve: false, error: e.lento ? 'no contestó a tiempo' : String(e.message || e).replace(/\s+/g, ' ').slice(0, 120) }
      }
      this.velocidades()[ref] = { ...fila, t: Date.now() }
      return { ref, modelo, proveedor: porId[id].nombre, nombre: bonito(modelo), ...fila }
    }
    this.midiendo = (async () => {
      const filas = await Promise.all(ids.map(async (id) => {
        const lista = await this.candidatos(id), salida = []
        // De a dos por proveedor, para no chocar con su límite por minuto.
        for (let i = 0; i < lista.length; i += 2) salida.push(...await Promise.all(lista.slice(i, i + 2).map((m) => uno(id, m))))
        return salida
      }))
      try { fs.writeFileSync(path.join(this.carpeta, 'velocidad.json'), JSON.stringify(this.velocidades()), { mode: 0o600 }) } catch {}
      this.sumarElegidos()
      return { filas: filas.flat().sort((a, b) => Number(b.sirve) - Number(a.sirve) || a.total - b.total) }
    })().finally(() => { this.midiendo = null })
    return this.midiendo
  }

  /** Los que respondieron lento o nada hace poco van al final; el resto conserva su orden. */
  porVelocidad(refs) {
    const v = this.velocidades()
    const lento = (r) => (v[r] && v[r].ms > 8000 && Date.now() - v[r].t < 6 * 3600000 ? v[r].ms : 0)
    return [...refs].sort((a, b) => lento(a) - lento(b))
  }

  /** Para buscar en la web con Google: la llave y el modelo rápido conectados. */
  google() {
    const a = this.ajustes.google
    return this.listo('google') ? { llave: a.llave, base: a.base, modelo: a.modelos.find((m) => /flash/.test(m)) || a.modelos[0] } : null
  }

  // ---------- Pasarela local (LiteLLM) ----------

  binarioLiteLLM() {
    const candidatos = [process.env.INHERENT_LITELLM, path.join(import.meta.dirname, '..', 'pasarela', '.venv', 'bin', 'litellm')].filter(Boolean)
    return candidatos.find((f) => fs.existsSync(f))
  }

  configPasarela() {
    const entradas = [], entorno = {}
    for (const c of CATALOGO) {
      if (c.formato !== 'pasarela' || !this.listo(c.id)) continue
      const a = this.ajustes[c.id], variable = `LLAVE_${c.id.toUpperCase()}`
      if (a.llave) entorno[variable] = a.llave
      for (const m of a.modelos) {
        // La ruta propia solo vale contra el servidor oficial; con otra dirección se usa la compatible.
        const propia = c.nativo && a.base === c.base
        const params = [`model: ${JSON.stringify((propia ? c.nativo : c.prefijo) + m)}`]
        if ((c.conBase || c.pideBase) && !propia) params.push(`api_base: ${JSON.stringify(a.base)}`)
        params.push(a.llave ? `api_key: os.environ/${variable}` : 'api_key: "local"')
        entradas.push(`  - {model_name: ${JSON.stringify(`${c.id}/${m}`)}, litellm_params: {${params.join(', ')}, timeout: 180}}`)
      }
    }
    // Sin llaves en el archivo: solo referencias a variables del entorno del proceso.
    const yaml = `# Generado por el motor de Inherent labs. Sin llaves: usa os.environ/…\nmodel_list:\n${entradas.join('\n') || '  []'}\n` +
      'litellm_settings: {drop_params: true, use_chat_completions_url_for_anthropic_messages: true, request_timeout: 180, num_retries: 0, telemetry: false}\n' +
      'general_settings: {master_key: os.environ/LITELLM_MASTER_KEY}\n'
    return { yaml, entorno }
  }

  async asegurarPasarela() {
    const { yaml, entorno } = this.configPasarela()
    const firma = crypto.createHash('sha256').update(yaml + JSON.stringify(entorno)).digest('hex')
    if (this.pasarela && this.pasarela.firma === firma && this.pasarela.proc.exitCode === null) return this.pasarela
    this.detenerPasarela()
    const bin = this.binarioLiteLLM()
    if (!bin) throw new Error('Falta la pasarela local (LiteLLM). Ejecuta motor/instalar-pasarela.sh una vez.')
    fs.mkdirSync(this.carpeta, { recursive: true })
    const archivo = path.join(this.carpeta, 'pasarela.yaml')
    fs.writeFileSync(archivo, yaml, { mode: 0o600 })
    const puerto = await puertoLibre()
    const maestra = 'sk-local-' + crypto.randomBytes(18).toString('hex')
    const proc = spawn(bin, ['--config', archivo, '--host', '127.0.0.1', '--port', String(puerto)], {
      env: { PATH: process.env.PATH, HOME: process.env.HOME, LITELLM_MASTER_KEY: maestra, LITELLM_LOG: 'ERROR', NO_DOCS: 'True', ...entorno },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let salida = ''
    proc.stdout.on('data', (d) => { salida = (salida + d).slice(-4000) })
    proc.stderr.on('data', (d) => { salida = (salida + d).slice(-4000) })
    this.pasarela = { proc, puerto, maestra, firma }
    const t0 = Date.now()
    while (Date.now() - t0 < 60000) {
      if (proc.exitCode !== null) throw new Error('La pasarela se cerró al arrancar: ' + salida.slice(-300))
      try { const r = await fetch(`http://127.0.0.1:${puerto}/health/liveliness`); if (r.ok) { this.log(`pasarela lista en ${Date.now() - t0} ms`); return this.pasarela } } catch {}
      await new Promise((r) => setTimeout(r, 300))
    }
    throw new Error('La pasarela no respondió en 60 s')
  }

  detenerPasarela() { if (this.pasarela) { try { this.pasarela.proc.kill() } catch {} ; this.pasarela = null } }

  // ---------- Probar conexión ----------

  /** Valida la llave (lista de modelos) y manda un mensaje mínimo por la misma ruta que usará el chat. */
  async probar(id, { modelo } = {}) {
    const c = porId[id], a = this.ajustes[id]
    if (!c) throw new Error('Proveedor desconocido')
    if (!a || (!c.sinLlave && !a.llave)) return { ok: false, paso: 'llave', error: 'Falta la llave' }
    const t0 = Date.now()
    let disponibles = []
    try { disponibles = await this.listarRemotos(c, a) } catch (e) { return { ok: false, paso: 'lista', error: String(e.message || e).slice(0, 300) } }
    const elegido = modelo || a.modelos.find((m) => !disponibles.length || disponibles.includes(m)) || disponibles[0] || a.modelos[0]
    if (!elegido) return { ok: false, paso: 'modelo', error: 'No hay modelos' }
    try {
      const r = await this.ruta(`${id}:${elegido}`)
      const res = await fetch(`${r.base}/v1/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'anthropic-version': '2023-06-01', ...(r.anthropic ? { 'x-api-key': r.token } : { authorization: `Bearer ${r.token}` }) },
        body: JSON.stringify({ model: r.modelo, max_tokens: 400, messages: [{ role: 'user', content: 'Responde solo con la palabra: listo' }] }),
        signal: AbortSignal.timeout(90000),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) return { ok: false, paso: 'mensaje', modelo: elegido, disponibles: disponibles.slice(0, 200), error: `${res.status} ${JSON.stringify(j.error || j).slice(0, 240)}` }
      const texto = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim()
      return { ok: true, modelo: elegido, ms: Date.now() - t0, texto: texto.slice(0, 80), disponibles: disponibles.slice(0, 200), via: r.pasarela ? 'pasarela local' : 'directo' }
    } catch (e) {
      return { ok: false, paso: 'mensaje', modelo: elegido, error: String(e.message || e).slice(0, 300) }
    }
  }

  async listarRemotos(c, a) {
    let url, headers = {}
    if (c.id === 'anthropic') { url = `${a.base}/v1/models?limit=100`; headers = { 'x-api-key': a.llave, 'anthropic-version': '2023-06-01' } }
    else if (c.id === 'inherent') { url = `${a.base.replace(/\/$/, '')}/v1/models`; headers = { authorization: `Bearer ${a.llave}` } }
    else if (c.id === 'google') { url = `${a.base}/models`; headers = { authorization: `Bearer ${a.llave}` } }
    else if (c.listaModelos) { url = c.listaModelos; if (a.llave) headers = { authorization: `Bearer ${a.llave}` } }
    else { url = `${a.base.replace(/\/$/, '')}/models`; if (a.llave) headers = { authorization: `Bearer ${a.llave}` } }
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(20000) })
    if (!r.ok) throw new Error(`${r.status} al listar modelos: ${(await r.text()).slice(0, 200)}`)
    const j = await r.json()
    return (j.data || j.models || []).map((m) => String(m.id || m.name || '').replace(/^models\//, '')).filter(Boolean)
  }
}

export function bonito(m) {
  const base = m.split('/').pop().replace(/:free$/, '').replace(/-\d+b(-a\d+b)?(?=-|$)/i, '').replace(/-(it|instruct|preview)(?=-|$)/g, '')
  // Nombres neutros: el producto no muestra marcas del proveedor frontier.
  if (/^claude/i.test(base)) return /opus/i.test(base) ? 'Frontier alto' : /haiku/i.test(base) ? 'Frontier rápido' : 'Frontier medio'
  if (/^nivel-/.test(base)) return { 'nivel-alto': 'Nivel alto', 'nivel-medio': 'Nivel medio', 'nivel-bajo': 'Nivel bajo' }[base] || base
  return base.replace(/^cp-/, '').replace(/-/g, ' ').replace(/\b(k\d|glm|gpt|v\d)/gi, (s) => s.toUpperCase()).replace(/\b[a-z]/g, (s) => s.toUpperCase())
}

function puertoLibre() {
  return new Promise((res, rej) => {
    const s = net.createServer()
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)) })
    s.on('error', rej)
  })
}
