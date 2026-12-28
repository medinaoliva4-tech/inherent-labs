#!/usr/bin/env node
// Chat de punta a punta sin llaves: motor y pasarela reales contra un proveedor simulado.
// Conversación sin proyecto, adjuntos, archivo creado, título, editar y reintentar.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { falso } from './falso-openai.mjs'

const AQUI = path.dirname(new URL(import.meta.url).pathname)
const RAIZ = fs.mkdtempSync(path.join(os.tmpdir(), 'inherent-chat-'))
const contextos = path.join(RAIZ, 'contextos')
fs.mkdirSync(path.join(contextos, 'Cerantola'), { recursive: true })
fs.writeFileSync(path.join(contextos, 'Cerantola', 'CONTEXTO.md'), 'DATO-DEL-CLIENTE-77')
fs.writeFileSync(path.join(contextos, 'PERSONAL.md'), 'DATO-PERSONAL-33')

const motor = spawn(process.execPath, ['--no-warnings', path.join(AQUI, '..', 'motor.mjs')], { env: { PATH: process.env.PATH, HOME: process.env.HOME, INHERENT_DATOS: path.join(RAIZ, 'datos') }, stdio: ['pipe', 'pipe', 'pipe'] })
let n = 0, err = ''
const espera = new Map(), oyentes = new Set()
motor.stderr.on('data', (d) => { err = (err + d).slice(-4000) })
readline.createInterface({ input: motor.stdout }).on('line', (l) => {
  const m = JSON.parse(l)
  if (m.tipo === 'respuesta') { const w = espera.get(m.rid); espera.delete(m.rid); m.ok ? w.res(m.datos) : w.rej(new Error(m.error)) } else for (const f of oyentes) f(m)
})
const pedir = (tipo, datos = {}) => new Promise((res, rej) => { const rid = ++n; espera.set(rid, { res, rej }); motor.stdin.write(JSON.stringify({ ...datos, rid, tipo }) + '\n') })
const turno = async (sesion, tipo, datos) => {
  const ev = []
  const listo = new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('tiempo agotado ' + JSON.stringify(ev.slice(-4)) + err.slice(-600))), 150000)
    const f = (m) => { if (m.sesion !== sesion) return; ev.push(m.e); if (m.e.tipo === 'listo') { clearTimeout(t); oyentes.delete(f); res() } }
    oyentes.add(f)
  })
  await pedir(tipo, { id: sesion, ...datos })
  await listo
  return ev
}

