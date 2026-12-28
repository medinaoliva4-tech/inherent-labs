#!/usr/bin/env node
// Pruebas del motor SIN llaves: proveedores contra servidores falsos locales, tres capas, cuotas, respaldo,
// datos privados y el servidor de Inherent (falso). Uso: node pruebas/proveedores.mjs
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { falso } from './falso-openai.mjs'
import { apto, esPrivado } from '../lib/privado.mjs'
import { Cuotas, capaDe } from '../lib/enrutador.mjs'
import { Proveedores, bonito, CATALOGO } from '../lib/proveedores.mjs'
import { neutro, Sesion } from '../lib/sesion.mjs'

const AQUI = path.dirname(new URL(import.meta.url).pathname)
const RAIZ = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'inherent-prov-')))
let bien = 0, mal = 0
const prueba = async (nombre, fn) => { try { await fn(); bien++; console.log('  ok ', nombre) } catch (e) { mal++; console.log('  MAL', nombre, '→', String(e.message || e).slice(0, 600)) } }

await prueba('datos privados: detector y proveedores aptos', () => {
  assert.ok(esPrivado('Revisa el contrato con el cliente'))
  assert.ok(!esPrivado('Ideas para un reel de café'))
  for (const p of ['openrouter', 'google', 'nvidia', 'cloudflare']) assert.equal(apto(p, 'x', '', { [p]: true }), false, p)
  assert.ok(apto('otro', 'x', 'http://127.0.0.1:11434/v1'))
  assert.ok(!apto('otro', 'x', 'https://openrouter.ai/api/v1'))
  assert.ok(!apto('inherent', 'cp-kimi-k3'))
  assert.ok(!apto('deepseek', 'x'))
})
await prueba('capas y cuotas', () => {
  assert.equal(capaDe('hola', 'preguntar'), 'simple')
  assert.equal(capaDe('hola', 'planear'), 'importante')
  assert.equal(capaDe('arregla el build', 'construir'), 'dificil')
  let t = Date.UTC(2026, 11, 8, 10)
  const c = new Cuotas(null, () => t)
  for (let i = 0; i < 20; i++) c.contar('openrouter')
  assert.match(c.motivo('openrouter'), /minuto/)
  t += 61000
  assert.equal(c.motivo('openrouter'), null)
  for (let i = 0; i < 30; i++) c.contar('openrouter')
  t += 61000
  assert.match(c.motivo('openrouter'), /diaria/)
  t += 86_400_000
  assert.equal(c.motivo('openrouter'), null)
  c.pausar('google', 1000); assert.match(c.motivo('google'), /429/)
})
await prueba('cadena: privado deja fuera a todos los gratuitos', () => {
  const p = new Proveedores(null)
  p.configurar({ proveedores: [{ id: 'openrouter', llave: 'k', modelos: ['a'] }, { id: 'google', llave: 'k', modelos: ['g'] }, { id: 'otro', base: 'http://127.0.0.1:1/v1', modelos: ['propio'] }], niveles: { medio: ['openrouter:a'] }, ia: { privado: { openrouter: true } } })
  assert.deepEqual(p.cadena('auto', { privado: true }), ['otro:propio'])
  assert.deepEqual(p.cadena('openrouter:a', { privado: true }), [])
  assert.equal(p.cadena('auto', { modo: 'preguntar', texto: 'hola' })[0], 'openrouter:a')
})
await prueba('nombres neutros', () => {
  assert.ok(!/claude|anthropic/i.test(CATALOGO.filter((c) => c.grupo !== 'cuenta').map((c) => c.nombre + c.llaveUrl).join(' ')))
  assert.equal(bonito('claude-opus-5-5'), 'Frontier alto')
  assert.equal(neutro('Claude Code: Anthropic API error'), 'el asistente: proveedor API error')
})

await prueba('un archivo con datos privados no se lee con un modelo no apto', () => {
  fs.writeFileSync(path.join(RAIZ, 'acuerdo.txt'), 'CONTRATO de servicios entre las partes')
  fs.writeFileSync(path.join(RAIZ, 'ideas.txt'), 'ideas para un reel')
  const ctx = { carpeta: RAIZ, id: 's', h: { registrar() {} } }
  const ver = (f) => Sesion.prototype.guardaPrivada.call(ctx, { tool_name: 'Read', tool_input: { file_path: path.join(RAIZ, f) } })
  assert.equal(ver('acuerdo.txt').hookSpecificOutput.permissionDecision, 'deny')
  assert.deepEqual(ver('ideas.txt'), {})
})

