// Servidor falso compatible con OpenAI para probar el motor sin llaves ni salir a internet.
import http from 'node:http'

export async function falso(nombre, { estado = 200 } = {}) {
  const visto = []
  const s = http.createServer((req, res) => {
    let cuerpo = ''
    req.on('data', (d) => (cuerpo += d))
    req.on('end', () => {
      const j = cuerpo ? JSON.parse(cuerpo) : null
      if (req.method === 'GET') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ object: 'list', data: [{ id: 'modelo-falso', object: 'model' }] })) }
      visto.push({ ruta: req.url, autorizacion: req.headers.authorization, cuerpo: j })
      if (falso_.estado !== 200) { res.writeHead(falso_.estado, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: { message: 'rate limit', type: 'rate_limit_error' } })) }
      const texto = JSON.stringify(j?.messages || '').includes('archivista') ? '- El cliente prefiere videos cortos' : `listo desde ${nombre}`, uso = { prompt_tokens: 12, completion_tokens: 4, total_tokens: 16 }
      // Si se le pide, el modelo falso usa una herramienta una vez (el siguiente turno ya trae el resultado).
      const nombre_h = falso_.herramienta && j?.tools?.map((t) => t.function?.name).find((n) => n?.includes(falso_.herramienta.nombre))
      if (nombre_h && !j.messages.some((m) => m.role === 'tool')) {
        const llamada = { id: 'h1', type: 'function', function: { name: nombre_h, arguments: JSON.stringify(falso_.herramienta.args) } }
        res.writeHead(200, { 'content-type': 'text/event-stream' })
        const t = (delta, fin = null) => res.write(`data: ${JSON.stringify({ id: 'c', object: 'chat.completion.chunk', created: 1, model: j.model, choices: [{ index: 0, delta, finish_reason: fin }] })}\n\n`)
        t({ role: 'assistant', content: null, tool_calls: [{ index: 0, ...llamada }] }); t({}, 'tool_calls')
        return res.end('data: [DONE]\n\n')
      }
      if (!j?.stream) {
        res.writeHead(200, { 'content-type': 'application/json' })
        return res.end(JSON.stringify({ id: 'c', object: 'chat.completion', created: 1, model: j?.model, choices: [{ index: 0, message: { role: 'assistant', content: texto }, finish_reason: 'stop' }], usage: uso }))
      }
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      const trozo = (delta, fin = null, extra = {}) => res.write(`data: ${JSON.stringify({ id: 'c', object: 'chat.completion.chunk', created: 1, model: j.model, choices: [{ index: 0, delta, finish_reason: fin }], ...extra })}\n\n`)
      trozo({ role: 'assistant', content: '' }); trozo({ content: texto }); trozo({}, 'stop', { usage: uso })
      res.end('data: [DONE]\n\n')
    })
  })
  const falso_ = { estado, visto }
  await new Promise((r) => s.listen(0, '127.0.0.1', r))
  return Object.assign(falso_, { url: `http://127.0.0.1:${s.address().port}/v1`, cerrar: () => new Promise((r) => { s.closeAllConnections(); s.close(r) }) })
}
