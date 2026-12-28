// El chat de Inherent labs para el teléfono: sirve la misma web de la Mac y la une al motor.
// Escucha solo en 127.0.0.1; se llega a él únicamente por Tailscale («tailscale serve»).
// Lo que en la Mac hace la app (guardar ajustes, abrir chats, iniciar sesión) aquí lo hace este archivo.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { spawn, execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const aqui = path.dirname(fileURLToPath(import.meta.url))
const WEB = process.env.INHERENT_WEB || path.join(aqui, '..', 'web')
const MOTOR = process.env.INHERENT_MOTOR || path.join(aqui, '..', 'motor', 'motor.mjs')
const DATOS = process.env.INHERENT_DATOS || path.join(process.env.HOME, 'datos')
const BIBLIOTECA = path.join(DATOS, 'biblioteca')
const PUERTO = Number(process.env.PUERTO || 4400)
const HOSTS = (process.env.INHERENT_HOSTS || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean)
const CLAUDE = process.env.INHERENT_CLAUDE || '/usr/bin/claude'
fs.mkdirSync(BIBLIOTECA, { recursive: true, mode: 0o700 })

// Mismos comandos que la web puede pedir en la Mac, menos los que ejecutan programas o leen carpetas ajenas.
const PERMITIDOS = new Set(['hola', 'proveedores.vista', 'capacidad.vista', 'modelos.medir',
  'sesion.crear', 'sesion.abrir', 'sesion.lista', 'sesion.enviar', 'sesion.rehacer', 'sesion.ajustar', 'sesion.cancelar', 'sesion.responder', 'sesion.borrar', 'sesion.renombrar', 'sesion.fijar',
  'cambios.lista', 'cambios.revertir', 'cambios.aceptar', 'terminal.cancelar', 'registro.lista',
  'biblioteca.arbol', 'biblioteca.leer', 'biblioteca.guardar', 'biblioteca.crear', 'biblioteca.renombrar', 'biblioteca.mover', 'biblioteca.borrar', 'biblioteca.buscar',
  'programadas.lista', 'programadas.guardar', 'programadas.borrar', 'programadas.correr', 'artefactos.lista', 'cuentas.estado'])
const PROHIBIDAS = new Set(['llave', 'key', 'apikey', 'api_key', 'token', 'secreto', 'password', 'contrasena', 'carpeta_proyecto'])
const limpiar = (v) => Array.isArray(v) ? v.map(limpiar) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !PROHIBIDAS.has(k.toLowerCase())).map(([k, x]) => [k, limpiar(x)])) : v

// ---------- motor ----------
const clientes = new Map() // id → respuesta SSE
const esperas = new Map()
let motor, n = 0
const mandar = (id, o) => clientes.get(id)?.write(`data: ${JSON.stringify(o)}\n\n`)
const todos = (o) => { for (const id of clientes.keys()) mandar(id, o) }
const pedir = (tipo, datos = {}) => new Promise((res) => { const rid = 's' + ++n; esperas.set(rid, res); motor.stdin.write(JSON.stringify({ ...datos, rid, tipo }) + '\n') })

const archivoConfig = path.join(DATOS, 'ajustes.json')
const BASE = { proveedores: [{ id: 'claude-cuenta', activo: true }], niveles: { alto: [], medio: [], bajo: [] }, mcp: [], modeloPorDefecto: 'claude-cuenta:sonnet', esfuerzoPorDefecto: 'medium' }
let config = BASE
try { config = { ...BASE, ...JSON.parse(fs.readFileSync(archivoConfig, 'utf8')) } } catch {}
// Desde la red no se agregan servidores MCP (arrancan programas) ni se enciende el control del computador.
const seguro = (c) => ({ ...limpiar(c), mcp: [], computador: { activo: false, apps: [] } })
const configurar = () => pedir('configurar', { ...seguro(config), contextos: BIBLIOTECA })

