# Contexto desde Telegram y note takers

R1 agrega dos fuentes al Contexto vivo:

- Telegram: una persona con chat privado vinculado escribe `/cliente <slug>` en un grupo. Solo si puede escribir esa marca queda conectado. Los mensajes de texto laborales entran como `mensaje`; lo demás se ignora. El grupo nunca recibe respuesta. `/desconectar` lo archiva.
- Note taker: `POST /api/contexto/notetaker/webhook` recibe el cuerpo normalizado y lo firma con `x-notetaker-timestamp` y `x-notetaker-signature` (`sha256=HMAC(timestamp.cuerpo)`). La ventana es de cinco minutos y la repetición usa `proveedor + id`.

Si la marca falta o no existe, la transcripción queda en `ctx_pendientes` hasta que alguien con permiso la asigne:

- `GET /api/contexto/pendientes`
- `POST /api/contexto/pendientes/:id/asignar` con `{ "slug", "v" }`
- `POST /api/contexto/pendientes/:id/descartar` con `{ "v" }`

Variables: `NOTETAKER_WEBHOOK_SECRET` para el webhook; Telegram conserva `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` y `CANALES_SECRETO`. Nunca se devuelven secretos.

En BotFather hay que apagar **Privacy Mode** para que el bot vea los mensajes del grupo. No hay llamadas salientes al note taker ni a otro servicio: el webhook queda preparado, pero el conector externo sigue siendo responsabilidad del adaptador.

No conectado: respuestas del bot en grupos, transcripción automática, conexión real con Fathom, Fireflies, Read.ai, Granola u otro proveedor, y cualquier adivinanza de marca.

Prueba: `npm run test:vision-contexto-fuentes`.

## Cómo firmar (importante en Vercel)

La firma se calcula sobre el texto exacto del cuerpo. Envía el JSON con `Content-Type: text/plain` para que Vercel no lo reescriba; con `application/json` la firma solo coincide si el cuerpo va compacto (como `JSON.stringify`). Esto no se ha probado en un despliegue real.
