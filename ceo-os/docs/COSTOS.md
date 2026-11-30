# Costos de IA

El router usa el banco de agentes y escoge el modelo más barato que ya demostró la calidad pedida. Antes de ejecutar reserva el costo con CAS; al terminar liquida el costo real o libera la reserva si falla. La llave de idempotencia evita reservar dos veces la misma tarea.

Un costo positivo necesita tope aprobado por el CEO para la persona y, si la tarea tiene cliente, para ese cliente. Sin tope o con costo desconocido no se autoriza. Costo cero sí puede correr sin tope. El mes se calcula con el calendario de Guatemala.

Rutas principales:

- `GET /api/sistemas/costo`: tu consumo y tus topes; el CEO ve todos.
- `POST /api/sistemas/costo`: el CEO define precios y topes.
- `GET /api/sistemas/agentes/:id/modelo`: elección del modelo según bancos probados.
- `POST /api/sistemas/agentes/:id/banco`: reserva, ejecución inyectada y liquidación.

Funciones de servidor exportadas: `reservar`, `liquidar` y `liberar` en `api/_lib/agentes-banco.js`.

Variables: `DATABASE_URL` o `POSTGRES_URL` en servidor; `LOCAL_DB` para pruebas aisladas; `SESSION_SECRET` y `ADMIN_EMAILS` para sesión y rol CEO.

No está conectado a ningún proveedor de IA, gateway externo ni medio de pago. El ejecutor es un adaptador inyectable y en pruebas dice «sin conexión» si no existe.
