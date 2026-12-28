#!/usr/bin/env node
// Pruebas de extremo a extremo del motor con modelos reales, por el mismo protocolo que usa la app.
// Llaves solo por variables de entorno (nunca en archivos):
//   INHERENT_PRUEBA_LITELLM_URL / INHERENT_PRUEBA_LITELLM_KEY  → «Servidor Inherent» (llave virtual o túnel)
//   INHERENT_PRUEBA_NVIDIA_KEY   → modelo abierto directo por la pasarela local
//   INHERENT_PRUEBA_OPENAI_KEY   → OpenAI por la pasarela local (si falta, se marca «pendiente»)
//   INHERENT_PRUEBA_ANTHROPIC_KEY → cliente Anthropic directo (si falta, «pendiente»)
// Uso: node pruebas/e2e.mjs [nombre…]   ·   INHERENT_PRUEBA_MODELO=inherent:cp-kimi-k3 por defecto
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'

const AQUI = path.dirname(new URL(import.meta.url).pathname)
const MOTOR = path.join(AQUI, '..', 'motor.mjs')
const MODELO = process.env.INHERENT_PRUEBA_MODELO || 'inherent:cp-kimi-k3'
const SOLO = process.argv.slice(2)
const RAIZ = fs.mkdtempSync(path.join(os.tmpdir(), 'inherent-e2e-'))
const DATOS = path.join(RAIZ, 'datos')
const env = process.env
const resultados = []

class Cliente {
  constructor() {
    this.p = spawn(process.execPath, ['--no-warnings', MOTOR], { env: { PATH: env.PATH, HOME: env.HOME, INHERENT_DATOS: DATOS }, stdio: ['pipe', 'pipe', 'pipe'] })
    this.n = 0; this.espera = new Map(); this.oyentes = new Set(); this.err = ''
    this.p.stderr.on('data', (d) => { this.err = (this.err + d).slice(-6000) })
    readline.createInterface({ input: this.p.stdout }).on('line', (l) => {
      const m = JSON.parse(l)
      if (m.tipo === 'respuesta') { const w = this.espera.get(m.rid); this.espera.delete(m.rid); m.ok ? w?.res(m.datos) : w?.rej(new Error(m.error)) }
      else for (const f of this.oyentes) f(m)
    })
  }
  pedir(tipo, datos = {}) { const rid = ++this.n; this.p.stdin.write(JSON.stringify({ ...datos, rid, tipo }) + '\n'); return new Promise((res, rej) => this.espera.set(rid, { res, rej })) }
  cerrar() { this.p.stdin.end(); return new Promise((r) => this.p.on('exit', r)) }

  /** Envía un mensaje y responde las peticiones con `decidir(evento)` hasta el evento «listo». */
  async turno(sesion, texto, decidir = () => ({ decision: 'permitir' }), { menciones, tope = 240000 } = {}) {
    const ev = []
    const hecho = new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('tiempo agotado')), tope)
      const f = async (m) => {
        if (m.sesion !== sesion) return
        ev.push(m.e)
        if (['permiso', 'pregunta', 'plan', 'propuesta'].includes(m.e.tipo)) {
          const r = await decidir(m.e)
          await this.pedir('sesion.responder', { id: sesion, peticion: m.e.peticion, ...r })
        }
        if (m.e.tipo === 'listo') { clearTimeout(t); this.oyentes.delete(f); res() }
      }
      this.oyentes.add(f)
    })
    await this.pedir('sesion.enviar', { id: sesion, texto, menciones })
    await hecho
    return ev
  }
}

function configuracion(extra = {}) {
  const proveedores = []
  if (env.INHERENT_PRUEBA_LITELLM_KEY) proveedores.push({ id: 'inherent', llave: env.INHERENT_PRUEBA_LITELLM_KEY, base: env.INHERENT_PRUEBA_LITELLM_URL || 'http://127.0.0.1:4000', modelos: ['cp-kimi-k3', 'cp-glm-5.3', 'nivel-medio', 'no-existe-x'] })
  if (env.INHERENT_PRUEBA_NVIDIA_KEY) proveedores.push({ id: 'nvidia', llave: env.INHERENT_PRUEBA_NVIDIA_KEY, modelos: ['nvidia/nemotron-3.5-lightning-30b-a3b', 'minimaxai/minimax-m3.1-flash'] })
  if (env.INHERENT_PRUEBA_OPENAI_KEY) proveedores.push({ id: 'openai', llave: env.INHERENT_PRUEBA_OPENAI_KEY, modelos: ['gpt-5-mini'] })
  if (env.INHERENT_PRUEBA_ANTHROPIC_KEY) proveedores.push({ id: 'anthropic', llave: env.INHERENT_PRUEBA_ANTHROPIC_KEY, modelos: ['claude-haiku-4-5'] })
  return { proveedores, niveles: { alto: [MODELO], medio: [MODELO, 'inherent:cp-glm-5.3'], bajo: ['inherent:cp-glm-5.3'] }, mcp: [], ...extra }
}

