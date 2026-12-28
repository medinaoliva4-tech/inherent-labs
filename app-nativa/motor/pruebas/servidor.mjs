#!/usr/bin/env node
// Ajustes › IA y datos hablan con el servidor por el motor: solo una lista cerrada de rutas. Uso: node pruebas/servidor.mjs
import assert from 'node:assert/strict'
import http from 'node:http'
import { pedirServidor, rutaPermitida } from '../lib/servidor.mjs'

assert.ok(rutaPermitida('GET', '/v1/ia/ajustes') && rutaPermitida('PUT', '/v1/ia/ajustes'))
assert.ok(rutaPermitida('PUT', '/v1/ia/sin-censura/3153aed9-9394-55c1-aa8b-deae130b21f7'))
for (const [m, r] of [['GET', '/v1/cuentas'], ['DELETE', '/v1/ia/ajustes'], ['PUT', '/v1/ia/sin-censura/../../v1/topes'], ['POST', '/v1/publicar/x']]) assert.ok(!rutaPermitida(m, r), `${m} ${r}`)
await assert.rejects(pedirServidor({ url: 'http://127.0.0.1:1', token: 't' }, { metodo: 'GET', ruta: '/v1/muestra' }), /no permitida/)
assert.deepEqual(await pedirServidor(null, { ruta: '/v1/ia/ajustes' }), { sinServidor: true })

// Servidor falso: el token va en la cabecera y un rechazo llega con su mensaje.
const vistos = []
const srv = http.createServer((q, r) => { vistos.push(q.headers.authorization); r.writeHead(q.method === 'PUT' ? 422 : 200, { 'content-type': 'application/json' }); r.end(JSON.stringify(q.method === 'PUT' ? { mensaje: 'nivel gratuito' } : { capas: {} })) })
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
const s = { url: `http://127.0.0.1:${srv.address().port}`, token: 'abc' }
assert.deepEqual((await pedirServidor(s, { ruta: '/v1/ia/ajustes' })).datos, { capas: {} })
await assert.rejects(pedirServidor(s, { metodo: 'PUT', ruta: '/v1/ia/ajustes', cuerpo: { privado: { openrouter: true } } }), /nivel gratuito/)
assert.deepEqual(vistos, ['Bearer abc', 'Bearer abc'])
srv.close()
console.log('  ok  servidor: rutas permitidas, token en cabecera y rechazos con su motivo')
