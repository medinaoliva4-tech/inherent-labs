#!/usr/bin/env node
// Motor local del Chat Interface de Inherent labs.
// Protocolo: una línea JSON por mensaje en stdin/stdout (solo la app que lo lanzó tiene esas tuberías;
// no abre puertos). Entrada: { id, tipo, ...datos } con `tipo` de una lista cerrada.
// Salida: { tipo: 'respuesta', rid, ok, datos | error } y { tipo: 'evento', sesion, e }.
// Las llaves llegan en «configurar», quedan en memoria y nunca se escriben ni se registran.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import crypto from 'node:crypto'
import { Historial } from './lib/historial.mjs'
import { Proveedores } from './lib/proveedores.mjs'
import { Sesion } from './lib/sesion.mjs'
import { arbol, leer, agentesYSkills, resumen, revertir, dentro } from './lib/proyecto.mjs'
import { probar as probarMcp } from './lib/mcp.mjs'
import { vista as vistaCapacidad } from './lib/capacidad.mjs'
import { importar } from './lib/importar.mjs'
import { pedirPermiso, pedirServidor } from './lib/servidor.mjs'
import { Computador, appVetada } from './lib/computador.mjs'
import { Decisor } from './lib/decidir.mjs'
import * as bib from './lib/biblioteca.mjs'
import { leer as leerBib } from './lib/biblioteca.mjs'
import { Programadas } from './lib/programadas.mjs'
import { iniciarSesionMcp } from './lib/oauth.mjs'
import { buscarSkills, traerSkill, buscarMcp } from './lib/directorio.mjs'
import { Avisos } from './lib/ntfy.mjs'
import { Empleados, listarSkills, guardarSkill, rutaSkill } from './lib/empleados.mjs'
import { estadoClaude, estadoChatGPT } from './lib/cuentas.mjs'

const decisor = new Decisor()

export const VERSION = '0.3.0'
const carpeta = process.env.INHERENT_DATOS || path.join(os.homedir(), 'Library', 'Application Support', 'Inherent labs', 'motor')
fs.mkdirSync(carpeta, { recursive: true, mode: 0o700 })

// La salida estándar es solo del protocolo: cualquier console.log ajeno va a stderr.
const escribir = (o) => process.stdout.write(JSON.stringify(o) + '\n')
console.log = (...a) => process.stderr.write(a.join(' ') + '\n')

const motor = {
  carpeta,
  historial: new Historial(path.join(carpeta, 'historial.sqlite')),
  proveedores: null,
  mcp: [],
  computador: { activo: false, apps: [] },
  servidor: null, // { url, token } de la sesión en el servidor de Inherent
  sesiones: new Map(),
  enviar: escribir,
  log: (s) => process.stderr.write(`[motor] ${s}\n`),
  resumenCambios(id) {
    const s = motor.historial.sesion(id)
    return motor.historial.cambios(id).map((c) => {
      const abs = path.resolve(s.carpeta, c.ruta)
      const despues = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null
      const r = resumen(c.antes ?? '', despues ?? '')
      return { ruta: c.ruta, nuevo: !!c.nuevo, borrado: despues === null, mas: r.mas, menos: r.menos, bloques: r.bloques }
    }).filter((c) => c.mas || c.menos || c.nuevo)
  },
}
motor.proveedores = new Proveedores(carpeta, motor.log)

/** Sin modelo elegido: «auto»; y si solo hay cuenta de ChatGPT conectada, esa. */
function modeloParaEmpleado() {
  const P = motor.proveedores
  if (P.listo('claude-cuenta') || P.listo('inherent') || P.listo('anthropic')) return undefined
  return P.listo('chatgpt-cuenta') ? `chatgpt-cuenta:${P.ajustes['chatgpt-cuenta']?.modelos?.[0] || 'predeterminado'}` : undefined
}
const LATIDO = 'Es tu revisión periódica. Lee el estado de la empresa y tu memoria, decide qué toca hacer según tu misión y hazlo sin esperar a que te lo pidan. Si conviene, prográmate una rutina. Si no hay nada útil, responde «Sin novedades» y no hagas nada más.'
const empleados = new Empleados(carpeta)
motor.empleados = empleados
const avisos = new Avisos(carpeta)
motor.avisos = avisos
// Todo lo que un empleado escribe a la app pasa por aquí; un «avisar» además sale al celular por ntfy (si está activo).
motor.escribirEvento = (o) => {
  escribir(o)
  if (o?.tipo === 'evento' && o.e?.tipo === 'empleado.avisar') avisos.enviar({ nombre: o.e.nombre, texto: o.e.texto, urgente: !!o.e.urgente }).catch(() => {})
}
const programadas = new Programadas(carpeta, async (t, alCrear) => {
  const def = t.empleado ? empleados.obtener(t.empleado) : null
  if (t.empleado && (!def || def.pausado)) return
  const id = crearSesion({ cliente: t.cliente, modo: def ? 'preguntar' : 'construir', modelo: def ? (def.modelo || modeloParaEmpleado()) : undefined })
  const s = sesion(id)
  s.empleado = def
  s.desatendida = true
  s.titulo = t.nombre; s.guardar()
  alCrear(id)
  escribir({ tipo: 'evento', sesion: null, e: { tipo: 'programadas' } })
  await s.enviar({ texto: t.instruccion })
  escribir({ tipo: 'evento', sesion: null, e: { tipo: 'programada.lista', nombre: t.nombre, id } })
})

