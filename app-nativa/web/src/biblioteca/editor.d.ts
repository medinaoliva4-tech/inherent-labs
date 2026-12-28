export function editor(raiz: HTMLElement, markdown: string, opciones?: { alCambiar?: () => void; soloLeer?: boolean; alEnlace?: (url: string) => void }): { leer: () => string; enfocar: () => void }
