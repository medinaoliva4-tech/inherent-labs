import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { writeFileSync } from 'node:fs'

// Cada compilación lleva su versión (segundos). `puente` sube solo si la web necesita mensajes nuevos del lado nativo.
const PUENTE = 1
const versionWeb = () => ({
  name: 'version-web',
  closeBundle() {
    writeFileSync(fileURLToPath(new URL('../Sources/Interfaz/Recursos/web/version.json', import.meta.url)), JSON.stringify({ version: Math.floor(Date.now() / 1000), puente: PUENTE }))
  },
})

// Se compila dentro del paquete Swift: Sources/Interfaz/Recursos/web (viaja en el .app).
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), versionWeb()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    outDir: '../Sources/Interfaz/Recursos/web',
    emptyOutDir: true,
    modulePreload: false,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: { app: 'index.html', chat: 'chat.html' },
      output: { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' },
    },
  },
})
