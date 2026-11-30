# R6 · Propuesta y Día 20

La propuesta automática arma un borrador con el alcance de la ficha y citas literales del Contexto vivo. Sin ficha de oferta responde `409 SIN_FICHA`. El alcance va primero. El precio va después y solo sale de una cotización aprobada que el rol puede ver. Sin dato: `⚠️ SIN DATOS`. Guardar el borrador usa versión y CAS. Nunca se envía solo.

La presentación del día 20 se arma con los entregables aprobados del ciclo, sus resultados y el hilo aprobado. No incluye costos, horas ni notas internas. Si no hay piezas aprobadas, lo dice.

Rutas:

- `GET /api/propuesta/:slug`
- `POST /api/propuesta/:slug/borrador` con `v` cuando ya existe
- `GET /api/dia20/:slug?mes=AAAA-MM`

El alcance por marca usa `scoper`. Un cliente del portal no entra. La colección `propuestas` solo se toca por su ruta.

Variables de entorno: usa las mismas de la API (`LOCAL_DB`, `LOCAL_REPO`, sesión y base de datos). No agrega secretos ni llamadas externas.

No está conectado: envío de propuestas, correo, firma, calendario ni un proveedor externo de precios. El adaptador externo no existe todavía; el precio se lee de las cotizaciones guardadas en el servidor.
