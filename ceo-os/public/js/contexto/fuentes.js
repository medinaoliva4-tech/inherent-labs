// Fuentes externas de Contexto vivo (puro: sin DOM, sin red).
// Normaliza el contrato común de note takers sin adivinar una marca ni alterar la cita.
const limpia = (x, max) => String(x ?? '').replace(/[\u0000-\u0008\u000B-\u001F\u007F‪-‮⁦-⁩​-‏]/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, max);
const slugOk = (x) => /^[a-z0-9][a-z0-9_-]{1,59}$/.test(String(x || '').toLowerCase());
const fechaOk = (x) => {
  if (!x) return true;
  const s = String(x).trim();
  if (!/^\d{4}-\d{2}-\d{2}(?:[T ][0-9]{2}:[0-9]{2}(?::[0-9]{2}(?:\.[0-9]+)?)?(?:Z|[+-][0-9]{2}:?[0-9]{2})?)?$/.test(s)) return false;
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T12:00:00Z` : s.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
  return Number.isFinite(d.getTime());
};
const nombre = (p) => limpia(typeof p === 'string' ? p : p?.nombre || p?.name || p?.speaker, 80);
const participantesDe = (xs) => [...new Map((Array.isArray(xs) ? xs : []).map(nombre).filter(Boolean).map((n) => [n.toLocaleLowerCase(), { nombre: n }])).values()].slice(0, 30);
const tDe = (t) => {
  if (t == null || t === '') return '';
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return '';
  const total = Math.floor(n), mm = String(Math.floor(total / 60)).padStart(2, '0'), ss = String(total % 60).padStart(2, '0');
  return `[${mm}:${ss}] `;
};

export function textoDeSegmentos(segmentos) {
  return (Array.isArray(segmentos) ? segmentos : []).map((s) => {
    const texto = limpia(s?.texto, 20_000), quien = nombre(s?.quien || s?.speaker || s?.nombre);
    if (!texto) return '';
    return `${tDe(s?.t)}${quien ? `${quien}: ` : ''}${texto}`;
  }).filter(Boolean).join('\n').slice(0, 400_000);
}

export function normalizarNoteTaker(b) {
  const proveedor = limpia(b?.proveedor, 80).toLowerCase(), id = limpia(b?.id, 160);
  const transcripcion = typeof b?.transcripcion === 'string' ? b.transcripcion.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').trim().slice(0, 400_000) : textoDeSegmentos(b?.segmentos);
  const c = typeof b?.cliente === 'string' ? b.cliente : b?.cliente?.slug;
  const cliente_sugerido = limpia(c, 80).toLowerCase();
  const fecha = b?.fecha == null || b.fecha === '' ? null : String(b.fecha).trim().slice(0, 80);
  const participantes = participantesDe(b?.participantes);
  for (const s of Array.isArray(b?.segmentos) ? b.segmentos : []) { const n = nombre(s?.quien || s?.speaker || s?.nombre); if (n && !participantes.some((p) => p.nombre.toLocaleLowerCase() === n.toLocaleLowerCase())) participantes.push({ nombre: n }); }
  if (!proveedor || !id) return { ok: false, code: 'ID', error: 'Faltan proveedor e id' };
  if (!transcripcion) return { ok: false, code: 'TEXTO', error: 'Falta la transcripción' };
  if (fecha && !fechaOk(fecha)) return { ok: false, code: 'FECHA', error: 'La fecha no es válida' };
  return {
    ok: true,
    proveedor,
    id,
    titulo: limpia(b?.titulo, 120),
    fecha,
    cliente_sugerido,
    cliente: slugOk(cliente_sugerido) ? cliente_sugerido : '',
    participantes: participantes.slice(0, 30),
    transcripcion,
  };
}
