// Vía ligera del chat: lee el streaming, junta las herramientas y corta a los modelos que no contestan.
import http from 'node:http'
import { herramientas, pedirModelo, PIDE_AGENTE } from '../lib/directo.mjs'

let bien = 0, mal = 0
const ver = (ok, que) => { ok ? bien++ : (mal++, console.log('✗', que)) }
const s = http.createServer((req, res) => {
  let c = ''
  req.on('data', (d) => (c += d))
  req.on('end', () => {
    const { model } = JSON.parse(c)
    if (model === 'mudo') return // nunca contesta
    if (model === 'roto') { res.writeHead(402); return res.end('sin saldo') }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    const t = (d) => res.write(`data: ${JSON.stringify({ choices: [{ delta: d }] })}\n\n`)
    if (model === 'colgado') return t({ role: 'assistant' })
    t({ content: 'Ho' }); t({ content: 'la' })
    t({ tool_calls: [{ index: 0, id: 'a', function: { name: 'web_buscar', arguments: '{"consu' } }] })
    t({ tool_calls: [{ index: 0, function: { arguments: 'lta":"x"}' } }] })
    res.end('data: [DONE]\n\n')
  })
})
await new Promise((r) => s.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${s.address().port}/v1`
const pedir = (modelo) => pedirModelo({ base, modelo, mensajes: [], tiempos: { primera: 300, util: 500, pausa: 300 } })

const r = await pedir('bueno')
ver(r.texto === 'Hola' && r.llamadas[0].function.arguments === '{"consulta":"x"}' && r.primeraMs != null, 'junta texto y herramientas')
for (const m of ['mudo', 'colgado']) { const e = await pedir(m).catch((x) => x); ver(e.lento === true, `corta al modelo ${m}`) }
const e = await pedir('roto').catch((x) => x)
ver(/402/.test(e.message) && !e.lento, 'un error del proveedor llega con su código')
ver(herramientas({ web: false, biblioteca: true, escribe: false }).every((h) => /^biblioteca_(buscar|leer)$/.test(h.function.name)), 'sin web ni escritura cuando no toca')
ver(PIDE_AGENTE.test('Guarda una nota') && !PIDE_AGENTE.test('Dame ideas para un restaurante'), 'reparte entre chat y agente')
s.closeAllConnections(); s.close()
console.log(`${bien} pasan, ${mal} fallan`)
process.exit(mal ? 1 : 0)