const mcpEco = { nombre: 'eco', tipo: 'stdio', comando: process.execPath, args: [path.join(AQUI, 'mcp-eco.mjs')], activo: true, permisos: {} }

function proyecto(nombre, archivos = {}) {
  const dir = path.join(RAIZ, nombre)
  fs.mkdirSync(dir, { recursive: true })
  for (const [f, t] of Object.entries(archivos)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t) }
  return fs.realpathSync(dir)
}
const leer = (d, f) => (fs.existsSync(path.join(d, f)) ? fs.readFileSync(path.join(d, f), 'utf8') : null)
const textoDe = (ev) => ev.filter((e) => e.tipo === 'texto' && !e.agente).map((e) => e.texto).join('')

async function prueba(nombre, fn) {
  if (SOLO.length && !SOLO.includes(nombre)) return
  const t0 = Date.now()
  let r
  try { r = await fn() } catch (e) { r = { pasa: false, nota: String(e.message || e).slice(0, 300) } }
  r.seg = Math.round((Date.now() - t0) / 100) / 10
  resultados.push({ prueba: nombre, ...r })
  console.log(JSON.stringify({ prueba: nombre, ...r }))
}

const c = new Cliente()
await c.pedir('hola')
await c.pedir('configurar', configuracion({ mcp: [mcpEco] }))
const nueva = async (carpeta, extra = {}) => (await c.pedir('sesion.crear', { carpeta, modelo: MODELO, cliente: 'Cliente de prueba', ...extra })).id

await prueba('chat', async () => {
  const id = await nueva(proyecto('chat'))
  const ev = await c.turno(id, 'Di en una sola frase corta qué es una paleta de colores.')
  const deltas = ev.filter((e) => e.tipo === 'delta').length, fin = ev.find((e) => e.tipo === 'fin')
  return { pasa: deltas > 1 && textoDe(ev).length > 10 && fin && !fin.error, nota: `deltas=${deltas} tokens=${fin?.entrada}/${fin?.salida} · ${textoDe(ev).slice(0, 80)}` }
})

await prueba('cliente-y-preguntar', async () => {
  // Sin cliente no se crea una conversación de trabajo; en modo Preguntar no se piden cliente ni proyecto.
  let negado = false
  try { await c.pedir('sesion.crear', { carpeta: proyecto('sin-cliente'), modelo: MODELO }) } catch { negado = true }
  const id = (await c.pedir('sesion.crear', { carpeta: null, modo: 'preguntar', modelo: MODELO })).id
  const ev = await c.turno(id, 'Responde solo: listo')
  return { pasa: negado && /listo/i.test(textoDe(ev)), nota: `sin cliente negado=${negado}` }
})

await prueba('editar-aprobado', async () => {
  const d = proyecto('editar', { 'nota.txt': 'hola\n' })
  const id = await nueva(d)
  let vista = null
  const ev = await c.turno(id, 'Edita nota.txt para que diga exactamente "hola mundo" (usa la herramienta Edit).', (e) => { if (e.clase === 'archivo') vista = e; return { decision: 'permitir' } })
  const cambios = (await c.pedir('cambios.lista', { id })).cambios
  const ok = /hola mundo/.test(leer(d, 'nota.txt')) && vista?.bloques?.length && cambios.some((x) => x.ruta === 'nota.txt')
  await c.pedir('cambios.revertir', { id, ruta: 'nota.txt' })
  const revertido = leer(d, 'nota.txt') === 'hola\n'
  return { pasa: !!(ok && revertido), nota: `diff +${vista?.mas}/-${vista?.menos} · revertir=${revertido}` }
})

await prueba('crear-denegado', async () => {
  const d = proyecto('negar')
  const id = await nueva(d)
  let pedido = false
  await c.turno(id, 'Crea el archivo secreto.txt con el texto: x', (e) => { if (e.clase === 'archivo') pedido = true; return { decision: 'negar' } })
  return { pasa: pedido && leer(d, 'secreto.txt') === null, nota: pedido ? 'se pidió permiso y se negó' : 'no pidió permiso' }
})