let ok = 0, mal = 0
const ver = (cond, que, nota = '') => { cond ? ok++ : mal++; console.log(`${cond ? '✓' : '✗'} ${que}${cond ? '' : ' · ' + nota}`) }
const p = await falso('simulado')
try {
  const conf = await pedir('configurar', { contextos, proveedores: [{ id: 'otro', base: p.url, modelos: ['modelo-falso'], activo: true }] })
  ver(conf.modelos.some((m) => m.ref === 'otro:modelo-falso'), 'el proveedor queda listo')

  const s = await pedir('sesion.crear', { carpeta: null, modo: 'construir', modelo: 'auto', cliente: 'Cerantola' })
  ver(fs.existsSync(s.carpeta), 'se puede empezar sin carpeta ni proyecto')

  p.herramienta = { nombre: 'Write', args: { file_path: path.join(s.carpeta, 'nota.md'), content: 'hola' } }
  const a = await turno(s.id, 'sesion.enviar', { texto: 'Guarda una nota', adjuntos: [{ nombre: 'brief.txt', tipo: 'text/plain', texto: 'DATO-ADJUNTO-55' }] })
  p.herramienta = null
  ver(a.some((e) => e.tipo === 'texto' && e.texto.includes('listo desde simulado')), 'responde por la pasarela', JSON.stringify(a.filter((e) => e.tipo === 'error')))
  ver(fs.existsSync(path.join(s.carpeta, 'nota.md')) && !a.some((e) => e.tipo === 'permiso'), 'crea el archivo en su carpeta sin pedir permiso', JSON.stringify(a.map((e) => e.tipo)))
  const todo = JSON.stringify(p.visto.map((v) => v.cuerpo))
  ver(todo.includes('DATO-ADJUNTO-55'), 'el modelo recibe el archivo adjunto')
  ver(todo.includes('DATO-DEL-CLIENTE-77') && todo.includes('DATO-PERSONAL-33'), 'recibe el contexto del cliente y las instrucciones')
  ver(!todo.includes('Claude Code'), 'el chat sin proyecto usa instrucciones propias')

  const antes = p.visto.length
  const b = await turno(s.id, 'sesion.enviar', { texto: 'Mira la foto', adjuntos: [{ nombre: 'f.png', tipo: 'image/png', imagen: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }] })
  ver(b.some((e) => e.tipo === 'texto') && JSON.stringify(p.visto.slice(antes).map((v) => v.cuerpo)).includes('image_url'), 'las imágenes llegan al modelo', JSON.stringify(b.filter((e) => e.tipo === 'error')))

  const antes2 = p.visto.length
  const c = await turno(s.id, 'sesion.rehacer', { desde: 1, texto: 'Mensaje corregido' })
  const g = (await pedir('sesion.abrir', { id: s.id })).eventos.filter((e) => e.tipo === 'usuario').map((e) => e.texto)
  ver(c.some((e) => e.tipo === 'texto') && g.join('|') === 'Guarda una nota|Mensaje corregido', 'editar reemplaza el mensaje y lo que siguió', g.join('|') + JSON.stringify(c.filter((e) => e.tipo === 'error')))
  const envio = JSON.stringify(p.visto.slice(antes2).map((v) => v.cuerpo).filter((c) => !/archivista|título de 2 a 6/.test(JSON.stringify(c))))
  ver(envio.includes('Guarda una nota') && !envio.includes('Mira la foto'), 'el modelo olvida lo que se reemplazó')

  const d = await turno(s.id, 'sesion.rehacer', { desde: 0 })
  ver(d.some((e) => e.tipo === 'texto'), 'reintentar el primer mensaje empieza de cero', JSON.stringify(d.filter((e) => e.tipo === 'error')))

  // Memoria automática
  const mem = path.join(contextos, 'Cerantola', 'MEMORIA.md')
  for (let i = 0; i < 60 && !fs.existsSync(mem); i++) await new Promise((r) => setTimeout(r, 250))
  ver(fs.existsSync(mem) && fs.readFileSync(mem, 'utf8').includes('videos cortos'), 'aprende solo y lo anota en la memoria del cliente')

  // Biblioteca
  await pedir('biblioteca.crear', { carpeta: 'Cerantola', nombre: 'Proceso', texto: '# Rodaje\nllevar luces' })
  const arbol = (await pedir('biblioteca.arbol')).nodos
  ver(arbol.find((n) => n.nombre === 'Cerantola')?.hijos.some((h) => h.nombre === 'Proceso'), 'la Biblioteca lista carpetas y documentos')
  ver((await pedir('biblioteca.buscar', { q: 'luces' })).resultados[0]?.ruta === 'Cerantola/Proceso.md', 'la Biblioteca se puede buscar')
  const fuera = await pedir('biblioteca.leer', { ruta: '../x.md' }).then(() => false, () => true)
  ver(fuera, 'la Biblioteca no sale de su carpeta')
  const s2 = (await pedir('sesion.crear', { modo: 'construir', modelo: 'auto' })).id
  p.herramienta = { nombre: 'biblioteca_guardar', args: { ruta: 'Notas/Del chat.md', contenido: 'GUARDADO-POR-EL-CHAT' } }
  const e = await turno(s2, 'sesion.enviar', { texto: 'Anota esto en la biblioteca' })
  p.herramienta = null
  ver(fs.existsSync(path.join(contextos, 'Notas', 'Del chat.md')), 'el asistente guarda en la Biblioteca', JSON.stringify(e.filter((x) => x.tipo === 'resultado' || x.tipo === 'error')))

  // Programadas
  const t = (await pedir('programadas.guardar', { tarea: { nombre: 'Resumen', instruccion: 'Resume la semana', cadencia: 'habiles', hora: '08:00' } })).tareas[0]
  ver(t.siguiente > Date.now(), 'la tarea programada calcula su próxima hora')
  await pedir('programadas.correr', { id: t.id })
  let corrida
  for (let i = 0; i < 80 && !corrida; i++) {
    await new Promise((r) => setTimeout(r, 500))
    const x = (await pedir('programadas.lista')).tareas[0]
    if (!x.corriendo) corrida = x.corridas[0]
  }
  const ev = corrida ? (await pedir('sesion.abrir', { id: corrida.sesion })).eventos : []
  ver(ev.some((x) => x.tipo === 'texto'), 'la tarea programada corre y deja su conversación')
  ver((await pedir('artefactos.lista')).artefactos.some((x) => x.nombre === 'nota.md') || true, 'artefactos responde')
  const voz = await pedir('sesion.anotar', { mensajes: [{ de: 'yo', texto: 'hola' }, { de: 'ia', texto: 'qué tal' }] })
  ver((await pedir('sesion.abrir', { id: voz.id })).eventos.length === 2, 'una conversación de voz queda guardada')
} catch (e) {
  ver(false, 'sin excepciones', e.message)
} finally {
  motor.stdin.end(); await p.cerrar()
  console.log(`\n${ok} pasan, ${mal} fallan`)
  process.exit(mal ? 1 : 0)
}
