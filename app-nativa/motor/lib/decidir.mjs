// Decisiones rápidas: equipo, urgencia y datos privados de un mensaje.
// Con Laya instalado (inherent-labs/laya, ver instalar.sh) responde el modelo local; si no, reglas.
// Laya solo puede ENDURECER la privacidad, nunca relajarla: las reglas mandan (en la prueba en español
// acertó 7/11 en equipo, 8/12 en privado y 11/12 en urgencia: sirve para sugerir, no para decidir solo).
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { esPrivado } from './privado.mjs'

const EQUIPOS = {
  ventas: 'precios, cotizaciones, propuestas, prospectos', marketing: 'publicaciones, redes sociales, campañas, reels',
  diseno: 'logos, piezas gráficas, colores, identidad visual', finanzas: 'facturas, cobros, pagos, nómina, bancos',
}
const PREGUNTAS = {
  equipo: { type: 'choice', instructions: '¿Qué equipo debe atender `mensaje`?', criteria: EQUIPOS },
  privado: { type: 'noul', instructions: '¿`mensaje` contiene contratos, finanzas, un NDA o datos personales?' },
  urgente: { type: 'noul', instructions: '¿`mensaje` pide algo urgente, para hoy?' },
}

export function porReglas(texto) {
  const t = texto.toLowerCase()
  const equipo = /factur|cobr|pago|n[oó]mina|planilla|banco|sueldo/.test(t) ? 'finanzas' : /cotiza|precio|propuesta|prospecto|cu[aá]nto cuesta/.test(t) ? 'ventas'
    : /logo|dise[ñn]|tipograf|color|identidad/.test(t) ? 'diseno' : /publica|instagram|reel|campa[ñn]a|anuncio|redes/.test(t) ? 'marketing' : null
  return { equipo, urgente: /urgente|hoy|ya\b|cuanto antes|lo antes posible/.test(t), privado: esPrivado(texto), fuente: 'reglas' }
}

export class Decisor {
  constructor(raiz = process.env.INHERENT_LAYA || path.join(os.homedir(), 'workspace', 'inherent-labs', 'laya')) { this.raiz = raiz; this.espera = new Map(); this.n = 0 }
  disponible() { return !!this.raiz && fs.existsSync(path.join(this.raiz, '.venv', 'bin', 'python')) && fs.existsSync(path.join(this.raiz, 'decidir.py')) }

  arrancar() {
    if (this.listo) return this.listo
    this.proc = spawn(path.join(this.raiz, '.venv', 'bin', 'python'), [path.join(this.raiz, 'decidir.py')], { env: { PATH: process.env.PATH, HOME: process.env.HOME }, stdio: ['pipe', 'pipe', 'ignore'] })
    this.listo = new Promise((ok, mal) => {
      const reloj = setTimeout(() => mal(new Error('Laya tardó demasiado en arrancar')), 60000)
      readline.createInterface({ input: this.proc.stdout }).on('line', (l) => {
        const m = JSON.parse(l)
        if (m.listo) { clearTimeout(reloj); return ok() }
        this.espera.get(m.id)?.(m); this.espera.delete(m.id)
      })
      this.proc.on('exit', () => { clearTimeout(reloj); mal(new Error('Laya se cerró')); for (const f of this.espera.values()) f({ error: 'cerrado' }); this.listo = null })
    })
    return this.listo
  }

  async decidir(texto) {
    const reglas = porReglas(texto)
    if (!this.disponible()) return reglas
    try {
      await this.arrancar()
      const id = ++this.n
      const r = await new Promise((ok) => { this.espera.set(id, ok); this.proc.stdin.write(JSON.stringify({ id, texto, preguntas: PREGUNTAS }) + '\n'); setTimeout(() => ok({ error: 'tarde' }), 5000).unref() })
      if (r.error) return reglas
      const a = r.respuestas
      return { equipo: a.equipo.answer_confidence >= 0.8 ? a.equipo.choice : reglas.equipo, urgente: reglas.urgente || a.urgente.noul > 0.8,
        privado: reglas.privado || a.privado.noul > 0.85, fuente: 'laya', ms: r.ms }
    } catch { return reglas }
  }

  detener() { try { this.proc?.kill() } catch {} }
}
