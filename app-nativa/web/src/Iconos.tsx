// Íconos de trazo fino (equivalentes a los de interfaz de Figma 435:2348), 18 × 18.
const trazos: Record<string, string> = {
  overview: 'M3 3h5v5H3zM10 3h5v5h-5zM3 10h5v5H3zM10 10h5v5h-5z',
  reportes: 'M3 3v12h12M7 12V8M10.5 12V5M14 12v-3',
  proyectos: 'M9 2.5 2.5 6 9 9.5 15.5 6zM2.5 9.5 9 13l6.5-3.5M2.5 12.5 9 16l6.5-3.5',
  ventas: 'M2.5 12.5 7 8l3 3 5.5-5.5M11.5 5.5h4v4',
  finanzas: 'M2.5 5h13v8h-13zM9 7.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z',
  clientes: 'M9 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 15.5c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5',
  consulting: 'M9 2.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM11.8 6.2 10.2 10.2 6.2 11.8 7.8 7.8z',
  personas: 'M6.5 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM2 15c.5-2.6 2.2-4 4.5-4s4 1.4 4.5 4M12 8.5a2.2 2.2 0 1 0 0-4.4M13 11c1.6.3 2.7 1.6 3 4',
  empresa: 'M3 15.5V3h7v12.5M10 7h5v8.5M1.5 15.5h15M5.5 6h2M5.5 9h2M5.5 12h2M12.5 10h0M12.5 12.5h0',
  tareas: 'M9 2.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM6.2 9.2l1.9 1.9 3.8-3.9',
  calendario: 'M3 4.5h12v10.5H3zM3 7.5h12M6 2.5v3M12 2.5v3',
  archivos: 'M2.5 4.5h4.5l1.5 1.5h7v8.5h-13z',
  kanban: 'M2.5 3h13v12h-13zM7 3v12M11 3v12',
  reloj: 'M9 2.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM9 5.5V9l2.5 1.5',
  mensajes: 'M2.5 3.5h9v6.5H6l-3.5 3zM11.5 6.5h4v6.5l-2.5-2h-5',
  'mas-opciones': 'M4 9h.01M9 9h.01M14 9h.01',
  agentes: 'M4 6.5h10v8H4zM9 6.5V4M9 3.2h.01M7 10v1M11 10v1M2 10.5h2M14 10.5h2',
  biblioteca: 'M3 3.5h5a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 0-1.5-1.5H3zM15 3.5h-5A1.5 1.5 0 0 0 8.5 5v10A1.5 1.5 0 0 1 10 13.5h5z',
  ajustes: 'M3 5h12M3 9h12M3 13h12M6 3.5v3M11.5 7.5v3M8 11.5v3',
  web: 'M9 2.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM2.5 9h13M9 2.5c2 2 2 11 0 13M9 2.5c-2 2-2 11 0 13',
  estrella: 'M9 2.5l2 4.2 4.5.6-3.3 3.1.8 4.5L9 12.8l-4 2.1.8-4.5L2.5 7.3l4.5-.6z',
  documento: 'M4 2.5h6l4 4v9H4zM10 2.5v4h4M6.5 10h5M6.5 12.5h5',
  play: 'M5.5 3.5v11l9-5.5z',
  destello: 'M9 2.5c.6 3.4 3 5.8 6.5 6.5-3.5.7-5.9 3.1-6.5 6.5-.6-3.4-3-5.8-6.5-6.5 3.5-.7 5.9-3.1 6.5-6.5z',
  mas: 'M9 3.5v11M3.5 9h11',
  lapiz: 'M11.5 3.5l3 3-8 8H3.5v-3z',
  chat: 'M3 4h12v8H7.5L4 15v-3H3z',
  check: 'M4 9.5l3.2 3 6.8-7',
}

export function Icono({ nombre, tam = 18 }: { nombre: string; tam?: number }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth={1.45} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={trazos[nombre] ?? trazos['mas-opciones']} />
    </svg>
  )
}
