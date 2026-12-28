// Textos nuevos del Chat Interface reunidos aquí para traducirlos después (pendiente: idioma configurable).
export const T = {
  inicio: {
    sinProyecto: 'Elige cliente y proyecto para empezar',
    ayuda: 'El proyecto es la carpeta de trabajo: el agente solo lee y edita dentro de ella.',
    ayudaPreguntar: 'En modo Preguntar no hace falta cliente ni proyecto.',
    recientes: 'Archivos recientes del proyecto',
    conectar: 'Conectar un modelo',
    agregar: 'Agregar carpeta',
  },
  selector: {
    cliente: 'Cliente',
    proyecto: 'Proyecto',
    elegirCarpeta: 'Elegir carpeta…',
    agregarCliente: 'Agregar cliente',
    falta: 'Elige cliente y proyecto antes de enviar (el modo Preguntar no los pide).',
  },
}

/** Saludos por franja horaria (cuatro por franja). «{nombre}» se reemplaza por el nombre de la persona. */
export const SALUDOS: Record<'manana' | 'tarde' | 'noche' | 'madrugada', string[]> = {
  manana: ['¿Café y a trabajar?', 'Buenos días, {nombre}', 'Arranquemos con calma', '¿Qué movemos hoy?'],
  tarde: ['Manos a la obra', 'Buenas tardes, {nombre}', 'Sigamos con lo pendiente', '¿Qué resolvemos ahora?'],
  noche: ['Trabajo nocturno', 'Buenas noches, {nombre}', 'Un último empujón', '¿Cerramos el día con algo?'],
  madrugada: ['Trabajo de madrugada', 'La ciudad duerme; nosotros, no', 'Silencio y foco', '¿Desvelo productivo?'],
}

export function franja(h = new Date().getHours()): keyof typeof SALUDOS {
  if (h >= 5 && h < 12) return 'manana'
  if (h >= 12 && h < 19) return 'tarde'
  if (h >= 19) return 'noche'
  return 'madrugada'
}

export function saludo(nombre: string, ahora = new Date()) {
  const lista = SALUDOS[franja(ahora.getHours())]
  // Rota cada vez que se abre un chat nuevo (y cambia sola con la hora).
  const i = Math.floor(Math.random() * lista.length)
  return lista[i].replace('{nombre}', nombre.split(' ')[0] || '').replace(/,\s*$/, '')
}
