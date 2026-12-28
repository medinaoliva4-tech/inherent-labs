// Regla de datos (plan 32 §1): contratos, finanzas, NDA y datos personales nunca van a un nivel gratuito.
// Detección por reglas, sin modelo. La misma lista vive en el servidor (servidor/src/ia/privado.ts).
const PALABRAS = /\b(contratos?|nda|confidencial(es|idad)?|n[oó]mina|planilla|sueldos?|salarios?|dpi|nit|pasaporte|cuentas? bancarias?|estado de cuenta|iban|tarjeta de cr[eé]dito|contrase[ñn]as?|historial m[eé]dico|expediente|factur(a|aci[oó]n)|margen(es)?|finanzas|financier[oa]s?|balance general)\b/i
const PATRONES = [/[\w.+-]+@[\w-]+\.[\w.]+/, /\b\d{4}[ -]?\d{5}[ -]?\d{4}\b/, /\b(?:\d[ -]?){13,19}\b/, /(?:\+502\s?)?\b\d{4}[ -]\d{4}\b/]
export const esPrivado = (texto) => PALABRAS.test(texto || '') || PATRONES.some((p) => p.test(texto || ''))

export const GRATUITOS = new Set(['openrouter', 'google', 'nvidia', 'cloudflare'])
const APTOS = ['inherent', 'ollama', 'otro', 'anthropic', 'openai']
const HOSTS_GRATUITOS = /openrouter\.ai|googleapis\.com|nvidia\.com|cloudflare\.com/i

/** ¿Puede este modelo recibir datos privados? Los gratuitos no, aunque alguien los marque. */
export function apto(prov, modelo, base = '', marcas = {}) {
  if (GRATUITOS.has(prov)) return false
  if (prov === 'inherent' && String(modelo).startsWith('cp-')) return false // modelos de terceros detrás del servidor
  if ((prov === 'otro' || prov === 'ollama') && HOSTS_GRATUITOS.test(base)) return false
  return marcas[prov] ?? APTOS.includes(prov)
}