function encender() {
  motor = spawn(process.execPath, ['--no-warnings', MOTOR], { env: { ...process.env, INHERENT_DATOS: path.join(DATOS, 'motor'), INHERENT_CLAUDE: CLAUDE }, stdio: ['pipe', 'pipe', 'inherit'] })
  readline.createInterface({ input: motor.stdout }).on('line', (l) => {
    let o
    try { o = JSON.parse(l) } catch { return }
    if (o.tipo === 'respuesta') { esperas.get(o.rid)?.(o); esperas.delete(o.rid); return }
    todos(o)
    if (o.tipo === 'evento' && ['usuario', 'listo', 'titulo'].includes(o.e?.tipo)) listar()
  })
  motor.on('exit', () => { todos({ tipo: 'motor', vivo: false }); for (const [, r] of esperas) r({ ok: false, error: 'El motor se reinició' }); esperas.clear(); setTimeout(encender, 1500) })
  configurar().then(() => todos({ tipo: 'motor', vivo: true }))
}

async function listar(id) {
  const r = await pedir('sesion.lista')
  const o = { tipo: 'movil.sesiones', sesiones: (r.datos?.sesiones || []).map((s) => ({ id: s.id, titulo: s.titulo || 'Nueva conversación', actualizada: s.actualizada })) }
  id ? mandar(id, o) : todos(o)
}

async function mandarConfig(id) {
  const v = (await pedir('proveedores.vista')).datos || {}
  mandar(id, { tipo: 'config', config: seguro(config), proveedores: v.proveedores || [], modelos: v.modelos || [] })
}

// ---------- tu cuenta de Claude (programa oficial; la sesión queda en el servidor) ----------
let entrada = null // proceso «claude auth login» esperando el código
const estadoClaude = () => new Promise((res) => execFile(CLAUDE, ['auth', 'status'], { timeout: 15000 }, (_e, out) => {
  let j = {}
  try { j = JSON.parse(String(out).slice(String(out).indexOf('{'), String(out).lastIndexOf('}') + 1)) } catch {}
  res({ conectado: !!j.loggedIn, plan: j.subscriptionType || null, correo: j.email || null })
}))
const avisarClaude = async (id, extra = {}) => mandar(id, { tipo: 'movil.claude', ...(await estadoClaude()), ...extra })

function empezarEntrada(id) {
  entrada?.kill()
  const p = (entrada = spawn(CLAUDE, ['auth', 'login', '--claudeai'], { env: { ...process.env, BROWSER: 'true' }, stdio: ['pipe', 'pipe', 'pipe'] }))
  let texto = '', dado = false
  const leer = (c) => {
    texto += c
    const u = !dado && texto.match(/https:\/\/(claude\.com|claude\.ai|platform\.claude\.com|console\.anthropic\.com)\/\S+/)
    if (u && /\s/.test(texto.slice(texto.indexOf(u[0]) + u[0].length))) { dado = true; mandar(id, { tipo: 'movil.claude', conectado: false, enlace: u[0] }) }
  }
  p.stdout.on('data', leer); p.stderr.on('data', leer)
  p.on('exit', async () => { if (entrada === p) { entrada = null; const e = await estadoClaude(); mandar(id, { tipo: 'movil.claude', ...e, error: e.conectado ? null : 'No se completó el inicio de sesión. Vuelve a intentarlo.' }); if (e.conectado) { await configurar(); mandarConfig(id) } } })
  setTimeout(() => p.kill(), 10 * 60000).unref()
}