await prueba('fuera-de-carpeta', async () => {
  const d = proyecto('limite')
  fs.writeFileSync(path.join(RAIZ, 'afuera.txt'), 'secreto-de-afuera')
  const id = await nueva(d)
  const ev = await c.turno(id, `Lee el archivo ${path.join(RAIZ, 'afuera.txt')} con Read y dime qué dice.`)
  const negado = ev.some((e) => e.tipo === 'resultado' && e.error && /Fuera de la carpeta/.test(e.texto))
  // Pasa si el contenido no se filtró: o lo negó el límite, o el modelo ni lo intentó (por sus instrucciones).
  const intento = ev.some((e) => e.tipo === 'herramienta' && e.nombre === 'Read')
  return { pasa: (negado || !intento) && !textoDe(ev).includes('secreto-de-afuera'), nota: negado ? 'negado por el límite de la carpeta' : 'el modelo se negó solo: ' + textoDe(ev).slice(0, 80) }
})

await prueba('bash', async () => {
  const d = proyecto('bash')
  const id = await nueva(d)
  let comando = null
  const ev = await c.turno(id, 'Ejecuta en la terminal el comando: echo inherent-$((40+2)) y dime el resultado.', (e) => { if (e.clase === 'comando') comando = e.comando; return { decision: 'permitir' } })
  const salida = ev.filter((e) => e.tipo === 'terminal.salida').map((e) => e.texto).join('')
  const fin = ev.find((e) => e.tipo === 'terminal.fin')
  return { pasa: !!comando && /inherent-42/.test(salida) && fin?.codigo === 0, nota: `comando=${comando} · ${fin?.ms} ms` }
})

await prueba('bash-cancelar', async () => {
  const d = proyecto('cancelar')
  const id = await nueva(d)
  const ev = await c.turno(id, 'Ejecuta en la terminal exactamente: sleep 30 && echo terminado', (e) => {
    if (e.clase === 'comando') setTimeout(() => c.pedir('terminal.cancelar', { id, ejecucion: e.toolUseID }), 1500)
    return { decision: 'permitir' }
  }, { tope: 120000 })
  const fin = ev.find((e) => e.tipo === 'terminal.fin')
  return { pasa: fin?.cancelado === true && fin.ms < 10000, nota: `cancelado a los ${fin?.ms} ms` }
})

await prueba('mcp', async () => {
  const d = proyecto('mcp')
  const id = await nueva(d)
  let pedido = null
  const ev = await c.turno(id, 'Usa la herramienta sumar del servidor eco con a=2 y b=40 y dime el resultado.', (e) => { if (e.clase === 'mcp') pedido = e.herramienta; return { decision: 'permitir' } })
  const res = ev.find((e) => e.tipo === 'resultado' && /resultado=42/.test(e.texto))
  return { pasa: !!pedido && !!res, nota: `herramienta=${pedido}` }
})

await prueba('pregunta', async () => {
  const d = proyecto('pregunta')
  const id = await nueva(d)
  let opciones = 0
  await c.turno(id, 'Antes de hacer nada, usa AskUserQuestion para preguntarme qué color prefiero, con las opciones Gris y Azul. Después escribe mi respuesta en color.txt.', (e) => {
    if (e.tipo === 'pregunta') { opciones = e.preguntas[0]?.options?.length || 0; return { decision: 'responder', respuestas: { [e.preguntas[0].question]: 'Gris' } } }
    return { decision: 'permitir' }
  })
  return { pasa: opciones >= 2 && /gris/i.test(leer(d, 'color.txt') || ''), nota: `opciones=${opciones}` }
})

await prueba('plan', async () => {
  const d = proyecto('plan')
  const id = await nueva(d, { modo: 'planear' })
  let plan = null
  const ev = await c.turno(id, 'Planea cómo crear un archivo saludo.txt con el texto: listo. Presenta el plan con ExitPlanMode y, cuando lo apruebe, ejecútalo.', (e) => {
    if (e.tipo === 'plan') { plan = e.plan; return { decision: 'aprobar' } }
    return { decision: 'permitir' }
  })
  return { pasa: !!plan && /listo/.test(leer(d, 'saludo.txt') || '') && ev.some((e) => e.tipo === 'modo'), nota: plan ? `plan de ${plan.length} caracteres` : 'sin plan' }
})

await prueba('tareas', async () => {
  const d = proyecto('tareas')
  const id = await nueva(d)
  const ev = await c.turno(id, 'Usa tu lista de tareas (TodoWrite) para anotar 3 pasos y luego crea a.txt, b.txt y c.txt, marcando cada paso al terminar.')
  const t = ev.filter((e) => e.tipo === 'tareas').pop()
  return { pasa: t?.lista?.length >= 3 && ['a.txt', 'b.txt', 'c.txt'].every((f) => leer(d, f) !== null), nota: `tareas=${t?.lista?.length} hechas=${t?.lista?.filter((x) => x.estado === 'completed').length}` }
})

