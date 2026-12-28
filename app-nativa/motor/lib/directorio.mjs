// Directorios abiertos: skills (skills.sh → GitHub) y servidores MCP (registro oficial). Sin claves.
const pedir = async (url, tope = 15000) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(tope), headers: { 'User-Agent': 'inherent-labs', Accept: 'application/json' } })
  if (!r.ok) throw new Error(`${new URL(url).host} respondió ${r.status}`)
  return r
}

export async function buscarSkills(q) {
  const u = new URL('https://skills.sh/api/search'); u.searchParams.set('q', q); u.searchParams.set('limit', '20')
  const j = await (await pedir(u)).json()
  return (j.skills || []).filter((x) => x.skillId && x.source).map((x) => ({ skillId: x.skillId, nombre: x.name || x.skillId, fuente: x.source, instalaciones: x.installs || 0 }))
}

/** Baja el SKILL.md: la carpeta cambia según el repositorio, así que se busca en el árbol. */
export async function traerSkill({ fuente, skillId }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(fuente) || !/^[\w.-]+$/.test(skillId)) throw new Error('Skill no válida')
  const arbol = (await (await pedir(`https://api.github.com/repos/${fuente}/git/trees/HEAD?recursive=1`)).json()).tree || []
  const ruta = arbol.map((x) => x.path).find((p) => p === `${skillId}/SKILL.md` || p.endsWith(`/${skillId}/SKILL.md`))
  if (!ruta) throw new Error('No encontré esa skill en su repositorio')
  const r = await fetch(`https://raw.githubusercontent.com/${fuente}/HEAD/${ruta}`, { signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`GitHub respondió ${r.status}`)
  return (await r.text()).slice(0, 60000)
}

export async function buscarMcp(q) {
  const u = new URL('https://registry.modelcontextprotocol.io/v0.1/servers'); u.searchParams.set('search', q); u.searchParams.set('version', 'latest'); u.searchParams.set('limit', '20')
  const j = await (await pedir(u)).json()
  return (j.servers || []).map((x) => {
    const s = x.server || x
    const remoto = (s.remotes || []).find((r) => /http/.test(r.type || '')) || (s.remotes || [])[0]
    const paquete = (s.packages || []).find((p) => p.registryType === 'npm' || p.registry_type === 'npm')
    return { nombre: s.name, descripcion: (s.description || '').slice(0, 220), url: remoto?.url || null, npm: paquete?.identifier || null, version: s.version || '' }
  }).filter((s) => s.nombre && (s.url || s.npm))
}
