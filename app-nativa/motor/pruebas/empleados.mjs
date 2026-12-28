// Empleados agénticos: registro, skills en la Biblioteca, rutinas propias con topes, memoria, avisos y el latido.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { Empleados, herramientasEmpleado, promptEmpleado, listarSkills, guardarSkill, rutaMemoria, MAX_RUTINAS } from '../lib/empleados.mjs'
import { Programadas, proxima } from '../lib/programadas.mjs'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emp-'))
const bib = path.join(dir, 'Biblioteca'); fs.mkdirSync(bib)
let n = 0
const prueba = async (nombre, f) => { try { await f(); n++; console.log('pasa  ', nombre) } catch (e) { console.log('FALLA ', nombre, '\n', e.message); process.exitCode = 1 } }

const registro = new Empleados(dir)
const prog = new Programadas(dir, async () => {})
const eventos = []
const def = registro.guardar({ id: 'e1', nombre: 'Ventas Sofía', rol: 'busca clientes nuevos', identidad: 'Eres cálida y directa.', mision: 'Conseguir 3 reuniones por semana', skills: ['prospeccion'], autonomia: 2 })
const t = (d = def) => Object.fromEntries(herramientasEmpleado({ def: d, programadas: prog, contextos: bib, proveedores: null, escribir: (o) => eventos.push(o) }).map((x) => [x.name, x.handler]))

