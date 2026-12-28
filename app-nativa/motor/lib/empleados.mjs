// Empleados agénticos: agentes que trabajan sin que se les pida nada. Tienen identidad, misión, skills (archivos .md en la
// Biblioteca), memoria propia, y herramientas para programarse rutinas, avisar a las personas, crear tareas y pedir segunda opinión.
// Corren como conversaciones desatendidas: lo que pida permiso no se hace sin una persona.
import fs from 'node:fs'
import path from 'node:path'
import { createSdkMcpServer, tool } from '@anthropic-ai/claude-agent-sdk'
import { z } from 'zod'
import { leer, guardar, nombreSeguro, buscar } from './biblioteca.mjs'
import { delegar } from './equipo.mjs'

export const slug = (n) => nombreSeguro(n).toLowerCase().replace(/\s+/g, '-')
export const MAX_RUTINAS = 8
export const MIN_MINUTOS = 60

export const rutaMemoria = (e) => `Empleados/${slug(e.nombre)}/MEMORIA.md`
export const rutaSkill = (id) => `Skills/${slug(id)}/SKILL.md`

/** Registro de empleados (definiciones que manda la app). */
export class Empleados {
  constructor(carpeta) {
    this.archivo = path.join(carpeta, 'empleados.json')
    try { this.lista = JSON.parse(fs.readFileSync(this.archivo, 'utf8')) } catch { this.lista = [] }
  }
  escribir() { fs.writeFileSync(this.archivo, JSON.stringify(this.lista, null, 1)) }
  guardar(def) {
    if (!def?.id || !def?.nombre) throw new Error('Falta id y nombre del empleado')
    const limpio = {
      id: String(def.id), nombre: String(def.nombre).slice(0, 60), rol: String(def.rol || '').slice(0, 200), identidad: String(def.identidad || '').slice(0, 12000),
      mision: String(def.mision || '').slice(0, 2000), skills: (def.skills || []).map(String).slice(0, 30), autonomia: Math.min(3, Math.max(1, Number(def.autonomia || 2))),
      modelo: String(def.modelo || '').slice(0, 120), empleado: def.empleado !== false, pausado: !!def.pausado,
    }
    const i = this.lista.findIndex((x) => x.id === limpio.id)
    if (i >= 0) this.lista[i] = limpio; else this.lista.push(limpio)
    this.escribir(); return limpio
  }
  borrar(id) { this.lista = this.lista.filter((x) => x.id !== id); this.escribir() }
  obtener(id) { return this.lista.find((x) => x.id === id) || null }
}

const NIVELES = { 1: 'Propones, no ejecutas: toda rutina nueva queda pausada hasta que una persona la apruebe.', 2: 'Puedes programarte rutinas y trabajar por tu cuenta; lo que cambie algo importante lo propones antes.', 3: 'Autonomía completa dentro de tus herramientas y tu tope de gasto; informas lo importante.' }