// ---------- De extremo a extremo, por el protocolo de la app y la pasarela local ----------
const nombres = ['openrouter', 'google', 'nvidia', 'cloudflare', 'cerebras', 'otro']
const f = Object.fromEntries(await Promise.all(nombres.map(async (n) => [n, await falso(n)])))
const reportes = [], permisos = []
const central = http.createServer((req, res) => {
  let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
    const u = new URL(req.url, 'http://x')
    res.writeHead(req.method === 'POST' ? 201 : 200, { 'content-type': 'application/json' })
    if (req.method === 'POST') { reportes.push(JSON.parse(b)); return res.end('{}') }
    const q = Object.fromEntries(u.searchParams); permisos.push(q)
    res.end(JSON.stringify(q.sinCensura ? { permitido: false, motivo: 'no habilitado' } : { permitido: q.proveedor !== 'cerebras', motivo: q.proveedor === 'cerebras' ? 'tope del mes' : null }))
  })
})
await new Promise((r) => central.listen(0, '127.0.0.1', r))

const motor = spawn(process.execPath, ['--no-warnings', path.join(AQUI, '..', 'motor.mjs')], { env: { PATH: process.env.PATH, HOME: process.env.HOME, INHERENT_DATOS: path.join(RAIZ, 'datos'), INHERENT_COMPUTADOR_SIMULADO: '1' }, stdio: ['pipe', 'pipe', 'pipe'] })
let n = 0, err = ''; const espera = new Map(), oyentes = new Set()
motor.stderr.on('data', (d) => { err = (err + d).slice(-4000) })
readline.createInterface({ input: motor.stdout }).on('line', (l) => { const m = JSON.parse(l); if (m.tipo === 'respuesta') { const w = espera.get(m.rid); m.ok ? w.res(m.datos) : w.rej(new Error(m.error)) } else for (const o of oyentes) o(m) })
const pedir = (tipo, datos = {}) => new Promise((res, rej) => { const rid = ++n; espera.set(rid, { res, rej }); motor.stdin.write(JSON.stringify({ ...datos, rid, tipo }) + '\n') })
const turno = async (id, texto) => {
  const ev = []
  const fin = new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('tiempo agotado ' + err.slice(-500))), 120000); const o = (m) => { if (m.sesion !== id) return; ev.push(m.e); if (m.e.tipo === 'listo') { clearTimeout(t); oyentes.delete(o); res() } }; oyentes.add(o) })
  await pedir('sesion.enviar', { id, texto })
  await fin
  return ev
}
const dicho = (ev) => ev.filter((e) => e.tipo === 'texto').map((e) => e.texto).join('')
const config = (extra = {}) => ({
  proveedores: nombres.map((id) => ({ id, llave: id === 'otro' ? '' : `llave-falsa-${id}`, base: f[id].url, modelos: ['modelo-falso'] })),
  niveles: { alto: [], medio: [], bajo: [] }, mcp: [], servidor: null, ...extra,
})
await pedir('configurar', config())

for (const id of nombres) await prueba(`proveedor ${id}: probar conexión y un turno de chat`, async () => {
  const p = await pedir('proveedor.probar', { proveedor: id })
  assert.equal(p.ok, true, JSON.stringify(p))
  const s = await pedir('sesion.crear', { modo: 'preguntar', modelo: `${id}:modelo-falso` })
  const ev = await turno(s.id, 'Saluda')
  assert.match(dicho(ev), new RegExp(`listo desde ${id}`), JSON.stringify(ev.filter((e) => e.tipo === 'error')) + err.slice(-300))
  if (id !== 'otro') assert.equal(f[id].visto.at(-1).autorizacion, `Bearer llave-falsa-${id}`)
})