motor.programadas = programadas

function crearSesion({ carpeta: c, modelo, esfuerzo, modo, cliente, privado, sinCensura, computador }) {
  const id = crypto.randomUUID()
  // Sin proyecto, cada conversación tiene su propia carpeta de trabajo (ahí deja los archivos que crea).
  let dir
  if (!c) { dir = path.join(carpeta, 'chats', id); fs.mkdirSync(dir, { recursive: true }); dir = fs.realpathSync(dir) }
  else dir = carpetaValida(c)
  motor.historial.guardarSesion({ id, carpeta: dir, modelo: modelo || 'auto', esfuerzo: esfuerzo || 'medium', modo: modo || 'construir', cliente: cliente || null, privado: !!privado || !!computador, sinCensura: !!sinCensura, computador: !!computador && !sinCensura })
  return id
}

/** Archivos que el asistente creó en las conversaciones sin proyecto. */
function artefactos() {
  const base = path.join(carpeta, 'chats'), out = []
  for (const id of fs.existsSync(base) ? fs.readdirSync(base) : []) {
    const s = motor.historial.sesion(id)
    if (!s) continue
    for (const f of fs.readdirSync(path.join(base, id), { withFileTypes: true })) {
      if (!f.isFile() || f.name.startsWith('.')) continue
      const st = fs.statSync(path.join(base, id, f.name))
      out.push({ sesion: id, titulo: s.titulo, nombre: f.name, ruta: path.join(s.carpeta, f.name), tamano: st.size, mtime: st.mtimeMs })
    }
  }
  return out.sort((a, b) => b.mtime - a.mtime).slice(0, 200)
}

function sesion(id) {
  let s = motor.sesiones.get(id)
  if (s) return s
  const datos = motor.historial.sesion(id)
  if (!datos) throw new Error('No existe esa conversación')
  s = new Sesion({ datos, motor })
  motor.sesiones.set(id, s)
  return s
}

const carpetaValida = (c) => {
  if (!c || !path.isAbsolute(c) || !fs.existsSync(c) || !fs.statSync(c).isDirectory()) throw new Error('Carpeta de proyecto no válida')
  if (c === '/' || c === os.homedir()) throw new Error('Elige una carpeta de proyecto, no la raíz ni la carpeta personal')
  return fs.realpathSync(c)
}