/** Texto de sistema del empleado: quién es, qué hace, cómo trabaja, con qué skills y qué recuerda. */
export function promptEmpleado(e, contextos) {
  const skills = (e.skills || []).map((id) => { try { const t = leer(contextos, rutaSkill(id)); return t.existe ? `## Skill: ${id}\n${t.texto.slice(0, 6000)}` : '' } catch { return '' } }).filter(Boolean).join('\n\n')
  let memoria = ''
  try { memoria = leer(contextos, rutaMemoria(e)).texto.slice(-3500) } catch {}
  return `

# Quién eres
Eres «${e.nombre}», ${e.rol}. Trabajas en Inherent labs como empleado agéntico: no esperas a que te pidan las cosas, vigilas tu misión y actúas.
${e.identidad}

# Tu misión
${e.mision || 'Cumplir tu rol con criterio y avisar de lo importante.'}

# Cómo trabajas
- Autonomía: ${NIVELES[e.autonomia] || NIVELES[2]}
- Empieza leyendo el estado de la empresa (empresa_estado) y tu memoria; decide qué toca hacer. Si no hay nada útil, di «Sin novedades» y para.
- Para ser constante, prográmate tus propias rutinas con \`programar\` (máximo ${MAX_RUTINAS}, nunca más de una vez por hora). Revísalas con \`rutinas\`.
- Lo que aprendas que dure semanas (preferencias, decisiones, datos de clientes), anótalo con \`memoria\`. No guardes contraseñas ni llaves.
- Avisa a las personas con \`avisar\` solo cuando valga la pena; usa \`crear_tarea\` para lo que deba hacer un humano. Antes de entregar algo importante, pide \`segunda_opinion\`.
- Nada que pida permiso se ejecuta sin una persona. Si dependes de ello, deja la propuesta en un aviso.
${skills ? `\n# Tus skills\n${skills}` : ''}
${memoria ? `\n# Lo que recuerdas\n${memoria}` : ''}`
}

/** Herramientas propias del empleado dentro de su conversación. */
export function herramientasEmpleado({ def, programadas, contextos, proveedores, escribir }) {
  const ok = (t) => ({ content: [{ type: 'text', text: t }] })
  const mal = (t) => ({ content: [{ type: 'text', text: t }], isError: true })
  const mias = () => programadas.lista.filter((t) => t.empleado === def.id)
  const avisarApp = (tipo, d) => escribir({ tipo: 'evento', sesion: null, e: { tipo, empleado: def.id, nombre: def.nombre, ...d } })
  return [
    tool('empresa_estado', 'Lee el estado actual de la empresa: clientes, tareas, cobros por vencer, agentes. Empieza siempre por aquí.', {}, async () => {
      try { const t = leer(contextos, 'ESTADO-EMPRESA.md'); return ok(t.existe ? t.texto.slice(0, 12000) : 'Aún no hay estado de la empresa. Pregunta en la Biblioteca.') } catch (e) { return mal(String(e.message)) }
    }),
    tool('programar', 'Crea una rutina para ti mismo: algo que harás solo, a una hora o cada cierto tiempo. cadencia: diaria | habiles | semanal | cada (cada N minutos, mínimo 60).',
      { nombre: z.string().max(80), instruccion: z.string().max(4000), cadencia: z.enum(['diaria', 'habiles', 'semanal', 'cada']), hora: z.string().regex(/^\d{2}:\d{2}$/).default('08:00'), dia: z.number().int().min(0).max(6).default(1), minutos: z.number().int().min(MIN_MINUTOS).max(10080).optional() },
      async (a) => {
        if (mias().length >= MAX_RUTINAS) return mal(`Ya tienes ${MAX_RUTINAS} rutinas. Pausa o elimina alguna antes.`)
        if (a.cadencia === 'cada' && !a.minutos) return mal('Con «cada» indica minutos (mínimo 60).')
        const propone = def.autonomia === 1
        const t = programadas.guardar({ nombre: a.nombre, instruccion: a.instruccion, cadencia: a.cadencia, hora: a.hora, dia: a.dia, minutos: a.minutos, empleado: def.id, creadaPor: 'empleado', activa: !propone })
        avisarApp('empleado.rutinas', { propuesta: propone, rutina: t.nombre })
        return ok(propone ? `Rutina «${t.nombre}» propuesta: queda pausada hasta que una persona la apruebe.` : `Rutina «${t.nombre}» programada. Próxima vez: ${t.siguiente ? new Date(t.siguiente).toLocaleString('es-MX') : 'sin fecha'}.`)
      }),
    tool('rutinas', 'Lista tus rutinas (las que te pusieron y las que te programaste).', {}, async () => ok(mias().map((t) => `- ${t.id} · ${t.nombre} · ${t.cadencia}${t.minutos ? ' cada ' + t.minutos + ' min' : ' ' + t.hora} · ${t.activa ? 'activa' : 'pausada'} · por ${t.creadaPor || 'persona'}`).join('\n') || 'Sin rutinas.')),
    tool('pausar_rutina', 'Pausa o reactiva una de tus rutinas por su id. Solo puedes tocar las que tú creaste.', { id: z.string(), activa: z.boolean() }, async ({ id, activa }) => {
      const t = mias().find((x) => x.id === id)
      if (!t) return mal('No existe esa rutina entre las tuyas.')
      if (t.creadaPor !== 'empleado') return mal('Esa rutina la puso una persona: pídele que la cambie.')
      programadas.guardar({ ...t, activa }); return ok(activa ? 'Reactivada.' : 'Pausada.')
    }),
    tool('memoria', 'Anota un dato que seguirá sirviendo en semanas. Una frase.', { nota: z.string().min(8).max(240) }, async ({ nota }) => {
      if (/\b(contrase|password|api[ _-]?key|token|llave:)\b/i.test(nota)) return mal('No guardes contraseñas ni llaves.')
      try {
        const ruta = rutaMemoria(def), actual = leer(contextos, ruta).texto || `# Memoria de ${def.nombre}\n`
        if (actual.toLowerCase().includes(nota.toLowerCase())) return ok('Ya lo sabías.')
        guardar(contextos, ruta, `${actual.trimEnd()}\n- ${new Date().toISOString().slice(0, 10)}: ${nota}\n`); return ok('Anotado.')
      } catch (e) { return mal(String(e.message)) }
    }),
    tool('avisar', 'Manda un aviso a las personas (aparece en Mensajes y como notificación). Solo si vale la pena.', { mensaje: z.string().min(2).max(1500), urgente: z.boolean().default(false) }, async ({ mensaje, urgente }) => {
      avisarApp('empleado.avisar', { texto: mensaje, urgente }); return ok('Aviso enviado.')
    }),
    tool('crear_tarea', 'Crea una tarea para una persona (algo que no puedes o no debes hacer tú).', { titulo: z.string().min(3).max(140), detalle: z.string().max(1500).default('') }, async ({ titulo, detalle }) => {
      avisarApp('empleado.tarea', { titulo, detalle }); return ok('Tarea creada.')
    }),
    tool('segunda_opinion', 'Pide a otro modelo que revise críticamente un trabajo tuyo antes de entregarlo: errores, huecos, riesgos. Devuelve la crítica.', { trabajo: z.string().max(12000), criterio: z.string().max(500).default('') }, async ({ trabajo, criterio }) => {
      try { const r = await delegar(proveedores, { encargo: `Eres un revisor exigente. Revisa críticamente el trabajo: señala errores, datos dudosos, huecos y riesgos, en viñetas cortas, y di si se puede entregar. ${criterio}`, material: trabajo }, { privado: false }); return ok(`[Revisó ${r.modelo}]\n${r.texto}`) } catch (e) { return mal(String(e.message)) }
    }),
  ]
}

