#!/usr/bin/env node
// Decisiones rápidas: reglas siempre; Laya si está instalado. Uso: node pruebas/decidir.mjs
import assert from 'node:assert/strict'
import { Decisor, porReglas } from '../lib/decidir.mjs'

assert.deepEqual(porReglas('Me cobraron dos veces la factura, revísenlo hoy'), { equipo: 'finanzas', urgente: true, privado: true, fuente: 'reglas' })
assert.equal((await new Decisor('/no/existe').decidir('Graba un reel')).fuente, 'reglas')
const d = new Decisor()
if (d.disponible()) {
  const r = await d.decidir('Adjunto el contrato firmado con mi DPI')
  assert.equal(r.privado, true, 'las reglas mandan en privacidad')
  assert.equal(r.fuente, 'laya', JSON.stringify(r))
  d.detener()
  console.log('  ok  decisiones: reglas y Laya')
} else console.log('  ok  decisiones: reglas (Laya no instalado)')
