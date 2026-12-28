// Una conversación con carpeta de proyecto. Cada turno es una llamada a query() del Agent SDK que
// retoma la sesión anterior (resume): así cambiar de modelo, de proveedor o de modo es inmediato
// y el respaldo («Unlimited AI») puede repetir el turno con el siguiente modelo de la cadena.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { query } from '@anthropic-ai/claude-agent-sdk'
import { dentro, rutasDe, propuesta, agentesYSkills } from './proyecto.mjs'
import { Terminal, NOMBRE_TERMINAL, entornoLimpio } from './terminal.mjs'
import { paraSdk, nombreSeguro } from './mcp.mjs'
import { partir, bonito } from './proveedores.mjs'
import { esPrivado } from './privado.mjs'
import { unidades } from './enrutador.mjs'
import { pedirPermiso, reportar } from './servidor.mjs'
import { servidorBiblioteca, leer as leerDoc, nombreSeguro as nombreDoc } from './biblioteca.mjs'
import { servidorWeb } from './web.mjs'
import { recordar, rutaMemoria } from './memoria.mjs'
import { binario, turnoCodex } from './cuentas.mjs'
import { herramientas, NOMBRES, pedirModelo, PIDE_AGENTE, usar } from './directo.mjs'
import { servidorEquipo, INSTRUCCIONES_EQUIPO } from './equipo.mjs'
import { servidorEmpleado, promptEmpleado, promptSinHerramientas, ejecutarAcciones } from './empleados.mjs'
import { anotarLimiteClaude, fuente } from './capacidad.mjs'
import { Computador, NOMBRE_COMPUTADOR, delicada, motivo as motivoComputador } from './computador.mjs'

/** Los errores del SDK nombran marcas: al usuario le llegan neutros. */
const SIN_SALDO = /\b402\b|credits? are depleted|insufficient.{0,20}(credit|quota|balance)|payment.?required/i
export const neutro = (t) => SIN_SALDO.test(String(t ?? '')) ? 'esa cuenta no tiene créditos o saldo (revísalo en la página del proveedor)' : String(t ?? '').replace(/Claude( Code)?/g, 'el asistente').replace(/Anthropic/g, 'proveedor')

const LIBRES = ['mcp__biblioteca__buscar', 'mcp__biblioteca__leer', 'mcp__web__buscar', 'mcp__equipo__delegar', 'mcp__equipo__capacidad',
  ...['empresa_estado', 'programar', 'rutinas', 'pausar_rutina', 'memoria', 'avisar', 'crear_tarea', 'segunda_opinion'].map((x) => `mcp__empleado__${x}`)]
