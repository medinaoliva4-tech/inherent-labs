// Memoria automática: después de cada respuesta, el mismo modelo saca datos duraderos y se anotan en
// MEMORIA.md (la del cliente elegido o la personal). Es un documento de la Biblioteca: se lee y se edita.
import { leer, guardar, nombreSeguro } from './biblioteca.mjs'

export const rutaMemoria = (cliente) => (cliente ? `${nombreSeguro(cliente)}/MEMORIA.md` : 'MEMORIA.md')

const PEDIDO = (memoria, usuario, respuesta, cliente) => `Eres el archivista de la memoria de un asistente de trabajo.
Del intercambio de abajo, saca SOLO hechos nuevos que seguirán siendo útiles en semanas: preferencias del usuario, decisiones tomadas, datos estables del cliente o del negocio, nombres, fechas comprometidas.
No guardes: lo que se pidió esta vez, contenido generado por el asistente que nadie confirmó, contraseñas, llaves, cuentas ni documentos de identidad.
${cliente ? `Cliente de esta conversación: ${cliente}.` : ''}
Memoria actual:
${memoria.slice(-4000) || '(vacía)'}

Usuario: ${usuario.slice(0, 3000)}
Asistente: ${respuesta.slice(0, 2000)}

Responde solo con líneas que empiecen por "- " (máximo 3, una frase cada una). Si no hay nada nuevo, responde NADA.`

export function extraer(salida) {
  return String(salida).split('\n').map((l) => l.trim()).filter((l) => /^- \S/.test(l)).map((l) => l.slice(2).trim())
    .filter((l) => l.length > 8 && l.length < 240 && !/\b(contrase|password|api[ _-]?key|llave:|token)\b/i.test(l)).slice(0, 3)
}

export async function recordar({ contextos, cliente, usuario, respuesta, preguntar }) {
  if (!contextos || usuario.trim().length < 12) return null
  const donde = rutaMemoria(cliente)
  const actual = leer(contextos, donde).texto
  const nuevos = extraer(await preguntar(PEDIDO(actual, usuario, respuesta, cliente))).filter((h) => !actual.toLowerCase().includes(h.toLowerCase()))
  if (!nuevos.length) return null
  const hoy = new Date().toISOString().slice(0, 10)
  const cabeza = actual.trim() || `# Memoria${cliente ? ` · ${cliente}` : ''}\n\nLo que el asistente fue aprendiendo. Borra lo que no quieras que recuerde.`
  guardar(contextos, donde, `${cabeza}\n${nuevos.map((h) => `- ${h} (${hoy})`).join('\n')}\n`)
  return { donde, nuevos }
}