const llamadas = () => Object.fromEntries(['openrouter', 'google', 'nvidia', 'cloudflare'].map((p) => [p, f[p].visto.length]))
await prueba('chat privado: ningún gratuito recibe nada, ni pidiéndolo por nombre', async () => {
  const antes = llamadas()
  const s = await pedir('sesion.crear', { modo: 'preguntar', modelo: 'auto', privado: true })
  const ev = await turno(s.id, 'Saluda')
  assert.match(dicho(ev), /listo desde (otro|cerebras)/)
  const s2 = await pedir('sesion.crear', { modo: 'preguntar', modelo: 'openrouter:modelo-falso', privado: true })
  const ev2 = await turno(s2.id, 'Saluda')
  assert.ok(ev2.some((e) => e.tipo === 'error' && /Datos privados/.test(e.texto)), JSON.stringify(ev2))
  assert.deepEqual(llamadas(), antes)
})
await prueba('el mensaje con datos privados vuelve privada la conversación', async () => {
  const antes = llamadas()
  const s = await pedir('sesion.crear', { modo: 'preguntar', modelo: 'auto' })
  const ev = await turno(s.id, 'Resume el contrato y la nómina')
  assert.ok(ev.some((e) => e.tipo === 'privado'))
  assert.deepEqual(llamadas(), antes)
  assert.equal((await pedir('sesion.abrir', { id: s.id })).sesion.privado, 1)
})
await prueba('respaldo: si el primero responde 429, contesta el siguiente y se pausa', async () => {
  f.openrouter.estado = 429
  await pedir('configurar', config({ niveles: { alto: [], medio: ['openrouter:modelo-falso', 'google:modelo-falso'], bajo: [] } }))
  const s = await pedir('sesion.crear', { modo: 'preguntar', modelo: 'auto' })
  const ev = await turno(s.id, 'Saluda')
  assert.match(dicho(ev), /listo desde google/, JSON.stringify(ev.filter((e) => e.tipo === 'modelo' || e.tipo === 'error')))
  f.openrouter.estado = 200
  const visto = f.openrouter.visto.length
  const ev2 = await turno(s.id, 'Otra vez')
  assert.match(dicho(ev2), /google/)
  assert.equal(f.openrouter.visto.length, visto, 'no se volvió a llamar al pausado')
})
await prueba('servidor: se pide permiso, se respeta el no y se reporta el turno', async () => {
  await pedir('configurar', config({ servidor: { url: `http://127.0.0.1:${central.address().port}`, token: 'sesion-falsa' }, niveles: { alto: [], medio: ['cerebras:modelo-falso', 'nvidia:modelo-falso'], bajo: [] } }))
  const antes = f.cerebras.visto.length
  const s = await pedir('sesion.crear', { modo: 'preguntar', modelo: 'auto' })
  const ev = await turno(s.id, 'Saluda')
  assert.match(dicho(ev), /nvidia/, JSON.stringify(ev))
  assert.equal(f.cerebras.visto.length, antes)
  assert.equal(reportes.at(-1).proveedor, 'nvidia')
  assert.equal(reportes.at(-1).estado, 'ok')
  assert.equal(reportes.at(-1).privado, false)
  await assert.rejects(pedir('sesion.crear', { modo: 'construir', sinCensura: true }), /no habilitado/)
})
await prueba('computer use (simulado): llega por el SDK, pide permiso y vuelve privada la conversación', async () => {
  await pedir('configurar', config({ computador: { activo: true, apps: ['com.apple.TextEdit'] } }))
  f.otro.herramienta = { nombre: 'computador__escribir', args: { app: 'com.apple.TextEdit', texto: 'hola' } }
  const proyecto = path.join(RAIZ, 'proyecto'); fs.mkdirSync(proyecto)
  const s = await pedir('sesion.crear', { carpeta: proyecto, cliente: 'Interno', modo: 'construir', modelo: 'otro:modelo-falso', computador: true })
  assert.equal(s.privado, 1)
  const pedidos = []
  const o = (m) => { if (m.sesion === s.id && m.e.tipo === 'permiso') { pedidos.push(m.e.titulo); pedir('sesion.responder', { id: s.id, peticion: m.e.peticion, decision: 'permitir' }) } }
  oyentes.add(o)
  const ev = await turno(s.id, 'Escribe hola en el editor')
  oyentes.delete(o)
  delete f.otro.herramienta
  assert.deepEqual(pedidos, ['Escribir en com.apple.TextEdit'], JSON.stringify(ev.filter((e) => e.tipo !== 'delta')).slice(0, 600))
  assert.ok(ev.some((e) => e.tipo === 'resultado' && !e.error && /Hecho/.test(e.texto)), JSON.stringify(ev).slice(0, 600))
})
await prueba('las llaves no quedan en disco', () => {
  const todo = []
  const andar = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? andar(path.join(d, e.name)) : todo.push(path.join(d, e.name)) }
  andar(path.join(RAIZ, 'datos'))
  for (const a of todo) assert.ok(!fs.readFileSync(a).includes('llave-falsa'), a)
})

motor.stdin.end()
await new Promise((r) => motor.on('exit', r))
await Promise.all(Object.values(f).map((x) => x.cerrar()))
central.close()
fs.rmSync(RAIZ, { recursive: true, force: true })
console.log(`\n${bien} pasan, ${mal} fallan`)
process.exit(mal ? 1 : 0)
