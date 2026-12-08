// Buscar y leer en la web para cualquier modelo. Busca con Google (la llave de Gemini del usuario) y,
// si no hay o falla, con los resultados públicos de Bing. Leer solo abre direcciones públicas.
import dns from 'node:dns/promises'
import net from 'node:net'
import { createSdkMcpServer, tool } from '@anthropic-ai/claude-agent-sdk'
import { z } from 'zod'

const AGENTE = 'Mozilla/5.0 (Macintosh) InherentLabs/1.0'
const entidades = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const texto = (html) => String(html)
  .replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<\/(p|div|li|h\d|tr|section|article)>|<br\s*\/?>/gi, '\n')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&(\w+);/g, (m, n) => entidades[n] ?? m)
  .replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim()

async function conGoogle(consulta, { llave, base, modelo }) {
  const raiz = String(base || '').replace(/\/openai\/?$/, '').replace(/\/$/, '') || 'https://generativelanguage.googleapis.com/v1beta'
  const r = await fetch(`${raiz}/models/${modelo}:generateContent`, {
    method: 'POST', signal: AbortSignal.timeout(30000), headers: { 'content-type': 'application/json', 'x-goog-api-key': llave },
    body: JSON.stringify({ contents: [{ parts: [{ text: `Busca en la web y responde con datos concretos y fechas: ${consulta}` }] }], tools: [{ google_search: {} }] }),
  })
  if (!r.ok) throw new Error(`Google ${r.status}`)
  const c = (await r.json()).candidates?.[0]
  const resumen = (c?.content?.parts || []).map((p) => p.text || '').join('').trim()
  const fuentes = (c?.groundingMetadata?.groundingChunks || []).map((x) => x.web).filter(Boolean).slice(0, 8)
  if (!resumen || !fuentes.length) throw new Error('Google no devolvió fuentes')
  return { resumen, fuentes: fuentes.map((f) => ({ titulo: f.title || f.uri, url: f.uri })) }
}

// Respaldo sin llave: los resultados de Bing en formato RSS.
async function conBing(consulta) {
  const r = await fetch(`https://www.bing.com/search?format=rss&q=${encodeURIComponent(consulta)}`, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': AGENTE } })
  if (!r.ok) throw new Error(`La búsqueda no respondió (${r.status})`)
  const xml = await r.text()
  const campo = (x, n) => texto((new RegExp(`<${n}>([\\s\\S]*?)</${n}>`).exec(x)?.[1] || '').replace(/^<!\[CDATA\[|\]\]>$/g, ''))
  const fuentes = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 7)
    .map(([, x]) => ({ titulo: campo(x, 'title'), url: campo(x, 'link'), trozo: campo(x, 'description') })).filter((f) => f.url.startsWith('http'))
  if (!fuentes.length) throw new Error('Sin resultados')
  return { resumen: '', fuentes }
}

export async function buscarWeb(consulta, google) {
  if (google?.llave) { try { return await conGoogle(consulta, google) } catch {} }
  return conBing(consulta)
}

const privada = (ip) => net.isIPv4(ip)
  ? /^(0|10|127)\.|^169\.254\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\.|^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)
  : /^(::1?$|f[cd]|fe80|::ffff:)/i.test(ip)

async function publica(url) {
  const u = new URL(url)
  if (!/^https?:$/.test(u.protocol)) throw new Error('Solo direcciones http o https')
  const host = u.hostname.replace(/^\[|\]$/g, '')
  const ips = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map((a) => a.address)
  if (ips.some(privada)) throw new Error('Esa dirección es de la red local: no se abre')
  return u
}

export async function leerWeb(url) {
  let u = await publica(url)
  for (let salto = 0; salto < 5; salto++) {
    const r = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(25000), headers: { 'user-agent': AGENTE } })
    const a = r.status >= 300 && r.status < 400 && r.headers.get('location')
    if (a) { u = await publica(new URL(a, u).href); continue }
    if (!r.ok) throw new Error(`La página respondió ${r.status}`)
    const tipo = r.headers.get('content-type') || ''
    if (!/text|json|xml/.test(tipo)) throw new Error('Ese archivo no es texto')
    const cuerpo = (await r.text()).slice(0, 1_500_000)
    return texto(cuerpo).slice(0, 24000)
  }
  throw new Error('Demasiadas redirecciones')
}

/** `vistas` recibe las direcciones que salieron en búsquedas: abrir esas no necesita permiso. */
export function servidorWeb({ google, vistas, alBuscar }) {
  const ok = (t) => ({ content: [{ type: 'text', text: t }] })
  const mal = (e) => ({ ...ok(String(e.message || e)), isError: true })
  return createSdkMcpServer({ name: 'web', version: '1.0.0', tools: [
    tool('buscar', 'Busca en la web información actual (noticias, precios, datos, competidores). Devuelve resultados con sus direcciones; cítalas con enlaces Markdown.', { consulta: z.string() },
      async ({ consulta }) => {
        try {
          const r = await buscarWeb(consulta, google())
          r.fuentes.forEach((f) => vistas.add(f.url))
          alBuscar?.(consulta, r.fuentes)
          return ok([r.resumen, 'Fuentes:', ...r.fuentes.map((f) => `- [${f.titulo}](${f.url})${f.trozo ? ` — ${f.trozo}` : ''}`)].filter(Boolean).join('\n'))
        } catch (e) { return mal(e) }
      }),
    tool('leer', 'Abre una dirección web pública y devuelve su texto.', { url: z.string() }, async ({ url }) => { try { return ok(await leerWeb(url)) } catch (e) { return mal(e) } }),
  ] })
}