const mundoDe = (prov) => (prov === 'claude-cuenta' ? 'cc:' : prov === 'chatgpt-cuenta' ? 'cx:' : '')
const LECTURA = ['Read', 'Glob', 'Grep', 'TodoWrite', 'TaskCreate', 'TaskUpdate', 'TaskList', 'AskUserQuestion']
const ESCRITURA = ['Write', 'Edit', 'NotebookEdit']
const SIN_PREGUNTAR = new Set(['Read', 'Glob', 'Grep', 'TodoWrite', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet', 'Agent', 'Task'])
const ERRORES_DE_PROVEEDOR = new Set(['authentication_failed', 'billing_error', 'rate_limit', 'overloaded', 'server_error', 'model_not_found', 'cloud_credential_error'])
const ESFUERZOS = new Set(['low', 'medium', 'high', 'xhigh', 'max'])
const nuevoId = () => crypto.randomUUID()

export class Sesion {
  constructor({ datos, motor }) {
    Object.assign(this, { id: datos.id, carpeta: datos.carpeta, titulo: datos.titulo, modelo: datos.modelo || 'auto', esfuerzo: datos.esfuerzo || 'medium', modo: datos.modo || 'construir', sdk: datos.sdk || null, cliente: datos.cliente || null, privado: !!datos.privado, sinCensura: !!datos.sinCensura, usaComputador: !!datos.computador, punto: datos.punto || null })
    // Conversación sin proyecto: su carpeta lleva su mismo id.
    this.libre = path.basename(String(datos.carpeta)) === datos.id
    this.motor = motor
    this.h = motor.historial
    this.pendientes = new Map()
    this.ocupada = false
    this.abortar = null
    this.tareas = []
    this.subagentes = new Map() // tool_use id → tipo
    this.vistas = new Set() // direcciones que salieron en búsquedas o escribió el usuario
    this.desatendida = false // tarea programada: nada que pida permiso se ejecuta
    this.empleado = null // definición del empleado agéntico que lleva esta conversación
    this.terminal = new Terminal({
      carpeta: this.carpeta,
      alSalida: (id, texto) => this.emitir({ tipo: 'terminal.salida', id, texto }, false),
      alSalir: (id, r) => this.emitir({ tipo: 'terminal.fin', id, ...r }),
    })
    this.appsSiempre = new Set() // permiso «siempre» por app, solo mientras viva esta conversación
    this.computador = new Computador({
      config: () => this.motor.computador || { activo: false, apps: [] },
      registrar: (accion, args, decision) => this.h.registrar(this.id, this.carpeta, `computador.${accion}`, args, decision),
    })
  }

  guardar() { this.h.guardarSesion({ id: this.id, carpeta: this.carpeta, titulo: this.titulo, modelo: this.modelo, esfuerzo: this.esfuerzo, modo: this.modo, sdk: this.sdk, cliente: this.cliente, privado: this.privado, sinCensura: this.sinCensura, computador: this.usaComputador }) }

  emitir(e, guardar = true) {
    if (guardar) this.h.evento(this.id, e)
    this.motor.enviar({ tipo: 'evento', sesion: this.id, e })
  }

  ajustar({ modelo, esfuerzo, modo, computador }) {
    if (computador !== undefined) {
      this.usaComputador = !!computador && !this.sinCensura
      // La pantalla puede mostrar cualquier cosa: con el computador, la conversación es privada.
      if (this.usaComputador) this.privado = true
    }
    if (modelo) this.modelo = modelo
    if (esfuerzo && ESFUERZOS.has(esfuerzo)) this.esfuerzo = esfuerzo
    if (modo && ['preguntar', 'construir', 'planear'].includes(modo)) this.modo = this.sinCensura ? 'preguntar' : modo
    this.guardar()
    return { modelo: this.modelo, esfuerzo: this.esfuerzo, modo: this.modo, computador: this.usaComputador, privado: this.privado }
  }

  // ---------- Turno ----------

  /** Edita (o repite) el mensaje k del usuario: borra desde ahí y vuelve a responder. */
  rehacer({ desde, texto }) {
    if (this.ocupada) throw new Error('La conversación ya está trabajando')
    const e = this.h.cortar(this.id, Number(desde))
    if (!e) throw new Error('Ese mensaje ya no está')
    // El modelo vuelve al punto anterior a ese mensaje (o empieza de cero si era el primero).
    this.sdk = e.antes?.punto ? e.antes.sdk : null
    this.punto = e.antes?.punto || null
    this.h.ponerPunto(this.id, this.sdk, this.punto)
    this.ramificar = !!this.punto
    return this.enviar({ texto: texto ?? e.texto, menciones: e.menciones || [], adjuntos: e.adjuntos || [] })
  }

  async enviar({ texto, menciones = [], adjuntos = [] }) {
    if (this.ocupada) throw new Error('La conversación ya está trabajando')
    if (!texto?.trim() && !adjuntos.length) throw new Error('Mensaje vacío')
    texto = texto?.trim() || 'Revisa lo adjunto.'
    const primero = !this.titulo
    if (primero) { this.titulo = texto.replace(/\s+/g, ' ').slice(0, 60); this.guardar() }
    adjuntos = adjuntos.slice(0, 10).map((a) => ({ nombre: String(a.nombre || 'archivo').slice(0, 120), tipo: String(a.tipo || ''), ...(a.texto != null ? { texto: String(a.texto).slice(0, 120000) } : {}), ...(a.imagen ? { imagen: String(a.imagen) } : {}) }))
    this.emitir({ tipo: 'usuario', texto, menciones, adjuntos, antes: { sdk: this.sdk, punto: this.punto } })
    this.ocupada = true
    for (const u of texto.match(/https?:\/\/[^\s)>\]"']+/g) || []) this.vistas.add(u.replace(/[.,;]+$/, ''))
    let respuesta = '', usado = null
    this.alTexto = (t) => { respuesta += t }
    try {
      const ctx = agentesYSkills(this.carpeta)
      // Orquestador: si hay agentes del proyecto que encajan y no se mencionó ninguno, propone y espera.
      if (!menciones.some((m) => m.tipo === 'agente') && ctx.agentes.length) {
        const sugeridos = orquestar(texto, ctx.agentes)
        if (sugeridos.length) {
          const r = await this.esperar({ tipo: 'propuesta', agentes: sugeridos.map((a) => ({ nombre: a.nombre, descripcion: a.descripcion })), texto: 'Para esto propongo activar' })
          if (r.decision === 'activar') { const elegidos = r.respuestas?.agentes || sugeridos.map((a) => a.nombre); menciones = [...menciones, ...elegidos.filter((n) => sugeridos.some((a) => a.nombre === n)).map((nombre) => ({ tipo: 'agente', nombre }))] }
        }
      }
      let prompt = this.componer(texto, menciones, ctx)
      for (const a of adjuntos) if (a.texto != null) prompt += `\n\n<archivo nombre="${a.nombre.replace(/"/g, "'")}">\n${a.texto}\n</archivo>`
      this.imagenes = adjuntos.filter((a) => /^data:image\/(png|jpeg|gif|webp);base64,/.test(a.imagen || ''))
      // Si el mensaje trae datos privados, la conversación queda privada para siempre (su historial viaja con ella).
      if (!this.privado && esPrivado(prompt)) { this.privado = true; this.guardar(); this.emitir({ tipo: 'privado', motivo: 'El mensaje trae datos privados: desde ahora solo modelos aptos.' }) }
      const p = this.motor.proveedores
      let cadena = p.cadena(this.modelo, { plan: this.modo === 'planear', modo: this.modo, texto, privado: this.privado })
      if (this.imagenes.length) { const ven = new Set(p.modelos().filter((m) => m.vision).map((m) => m.ref)); const c = cadena.filter((r) => ven.has(r)); cadena = c.length ? c : [...ven].slice(0, 3) }
      if (!cadena.length) throw new Error(this.privado && p.modelos().length ? 'Datos privados: ningún modelo conectado es apto. Conecta un modelo propio o uno de pago sin entrenamiento.' : 'No hay modelos conectados. Abre Ajustes › Modelos y conecta un proveedor.')
      let motivo = null, intentos = 0
      for (let i = 0; i < cadena.length; i++) {
        const ref = cadena[i]
        const { prov, modelo } = partir(ref)
        const ultimo = i === cadena.length - 1
        let salto = p.cuotas.motivo(prov)
        if (!salto) {
          const permiso = await pedirPermiso(this.motor.servidor, { proveedor: prov, modelo, privado: this.privado, sinCensura: this.sinCensura })
          if (!permiso.permitido) salto = permiso.motivo || 'el servidor no lo permite'
        }
        if (salto) {
          motivo = salto
          if (ultimo) this.emitir({ tipo: 'error', texto: salto })
          continue
        }
        this.emitir({ tipo: 'modelo', ref, nombre: bonito(modelo), proveedor: p.vista().find((x) => x.id === prov)?.nombre, respaldo: intentos++ > 0 || i > 0, motivo })
        p.cuotas.contar(prov)
        const t0 = Date.now()
        const ligero = this.esLigero(prov, texto, menciones, adjuntos)
        const r = mundoDe(prov) === 'cx:' ? await this.turnoChatGPT(prompt, ref) : ligero ? await this.turnoLigero(prompt, ref) : await this.turno(prompt, ref, ctx)
        if (r.ok) usado = ref
        if (!r.ok && SIN_SALDO.test(r.error || '')) p.cuotas.pausar(prov, 30 * 60000, 'sin créditos en esa cuenta')
        else if (!r.ok && /429|rate.?limit/i.test(r.error || '')) p.cuotas.pausar(prov)
        p.cuotas.sumar(prov, unidades(prov, r.uso?.entrada || 0, r.uso?.salida || 0))
        await reportar(this.motor.servidor, {
          claveExterna: `${this.id}:${t0}:${i}`, sesionId: this.id, titulo: this.titulo || '', proveedor: prov, modelo,
          entrada: r.uso?.entrada || 0, salida: r.uso?.salida || 0, costoUsd: r.uso?.costo ?? null, ms: Date.now() - t0,
          estado: r.cancelado ? 'cancelada' : r.ok ? 'ok' : 'error', error: r.ok ? null : (r.error || '').slice(0, 2000) || null,
          privado: this.privado, unidades: unidades(prov, r.uso?.entrada || 0, r.uso?.salida || 0),
        }, this.motor.log)
        if (r.ok && primero) this.titular(this.refAuxiliar(ref), texto).catch(() => {})
        if (r.ok || r.producido || r.cancelado || ultimo) {
          if (!r.ok && !r.cancelado) this.emitir({ tipo: 'error', texto: neutro(r.error) || 'El modelo no respondió' })
          break
        }
        motivo = neutro(r.error)
      }
    } catch (e) {
      this.emitir({ tipo: 'error', texto: String(e.message || e) })
    } finally {
      this.ocupada = false
      this.abortar = null
      this.emitir({ tipo: 'listo' }, false)
    }
    if (usado && respuesta) this.memorizar(this.refAuxiliar(usado), texto, respuesta).catch((e) => this.motor.log('memoria: ' + (e.message || e)))
  }

  /** Modelo para tareas chicas (título, memoria). Con una cuenta personal, el primero de «Auto». */
  refAuxiliar(ref) {
    if (!mundoDe(partir(ref).prov)) return ref
    const p = this.motor.proveedores
    return p.cadena('auto', { privado: this.privado }).find((r) => !p.cuotas.motivo(partir(r).prov)) || null
  }

  async preguntar(ref, contenido, max = 800) {
    const r = await this.motor.proveedores.ruta(ref, { privado: this.privado })
    const res = await fetch(`${r.base}/v1/messages`, {
      method: 'POST', signal: AbortSignal.timeout(45000),
      headers: { 'content-type': 'application/json', 'anthropic-version': '2023-06-01', ...(r.anthropic ? { 'x-api-key': r.token } : { authorization: `Bearer ${r.token}` }) },
      body: JSON.stringify({ model: r.modelo, max_tokens: max, messages: [{ role: 'user', content: contenido }] }),
    })
    if (!res.ok) return ''
    const j = await res.json()
    return (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim()
  }

  /** Lo privado no se memoriza: la memoria viaja después en conversaciones que pueden usar modelos gratuitos. */
  async memorizar(ref, usuario, respuesta) {
    if (!ref || this.motor.memoria === false || this.privado || this.sinCensura || this.desatendida) return
    const r = await recordar({ contextos: this.motor.contextos, cliente: this.cliente, usuario, respuesta, preguntar: (p) => this.preguntar(ref, p) })
    if (r) this.emitir({ tipo: 'memoria', ...r })
  }

  /** Lo conversado hasta antes del mensaje actual, para un modelo que no lo tiene guardado de su lado. */
  previo() {
    const ev = this.h.eventos(this.id)
    const ultimo = ev.map((e) => e.tipo).lastIndexOf('usuario')
    const t = ev.slice(0, Math.max(0, ultimo)).filter((e) => e.tipo === 'usuario' || e.tipo === 'texto')
      .map((e) => `${e.tipo === 'usuario' ? 'Usuario' : 'Asistente'}: ${e.texto}`).join('\n\n')
    return t ? `<conversacion_previa>\n${t.slice(-24000)}\n</conversacion_previa>\n\n` : ''
  }

  /** Chat sin proyecto y sin trabajo de archivos: vía directa. */
  esLigero(prov, texto, menciones, adjuntos) {
    const p = this.motor.proveedores
    return this.libre && !mundoDe(prov) && p.compatible(prov) && this.modo !== 'planear' &&
      !menciones.length && !PIDE_AGENTE.test(texto) &&
      !(this.computador.config().activo && /\b(abre|haz clic|pantalla|computador|aplicaci[oó]n)\b/i.test(texto)) &&
      !(this.motor.mcp || []).some((m) => texto.toLowerCase().includes(String(m.nombre).toLowerCase()))
  }

  async turnoLigero(prompt, ref) {
    const estado = { ok: false, producido: false, error: null, cancelado: false, lento: false }
    const abort = new AbortController()
    this.abortar = () => { estado.cancelado = true; abort.abort() }
    const t0 = Date.now(), p = this.motor.proveedores, { prov, modelo } = partir(ref), nombre = bonito(modelo)
    const conWeb = !this.privado && !this.sinCensura
    const tools = herramientas({ web: conWeb, biblioteca: !!this.motor.contextos && !this.sinCensura, escribe: this.modo !== 'preguntar' })
    const ev = this.h.eventos(this.id)
    const hasta = ev.map((e) => e.tipo).lastIndexOf('usuario')
    const historia = ev.slice(0, Math.max(0, hasta)).filter((e) => e.tipo === 'usuario' || e.tipo === 'texto').slice(-16)
      .map((e) => ({ role: e.tipo === 'usuario' ? 'user' : 'assistant', content: String(e.texto).slice(0, 12000) }))
    const imagenes = (this.imagenes || []).map((a) => ({ type: 'image_url', image_url: { url: a.imagen } }))
    const mensajes = [{ role: 'system', content: this.instrucciones({ ligero: true, conWeb }) }, ...historia,
      { role: 'user', content: imagenes.length ? [{ type: 'text', text: prompt }, ...imagenes] : prompt }]
    let entrada = 0, salida = 0
    try {
      const { base, llave } = p.directo(ref, { privado: this.privado })
      for (let vuelta = 0; vuelta < 6; vuelta++) {
        const id = `d-${t0}-${vuelta}`, p0 = Date.now()
        let pensado = ''
        const r = await pedirModelo({
          base, llave, modelo, mensajes, tools: vuelta < 5 ? tools : [], senal: abort.signal,
          extra: prov === 'openrouter' && this.esfuerzo !== 'high' && this.esfuerzo !== 'max' ? { reasoning: { effort: 'low' } } : {},
          alDelta: (d) => { estado.producido = true; this.emitir({ tipo: 'delta', id, texto: d }, false) },
          alPensar: (d) => { pensado += d; this.emitir({ tipo: 'pensando', id, texto: d }, false) },
        })
        // Cierra el «Pensando…» con lo que pensó y cuánto tardó.
        if (pensado) this.emitir({ tipo: 'pensamiento', id, texto: pensado, ms: Date.now() - p0 })
        if (vuelta === 0) p.anotarVelocidad(ref, r.primeraMs)
        entrada += r.uso?.prompt_tokens || 0; salida += r.uso?.completion_tokens || 0
        if (r.texto) { this.emitir({ tipo: 'texto', id, texto: r.texto, modelo: nombre }); this.alTexto?.(r.texto) }
        if (!r.llamadas.length) { estado.ok = !!r.texto; if (!r.texto) estado.error = 'El modelo no devolvió texto'; break }
        mensajes.push({ role: 'assistant', content: r.texto || null, tool_calls: r.llamadas })
        for (const c of r.llamadas) {
          let a = {}
          try { a = JSON.parse(c.function.arguments || '{}') } catch {}
          this.emitir({ tipo: 'herramienta', id: c.id, nombre: NOMBRES[c.function.name] || c.function.name, entrada: a, padre: null, agente: null })
          let res, fallo = false
          try { res = await usar(c.function.name, a, { contextos: this.motor.contextos, google: p.cuotas.motivo('google') ? null : p.google(), vistas: this.vistas }) } catch (e) { res = String(e.message || e); fallo = true }
          // Si lo leído trae datos privados, la conversación queda privada y solo sigue un modelo apto.
          if (c.function.name === 'biblioteca_leer' && !this.privado && esPrivado(res)) {
            this.privado = true; this.guardar(); this.emitir({ tipo: 'privado', motivo: 'La página trae datos privados: desde ahora solo modelos aptos.' })
            if (!p.aptoPrivado(ref)) res = 'Esa página tiene datos privados y este modelo no puede verla.'
          }
          this.emitir({ tipo: 'resultado', id: c.id, error: fallo, texto: res.slice(0, 4000) })
          mensajes.push({ role: 'tool', tool_call_id: c.id, content: res })
        }
      }
      const precio = p.precio(ref)
      const costo = precio ? (entrada * precio[0] + salida * precio[1]) / 1e6 : null
      estado.uso = { entrada, salida, costo }
      this.h.sumarUso(this.id, costo || 0, entrada, salida)
      const total = this.h.sesion(this.id)
      // La próxima vez que entre el agente, recibe la conversación desde el historial.
      this.sdk = null; this.punto = null; this.h.ponerPunto(this.id, null, null)
      this.emitir({ tipo: 'fin', ms: Date.now() - t0, turnos: 1, entrada, salida, costo, total: { costo: total.costo, entrada: total.entrada, salida: total.salida }, error: estado.error })
    } catch (e) {
      if (estado.cancelado) this.emitir({ tipo: 'cancelado' })
      else { estado.error = String(e.message || e).slice(0, 400); estado.lento = !!e.lento; if (e.lento) p.anotarVelocidad(ref, null) }
    }
    return estado
  }

  /** Turno con la suscripción de ChatGPT de la persona, a través de su Codex. */
  async turnoChatGPT(prompt, ref) {
    const estado = { ok: false, producido: false, error: null, cancelado: false }
    const abort = new AbortController()
    this.abortar = () => { estado.cancelado = true; abort.abort() }
    const t0 = Date.now(), { modelo } = partir(ref), textos = new Map()
    const hilo = this.sdk?.startsWith('cx:') ? this.sdk.slice(3) : null
    try {
      const r = await turnoCodex({
        hilo, modelo: modelo === 'predeterminado' ? null : modelo, carpeta: this.carpeta, esfuerzo: this.esfuerzo, senal: abort.signal,
        texto: (hilo ? '' : this.previo()) + prompt, imagenes: (this.imagenes || []).map((a) => a.imagen),
        instrucciones: this.instrucciones({ sinHerramientas: true }) + (this.empleado && this.motor.contextos ? promptSinHerramientas(this.empleado, this.motor.contextos) : ''), escribe: this.modo === 'construir',
        alDelta: (id, d) => { estado.producido = true; textos.set(id, (textos.get(id) || '') + d); this.emitir({ tipo: 'delta', id, texto: d }, false) },
        alPensar: (id, d) => this.emitir({ tipo: 'pensando', id, texto: d }, false),
      })
      this.sdk = `cx:${r.hilo}`; this.punto = null; this.h.ponerPunto(this.id, this.sdk, null)
      for (const [id, texto] of textos) { this.emitir({ tipo: 'texto', id, texto, modelo: bonito(modelo) }); this.alTexto?.(texto) }
      if (this.empleado && this.motor.contextos && this.motor.programadas) {
        const hechas = await ejecutarAcciones([...textos.values()].join('\n'), { def: this.empleado, programadas: this.motor.programadas, contextos: this.motor.contextos, proveedores: this.motor.proveedores, escribir: this.motor.escribirEvento })
        if (hechas.length) this.emitir({ tipo: 'texto', id: 'acciones', texto: '— Acciones: ' + hechas.map((x) => `${x.tipo}${x.ok ? '' : ' (falló)'}`).join(', ') })
      }
      estado.ok = textos.size > 0
      if (!estado.ok) estado.error = 'ChatGPT no devolvió texto'
      this.emitir({ tipo: 'fin', ms: Date.now() - t0, turnos: 1, entrada: 0, salida: 0, costo: null, total: this.h.sesion(this.id), error: estado.error })
    } catch (e) {
      if (estado.cancelado) this.emitir({ tipo: 'cancelado' })
      else estado.error = String(e.message || e).slice(0, 400)
    }
    return estado
  }

  /** Título corto escrito por el mismo modelo que respondió (si falla, queda el principio del mensaje). */
  async titular(ref, texto) {
    if (!ref) return
    const t = (await this.preguntar(ref, `Escribe solo un título de 2 a 6 palabras, en español, sin comillas ni punto, para una conversación que empieza así:\n\n${texto.slice(0, 800)}`))
      .split('\n')[0].replace(/^["«#*\s]+|["».*\s]+$/g, '')
    if (!t || t.length > 70) return
    this.titulo = t
    this.h.ponerTitulo(this.id, t)
    this.emitir({ tipo: 'titulo', titulo: t }, false)
  }

  componer(texto, menciones, ctx) {
    let p = texto
    const archivos = menciones.filter((m) => m.tipo === 'archivo' && dentro(this.carpeta, m.ruta)).map((m) => m.ruta)
    if (archivos.length) p += `\n\n[Archivos mencionados (léelos con Read si hace falta): ${archivos.join(', ')}]`
    for (const m of menciones.filter((m) => m.tipo === 'agente')) if (ctx.agentes.some((a) => a.nombre === m.nombre)) p += `\n\n[Usa el subagente «${m.nombre}» con la herramienta Agent (subagent_type: "${m.nombre}") para la parte que le toca.]`
    for (const m of menciones.filter((m) => m.tipo === 'skill')) {
      const s = ctx.skills.find((x) => x.nombre === m.nombre)
      if (s) p += `\n\n[Sigue las instrucciones de la skill «${s.nombre}»:]\n${s.cuerpo.slice(0, 20000)}`
    }
    return p
  }

  instrucciones({ sinHerramientas = false, ligero = false, conWeb = true } = {}) {
    let claude = ''
    for (const f of ['CLAUDE.md', 'AGENTS.md', '.claude/CLAUDE.md']) {
      const abs = path.join(this.carpeta, f)
      if (fs.existsSync(abs)) { claude += `\n\n# Instrucciones del proyecto (${f})\n` + fs.readFileSync(abs, 'utf8').slice(0, 20000) }
    }
    // Contexto del cliente y del proyecto elegidos (CONTEXTO.md), en cada turno.
    const leer = (p) => { try { return fs.readFileSync(p, 'utf8').slice(0, 8000) } catch { return '' } }
    const seguro = (n) => String(n).replace(/[\/:\\]/g, '-').trim().replace(/^\.+/, '').slice(0, 80)
    const delCliente = this.cliente && this.motor.contextos ? leer(path.join(this.motor.contextos, seguro(this.cliente), 'CONTEXTO.md')) : ''
    const delProyecto = this.carpeta ? leer(path.join(this.carpeta, 'CONTEXTO.md')) : ''
    for (const [archivo, titulo] of [['EMPRESA.md', 'La empresa'], ['PERSONAL.md', 'Cómo quiere el usuario que trabajes']]) {
      const t = this.motor.contextos ? leer(path.join(this.motor.contextos, archivo)) : ''
      if (t) claude += `\n\n# ${titulo}\n${t}`
    }
    if (delCliente) claude += `\n\n# Contexto del cliente\n${delCliente}`
    if (this.motor.contextos && this.motor.memoria !== false) {
      for (const [r, titulo] of [[rutaMemoria(null), 'Memoria sobre el usuario y la empresa'], ...(this.cliente ? [[rutaMemoria(this.cliente), 'Memoria sobre este cliente']] : [])]) {
        const t = leer(path.join(this.motor.contextos, r))
        if (t) claude += `\n\n# ${titulo}\n${t.slice(-5000)}`
      }
    }
    if (delProyecto) claude += `\n\n# Contexto del proyecto\n${delProyecto}`
    const cliente = this.cliente ? `\nCliente de este trabajo: ${this.cliente}. Mantén el contexto de ese cliente.` : ''
    const modo = { preguntar: 'Preguntar (solo responder y leer; no crees ni edites)', construir: 'Construir (puedes crear y editar)', planear: 'Planear (presenta un plan con ExitPlanMode antes de hacer nada)' }[this.modo]
    if (ligero) return `Eres el asistente de Inherent labs, el compañero de trabajo de una empresa creativa y de consultoría. No nombres proveedores ni modelos.
Hoy es ${new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.
- Responde en el idioma del usuario (por defecto español), directo: primero la respuesta. Markdown cuando ayude. Sin relleno.
- No inventes datos, cifras ni enlaces; di lo que no sabes.
- Para piezas visuales entrega un bloque \`\`\`html o \`\`\`svg completo y sin JavaScript: la app lo muestra.
${conWeb ? '- Para datos actuales usa web_buscar y cita la fuente con enlace. ' : ''}Antes de decir que no sabes algo de la empresa o un cliente, usa biblioteca_buscar.${cliente}${claude.slice(0, 14000)}`
    if (this.libre) return `Eres el asistente de Inherent labs, el compañero de trabajo de una empresa creativa y de consultoría. Preséntate así, sin nombrar proveedores ni modelos.
Hoy es ${new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.

Cómo respondes:
- En el idioma del usuario (por defecto español), directo y con criterio: primero la respuesta, después lo necesario. Sin relleno ni halagos.
- Markdown cuando ayuda: títulos cortos, listas, tablas para comparar, bloques de código con su lenguaje.
- Si algo es ambiguo y cambia el resultado, pregunta con AskUserQuestion; si no, decide, dilo y avanza.
- Di lo que no sabes. No inventes datos, cifras, citas ni enlaces.
- Para piezas visuales (una página, un diseño, un gráfico) entrega un bloque \`\`\`html o \`\`\`svg completo y autocontenido, sin JavaScript ni recursos externos: la app lo muestra en vista previa.
- Para documentos o archivos que el usuario va a guardar, créalos con Write en tu carpeta de trabajo (${this.carpeta}) y di su nombre.
- En trabajos de varios pasos, lleva la lista con TodoWrite.
${sinHerramientas ? '' : `- Para datos actuales o que no sabes, busca con mcp__web__buscar y cita las fuentes con enlaces; para abrir una dirección usa mcp__web__leer.
- La Biblioteca guarda lo que la empresa sabe: búscala con mcp__biblioteca__buscar antes de decir que no tienes información, y guarda ahí (mcp__biblioteca__guardar) lo que se deba conservar.`}
Modo actual: ${modo}.${cliente}${claude}`
    return `Trabajas dentro de la app Inherent labs como asistente de programación y de trabajo del usuario.
Responde siempre en español, claro y breve. Preséntate solo como «el asistente de Inherent labs», sin nombrar proveedores.
La carpeta del proyecto es ${this.carpeta}: no leas ni escribas fuera de ella.${this.cliente ? `\nCliente de este trabajo: ${this.cliente}. Mantén el contexto de ese cliente.` : ''}
Para comandos de shell usa la herramienta mcp__terminal__bash (no hay otra terminal). Cada comando lo aprueba el usuario.
Modo actual: ${{ preguntar: 'Preguntar (solo leer y responder; no edites)', construir: 'Construir (puedes editar con permiso)', planear: 'Planear (investiga y presenta un plan con ExitPlanMode antes de cambiar nada)' }[this.modo]}.${claude}`
  }

  async turno(prompt, ref, ctx) {
    const estado = { ok: false, producido: false, error: null, cancelado: false, textos: new Map(), pensamientos: new Map(), conDeltas: new Set() }
    const abort = new AbortController()
    this.computador.reanudar()
    this.abortar = () => { estado.cancelado = true; abort.abort(); this.computador.detener(); this.terminal.cancelarTodo(); for (const [, p] of this.pendientes) p.resolver({ decision: 'negar', cancelado: true }) }
    const t0 = Date.now()
    let ruta
    try {
      if (partir(ref).prov === 'claude-cuenta') {
        const bin = binario('claude')
        if (!bin) throw new Error('No está instalado Claude Code en este Mac')
        if (this.privado && !this.motor.proveedores.aptoPrivado(ref)) throw new Error('Datos privados: tu cuenta personal no está marcada como apta')
        ruta = { modelo: partir(ref).modelo, anthropic: true, ref, programa: bin }
      } else ruta = await this.motor.proveedores.ruta(ref, { privado: this.privado })
    } catch (e) { return { ...estado, error: String(e.message || e) } }

    const { prov } = partir(ref)
    const mundo = mundoDe(prov)
    const mio = (this.sdk || '').startsWith('cc:') ? 'cc:' : (this.sdk || '').startsWith('cx:') ? 'cx:' : ''
    const retoma = this.sdk && mio === mundo ? this.sdk.slice(mundo.length) : null
    if (!retoma) prompt = this.previo() + prompt
    // Cuenta de Claude: el programa oficial, con su propia sesión; no se le pasa ninguna llave ni dirección.
    const entorno = mundo === 'cc:' ? { ...entornoLimpio(), PATH: `${process.env.PATH || ''}:/opt/homebrew/bin:/usr/local/bin` } : {
      ...entornoLimpio(),
      ANTHROPIC_BASE_URL: ruta.base,
      ...(ruta.anthropic ? { ANTHROPIC_API_KEY: ruta.token } : { ANTHROPIC_AUTH_TOKEN: ruta.token, ANTHROPIC_API_KEY: '' }),
      ANTHROPIC_MODEL: ruta.modelo,
      ANTHROPIC_DEFAULT_OPUS_MODEL: ruta.modelo, ANTHROPIC_DEFAULT_SONNET_MODEL: ruta.modelo, ANTHROPIC_DEFAULT_HAIKU_MODEL: ruta.modelo,
      ANTHROPIC_SMALL_FAST_MODEL: ruta.modelo, CLAUDE_CODE_SUBAGENT_MODEL: ruta.modelo,
      // Configuración propia del motor: no usa ni toca la sesión de Claude Code del usuario.
      CLAUDE_CONFIG_DIR: path.join(this.motor.carpeta, 'agente'),
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_TELEMETRY: '1', DISABLE_ERROR_REPORTING: '1', DISABLE_AUTOUPDATER: '1',
      CLAUDE_CODE_DISABLE_TERMINAL_TITLE: '1', CLAUDE_CODE_MAX_RETRIES: '1', MAX_THINKING_TOKENS: this.esfuerzo === 'low' ? '0' : undefined,
    }
    for (const k of Object.keys(entorno)) if (entorno[k] === undefined) delete entorno[k]

    if (this.sinCensura) this.modo = 'preguntar' // sin herramientas que editen, envíen o publiquen
    const apto = this.motor.proveedores.aptoPrivado(ref)
    const conWeb = !this.privado && !this.sinCensura
    const herramientas = [...LECTURA, ...(this.modo === 'preguntar' ? [] : [...ESCRITURA, ...(this.libre ? [] : ['Agent', 'Task'])]), ...(this.modo === 'planear' ? ['ExitPlanMode'] : [])]
    const agentes = {}
    for (const a of ctx.agentes) agentes[a.nombre] = { description: a.descripcion || a.nombre, prompt: a.prompt || a.descripcion, ...(a.herramientas ? { tools: a.herramientas.map((t) => (t === 'Bash' ? NOMBRE_TERMINAL : t)) } : {}) }
    // Privado: sin conexiones remotas. Sin censura: sin conexiones ni terminal.
    const conexiones = this.sinCensura ? [] : this.motor.mcp.filter((x) => !this.privado || x.tipo !== 'http')
    const conComputador = this.usaComputador && this.modo === 'construir' && this.motor.computador?.activo
    const mcpServers = { ...(this.motor.contextos && !this.sinCensura ? { biblioteca: servidorBiblioteca(this.motor.contextos) } : {}),
      ...(conWeb ? { web: servidorWeb({ google: () => this.motor.proveedores.google(), vistas: this.vistas }) } : {}), ...paraSdk(conexiones), ...(this.modo === 'preguntar' ? {} : { terminal: this.terminal.servidor() }), ...(conComputador ? { computador: this.computador.servidor() } : {}),
      // Con la cuenta de Claude, coordina a los modelos de apoyo.
      ...(mundo === 'cc:' && !this.sinCensura ? { equipo: servidorEquipo({ proveedores: this.motor.proveedores, privado: () => this.privado }) } : {}),
      ...(this.empleado && this.motor.contextos && this.motor.programadas ? { empleado: servidorEmpleado({ def: this.empleado, programadas: this.motor.programadas, contextos: this.motor.contextos, proveedores: this.motor.proveedores, escribir: this.motor.escribirEvento }) } : {}) }
    const conEquipo = (!!mcpServers.equipo ? INSTRUCCIONES_EQUIPO((await fuente('claude-cuenta', this.motor.proveedores)).detalle) : '') + (this.empleado && this.motor.contextos ? promptEmpleado(this.empleado, this.motor.contextos) : '')

    // Entrada en streaming (lo pide canUseTool): un mensaje y se mantiene abierta hasta el resultado.
    let fin
    const terminado = new Promise((r) => (fin = r))
    const imagenes = (this.imagenes || []).map((a) => { const [cab, data] = a.imagen.split(','); return { type: 'image', source: { type: 'base64', media_type: cab.slice(5).split(';')[0], data } } })
    async function* entrada() {
      yield { type: 'user', message: { role: 'user', content: imagenes.length ? [...imagenes, { type: 'text', text: prompt }] : prompt }, parent_tool_use_id: null, session_id: '' }
      await terminado
    }
    abort.signal.addEventListener('abort', () => fin())
    let q
    try {
      q = query({
        prompt: entrada(),
        options: {
          model: ruta.modelo, cwd: this.carpeta, ...(ruta.programa ? { pathToClaudeCodeExecutable: ruta.programa } : {}), tools: herramientas, settingSources: [], mcpServers,
          agents: Object.keys(agentes).length ? agentes : undefined,
          permissionMode: this.modo === 'planear' ? 'plan' : 'default',
          systemPrompt: this.libre ? this.instrucciones() + conEquipo : { type: 'preset', preset: 'claude_code', append: this.instrucciones() + conEquipo },
          ...(this.ramificar && this.punto && retoma ? { resumeSessionAt: this.punto, forkSession: true } : {}),
          includePartialMessages: true, abortController: abort, env: entorno, maxTurns: 60,
          effort: ruta.anthropic || ruta.ref.startsWith('inherent:') ? this.esfuerzo : undefined,
          resume: retoma || undefined,
          canUseTool: (n, entrada, op) => this.permiso(n, entrada, op),
          // Un archivo con datos privados no se le lee a un modelo que no es apto.
          hooks: apto || !ruta.base ? undefined : { PreToolUse: [{ hooks: [(i) => this.guardaPrivada(i)] }] },
          stderr: (s) => this.motor.log('sdk: ' + s.slice(0, 300)),
        },
      })
      estado.mundo = mundo
      for await (const m of q) {
        this.mensaje(m, estado, ref, t0)
        if (m.type === 'result') fin()
      }
    } catch (e) {
      if (!estado.cancelado) estado.error = estado.error || String(e.message || e).slice(0, 400)
    } finally {
      fin()
      this.terminal.cancelarTodo()
    }
    if (estado.ok) { this.ramificar = false; if (estado.punto) { this.punto = estado.punto; this.h.ponerPunto(this.id, this.sdk, this.punto) } }
    if (estado.cancelado) this.emitir({ tipo: 'cancelado' })
    return estado
  }

  mensaje(m, estado, ref, t0) {
    const etiqueta = (padre) => (padre ? this.subagentes.get(padre) || 'Subagente' : null)
    switch (m.type) {
      case 'rate_limit_event':
        if (ref.startsWith('claude-cuenta:')) anotarLimiteClaude(this.motor.proveedores.carpeta, m.rate_limit_info)
        break
      case 'system':
        if (m.subtype === 'init') {
          if (m.session_id && estado.mundo + m.session_id !== this.sdk) { this.sdk = estado.mundo + m.session_id; this.guardar() }
          const mcp = (m.mcp_servers || []).filter((s) => !['terminal', 'computador', 'biblioteca', 'web', 'equipo'].includes(s.name))
          if (mcp.length) this.emitir({ tipo: 'mcp', servidores: mcp.map((s) => ({ nombre: s.name, estado: s.status })) }, false)
        }
        break
      case 'stream_event': {
        const ev = m.event, id = m.parent_tool_use_id ? `${m.parent_tool_use_id}:${m.uuid}` : null
        if (ev.type === 'message_start') estado.actual = ev.message?.id
        if (ev.type === 'content_block_delta') {
          const mid = estado.actual || id
          if (ev.delta.type === 'text_delta') {
            estado.producido = true; estado.conDeltas.add(mid)
            this.emitir({ tipo: 'delta', id: mid, texto: ev.delta.text, agente: etiqueta(m.parent_tool_use_id) }, false)
          } else if (ev.delta.type === 'thinking_delta') {
            estado.conDeltas.add(mid)
            this.emitir({ tipo: 'pensando', id: mid, texto: ev.delta.thinking }, false)
          }
        }
        break
      }
      case 'assistant': {
        const mid = m.message.id, padre = m.parent_tool_use_id
        if (!padre && m.uuid) estado.punto = m.uuid
        if (m.error && ERRORES_DE_PROVEEDOR.has(m.error)) estado.error = `${m.error}: ${textoDe(m.message.content).slice(0, 200)}`
        const texto = textoDe(m.message.content)
        const pensar = m.message.content.filter((b) => b.type === 'thinking').map((b) => b.thinking).join('')
        if (pensar) this.emitir({ tipo: 'pensamiento', id: mid, texto: pensar })
        if (texto && !(m.error && !estado.producido)) {
          estado.producido = true
          this.emitir({ tipo: 'texto', id: mid, texto, agente: etiqueta(padre), modelo: bonito(partir(ref).modelo) })
          if (!padre) this.alTexto?.(texto)
        }
        for (const b of m.message.content) if (b.type === 'tool_use') { estado.producido = true; this.herramienta(b, padre) }
        break
      }
      case 'user': {
        const c = m.message?.content
        if (Array.isArray(c)) for (const b of c) if (b.type === 'tool_result') {
          const t = Array.isArray(b.content) ? b.content.map((x) => x.text || '').join('') : String(b.content ?? '')
          this.emitir({ tipo: 'resultado', id: b.tool_use_id, error: !!b.is_error, texto: t.slice(0, 4000) })
          if (this.editadas?.has(b.tool_use_id)) { this.editadas.delete(b.tool_use_id); this.emitir({ tipo: 'cambios', lista: this.motor.resumenCambios(this.id) }) }
        }
        break
      }
      case 'result': {
        const u = m.usage || {}
        const entrada = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0), salida = u.output_tokens || 0
        const precio = this.motor.proveedores.precio(ref)
        const costo = ref.startsWith('claude-cuenta:') ? null : ref.startsWith('anthropic:') ? m.total_cost_usd : precio ? (entrada * precio[0] + salida * precio[1]) / 1e6 : null
        estado.uso = { entrada, salida, costo }
        this.h.sumarUso(this.id, costo || 0, entrada, salida)
        const total = this.h.sesion(this.id)
        if (m.is_error && !estado.producido) estado.error = estado.error || String(m.result || m.subtype).slice(0, 300)
        else estado.ok = !m.is_error
        if (m.is_error && estado.producido && !estado.cancelado) estado.error = String(m.result || m.subtype || 'error').slice(0, 300)
        this.emitir({ tipo: 'fin', ms: Date.now() - t0, turnos: m.num_turns, entrada, salida, costo, total: { costo: total.costo, entrada: total.entrada, salida: total.salida }, error: m.is_error ? estado.error : null })
        break
      }
    }
  }

  herramienta(b, padre) {
    const e = b.input || {}
    if (b.name === 'Agent' || b.name === 'Task') this.subagentes.set(b.id, e.subagent_type || e.description || 'Subagente')
    if (b.name === 'TodoWrite' && Array.isArray(e.todos)) {
      this.tareas = e.todos.map((t, i) => ({ id: String(i + 1), titulo: t.content, activo: t.activeForm, estado: t.status }))
      this.emitir({ tipo: 'tareas', lista: this.tareas })
    } else if (b.name === 'TaskCreate') {
      this.tareas.push({ id: String(this.tareas.length + 1), titulo: e.subject || e.description, estado: 'pending' })
      this.emitir({ tipo: 'tareas', lista: this.tareas })
    } else if (b.name === 'TaskUpdate') {
      const t = this.tareas.find((x) => x.id === String(e.taskId))
      if (t && e.status) { t.estado = e.status === 'completed' ? 'completed' : e.status; this.emitir({ tipo: 'tareas', lista: this.tareas }) }
    }
    this.emitir({ tipo: 'herramienta', id: b.id, nombre: b.name, entrada: recortar(e), padre: padre || null, agente: padre ? this.subagentes.get(padre) : null })
  }

  // ---------- Permisos ----------

  guardaPrivada({ tool_name: nombre, tool_input: e = {} }) {
    let texto = ''
    if (nombre === 'Read' || nombre === 'Grep') {
      const abs = path.resolve(this.carpeta, e.file_path || e.path || '.')
      try { if (fs.statSync(abs).isFile()) texto = path.basename(abs).replace(/[-_.]/g, ' ') + '\n' + fs.readFileSync(abs, 'utf8').slice(0, 200000) } catch {}
      if (nombre === 'Grep') texto += ' ' + (e.pattern || '')
    }
    if (nombre === 'mcp__biblioteca__leer') { try { texto = leerDoc(this.motor.contextos, e.ruta).texto } catch {} }
    if (!texto || !esPrivado(texto)) return {}
    this.h.registrar(this.id, this.carpeta, nombre, e, 'negado: datos privados con modelo no apto')
    return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'Ese archivo tiene datos privados y este modelo no es apto. Dile al usuario que abra un chat privado.' } }
  }

  async permiso(nombre, entrada, op) {
    const decidir = (decision, nota) => { this.h.registrar(this.id, this.carpeta, nombre, entrada, decision + (nota ? `: ${nota}` : '')); return decision }
    // 1 · Límite de la carpeta para cualquier herramienta que toque rutas.
    for (const r of rutasDe(nombre, entrada)) if (!dentro(this.carpeta, r)) {
      decidir('negado', 'fuera de la carpeta')
      return { behavior: 'deny', message: `Fuera de la carpeta del proyecto (${this.carpeta}). No está permitido.` }
    }
    // 2 · Pregunta con opciones.
    if (nombre === 'AskUserQuestion') {
      if (this.desatendida) return { behavior: 'deny', message: 'Tarea programada: no hay nadie para contestar. Decide con criterio y dilo.' }
      const r = await this.esperar({ tipo: 'pregunta', preguntas: entrada.questions || [] }, op.signal)
      if (r.cancelado || r.decision === 'negar') return { behavior: 'deny', message: 'El usuario no respondió' }
      decidir('respondida')
      return { behavior: 'allow', updatedInput: { ...entrada, answers: r.respuestas || {} } }
    }
    // 3 · Plan por aprobar.
    if (nombre === 'ExitPlanMode') {
      const r = await this.esperar({ tipo: 'plan', plan: entrada.plan || '' }, op.signal)
      if (r.decision !== 'aprobar') { decidir('plan rechazado', r.nota); return { behavior: 'deny', message: r.nota ? `El usuario pidió cambios al plan: ${r.nota}` : 'El usuario no aprobó el plan. Pregunta qué cambiar.' } }
      decidir('plan aprobado'); this.modo = 'construir'; this.guardar()
      this.emitir({ tipo: 'modo', modo: 'construir' })
      return { behavior: 'allow', updatedInput: entrada }
    }
    // Uso del computador: permiso por acción; «siempre» vale para esa app en esta conversación.
    if (nombre.startsWith(NOMBRE_COMPUTADOR)) return this.permisoComputador(nombre.slice(NOMBRE_COMPUTADOR.length), entrada, op, decidir)
    // 4 · Lectura y organización: sin preguntar (dentro de la carpeta).
    if (SIN_PREGUNTAR.has(nombre) || LIBRES.includes(nombre)) return { behavior: 'allow', updatedInput: entrada }
    // Abrir una dirección que salió en una búsqueda o que escribió la persona no necesita permiso; otra sí
    // (así un texto malicioso no puede sacar datos pidiendo abrir una dirección armada).
    if (nombre === 'mcp__web__leer' && this.vistas.has(String(entrada.url))) return { behavior: 'allow', updatedInput: entrada }
    if (nombre === 'mcp__biblioteca__guardar') {
      if (this.modo === 'preguntar') { decidir('negado', 'modo Preguntar'); return { behavior: 'deny', message: 'Modo Preguntar: no guardes.' } }
      const destino = String(entrada.ruta || '').endsWith('.md') ? entrada.ruta : `${entrada.ruta}.md`
      let existe = true
      try { existe = leerDoc(this.motor.contextos, destino).existe } catch {}
      if (!existe) { decidir('permitido', 'documento nuevo'); return { behavior: 'allow', updatedInput: entrada } }
    }
    const escritura = ESCRITURA.includes(nombre), terminal = nombre === NOMBRE_TERMINAL
    const mcp = !terminal && nombre.startsWith('mcp__')
    if (this.modo === 'preguntar' && (escritura || terminal)) { decidir('negado', 'modo Preguntar'); return { behavior: 'deny', message: 'Modo Preguntar: solo lectura. Pide al usuario que cambie a Construir.' } }
    // 5 · Reglas por herramienta MCP (Conexiones) y «Siempre en este proyecto».
    let clave = escritura ? 'escritura' : terminal ? `bash:${String(entrada.command || '').trim().split(/\s+/)[0]}` : `herramienta:${nombre}`
    if (mcp) {
      const [, srv, herr] = nombre.split('__')
      const conf = this.motor.mcp.find((s) => nombreSeguro(s.nombre) === srv)
      const regla = conf?.permisos?.[herr]
      if (regla === 'negar') { decidir('negado', 'regla de Conexiones'); return { behavior: 'deny', message: 'Esta herramienta está bloqueada en Conexiones.' } }
      if (regla === 'permitir') { decidir('permitido', 'regla de Conexiones'); return { behavior: 'allow', updatedInput: entrada } }
    }
    // En una conversación sin proyecto, crear archivos en su propia carpeta no necesita permiso.
    if (this.libre && escritura) { decidir('permitido', 'carpeta de la conversación'); return { behavior: 'allow', updatedInput: entrada } }
    let vista = null
    if (escritura) { try { vista = propuesta(this.carpeta, nombre, entrada) } catch (e) { vista = null } }
    const yaPermitido = this.h.regla(this.carpeta, clave)
    if (!yaPermitido && this.desatendida) { decidir('negado', 'tarea programada'); return { behavior: 'deny', message: 'Es una tarea programada: nada que pida permiso se hace sin la persona. Déjalo anotado en tu respuesta.' } }
    let r = { decision: 'permitir' }
    if (!yaPermitido) {
      const pedido = escritura && vista
        ? { tipo: 'permiso', clase: 'archivo', herramienta: nombre, titulo: `${vista.nuevo ? 'Crear' : 'Editar'} ${vista.ruta}`, ruta: vista.ruta, nuevo: vista.nuevo, mas: vista.mas, menos: vista.menos, bloques: vista.bloques, toolUseID: op.toolUseID }
        : terminal
          ? { tipo: 'permiso', clase: 'comando', herramienta: nombre, titulo: entrada.description || 'Ejecutar un comando', comando: entrada.command, toolUseID: op.toolUseID }
          : { tipo: 'permiso', clase: 'mcp', herramienta: nombre, titulo: op.title || `Usar ${nombre.replace(/^mcp__/, '').replace('__', ' › ')}`, entrada: recortar(entrada), toolUseID: op.toolUseID }
      r = await this.esperar(pedido, op.signal)
    }
    if (r.decision === 'siempre') this.h.ponerRegla(this.carpeta, clave)
    if (r.decision !== 'permitir' && r.decision !== 'siempre') { decidir('negado', r.nota); return { behavior: 'deny', message: r.nota ? `El usuario no lo permitió: ${r.nota}` : 'El usuario no lo permitió. No lo intentes de otra forma; pregunta qué prefiere.' } }
    decidir(yaPermitido ? 'permitido (siempre)' : 'permitido')
    if (escritura && vista) {
      this.h.anotarCambio(this.id, this.carpeta, vista.ruta, vista.antes)
      ;(this.editadas ||= new Set()).add(op.toolUseID)
    }
    if (terminal) this.terminal.anotar(entrada.command, op.toolUseID)
    return { behavior: 'allow', updatedInput: entrada }
  }

  async permisoComputador(accion, entrada, op, decidir) {
    if (accion === 'apps') return { behavior: 'allow', updatedInput: entrada }
    const no = (m) => { decidir('negado', m); return { behavior: 'deny', message: m } }
    if (!this.usaComputador || this.modo !== 'construir') return no('El uso del computador no está activo en esta conversación')
    const previo = motivoComputador(accion, entrada, null, this.computador.config())
    if (previo) return no(previo)
    const pantalla = await this.computador.pantalla(entrada.app).catch(() => null)
    const siempre = this.appsSiempre.has(entrada.app) && !delicada(accion, entrada, pantalla)
    if (!siempre) {
      const que = { mirar: 'Ver la ventana', clic: 'Hacer clic', escribir: 'Escribir', tecla: 'Pulsar una tecla' }[accion] || accion
      const r = await this.esperar({ tipo: 'permiso', clase: 'mcp', herramienta: NOMBRE_COMPUTADOR + accion, titulo: `${que} en ${entrada.app}`, entrada: recortar(entrada), toolUseID: op.toolUseID }, op.signal)
      if (r.decision !== 'permitir' && r.decision !== 'siempre') return no(r.nota || 'El usuario no lo permitió')
      if (r.decision === 'siempre') this.appsSiempre.add(entrada.app)
    }
    decidir(siempre ? 'permitido (siempre en esta app)' : 'permitido')
    return { behavior: 'allow', updatedInput: entrada }
  }

  /** Publica una petición (permiso, pregunta, plan, propuesta) y espera la respuesta del usuario. */
  esperar(pedido, signal) {
    const peticion = nuevoId()
    return new Promise((resolve) => {
      const resolver = (r) => {
        if (!this.pendientes.has(peticion)) return
        this.pendientes.delete(peticion)
        this.emitir({ tipo: 'decision', peticion, ...r })
        resolve(r)
      }
      this.pendientes.set(peticion, { resolver, pedido })
      signal?.addEventListener('abort', () => resolver({ decision: 'negar', cancelado: true }))
      this.emitir({ ...pedido, peticion })
    })
  }

  responder({ peticion, decision, respuestas, nota }) {
    const p = this.pendientes.get(peticion)
    if (!p) throw new Error('Esa petición ya no está pendiente')
    p.resolver({ decision, respuestas, nota })
  }

  cancelar() { if (this.abortar) { this.abortar(); return true } return false }
}

function textoDe(content) { return (content || []).filter((b) => b.type === 'text').map((b) => b.text).join('') }

function recortar(o) {
  const s = JSON.stringify(o ?? {})
  if (s.length <= 6000) return o
  const r = {}
  for (const [k, v] of Object.entries(o)) r[k] = typeof v === 'string' && v.length > 1500 ? v.slice(0, 1500) + '…' : v
  return r
}

// Orquestador local (sin llamar a un modelo): puntúa los agentes del proyecto contra el mensaje.
const VACIAS = new Set('para como esta este estos estas pero sobre entre desde hasta donde cuando porque quiero hacer haga hazme dame necesito tengo puedes favor todo toda todos todas cada with that this from have will your the and una unos unas'.split(' '))
const raices = (t) => new Set(String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !VACIAS.has(w)).map((w) => w.slice(0, 5)))
export function orquestar(texto, agentes) {
  const m = raices(texto)
  return agentes
    .map((a) => {
      const nombre = raices(a.nombre.replace(/[-_]/g, ' ')), desc = raices(a.descripcion)
      let p = 0
      for (const w of nombre) if (m.has(w)) p += 3
      for (const w of desc) if (m.has(w)) p += 1
      return { a, p }
    })
    .filter((x) => x.p >= 3)
    .sort((x, y) => y.p - x.p)
    .slice(0, 3)
    .map((x) => x.a)
}