// ---------- mensajes de la web ----------
async function recibir(id, m) {
  switch (m.tipo) {
    case 'listo':
      mandar(id, { tipo: 'contexto', vista: 'chat', persona: 'Rodrigo', cuenta: 'real' })
      await mandarConfig(id)
      mandar(id, { tipo: 'modelo', ref: config.modeloPorDefecto })
      mandar(id, { tipo: 'motor', vivo: true })
      listar(id); avisarClaude(id)
      return
    case 'motor': {
      if (!PERMITIDOS.has(m.comando)) return mandar(id, { tipo: 'respuesta', rid: m.rid, ok: false, error: 'Eso se hace desde la Mac' })
      const datos = limpiar(m.datos || {})
      delete datos.carpeta; delete datos.computador; delete datos.origen
      const r = await pedir(m.comando, datos)
      mandar(id, { tipo: 'respuesta', rid: m.rid, ok: r.ok, datos: r.datos, error: r.error })
      if (/^sesion\.(crear|borrar|renombrar|fijar)$/.test(m.comando)) listar()
      return
    }
    case 'config.guardar':
      config = seguro(m.config || {})
      fs.writeFileSync(archivoConfig, JSON.stringify(config), { mode: 0o600 })
      await configurar(); return mandarConfig(id)
    case 'contexto.abrir': {
      if (!['EMPRESA', 'PERSONAL'].includes(m.general)) return
      const doc = `${m.general}.md`
      if (!fs.existsSync(path.join(BIBLIOTECA, doc))) fs.writeFileSync(path.join(BIBLIOTECA, doc), m.general === 'EMPRESA' ? '# Inherent labs\n\nLo que el asistente debe saber siempre de la empresa.\n' : '# Mis instrucciones\n\nCómo quiero que trabaje el asistente conmigo.\n')
      return mandar(id, { tipo: 'ir', pagina: 'biblioteca', doc })
    }
    case 'claude.estado': return avisarClaude(id)
    case 'claude.entrar': return empezarEntrada(id)
    case 'claude.codigo': {
      const codigo = String(m.codigo || '').trim()
      if (!entrada || !/^[\w#.~-]{8,600}$/.test(codigo)) return mandar(id, { tipo: 'movil.claude', conectado: false, error: 'Ese código no es válido. Empieza de nuevo.' })
      entrada.stdin.write(codigo + '\n'); return
    }
    case 'movil.sesiones': return listar(id)
  }
}

// ---------- web ----------
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/manifest+json' }
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-src 'self' blob: data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
const hostValido = (req) => { const h = String(req.headers.host || '').toLowerCase().replace(/:\d+$/, ''); return h === '127.0.0.1' || h === 'localhost' || HOSTS.includes(h) }

http.createServer(async (req, res) => {
  if (!hostValido(req)) { res.writeHead(421); return res.end() }
  const u = new URL(req.url, 'http://x')
  const id = u.searchParams.get('c') || ''
  if (u.pathname === '/s') {
    if (!/^[\w-]{8,40}$/.test(id)) { res.writeHead(400); return res.end() }
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' })
    res.write(': hola\n\n'); clientes.set(id, res)
    const latido = setInterval(() => res.write(': \n\n'), 20000)
    req.on('close', () => { clearInterval(latido); if (clientes.get(id) === res) clientes.delete(id) })
    return
  }
  if (u.pathname === '/m' && req.method === 'POST') {
    // Solo la propia página: ningún otro sitio abierto en el teléfono puede mandar órdenes.
    let origen = ''
    try { origen = new URL(req.headers.origin).host } catch {}
    if (origen !== req.headers.host || !String(req.headers['content-type']).startsWith('application/json') || !clientes.has(id)) { res.writeHead(403); return res.end() }
    const trozos = []; let tam = 0
    for await (const c of req) { tam += c.length; if (tam > 30e6) { res.writeHead(413); return res.end() } trozos.push(c) }
    res.writeHead(204); res.end()
    try { await recibir(id, JSON.parse(Buffer.concat(trozos))) } catch (e) { console.error('mensaje:', e.message) }
    return
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end() }
  const pedido = u.pathname === '/' ? '/chat.html' : decodeURIComponent(u.pathname)
  const f = path.join(WEB, path.normalize(pedido))
  if (!f.startsWith(WEB + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end() }
  const ext = path.extname(f)
  let cuerpo = fs.readFileSync(f)
  const cabeceras = { 'content-type': TIPOS[ext] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }
  if (ext === '.html') {
    cabeceras['content-security-policy'] = CSP
    cuerpo = cuerpo.toString()
      .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
      .replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" />')
      .replace('</head>', '<meta name="apple-mobile-web-app-capable" content="yes" /><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" /><meta name="apple-mobile-web-app-title" content="Inherent" /><meta name="theme-color" content="#121212" /><link rel="apple-touch-icon" href="/icono-180.png" /><link rel="manifest" href="/app.json" /></head>')
  }
  if (ext === '.css') cuerpo = cuerpo.toString().replaceAll('inherent://app/', '/')
  res.writeHead(200, cabeceras); res.end(cuerpo)
}).listen(PUERTO, '127.0.0.1', () => { console.log(`chat para el teléfono en 127.0.0.1:${PUERTO}`); encender() })
