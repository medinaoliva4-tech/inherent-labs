// Equipo híbrido: el coordinador (la cuenta de Claude de la persona, en su programa oficial) reparte el
// trabajo voluminoso a modelos gratuitos o baratos. No hay proxy ni se toca la suscripción: es una herramienta.
import { createSdkMcpServer, tool } from '@anthropic-ai/claude-agent-sdk'
import { z } from 'zod'
import { pedirModelo } from './directo.mjs'
import { esPrivado } from './privado.mjs'
import { resumen } from './capacidad.mjs'
import { partir, bonito } from './proveedores.mjs'

const ROL = 'Eres un especialista de apoyo. Cumple el encargo completo, en el idioma del encargo, y entrega solo el resultado, sin preámbulo. No inventes datos: si algo falta, dilo en una línea.'

export async function delegar(proveedores, { encargo, material = '' }, { privado = false, senal, registrar = () => {} } = {}) {
  const reservado = privado || esPrivado(`${encargo}\n${material}`)
  const cadena = proveedores.cadena('auto', { privado: reservado }).filter((r) => proveedores.compatible(partir(r).prov) && !proveedores.cuotas.motivo(partir(r).prov)).slice(0, 3)
  if (!cadena.length) throw new Error(reservado ? 'Ningún modelo de apoyo es apto para datos privados: hazlo tú.' : 'No hay modelos de apoyo disponibles ahora: hazlo tú.')
  let ultimo
  for (const ref of cadena) {
    const { prov, modelo } = partir(ref)
    try {
      const { base, llave } = proveedores.directo(ref, { privado: reservado })
      proveedores.cuotas.contar(prov)
      const r = await pedirModelo({
        base, llave, modelo, senal, tiempos: { primera: 25000, util: 90000, pausa: 40000 },
        mensajes: [{ role: 'system', content: ROL }, { role: 'user', content: material ? `${encargo}\n\n<material>\n${material}\n</material>` : encargo }],
      })
      if (!r.texto.trim()) throw new Error('sin texto')
      registrar(ref)
      return { modelo: bonito(modelo), texto: r.texto }
    } catch (e) {
      ultimo = e
      if (senal?.aborted) break
      if (e.lento) proveedores.anotarVelocidad(ref, null)
      if (/429/.test(e.message)) proveedores.cuotas.pausar(prov)
    }
  }
  throw new Error(`Los modelos de apoyo no contestaron (${String(ultimo?.message || ultimo).slice(0, 120)}): hazlo tú.`)
}

export function servidorEquipo({ proveedores, privado }) {
  const ok = (t) => ({ content: [{ type: 'text', text: t }] })
  return createSdkMcpServer({ name: 'equipo', version: '1.0.0', tools: [
    tool('delegar', 'Encarga a un modelo de apoyo (gratuito o barato) un trabajo autocontenido: borradores, resúmenes, listas, variaciones, traducciones, extracción de datos, primeras versiones de código o HTML. No ve esta conversación: pon en «encargo» todo lo que necesita y en «material» los textos. Revisa su resultado antes de entregarlo.', { encargo: z.string(), material: z.string().optional() },
      async (a) => { try { const r = await delegar(proveedores, a, { privado: privado() }); return ok(`[Hecho por ${r.modelo}]\n${r.texto}`) } catch (e) { return { ...ok(String(e.message || e)), isError: true } } }),
    tool('capacidad', 'Cuánto queda en las cuentas y en los modelos de apoyo. Consúltalo antes de un trabajo grande o con fecha límite.', {}, async () => ok(await resumen(proveedores, privado()))),
  ] })
}

export const INSTRUCCIONES_EQUIPO = (estado) => `

# Tu equipo (cuida los créditos)
Coordinas: tú entiendes el pedido, planeas, decides y revisas; el trabajo voluminoso o mecánico lo encargas con la herramienta delegar (borradores, resúmenes, variaciones, listas, traducciones, extracción). Lo delicado (estrategia, cifras finales, lo que firma la empresa) lo haces o lo verificas tú.
Si el trabajo es grande o tiene fecha límite: consulta capacidad antes de empezar, di en una línea si alcanza y cómo lo repartes, entrega primero lo esencial y guarda avances en archivos para no quedar a medias. Si no alcanza, dilo al inicio, con lo que sí entregas y cuándo se reinicia el límite.
Estado actual de tu cuenta: ${estado}`