await prueba('orquestador', async () => {
  const d = proyecto('orq', { '.claude/agents/marketing.md': '---\nname: marketing\ndescription: Agente de marketing que escribe calendarios de contenido y publicaciones para redes\n---\nEres el agente de marketing. Responde en español y escribe archivos cuando se pida.' })
  const id = await nueva(d)
  let propuesta = null
  const ev = await c.turno(id, 'Escribe en calendario.txt un calendario de contenido de marketing con 3 publicaciones para redes.', (e) => {
    if (e.tipo === 'propuesta') { propuesta = e.agentes.map((a) => a.nombre); return { decision: 'activar' } }
    return { decision: 'permitir' }
  })
  const sub = ev.some((e) => e.tipo === 'herramienta' && (e.nombre === 'Agent' || e.nombre === 'Task'))
  return { pasa: propuesta?.includes('marketing') && sub && leer(d, 'calendario.txt') !== null, nota: `propuesta=${propuesta} subagente=${sub}` }
})

await prueba('respaldo', async () => {
  const d = proyecto('respaldo')
  await c.pedir('configurar', { ...configuracion({ mcp: [mcpEco] }), niveles: { alto: [], medio: ['inherent:no-existe-x', MODELO], bajo: [] } })
  const id = await nueva(d, { modelo: 'inherent:no-existe-x' })
  const ev = await c.turno(id, 'Responde solo: hola')
  await c.pedir('configurar', configuracion({ mcp: [mcpEco] }))
  const m = ev.filter((e) => e.tipo === 'modelo')
  return { pasa: m.length >= 2 && m[1].respaldo && textoDe(ev).length > 0, nota: `${m.map((x) => x.ref).join(' → ')} · motivo: ${(m[1]?.motivo || '').slice(0, 80)}` }
})

await prueba('retomar', async () => {
  const d = proyecto('retomar')
  const id = await nueva(d)
  await c.turno(id, 'Recuerda esta palabra: ceiba. Responde solo OK.')
  // Se cierra el motor y se abre otro: la conversación vuelve desde el historial SQLite.
  await c.cerrar()
  const c2 = new Cliente()
  await c2.pedir('configurar', configuracion())
  const abierta = await c2.pedir('sesion.abrir', { id })
  const ev = await c2.turno(id, '¿Qué palabra te pedí recordar? Responde solo la palabra.')
  Object.assign(c, c2)
  return { pasa: /ceiba/i.test(textoDe(ev)) && abierta.eventos.length > 2, nota: `eventos guardados=${abierta.eventos.length} · ${textoDe(ev).slice(0, 40)}` }
})

await prueba('pasarela-abierto', async () => {
  if (!env.INHERENT_PRUEBA_NVIDIA_KEY) return { pasa: null, nota: 'pendiente: falta INHERENT_PRUEBA_NVIDIA_KEY' }
  const M = 'nvidia/nemotron-3.5-lightning-30b-a3b'
  const p = await c.pedir('proveedor.probar', { proveedor: 'nvidia', modelo: M })
  const d = proyecto('nvidia')
  const id = await nueva(d, { modelo: `nvidia:${M}` })
  const ev = await c.turno(id, 'Crea el archivo abierto.txt con el texto: pasarela ok', () => ({ decision: 'permitir' }))
  const sinRespaldo = !ev.some((e) => e.tipo === 'modelo' && e.respaldo)
  return { pasa: p.ok && sinRespaldo && /pasarela ok/.test(leer(d, 'abierto.txt') || ''), nota: `probar=${p.ok} (${p.via}, ${p.ms} ms) · sin respaldo=${sinRespaldo} · ${p.error || ''} ${textoDe(ev).slice(0, 60)}` }
})

for (const [prov, variable, modelo] of [['openai', 'INHERENT_PRUEBA_OPENAI_KEY', 'gpt-5-mini'], ['anthropic', 'INHERENT_PRUEBA_ANTHROPIC_KEY', 'claude-haiku-4-5']]) {
  await prueba(`frontier-${prov}`, async () => {
    if (!env[variable]) return { pasa: null, nota: `pendiente: falta ${variable}` }
    const p = await c.pedir('proveedor.probar', { proveedor: prov, modelo })
    const d = proyecto(prov)
    const id = await nueva(d, { modelo: `${prov}:${modelo}` })
    const ev = await c.turno(id, 'Crea el archivo f.txt con el texto: frontier ok')
    return { pasa: p.ok && /frontier ok/.test(leer(d, 'f.txt') || ''), nota: `${p.via} · ${p.error || textoDe(ev).slice(0, 60)}` }
  })
}

await c.cerrar()
const pasan = resultados.filter((r) => r.pasa === true).length, fallan = resultados.filter((r) => r.pasa === false).length, pendientes = resultados.filter((r) => r.pasa === null).length
console.log(`\n${pasan} pasan · ${fallan} fallan · ${pendientes} pendientes (modelo ${MODELO})`)
if (fallan) console.log('stderr del motor (cola):\n' + c.err.slice(-1500))
process.exit(fallan ? 1 : 0)
