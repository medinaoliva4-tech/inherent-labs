#!/usr/bin/env node
// «Usar el computador» con pantalla SIMULADA: no toca el escritorio. Uso: node pruebas/computador.mjs
import assert from 'node:assert/strict'
import { Computador, Simulado, appVetada, delicada, motivo } from '../lib/computador.mjs'
import { Sesion } from '../lib/sesion.mjs'

let bien = 0, mal = 0
const prueba = async (n, fn) => { try { await fn(); bien++; console.log('  ok ', n) } catch (e) { mal++; console.log('  MAL', n, '→', e.message) } }
const APP = 'com.apple.TextEdit'
const montar = (config, pantallas) => {
  const ejecutor = new Simulado(pantallas), registro = []
  return { ejecutor, registro, c: new Computador({ ejecutor, config: () => config, registrar: (a, args, d) => registro.push({ a, d }) }) }
}
const pantallas = {
  [APP]: { ventana: 'Notas', elementos: [{ rol: 'AXTextArea', nombre: 'Documento', x: 400, y: 300 }, { rol: 'AXButton', nombre: 'Enviar', x: 700, y: 80 }, { rol: 'AXButton', nombre: 'Comprar ahora', x: 700, y: 500 }] },
  'com.apple.Safari': { ventana: 'Iniciar sesión · Banco', elementos: [{ rol: 'AXSecureTextField', nombre: '', x: 10, y: 10 }] },
}
const cfg = { activo: true, apps: [APP, 'com.apple.Safari', 'com.apple.Terminal'] }

await prueba('apagado por defecto', async () => {
  const { c, ejecutor } = montar({ activo: false, apps: [APP] }, pantallas)
  assert.match((await c.actuar('escribir', { app: APP, texto: 'hola' })).content[0].text, /apagado/)
  assert.equal(ejecutor.hechas.length, 0)
})
await prueba('permiso por app y apps vetadas aunque se marquen', async () => {
  const { c, ejecutor } = montar({ activo: true, apps: [] }, pantallas)
  assert.match((await c.actuar('mirar', { app: APP })).content[0].text, /permiso/)
  for (const a of ['com.apple.keychainaccess', 'com.apple.Terminal', 'com.agilebits.onepassword7', 'com.apple.systempreferences', 'com.inherent.labs']) assert.ok(appVetada(a), a)
  assert.ok(motivo('mirar', { app: 'com.apple.Terminal' }, null, cfg))
  assert.equal(ejecutor.hechas.length, 0)
})
await prueba('mirar y escribir en una app permitida, con registro', async () => {
  const { c, ejecutor, registro } = montar(cfg, pantallas)
  const v = await c.actuar('mirar', { app: APP })
  assert.equal(v.content[0].type, 'image')
  await c.actuar('escribir', { app: APP, texto: 'hola' })
  assert.deepEqual(ejecutor.hechas, [{ orden: 'escribir', app: APP, texto: 'hola' }])
  assert.equal(registro.length, 2)
})
await prueba('nunca contraseñas ni pagos', async () => {
  const { c, ejecutor } = montar(cfg, pantallas)
  assert.ok((await c.actuar('mirar', { app: 'com.apple.Safari' })).isError, 'pantalla de banco')
  assert.ok((await c.actuar('clic', { app: APP, x: 700, y: 500 })).isError, 'botón de comprar')
  assert.ok((await c.actuar('tecla', { app: APP, tecla: 'enter' })).isError, 'enter con botón de compra')
  assert.ok((await c.actuar('escribir', { app: APP, texto: '4111 1111 1111 1111' })).isError, 'tarjeta')
  assert.ok((await c.actuar('escribir', { app: APP, texto: 'sk-abcdefghijklmnop123' })).isError, 'llave')
  assert.equal(ejecutor.hechas.length, 0)
  assert.ok(delicada('clic', { x: 700, y: 80 }, pantallas[APP]), 'enviar siempre vuelve a preguntar')
})
await prueba('detener corta todo', async () => {
  const { c, ejecutor } = montar(cfg, pantallas)
  c.detener()
  assert.match((await c.actuar('escribir', { app: APP, texto: 'x' })).content[0].text, /detuvo/)
  assert.equal(ejecutor.hechas.length, 0)
})
await prueba('la conversación pide aprobación por acción y «siempre» no cubre enviar', async () => {
  const { c } = montar(cfg, pantallas)
  const pedidos = []
  let decision = 'siempre'
  const s = { usaComputador: true, modo: 'construir', computador: c, appsSiempre: new Set(), esperar: async (p) => { pedidos.push(p.titulo); return { decision } } }
  const pedir = (a, e) => Sesion.prototype.permisoComputador.call(s, a, e, {}, () => {})
  assert.equal((await pedir('mirar', { app: APP })).behavior, 'allow')
  assert.equal((await pedir('escribir', { app: APP, texto: 'a' })).behavior, 'allow')
  assert.equal(pedidos.length, 1)
  decision = 'negar'
  assert.equal((await pedir('clic', { app: APP, x: 700, y: 80 })).behavior, 'deny')
  assert.equal(pedidos.length, 2)
  assert.equal((await Sesion.prototype.permisoComputador.call({ ...s, usaComputador: false }, 'mirar', { app: APP }, {}, () => {})).behavior, 'deny')
})
console.log(`\n${bien} pasan, ${mal} fallan`)
process.exit(mal ? 1 : 0)
