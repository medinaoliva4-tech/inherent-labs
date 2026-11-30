# Pulso · ritmos

Arma el resumen de lunes, viernes, mes y trimestre con datos existentes de la base. Cada punto trae fuente y enlace a una pantalla real; si la fuente no existe, el valor es `null` y dice `⚠️ SIN DATOS`.

## Ruta

`GET /api/pulso/lunes`, `/viernes`, `/mes` o `/trimestre`.

Es solo lectura. El servidor aplica rol y alcance; un cliente del portal recibe `403`. Los campos de Finanzas solo se cargan para CEO.

## Fuentes y entorno

Lee tareas, entregables, Decide, leads, lotes de Revenue y compromisos de Contexto cuando el perfil puede verlos. No requiere una conexión externa. Usa la base normal (`DATABASE_URL` o `POSTGRES_URL`) o `LOCAL_DB` en pruebas; la sesión usa `SESSION_SECRET`, `ADMIN_EMAILS` y `ALLOWED_DOMAIN`.

## No conectado

La capacidad del equipo y cualquier cifra económica sin registro quedan como `⚠️ SIN DATOS`. No llama proveedores, no envía mensajes, no gasta dinero y no escribe en la base.
