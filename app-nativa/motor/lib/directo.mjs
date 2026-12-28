// Turno ligero para el chat sin proyecto: se habla directo con el proveedor, con instrucciones cortas
// y solo las herramientas de conversar (web y Biblioteca). Mucho menos que mandar y mucho más rápido
// que el equipo completo del agente. Si el modelo no contesta a tiempo, se corta y sigue otro.
import { buscarWeb, leerWeb } from './web.mjs'
import * as bib from './biblioteca.mjs'

/** Pide trabajo de archivos, código o computador: eso lo hace el agente completo. */
export const PIDE_AGENTE = /\b(archivo|fichero|carpeta|(guarda|crea|haz)(me)? (una?|el|la) (nota|documento)|excel|csv|hoja de c[aá]lculo|script|terminal|ejecuta|corre el|instala|programa(r|me)?|repositorio|guarda(lo|la)? como|descarga|\.(md|txt|json|py|js|html|docx|pdf))\b/i

const T = { primera: 20000, util: 45000, pausa: 30000 }

const fn = (name, description, props, required) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties: props, required } } })
const s = (d) => ({ type: 'string', description: d })
export function herramientas({ web, biblioteca, escribe = true }) {
  return [
    ...(web ? [fn('web_buscar', 'Busca en la web datos actuales.', { consulta: s('Qué buscar') }, ['consulta']), fn('web_leer', 'Lee una página que salió en la búsqueda o que dio el usuario.', { url: s('Dirección https') }, ['url'])] : []),
    ...(biblioteca ? [fn('biblioteca_buscar', 'Busca en la Biblioteca de la empresa.', { consulta: s('Palabras') }, ['consulta']), fn('biblioteca_leer', 'Abre una página de la Biblioteca.', { ruta: s('Ruta que dio la búsqueda') }, ['ruta']),
      ...(escribe ? [fn('biblioteca_guardar', 'Crea una página nueva en la Biblioteca (solo si el usuario pide guardar algo). No reemplaza las que ya existen.', { ruta: s('«Carpeta/Título.md»'), contenido: s('Markdown') }, ['ruta', 'contenido'])] : [])] : []),
  ]
}
/** Nombres con los que se muestran, iguales a los del agente. */
export const NOMBRES = { web_buscar: 'mcp__web__buscar', web_leer: 'mcp__web__leer', biblioteca_buscar: 'mcp__biblioteca__buscar', biblioteca_leer: 'mcp__biblioteca__leer', biblioteca_guardar: 'mcp__biblioteca__guardar' }

export async function usar(nombre, a, { contextos, google, vistas }) {
  if (nombre === 'web_buscar') {
    const r = await buscarWeb(String(a.consulta || ''), google)
    for (const f of r.fuentes) vistas.add(f.url)
    return `${r.resumen ? r.resumen + '\n\n' : ''}Fuentes:\n${r.fuentes.slice(0, 6).map((f) => `- [${f.titulo}](${f.url})${f.trozo ? ` — ${f.trozo.slice(0, 240)}` : ''}`).join('\n')}`
  }
  if (nombre === 'web_leer') {
    if (!vistas.has(String(a.url))) throw new Error('Solo se abren direcciones que salieron en la búsqueda o que dio el usuario')
    const r = await leerWeb(String(a.url))
    return String(r.texto ?? r).slice(0, 8000)
  }
  if (nombre === 'biblioteca_buscar') return bib.buscar(contextos, String(a.consulta || ''), 6).map((r) => `- ${r.ruta}: ${r.trozo}`).join('\n') || 'Sin resultados.'
  if (nombre === 'biblioteca_leer') { const r = bib.leer(contextos, String(a.ruta || '')); return r.existe ? r.texto.slice(0, 12000) : 'No existe esa página.' }
  if (nombre === 'biblioteca_guardar') {
    const partes = String(a.ruta || '').replace(/\.md$/i, '').split('/').filter(Boolean)
    return `Guardado en la Biblioteca: ${bib.crear(contextos, { carpeta: partes.slice(0, -1).join('/'), nombre: partes.at(-1) || '', texto: String(a.contenido || '') }).ruta}`
  }
  throw new Error('Herramienta desconocida')
}

