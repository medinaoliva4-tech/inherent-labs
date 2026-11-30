# Voz por Telegram

Una nota de voz se descarga de Telegram, se transcribe en un Gateway compatible con OpenAI y sigue el mismo turno que el texto.

## Rutas y flujo

- `POST /api/canales/telegram/webhook`: recibe voz privada o de un grupo conectado.
- Chat privado: responde como texto. Solo usa una marca si la transcripción empieza con una marca dentro del alcance de la persona; si no, no la adivina. Incluye el día y la fase del ciclo.
- Grupo conectado: solo guarda la voz si extrae una señal laboral o compromiso; no responde en el grupo. El mismo `message_id` no se ingresa dos veces.
- La voz que sigue a «Pedir cambios» se usa como nota del entregable y conserva CAS/versionado.

## Variables de entorno

Telegram: `TELEGRAM_BOT_TOKEN`.

Gateway: `GATEWAY_URL` o `LITELLM_BASE`, una llave en `GATEWAY_API_KEY`, `GATEWAY_KEY` o `LITELLM_MASTER_KEY`, y `GATEWAY_TRANSCRIPTION_MODEL`.

Topes obligatorios: `VOICE_MAX_BYTES`, `VOICE_MAX_SECONDS` y `VOICE_TIMEOUT_MS`. Si falta algo, la voz dice que está sin conexión. Los secretos viven solo en el entorno.

## Qué no está conectado

No se guarda el audio, no se registran textos ni tokens, y no se hace ninguna llamada real en las pruebas. El proveedor y Telegram siguen siendo adaptadores `fetch` inyectables; falta configurar las cuentas y llaves reales.

Prueba: `npm run test:vision-voz`.
