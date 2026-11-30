// Reglas puras para el contexto de una voz de Telegram. Sin DOM ni red.
import { cicloDe } from '../ciclo.js';

const limpia = (x) => String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const marcaDe = (x) => typeof x === 'string' ? { slug: x, nombre: x } : { slug: String(x?.slug || ''), nombre: String(x?.nombre || x?.name || x?.slug || '') };

export function marcaAlInicio(texto, marcas = []) {
  const inicio = limpia(texto); if (!inicio) return null;
  const candidatas = marcas.map(marcaDe).filter((m) => /^[a-z0-9][a-z0-9_-]{1,59}$/i.test(m.slug) && limpia(m.nombre)).sort((a, b) => limpia(b.nombre).length - limpia(a.nombre).length);
  for (const marca of candidatas) { const nombre = limpia(marca.nombre); if (inicio === nombre || (inicio.startsWith(nombre) && /^[\s,:;.!?¿¡-]/.test(inicio[nombre.length] || ''))) return marca.slug.toLowerCase(); }
  return null;
}

export function contextoDeVoz(texto, marcas, fecha) { return { marca: marcaAlInicio(texto, marcas), ciclo: cicloDe(fecha) }; }