const comandos = {
  hola: () => ({ version: VERSION, node: process.version, pasarela: !!motor.proveedores.binarioLiteLLM(), datos: carpeta }),
  configurar: async ({ proveedores, niveles, mcp, ia, servidor, computador, contextos, memoria }) => {
    motor.memoria = memoria !== false
    if (contextos !== undefined) motor.contextos = contextos
    // Apagado salvo que la app diga lo contrario.
    motor.computador = { activo: !!computador?.activo, apps: (computador?.apps || []).filter((a) => !appVetada(a)) }
    if (!motor.computador.activo) for (const s of motor.sesiones.values()) s.computador.detener()
    motor.proveedores.configurar({ proveedores, niveles, ia })
    if (servidor !== undefined) motor.servidor = servidor
    if (Array.isArray(mcp)) motor.mcp = mcp
    // Se comprueba qué modelos ofrece hoy cada proveedor, sin frenar el arranque más de 6 s.
    await Promise.race([motor.proveedores.descubrir().catch(() => {}), new Promise((r) => setTimeout(r, 6000).unref())])
    setImmediate(() => programadas.revisar())
    if (motor.proveedores.medidaVieja()) motor.proveedores.medir({ soloGratis: true }).catch((e) => motor.log('medir: ' + e.message))
    return { proveedores: motor.proveedores.vista(), modelos: motor.proveedores.modelos() }
  },
  'servidor.pedir': (p) => pedirServidor(motor.servidor, p),
  decidir: ({ texto }) => decisor.decidir(String(texto || '').slice(0, 4000)),
  'cuotas.vista': () => motor.proveedores.cuotas.vista(),
  'proveedores.vista': () => ({ proveedores: motor.proveedores.vista(), modelos: motor.proveedores.modelos(), niveles: motor.proveedores.niveles }),
  'proveedor.probar': ({ proveedor, modelo }) => motor.proveedores.probar(proveedor, { modelo }),
  'mcp.probar': ({ servidor }) => probarMcp(servidor),
  'capacidad.vista': ({ modelo, privado }) => vistaCapacidad(motor.proveedores, String(modelo || 'auto'), !!privado),
  'modelos.medir': ({ ver }) => (ver ? { filas: motor.proveedores.medidas() } : motor.proveedores.medir()),
  'proyecto.arbol': ({ carpeta: c }) => ({ archivos: arbol(carpetaValida(c)) }),
  'proyecto.leer': ({ carpeta: c, ruta }) => leer(carpetaValida(c), ruta),
  'proyecto.agentes': ({ carpeta: c }) => {
    const { agentes, skills } = agentesYSkills(carpetaValida(c))
    return { agentes: agentes.map(({ nombre, descripcion, ruta }) => ({ nombre, descripcion, ruta })), skills: skills.map(({ nombre, descripcion, ruta }) => ({ nombre, descripcion, ruta })) }
  },
  'sesion.crear': async ({ carpeta: c, modelo, esfuerzo, modo, cliente, privado, sinCensura, computador, empleado }) => {
    if (sinCensura) {
      const p = await pedirPermiso(motor.servidor, { proveedor: 'otro', modelo: 'sin-censura', sinCensura: true })
      if (!p.permitido) throw new Error(p.motivo || '«Sin censura» no está habilitado para ti')
      modo = 'preguntar'
    }
const id = crearSesion({ carpeta: c, modelo, esfuerzo, modo, cliente, privado, sinCensura, computador })
    if (empleado) sesion(id).empleado = empleados.obtener(empleado)
    return { id, ...motor.historial.sesion(id) }
  },
  'sesion.abrir': ({ id }) => {
    const s = sesion(id)
    return { sesion: motor.historial.sesion(id), eventos: motor.historial.eventos(id), ocupada: s.ocupada, cambios: motor.resumenCambios(id), pendientes: [...s.pendientes.entries()].map(([peticion, p]) => ({ ...p.pedido, peticion })) }
  },
  'sesion.lista': ({ carpeta: c } = {}) => ({ sesiones: motor.historial.sesiones(c).map(({ sdk, ...r }) => r) }),
  'sesion.enviar': ({ id, texto, menciones, adjuntos }) => { sesion(id).enviar({ texto, menciones, adjuntos }); return { aceptado: true } },
  'sesion.rehacer': ({ id, desde, texto }) => {
    const s = sesion(id)
    if (s.ocupada) throw new Error('La conversación ya está trabajando')
    Promise.resolve().then(() => s.rehacer({ desde, texto })).catch((e) => s.emitir({ tipo: 'error', texto: String(e.message || e) }))
    return { aceptado: true }
  },
  'sesion.ajustar': ({ id, modelo, esfuerzo, modo, computador }) => sesion(id).ajustar({ modelo, esfuerzo, modo, computador }),
  'computador.estado': async () => ({ ...(await new Computador().ejecutor.pedir('estado').catch((e) => ({ error: String(e.message || e) }))), ...motor.computador }),
  'computador.apps': async () => ({ apps: (await new Computador().ejecutor.pedir('apps')).apps.filter((a) => !appVetada(a.id)) }),
  'computador.detener': () => { for (const s of motor.sesiones.values()) s.computador.detener(); return {} },
  'sesion.cancelar': ({ id }) => ({ cancelado: sesion(id).cancelar() }),
  'sesion.responder': ({ id, peticion, decision, respuestas, nota }) => { sesion(id).responder({ peticion, decision, respuestas, nota }); return {} },
  'sesion.borrar': ({ id }) => { motor.sesiones.get(id)?.cancelar(); motor.sesiones.delete(id); motor.historial.borrarSesion(id); return {} },
  'cambios.lista': ({ id }) => ({ cambios: motor.resumenCambios(id) }),
  'cambios.revertir': ({ id, ruta }) => {
    const s = motor.historial.sesion(id)
    const c = motor.historial.cambios(id).find((x) => x.ruta === ruta)
    if (!c || !dentro(s.carpeta, ruta)) throw new Error('Ese cambio no está pendiente')
    revertir(s.carpeta, c)
    motor.historial.cerrarCambio(id, ruta, 'revertido')
    motor.historial.registrar(id, s.carpeta, 'revertir', { ruta }, 'hecho')
    return { cambios: motor.resumenCambios(id) }
  },
  'cambios.aceptar': ({ id, ruta }) => {
    const rutas = ruta ? [ruta] : motor.historial.cambios(id).map((c) => c.ruta)
    for (const r of rutas) motor.historial.cerrarCambio(id, r, 'aceptado')
    return { cambios: motor.resumenCambios(id) }
  },
  'sesion.renombrar': ({ id, titulo }) => { const t = String(titulo || '').trim().slice(0, 90); if (t) { motor.historial.ponerTitulo(id, t); const s = motor.sesiones.get(id); if (s) s.titulo = t } return {} },
  'sesion.fijar': ({ id, fijada }) => { motor.historial.fijar(id, fijada); return {} },
  // Una conversación de voz queda guardada como cualquier otra.
  'sesion.anotar': ({ id, mensajes = [], cliente }) => {
    if (!mensajes.length) return {}
    const sid = id && motor.historial.sesion(id) ? id : crearSesion({ cliente })
    const s = sesion(sid)
    if (!s.titulo) { s.titulo = `Voz · ${String(mensajes[0].texto).slice(0, 50)}`; s.guardar() }
    for (const m of mensajes) s.emitir(m.de === 'yo' ? { tipo: 'usuario', texto: String(m.texto), menciones: [] } : { tipo: 'texto', id: crypto.randomUUID(), texto: String(m.texto), modelo: 'Voz' })
    s.emitir({ tipo: 'listo' }, false)
    return { id: sid }
  },
  'biblioteca.arbol': () => ({ nodos: bib.arbol(motor.contextos), raiz: motor.contextos }),
  'biblioteca.leer': ({ ruta }) => bib.leer(motor.contextos, ruta),
  'biblioteca.guardar': ({ ruta, texto }) => bib.guardar(motor.contextos, ruta, texto),
  'biblioteca.crear': (p) => bib.crear(motor.contextos, p),
  'biblioteca.renombrar': ({ ruta, nombre }) => bib.renombrar(motor.contextos, ruta, nombre),
  'biblioteca.mover': ({ ruta, carpeta: c }) => bib.mover(motor.contextos, ruta, c),
  'biblioteca.borrar': ({ ruta }) => bib.borrar(motor.contextos, ruta),
  'biblioteca.importar': ({ origen }) => importar(motor.contextos, origen),
  'biblioteca.buscar': ({ q }) => ({ resultados: bib.buscar(motor.contextos, q) }),
  'empleado.guardar': ({ def, rutinas }) => {
    const e = empleados.guardar(def || {})
    // Las rutinas que la persona definió al contratarlo; las que él se programa solo se conservan.
    if (Array.isArray(rutinas)) {
      for (const t of programadas.lista.filter((x) => x.empleado === e.id && x.creadaPor !== 'empleado')) programadas.borrar(t.id)
      for (const r of rutinas) programadas.guardar({ ...r, id: undefined, empleado: e.id, creadaPor: 'persona', activa: r.activa !== false && !e.pausado })
    }
    return { empleado: e, rutinas: programadas.vista().filter((x) => x.empleado === e.id) }
  },
  'avisos.estado': () => avisos.estado(),
  'avisos.configurar': (m) => avisos.configurar({ activo: m.activo, detalle: m.detalle, nuevoTema: m.nuevoTema }),
  'avisos.probar': async () => { const r = await avisos.enviar({ prueba: true }); if (!r.ok) throw new Error('No se pudo enviar: ' + r.motivo); return r },
  'empleado.estado': ({ id }) => ({ empleado: empleados.obtener(id), rutinas: programadas.vista().filter((x) => x.empleado === id) }),
  'empleado.borrar': ({ id }) => { for (const t of programadas.lista.filter((x) => x.empleado === id)) programadas.borrar(t.id); empleados.borrar(id); return { ok: true } },
  'empleado.pausar': ({ id, pausado }) => {
    const e = empleados.obtener(id); if (!e) throw new Error('No existe ese empleado')
    empleados.guardar({ ...e, pausado: !!pausado })
    for (const t of programadas.lista.filter((x) => x.empleado === id)) programadas.guardar({ ...t, activa: !pausado && t.activa !== false })
    return { rutinas: programadas.vista().filter((x) => x.empleado === id) }
  },
  'empleado.aprobarRutina': ({ id }) => { const t = programadas.lista.find((x) => x.id === id); if (!t) throw new Error('No existe esa rutina'); programadas.guardar({ ...t, activa: true }); return { ok: true } },
  'empleado.latir': ({ id, instruccion }) => {
    const e = empleados.obtener(id); if (!e) throw new Error('No existe ese empleado')
    const t = programadas.guardar({ id: `latido-${id}`, nombre: `Revisión de ${e.nombre}`, instruccion: instruccion || LATIDO, cadencia: 'una', hora: '00:00', fecha: '2999-01-01', empleado: id, creadaPor: 'persona', activa: false })
    programadas.correr(t.id).catch((x) => motor.log('latido: ' + x.message)); return { ok: true }
  },
  'mcp.iniciarSesion': async ({ nombre, url }) => { const r = await iniciarSesionMcp({ url }); escribir({ tipo: 'evento', sesion: null, e: { tipo: 'mcp.token', nombre, valor: `${r.tipo} ${r.token}` } }); return { ok: true, expira: r.expira } },
  'directorio.skills': async ({ q }) => ({ skills: await buscarSkills(String(q || '').slice(0, 80)) }),
  'directorio.skillTexto': async (a) => ({ texto: await traerSkill(a) }),
  'directorio.mcp': async ({ q }) => ({ servidores: await buscarMcp(String(q || '').slice(0, 80)) }),
  'skills.lista': () => ({ skills: motor.contextos ? listarSkills(motor.contextos) : [] }),
  'skills.guardar': ({ id, texto }) => { if (!motor.contextos) throw new Error('La Biblioteca aún no está lista'); guardarSkill(motor.contextos, id, texto); return { skills: listarSkills(motor.contextos) } },
  'skills.leer': ({ id }) => { const t = leerBib(motor.contextos, rutaSkill(id)); return { texto: t.existe ? t.texto : '' } },
  'programadas.lista': () => ({ tareas: programadas.vista() }),
  'programadas.guardar': ({ tarea }) => { programadas.guardar(tarea || {}); return { tareas: programadas.vista() } },
  'programadas.borrar': ({ id }) => { programadas.borrar(id); return { tareas: programadas.vista() } },
  'programadas.correr': ({ id }) => { programadas.correr(id).catch((e) => motor.log('programada: ' + e.message)); return { tareas: programadas.vista() } },
  'artefactos.lista': () => ({ artefactos: artefactos() }),
  'cuentas.estado': async () => { const [claude, chatgpt] = await Promise.all([estadoClaude(), estadoChatGPT()]); return { claude, chatgpt } },
  'terminal.cancelar': ({ id, ejecucion }) => ({ cancelado: sesion(id).terminal.cancelar(ejecucion) }),
  'reglas.lista': ({ carpeta: c }) => ({ reglas: motor.historial.reglas(c) }),
  'reglas.quitar': ({ carpeta: c, clave }) => { motor.historial.quitarRegla(c, clave); return {} },
  'registro.lista': ({ limite }) => ({ registro: motor.historial.registro(limite) }),
}

