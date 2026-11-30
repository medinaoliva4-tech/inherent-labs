# Ruta final del OS · decisiones del CEO y paquetes en orden

> Manda `PLAN-ORGANISMO.md` (4 órganos, 5 superficies, **~12 vistas reales, no 34 herramientas**). Este archivo fija las decisiones del 22-nov y el orden de lo que falta. El informe viejo (`INFORME-FINAL-VISION.md`) habla de «34 herramientas»: ya no aplica.

## Decisiones (reversibles)

1. **Despertador (cron):** opcional. Ya existe `POST /api/workflow/tick`; nadie lo despierta solo hasta que se agende. No es prioridad.
2. **Sin cuenta de Apple de US$99.** Nada de notificaciones push nativas ni Face ID. La app del iPhone se instala por cable desde la Mac (Apple ID gratis, caduca a 7 días: se reinstala). Los avisos y el botón **Aprobar** van por **Telegram** (ya construido); lo sensible solo trae «Abrir en el OS».
3. **Voz con contexto sin Apple:** notas de voz por Telegram, transcritas por el gateway (modelo abierto), con la marca y el día del ciclo como contexto.
4. **El Chat no necesita ser un chat dentro del OS.** Basta con que el OS **tenga el contexto de lo que se habla de trabajo en Telegram** y de las reuniones (note takers por MCP: Granola, Fathom, Fireflies, Read.ai…). Eso alimenta el **Contexto vivo**.
5. **Login con Google en la app:** se conserva; **Face ID fuera**.
6. **Todo lo visual debe quedar verificado en navegador** (claro/oscuro, escritorio y teléfono). Empieza con `PRUEBA-GUIADA.md`.
7. **Construimos solo lo que da ventaja:** Lead Engine, Contexto vivo, constructor de agentes, constructor de video con retención. Lo demás se integra (Figma por Figwright, Remotion).
8. **Costo bajo:** modelos abiertos por el gateway, con tope por persona y por cliente. Claude/Codex solo para construir el OS.

## Paquetes (cada uno: Codex hace, Claude revisa, pruebas verdes, commit pequeño)

| # | Paquete | Qué entrega | Estado |
|---|---|---|---|
| R1 | **Contexto desde Telegram y note takers** | Mensajes de trabajo de Telegram y transcripciones de un note taker (adaptador MCP/webhook, con firma) entran como fuentes del Contexto vivo → compromisos con cita. Solo chats vinculados; lo no laboral se ignora | ✅ probado con datos falsos; falta conectar bot y note taker reales |
| R2 | **Voz por Telegram** | Nota de voz → transcripción (adaptador inyectable sobre el gateway) → mismo flujo que el texto, con marca y día del ciclo | ✅ probado con adaptador falso; falta bot y gateway reales |
| R3 | **Pulso: ritmos** | Resumen del lunes (30 min) y del viernes (45 min), del mes y del trimestre, generados con cifras reales (sin datos = «SIN DATOS»); endpoint por rol | ✅ |
| R4 | **Revenue: registro de atribución** | Sourced / Managed / Closed por cliente y por venta, con regla de success fee; solo CEO ve montos | ✅ |
| R5 | **Router de costo y topes** | Cada tarea al modelo más barato que sirva; tope mensual por persona y por cliente; todo visible, nada se gasta sin tope | ✅ para el banco de agentes; Chat, agentes y voz aún no descuentan del tope |
| R6 | **Propuesta automática y Día 20** | Propuesta: alcance primero, precio después (de la llamada + ficha). Presentación del día 20 que se arma sola desde lo aprobado | ✅ sin «Qué incluye» en la ficha ni llamadas, el alcance sale «SIN DATOS» |
| R7 | **Pantallas** (Hoy-ritmos, Revenue-atribución, Workflow Builder, vincular Telegram, Sala del cliente) | Incluye iniciar, aprobar y cancelar corridas en Sistemas › Workflows | ✅ |
| R8 | **Verificación en navegador** | Capturas claro/oscuro, escritorio y teléfono de la prueba guiada | 🔶 escritorio y teléfono revisados en local; no se repitió cada pantalla en ambos temas |

## Lo que sigue fuera de alcance de este plan
Compilar en Xcode y probar en tu iPhone (lo haces tú, `ios/LEEME.md`); conectar de verdad correo, bot de Telegram, note taker y modelo (necesitan tus cuentas y llaves).