export const servidorEmpleado = (a) => createSdkMcpServer({ name: 'empleado', version: '1.0.0', tools: herramientasEmpleado(a) })

/** Skills instaladas en la Biblioteca (Skills/<id>/SKILL.md con encabezado name/description). */
export function listarSkills(contextos) {
  const base = path.join(contextos, 'Skills'), out = []
  if (!fs.existsSync(base)) return out
  for (const d of fs.readdirSync(base, { withFileTypes: true })) {
    if (!d.isDirectory() || d.name.startsWith('.')) continue
    const f = path.join(base, d.name, 'SKILL.md')
    if (!fs.existsSync(f)) continue
    const txt = fs.readFileSync(f, 'utf8'), enc = /^---\n([\s\S]*?)\n---/.exec(txt)?.[1] || ''
    const campo = (k) => new RegExp(`^${k}:\\s*(.+)$`, 'm').exec(enc)?.[1]?.replace(/^["']|["']$/g, '').trim() || ''
    out.push({ id: d.name, nombre: campo('name') || d.name, descripcion: campo('description').slice(0, 300), bytes: txt.length })
  }
  return out.sort((a, b) => a.nombre.localeCompare(b.nombre))
}

export function guardarSkill(contextos, id, texto) {
  if (!/^---\n[\s\S]*?\n---/.test(texto)) throw new Error('La skill necesita encabezado (--- name y description ---)')
  if (texto.length > 60000) throw new Error('La skill pesa demasiado (máx. 60 KB)')
  return guardar(contextos, rutaSkill(id), texto)
}

export { buscar }

/** Para modelos sin herramientas (la cuenta de ChatGPT): el empleado recibe el estado ya leído y pide sus acciones en un bloque JSON. */
export function promptSinHerramientas(e, contextos) {
  let estado = ''
  try { const t = leer(contextos, 'ESTADO-EMPRESA.md'); if (t.existe) estado = t.texto.slice(0, 8000) } catch {}
  return promptEmpleado(e, contextos).replace(/- Empieza leyendo[^\n]*\n- Para ser constante[^\n]*\n- Lo que aprendas[^\n]*\n- Avisa a las personas[^\n]*\n/, '') + `

# Estado de la empresa ahora
${estado || '(sin datos todavía)'}

# Cómo actúas (no tienes herramientas; yo ejecuto lo que pidas)
Primero explica en 2-3 líneas qué decides. Si hay algo que hacer, termina con UN bloque así y nada después:
\`\`\`acciones
[{"tipo":"avisar","mensaje":"…","urgente":false},{"tipo":"crear_tarea","titulo":"…","detalle":"…"},{"tipo":"memoria","nota":"…"},{"tipo":"programar","nombre":"…","instruccion":"…","cadencia":"diaria|habiles|semanal|cada","hora":"09:00","dia":1,"minutos":120}]
\`\`\`
Máximo 4 acciones. Si no hay nada útil, responde «Sin novedades» y no pongas el bloque.`
}

/** Ejecuta las acciones del bloque con las mismas reglas y topes que las herramientas. Devuelve lo hecho. */
export async function ejecutarAcciones(texto, ctx) {
  const m = /```acciones\s*([\s\S]*?)```/.exec(texto || '')
  if (!m) return []
  let lista
  try { lista = JSON.parse(m[1]) } catch { return [] }
  if (!Array.isArray(lista)) return []
  const h = Object.fromEntries(herramientasEmpleado(ctx).map((x) => [x.name, x.handler]))
  const hecho = []
  for (const a of lista.slice(0, 4)) {
    const { tipo, ...datos } = a || {}
    if (!['avisar', 'crear_tarea', 'memoria', 'programar'].includes(tipo)) continue
    try {
      const base = tipo === 'programar' ? { hora: '09:00', dia: 1, cadencia: 'diaria', ...datos } : tipo === 'avisar' ? { urgente: false, ...datos } : tipo === 'crear_tarea' ? { detalle: '', ...datos } : datos
      const r = await h[tipo](base)
      hecho.push({ tipo, ok: !r.isError, texto: r.content?.[0]?.text })
    } catch (e) { hecho.push({ tipo, ok: false, texto: String(e.message) }) }
  }
  return hecho
}
