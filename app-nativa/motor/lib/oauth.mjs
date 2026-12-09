// Inicio de sesión (OAuth) de un servidor MCP remoto, por ejemplo mcpmarket. La persona entra en su navegador;
// el motor solo recibe el código en 127.0.0.1 y le pasa el token a la app, que lo guarda en el Llavero.
import http from 'node:http'
import { spawn } from 'node:child_process'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

export async function iniciarSesionMcp({ url }, { abrir = (u) => spawn('open', [u], { stdio: 'ignore' }).unref(), tope = 180000 } = {}) {
  if (!/^https:\/\//.test(url)) throw new Error('Solo se inicia sesión en servidores https')
  let resolver, rechazar
  const codigo = new Promise((res, rej) => { resolver = res; rechazar = rej })
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1')
    if (u.pathname !== '/callback') { res.writeHead(404).end(); return }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    if (u.searchParams.get('code')) { res.end('<h3>Listo. Ya puedes volver a Inherent labs.</h3>'); resolver(u.searchParams.get('code')) }
    else { res.end('<h3>No se completó el inicio de sesión.</h3>'); rechazar(new Error(u.searchParams.get('error') || 'Inicio de sesión cancelado')) }
  })
  await new Promise((r) => srv.listen(0, '127.0.0.1', r))
  const redirectUrl = `http://127.0.0.1:${srv.address().port}/callback`
  let info, tokens, verificador
  const proveedor = {
    get redirectUrl() { return redirectUrl },
    get clientMetadata() { return { client_name: 'Inherent labs', redirect_uris: [redirectUrl], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' } },
    clientInformation: () => info,
    saveClientInformation: (i) => { info = i },
    tokens: () => tokens,
    saveTokens: (t) => { tokens = t },
    saveCodeVerifier: (v) => { verificador = v },
    codeVerifier: () => verificador,
    redirectToAuthorization: (u) => { if (u.protocol === 'https:' || u.hostname === '127.0.0.1') abrir(u.toString()) },
  }
  const cliente = new Client({ name: 'inherent-labs', version: '0.1.0' })
  const transporte = new StreamableHTTPClientTransport(new URL(url), { authProvider: proveedor })
  const espera = setTimeout(() => rechazar(new Error('Se agotó el tiempo para iniciar sesión')), tope)
  try {
    try { await cliente.connect(transporte) } catch (e) {
      if (!/unauthorized/i.test(String(e?.name) + String(e?.message))) throw e
      await transporte.finishAuth(await codigo)
    }
    if (!tokens?.access_token) throw new Error('El servidor no entregó un token')
    return { tipo: tokens.token_type || 'Bearer', token: tokens.access_token, expira: tokens.expires_in || null }
  } finally {
    clearTimeout(espera); srv.close(); try { await cliente.close() } catch {}
  }
}