await prueba('el registro guarda y limita la autonomía', () => {
  assert.equal(registro.guardar({ id: 'x', nombre: 'X', autonomia: 9 }).autonomia, 3)
  assert.equal(new Empleados(dir).obtener('e1').nombre, 'Ventas Sofía')
})
await prueba('una skill necesita encabezado y se lista', () => {
  assert.throws(() => guardarSkill(bib, 'mala', 'sin encabezado'), /encabezado/)
  guardarSkill(bib, 'prospeccion', '---\nname: Prospección\ndescription: Cómo buscar clientes\n---\nPasos: 1. Investiga.')
  assert.deepEqual(listarSkills(bib).map((s) => [s.id, s.nombre, s.descripcion]), [['prospeccion', 'Prospección', 'Cómo buscar clientes']])
})
await prueba('el prompt trae identidad, misión, nivel y skills', () => {
  const p = promptEmpleado(def, bib)
  for (const x of ['Ventas Sofía', 'Conseguir 3 reuniones', 'Autonomía: Puedes programarte', 'Pasos: 1. Investiga']) assert.ok(p.includes(x), x)
})
await prueba('programarse una rutina respeta el mínimo de una hora y queda como creada por el empleado', async () => {
  const h = t()
  assert.ok((await h.programar({ nombre: 'Prospectar', instruccion: 'Busca 5 clientes', cadencia: 'cada', hora: '08:00', dia: 1, minutos: 120 })).content[0].text.includes('programada'))
  const r = prog.lista.find((x) => x.nombre === 'Prospectar')
  assert.equal(r.creadaPor, 'empleado'); assert.equal(r.empleado, 'e1'); assert.equal(r.activa, true)
  assert.ok(r.siguiente > Date.now() + 119 * 60000)
  assert.ok((await h.programar({ nombre: 'X', instruccion: 'x', cadencia: 'cada', hora: '08:00', dia: 1 })).isError)
})
await prueba('con autonomía 1 solo propone: la rutina queda pausada', async () => {
  const h = t({ ...def, id: 'e2', autonomia: 1 })
  await h.programar({ nombre: 'Propuesta', instruccion: 'x', cadencia: 'diaria', hora: '09:00', dia: 1 })
  assert.equal(prog.lista.find((x) => x.nombre === 'Propuesta').activa, false)
  assert.ok(eventos.some((e) => e.e.tipo === 'empleado.rutinas' && e.e.propuesta))
})
await prueba('tope de rutinas', async () => {
  const h = t({ ...def, id: 'e3' })
  for (let i = 0; i < MAX_RUTINAS; i++) await h.programar({ nombre: 'r' + i, instruccion: 'x', cadencia: 'diaria', hora: '09:00', dia: 1 })
  assert.ok((await h.programar({ nombre: 'sobra', instruccion: 'x', cadencia: 'diaria', hora: '09:00', dia: 1 })).isError)
})
await prueba('solo toca las rutinas que él creó', async () => {
  const mia = prog.lista.find((x) => x.nombre === 'Prospectar')
  assert.ok((await t().pausar_rutina({ id: mia.id, activa: false })).content[0].text.includes('Pausada'))
  const humana = prog.guardar({ nombre: 'Humana', instruccion: 'x', cadencia: 'diaria', hora: '07:00', empleado: 'e1', creadaPor: 'persona' })
  assert.ok((await t().pausar_rutina({ id: humana.id, activa: false })).isError)
})
await prueba('la memoria se anota sin repetir y rechaza secretos', async () => {
  const h = t()
  assert.equal((await h.memoria({ nota: 'A Cerantola le gustan los reels cortos' })).content[0].text, 'Anotado.')
  assert.equal((await h.memoria({ nota: 'a cerantola le gustan los reels cortos' })).content[0].text, 'Ya lo sabías.')
  assert.ok((await h.memoria({ nota: 'mi contraseña es hunter2 para entrar' })).isError)
  assert.ok(fs.readFileSync(path.join(bib, rutaMemoria(def)), 'utf8').includes('reels cortos'))
  assert.ok(promptEmpleado(def, bib).includes('reels cortos'))
})
await prueba('avisar y crear tarea salen como eventos para la app', async () => {
  await t().avisar({ mensaje: 'Cerantola respondió', urgente: true }); await t().crear_tarea({ titulo: 'Llamar a Cerantola', detalle: '' })
  assert.ok(eventos.some((e) => e.e.tipo === 'empleado.avisar' && e.e.urgente))
  assert.ok(eventos.some((e) => e.e.tipo === 'empleado.tarea' && e.e.titulo === 'Llamar a Cerantola'))
})
await prueba('el estado de la empresa lo escribe la app y lo lee el empleado', async () => {
  assert.ok((await t().empresa_estado({})).content[0].text.includes('Aún no hay'))
  fs.writeFileSync(path.join(bib, 'ESTADO-EMPRESA.md'), 'Clientes activos: Cerantola')
  assert.ok((await t().empresa_estado({})).content[0].text.includes('Cerantola'))
})
await prueba('cadencia «cada» calcula la próxima desde ahora', () => {
  const d = new Date('2026-12-08T10:00:00'); assert.equal(proxima({ cadencia: 'cada', minutos: 90 }, d), d.getTime() + 90 * 60000)
})
await prueba('sin herramientas: las acciones del bloque se ejecutan con los mismos topes', async () => {
  const { ejecutarAcciones, promptSinHerramientas } = await import('../lib/empleados.mjs')
  const ctx = { def: { ...def, id: 'e9' }, programadas: prog, contextos: bib, proveedores: null, escribir: (o) => eventos.push(o) }
  const texto = 'Decido avisar.\n```acciones\n[{"tipo":"avisar","mensaje":"F-102 venció","urgente":true},{"tipo":"programar","nombre":"Cobros","instruccion":"revisa","cadencia":"habiles","hora":"09:00"},{"tipo":"borrar_todo"},{"tipo":"memoria","nota":"mi password es 1234 ok"}]\n```'
  const r = await ejecutarAcciones(texto, ctx)
  assert.deepEqual(r.map((x) => [x.tipo, x.ok]), [['avisar', true], ['programar', true], ['memoria', false]])
  assert.ok(prog.lista.some((x) => x.nombre === 'Cobros' && x.empleado === 'e9'))
  assert.deepEqual(await ejecutarAcciones('Sin novedades', ctx), [])
  assert.ok(promptSinHerramientas(def, bib).includes('Cerantola') && promptSinHerramientas(def, bib).includes('```acciones'))
})
await prueba('ntfy: tema secreto, texto genérico por defecto, tope diario y sin lanzar', async () => {
  const { Avisos } = await import('../lib/ntfy.mjs')
  const enviados = []
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ntfy-'))
  const a = new Avisos(dir, async (url, init) => { enviados.push({ url, cuerpo: JSON.parse(init.body) }); return { ok: true, status: 200 } })
  assert.equal((await a.enviar({ nombre: 'Sofía', texto: 'x' })).motivo, 'apagado')
  const e = a.configurar({ activo: true })
  assert.ok(e.tema.length >= 24 && e.tema.startsWith('inherent-'))
  assert.equal((fs.statSync(path.join(dir, 'ntfy.json')).mode & 0o777), 0o600)
  await a.enviar({ nombre: 'Sofía', texto: 'Cerantola debe $1,200 desde hace 5 días', urgente: true })
  assert.ok(!JSON.stringify(enviados[0].cuerpo).includes('Cerantola'), 'por defecto no sale el detalle')
  assert.equal(enviados[0].cuerpo.topic, e.tema); assert.equal(enviados[0].cuerpo.priority, 4)
  a.configurar({ detalle: 'completo' })
  await a.enviar({ nombre: 'Sofía', texto: 'Cerantola debe $1,200' })
  assert.ok(enviados[1].cuerpo.message.includes('Cerantola'))
  assert.throws(() => a.configurar({ detalle: 'todo' }))
  assert.notEqual(a.configurar({ nuevoTema: true }).tema, e.tema)
  const caida = new Avisos(dir, async () => { throw new Error('sin red') })
  assert.equal((await caida.enviar({ nombre: 'S', texto: 't' })).ok, false)
  const mala = new Avisos(dir, async () => ({ ok: false, status: 429 }))
  assert.match((await mala.enviar({ nombre: 'S', texto: 't' })).motivo, /429/)
  const tope = new Avisos(dir, async () => ({ ok: true, status: 200 })); let ult
  for (let i = 0; i < 41; i++) ult = await tope.enviar({ nombre: 'S', texto: 't' })
  assert.equal(ult.motivo, 'tope diario')
})
console.log(process.exitCode ? 'HAY FALLAS' : `TODO PASA (${n})`)
