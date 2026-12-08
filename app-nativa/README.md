# Inherent labs · app nativa (macOS 26; iPhone después)

Diseño: Figma «inherent/ cerantola - brand world», página «Inherent OS» (R1, R2, R11, R12). Arquitectura: `Inherent OS/plan/26-arquitectura-codigo.md`.

```bash
swift run Pruebas                    # 110 comprobaciones: permisos, workspaces, widgets, dock, departamentos y jerarquía, documentos, puente web, chat y llaves
(cd web && npm install)              # una vez: librerías de las superficies web (locales, nada global)
(cd motor && npm install && ./instalar-pasarela.sh)   # una vez: motor del chat (Agent SDK) y pasarela LiteLLM en venv local
(cd motor && node pruebas/e2e.mjs)   # pruebas del motor con modelos reales (llaves solo por variables INHERENT_PRUEBA_*)
./hacer-app.sh                       # compila la web y la app y arma InherentLabs.app (sin Xcode)
open InherentLabs.app
./InherentLabs.app/Contents/MacOS/InherentLabs --captura salida.png r1   # escenas: r1 r2 r11 r11b r12 edicion paleta aviso clics marketing chat r3 chat-nuevo chat-real terminal ajustes-modelos
```

| Módulo | Qué hace |
|---|---|
| `Sources/Nucleo` | Modelos, reglas de permisos, navegación por rol y departamento, widgets por app, `FuenteDeDatos` + `DatosDeEjemplo`, reglas del puente |
| `Sources/Diseno` | Tokens, 42dot Sans, vidrio (Liquid Glass), componentes base |
| `Sources/Interfaz` | Estado (`@Observable`), cascarón, barra lateral, barras, Overview y widgets, menús, galería, superficie web (`Plataforma.swift` aísla AppKit/UIKit) |
| `Sources/InherentLabs` | Ventana de Mac esmerilada, menú, atajos, captura |
| `web/` | Vite + React + TS: paleta ⌘K (cmdk), avisos (Sonner) y `chat.html` (Chat Interface y Ajustes › Modelos/Conexiones/Permisos) |
| `motor/` | Motor local del chat (Node 22, Agent SDK, SQLite, pasarela LiteLLM). Protocolo y decisiones: `Inherent OS/plan/29-chat-interface-fase2.md` |

Atajos: ⌘K buscar · ⌘1 Lab · ⌘2 Chat · ⌘N nuevo chat · ⌘J terminal · ⌘E editar widgets · ⌘D esconder dock · ⌘, Ajustes · Esc cierra lo de arriba (paleta, hoja, galería, menú, edición).
Escenas nuevas de captura: productos departamentos departamento-editar app app-editar dock-oculto dock-derecha.

## Licencias de terceros
| Pieza | Licencia |
|---|---|
| 42dot Sans (fuente, empaquetada) | SIL Open Font License 1.1 (`Sources/Diseno/Recursos/OFL.txt`) |
| react, react-dom, cmdk, sonner, motion, @number-flow/react, recharts, @dnd-kit/core, react-virtuoso, zustand, clsx, @base-ui/react, vite, @vitejs/plugin-react | MIT |
| class-variance-authority, typescript | Apache-2.0 |
| react-markdown, remark-gfm, shiki, tailwindcss, @tailwindcss/vite, react-use-measure, flubber, tailwind-merge | MIT |
| Newsreader (fuente del saludo, @fontsource-variable/newsreader) | SIL OFL 1.1 |
| Rare UI: ai-status, task-list, step-player (`web/src/rareui`) | MIT + Commons Clause + atribución: crédito visible a **[Rare UI](https://rareui.com)** (aquí y en Ajustes); no se revenden los componentes |
| Íconos de integración (Simple Icons, `Recursos/integraciones`) | CC0 1.0 |
| SwiftTerm (terminal PTY) | MIT · dependencias: swift-argument-parser y h (Apache-2.0), swift-png |
| Motor: zod (MIT), diff (BSD-3-Clause), @modelcontextprotocol/sdk (MIT), LiteLLM 1.112 en venv (núcleo MIT; `enterprise` no se usa) | libres |
| @anthropic-ai/claude-agent-sdk 0.3.335 | **No es libre**: términos comerciales de Anthropic. Ya era el motor elegido y probado (plan 11 §14); no se muestra su nombre ni marca en la interfaz |
Imágenes de ejemplo: `diseno/imagenes` del proyecto (propias). Logos de modelos: lobe-icons (MIT), tablero L1 de Figma.