const rl = readline.createInterface({ input: process.stdin })
rl.on('line', async (linea) => {
  let m
  try { m = JSON.parse(linea) } catch { return escribir({ tipo: 'respuesta', rid: null, ok: false, error: 'JSON inválido' }) }
  const fn = Object.hasOwn(comandos, m.tipo) ? comandos[m.tipo] : null
  if (!fn) return escribir({ tipo: 'respuesta', rid: m.rid ?? null, ok: false, error: `Comando desconocido: ${String(m.tipo).slice(0, 40)}` })
  try {
    const datos = await fn(m)
    escribir({ tipo: 'respuesta', rid: m.rid ?? null, ok: true, datos })
  } catch (e) {
    escribir({ tipo: 'respuesta', rid: m.rid ?? null, ok: false, error: String(e.message || e) })
  }
})
rl.on('close', () => { decisor.detener(); motor.proveedores.detenerPasarela(); for (const s of motor.sesiones.values()) s.cancelar(); process.exit(0) })
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { decisor.detener(); motor.proveedores.detenerPasarela(); process.exit(0) })
process.on('uncaughtException', (e) => motor.log('error: ' + (e.stack || e)))
process.on('unhandledRejection', (e) => motor.log('promesa: ' + (e?.stack || e)))
escribir({ tipo: 'evento', sesion: null, e: { tipo: 'motor.listo', version: VERSION } })
setInterval(() => { if (motor.contextos !== undefined) programadas.revisar() }, 30000).unref()
