// Markdown seguro (react-markdown no pinta HTML crudo) con resaltado de código por shiki
// (motor de expresiones en JavaScript: sin WebAssembly, compatible con la política de contenido).
import { memo, useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { HighlighterCore } from 'shiki/core'
import { useChat } from './almacen'
import { enviar } from './puente'

const EXT: Record<string, string> = { html: 'html', svg: 'svg', markdown: 'md', md: 'md', python: 'py', javascript: 'js', js: 'js', typescript: 'ts', ts: 'ts', tsx: 'tsx', json: 'json', css: 'css', csv: 'csv', swift: 'swift', sql: 'sql', bash: 'sh' }

let resaltador: Promise<HighlighterCore> | null = null
const LENGUAJES = ['ts', 'tsx', 'js', 'jsx', 'json', 'swift', 'python', 'bash', 'shell', 'css', 'html', 'markdown', 'yaml', 'sql', 'diff', 'go', 'rust']

function cargar() {
  resaltador ??= (async () => {
    const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] = await Promise.all([import('shiki/core'), import('shiki/engine/javascript')])
    return createHighlighterCore({
      themes: [import('shiki/themes/github-dark-default.mjs')],
      langs: [import('shiki/langs/typescript.mjs'), import('shiki/langs/tsx.mjs'), import('shiki/langs/javascript.mjs'), import('shiki/langs/jsx.mjs'),
        import('shiki/langs/json.mjs'), import('shiki/langs/swift.mjs'), import('shiki/langs/python.mjs'), import('shiki/langs/bash.mjs'),
        import('shiki/langs/css.mjs'), import('shiki/langs/html.mjs'), import('shiki/langs/markdown.mjs'), import('shiki/langs/yaml.mjs'),
        import('shiki/langs/sql.mjs'), import('shiki/langs/diff.mjs'), import('shiki/langs/go.mjs'), import('shiki/langs/rust.mjs')],
      engine: createJavaScriptRegexEngine(),
    })
  })()
  return resaltador
}

const alias: Record<string, string> = { ts: 'typescript', js: 'javascript', sh: 'bash', shell: 'bash', zsh: 'bash', py: 'python', yml: 'yaml', md: 'markdown' }

export function Codigo({ codigo, lenguaje }: { codigo: string; lenguaje?: string }) {
  const [html, setHtml] = useState<string | null>(null)
  const lang = alias[lenguaje || ''] || lenguaje || ''
  useEffect(() => {
    let vivo = true
    if (!lang || !LENGUAJES.concat(Object.values(alias)).includes(lang)) { setHtml(null); return }
    cargar().then((h) => { if (vivo) setHtml(h.codeToHtml(codigo, { lang, theme: 'github-dark-default' })) }).catch(() => {})
    return () => { vivo = false }
  }, [codigo, lang])
  return (
    <div className="codigo">
      <div className="codigo-barra">
        <span>{lenguaje || 'texto'}</span>
        {(lenguaje === 'html' || lenguaje === 'svg') && <button onClick={() => useChat.setState({ previa: { codigo, lenguaje }, panel: 'ninguno' })}>Vista previa</button>}
        <button onClick={() => enviar({ tipo: 'guardar.archivo', nombre: `inherent.${EXT[lenguaje || ''] || 'txt'}`, texto: codigo })}>Guardar</button>
        <Copiar texto={codigo} />
      </div>
      {/* El HTML lo genera shiki a partir de tokens (escapa el texto), no viene del modelo. */}
      {html ? <div className="codigo-cuerpo" dangerouslySetInnerHTML={{ __html: html }} /> : <pre className="codigo-cuerpo"><code>{codigo}</code></pre>}
    </div>
  )
}

export function Copiar({ texto, clase }: { texto: string; clase?: string }) {
  const [listo, setListo] = useState(false)
  return <button className={clase} onClick={() => { copiar(texto); setListo(true); setTimeout(() => setListo(false), 1400) }}>{listo ? 'Copiado' : 'Copiar'}</button>
}

/** El portapapeles moderno no está disponible en el esquema propio de la app: se copia por selección. */
function copiar(texto: string) {
  const t = document.createElement('textarea')
  t.value = texto; t.style.position = 'fixed'; t.style.opacity = '0'
  document.body.appendChild(t); t.select()
  document.execCommand('copy'); t.remove()
}

export const Markdown = memo(function Markdown({ texto }: { texto: string }) {
  return (
    <div className="md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className, children }) {
            const m = /language-(\w+)/.exec(className || '')
            const s = String(children ?? '')
            if (!m && !s.includes('\n')) return <code className="md-codigo">{children}</code>
            return <Codigo codigo={s.replace(/\n$/, '')} lenguaje={m?.[1]} />
          },
          pre: ({ children }) => <>{children}</>,
          a: ({ children, href }) => <a title={href} onClick={(e) => e.preventDefault()}>{children}</a>,
          img: ({ alt }) => <span className="md-img">[imagen: {alt}]</span>,
        }}
      >
        {texto}
      </ReactMarkdown>
    </div>
  )
})