const url = (base) => `${base.replace(/\/+$/, '')}${/\/(v\d[a-z]*|openai)$/.test(base.replace(/\/+$/, '')) ? '' : '/v1'}/chat/completions`

/**
 * Una respuesta del modelo en streaming. Devuelve { texto, llamadas, uso, primeraMs }.
 * Corta si tarda demasiado en empezar, en decir algo útil o se queda callado.
 */
export async function pedirModelo({ base, llave, modelo, mensajes, tools, extra = {}, senal, alDelta, alPensar, tiempos = T }) {
  const corte = new AbortController()
  const alAbortar = () => corte.abort()
  senal?.addEventListener('abort', alAbortar)
  let lento = null, reloj, util
  const cortar = (motivo) => { lento = motivo; corte.abort() }
  const latir = (ms) => { clearTimeout(reloj); reloj = setTimeout(() => cortar('se quedó sin responder'), ms) }
  const t0 = Date.now()
  let texto = '', primeraMs = null, uso = null
  const llamadas = []
  try {
    latir(tiempos.primera)
    util = setTimeout(() => cortar('tardó demasiado en contestar'), tiempos.util)
    const mandar = (conUso) => fetch(url(base), {
      method: 'POST', signal: corte.signal,
      headers: { 'content-type': 'application/json', ...(llave ? { authorization: `Bearer ${llave}` } : {}) },
      body: JSON.stringify({ model: modelo, messages: mensajes, stream: true, ...(conUso ? { stream_options: { include_usage: true } } : {}), ...(tools?.length ? { tools } : {}), ...extra }),
    })
    let r = await mandar(true)
    // Algunos servidores no aceptan pedir el conteo de tokens: se repite sin él.
    if (r.status === 400 || r.status === 422) r = await mandar(false)
    if (!r.ok) throw new Error(`API Error: ${r.status} ${(await r.text()).slice(0, 300)}`)
    let resto = ''
    const decodificar = new TextDecoder()
    const linea = (l) => {
      if (!l.startsWith('data:')) return
      const d = l.slice(5).trim()
      if (!d || d === '[DONE]') return
      const j = JSON.parse(d)
      if (j.error) throw new Error(`API Error: ${String(j.error.message || j.error).slice(0, 300)}`)
      if (j.usage) uso = j.usage
      const delta = j.choices?.[0]?.delta
      if (!delta) return
      const pensado = delta.reasoning_content || delta.reasoning
      if (typeof pensado === 'string' && pensado) alPensar?.(pensado)
      if (delta.content || delta.tool_calls?.length) { primeraMs ??= Date.now() - t0; clearTimeout(util) }
      if (delta.content) { texto += delta.content; alDelta?.(delta.content) }
      for (const c of delta.tool_calls || []) {
        const i = c.index ?? llamadas.length
        const x = (llamadas[i] ||= { id: c.id || `llamada-${Date.now()}-${i}`, type: 'function', function: { name: '', arguments: '' } })
        if (c.function?.name) x.function.name = c.function.name
        x.function.arguments += c.function?.arguments || ''
        if (c.extra_content) x.extra_content = c.extra_content // Gemini exige devolver su firma
      }
    }
    for await (const trozo of r.body) {
      latir(tiempos.pausa)
      const partes = (resto + decodificar.decode(trozo, { stream: true })).split('\n')
      resto = partes.pop()
      for (const p of partes) linea(p.trim())
    }
    if (resto.trim()) linea(resto.trim())
    return { texto, llamadas: llamadas.filter(Boolean), uso, primeraMs }
  } catch (e) {
    if (lento) throw Object.assign(new Error(lento), { lento: true })
    throw e
  } finally {
    clearTimeout(reloj); clearTimeout(util); senal?.removeEventListener('abort', alAbortar)
  }
}
