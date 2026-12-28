// Marca de quién responde. Los logos son los originales (paquete lobe-icons, MIT; ver ./logos).
// Junto al nombre de un modelo va siempre la marca de quien lo hace (Claude, OpenAI…), venga por donde venga.
import openai from './logos/openai.svg?inline'
import claude from './logos/claude.svg?inline'
import gemini from './logos/gemini.svg?inline'
import nvidia from './logos/nvidia.svg?inline'
import openrouter from './logos/openrouter.svg?inline'
import cloudflare from './logos/cloudflare.svg?inline'
import cerebras from './logos/cerebras.svg?inline'
import deepseek from './logos/deepseek.svg?inline'
import moonshot from './logos/moonshot.svg?inline'
import zhipu from './logos/zhipu.svg?inline'
import mistral from './logos/mistral.svg?inline'
import together from './logos/together.svg?inline'
import fireworks from './logos/fireworks.svg?inline'
import ollama from './logos/ollama.svg?inline'

const LOGO: Record<string, string> = { openai, gemini, nvidia, openrouter, cloudflare, cerebras, deepseek, moonshot, zhipu, mistral, together, fireworks, ollama, google: gemini, nvidia_nim: nvidia, 'chatgpt-cuenta': openai, claude, anthropic: claude, 'claude-cuenta': claude }
const SIGLA: Record<string, string> = { inherent: 'IN' }
const familia = (modelo: string) => /claude|sonnet|opus|haiku|fable/i.test(modelo) ? 'claude' : /gpt|codex|chatgpt/i.test(modelo) ? 'openai' : null

export function LogoProveedor({ prov: via, modelo = '', tam = 20 }: { prov: string; modelo?: string; tam?: number }) {
  const prov = familia(modelo) || via
  if (prov === 'auto') return <span className="logo" style={{ width: tam, height: tam, background: 'linear-gradient(180deg,var(--azul-texto),var(--azul))' }}><svg width={tam * 0.6} height={tam * 0.6} viewBox="0 0 18 18" fill="var(--sobre-azul)"><path d="M9 2.5c.6 3.4 3 5.8 6.5 6.5-3.5.7-5.9 3.1-6.5 6.5-.6-3.4-3-5.8-6.5-6.5 3.5-.7 5.9-3.1 6.5-6.5z" /></svg></span>
  const src = LOGO[prov]
  if (src) return <span className="logo marca" style={{ width: tam, height: tam, ...(prov === 'fireworks' ? { background: '#EDEBFA' } : {}) }}><img src={src} width={Math.round(tam * 0.68)} height={Math.round(tam * 0.68)} alt="" /></span>
  return <span className="logo sigla" style={{ width: tam, height: tam, color: prov === 'inherent' ? 'var(--azul)' : '#C2C0B6', fontSize: tam * 0.36 }}>{SIGLA[prov] || prov.slice(0, 2).toUpperCase()}</span>
}
