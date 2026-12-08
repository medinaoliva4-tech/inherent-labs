// Adjuntos del compositor: imágenes (reducidas), texto y código tal cual, y PDF o Word,
// que la app convierte a texto en el Mac antes de dárselos al modelo.
export type Adjunto = { nombre: string; tipo: string; texto?: string; imagen?: string; binario?: string }

const TEXTO = /\.(txt|md|markdown|csv|tsv|json|ya?ml|toml|xml|html?|css|scss|js|mjs|cjs|jsx|ts|tsx|py|rb|go|rs|swift|kt|java|c|h|cpp|sh|sql|log|env\.example|srt|vtt)$/i
const BINARIO = /\.(pdf|docx|rtf)$/i

export async function leerAdjunto(f: File): Promise<Adjunto> {
  if (f.size > 15 * 1024 * 1024) throw new Error(`«${f.name}» pesa más de 15 MB.`)
  const base = { nombre: f.name || 'imagen.png', tipo: f.type }
  if (/^image\/(png|jpeg|gif|webp|heic)/.test(f.type)) return { ...base, imagen: await reducir(f) }
  if (BINARIO.test(f.name)) return { ...base, binario: (await comoDataURL(f)).split(',')[1] }
  if (f.type.startsWith('text/') || TEXTO.test(f.name)) return { ...base, texto: (await f.text()).slice(0, 120000) }
  throw new Error(`No puedo leer «${f.name}». Admito imágenes, PDF, Word, texto y código.`)
}

const comoDataURL = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('No se pudo leer el archivo')); r.readAsDataURL(b) })

/** Máximo 1568 px de lado: lo que los modelos con visión aprovechan. */
async function reducir(f: File) {
  const img = await createImageBitmap(f)
  const k = Math.min(1, 1568 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.86)
}
