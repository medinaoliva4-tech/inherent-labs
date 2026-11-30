# R4 · Registro de atribución

## Qué hace

Guarda por cliente y venta la modalidad declarada: **Sourced**, **Managed** o **Closed**. Exige origen y actividad en el CRM, elegibilidad aceptada por el cliente, base de comisión y reglas de renovación/disputa.

El CEO crea y aprueba reglas de fee. El cálculo usa la regla aprobada vigente en la fecha de venta y dinero en unidades menores enteras. Sin regla vigente, base o moneda compatible, el fee queda `null` y se muestra `⚠️ SIN DATOS`.

Las correcciones agregan una versión nueva. La venta original no se borra y la misma venta no se duplica.

## Rutas

- `GET /api/revenue/atribucion`: CEO ve el registro completo; quien tiene Ventas ve la clasificación dentro de su alcance, sin importes ni reglas.
- `GET /api/revenue/atribucion/:id`: misma visibilidad y alcance.
- `POST /api/revenue/atribucion`: CEO o Ventas con edición, siempre dentro del alcance; requiere lead y cliente existentes. Usa `correccion_de` y `v` para corregir con CAS.
- `GET|POST /api/revenue/atribucion/fee-reglas`: solo CEO.
- `POST /api/revenue/atribucion/fee-reglas/:id/aprobar`: solo CEO y con `v` vigente.

Las colecciones no pasan por `/api/db`.

## Variables de entorno

Usa las existentes del OS: `DATABASE_URL` o `POSTGRES_URL`; en pruebas, `LOCAL_DB`. La sesión usa `SESSION_SECRET` y `ADMIN_EMAILS`. No se agregan secretos ni adaptadores nuevos.

## Qué NO está conectado

No llama anuncios, CRM externo, facturación, bancos ni pagos. Tampoco infiere la modalidad: el usuario la declara y el servidor valida el valor. Las fuentes externas quedan para un adaptador futuro que hoy no existe.
