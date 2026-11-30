# Prueba guiada de Inherent OS

Haz una cosa por paso. Usa datos de prueba; no publiques ni envíes nada.

1. **Abre `#/home`.** Toca una sugerencia de «Ask InherentOS». **Debe pasar:** se abre el Chat con esa pregunta lista para enviar.

2. **Abre `#/revenue`.** Escribe una frase en «Describe o cambia a tu cliente ideal» y pulsa la flecha `↑`. **Debe pasar:** aparecen los criterios como chips.

3. **Abre `#/sistemas`.** Toca «Construir con IA». **Debe pasar:** aparece el formulario para describir un agente y dejarlo como borrador.

4. **Abre `#/studio/ideas`.** Elige una marca y toca «Generar ideas». **Debe pasar:** aparecen ideas para editar y, si hay datos, el botón «+ al shot list».

5. **Abre `#/studio/rodaje`.** Elige una marca con shot list y toca «✓ Grabada». **Debe pasar:** la escena queda marcada y el contador avanza. Si no hay shot list, la pantalla lo dice.

6. **Abre `#/studio/presentacion`.** Elige la marca y el mes; toca «▶ Presentar». **Debe pasar:** se abre la presentación a pantalla completa con lo aprobado. Sin piezas, lo dice.

7. **Abre `#/clients/<slug>/sala`.** Pega una transcripción y toca «Sacar compromisos»; en un compromiso encontrado, toca «Aceptar → tarea». **Debe pasar:** el compromiso dice «Aceptado · ya es una tarea» y puedes abrirlo desde la tarea creada.

8. **Abre `#/ajustes/canales`.** Revisa la tarjeta de Telegram. **Debe pasar:** ves su estado real; si no está preparado, dice que falta conectar el bot.

9. **Abre `#/decide`.** En una tarjeta disponible, toca «Aprobar». **Debe pasar:** la tarjeta desaparece o se actualiza y aparece «Aprobado.»

10. **Pulsa `⌘K`.** Elige una búsqueda o acción. **Debe pasar:** aparece el buscador de Inherent OS y puedes abrir el resultado elegido.

11. **Abre `#/sistemas/workflows`** (CEO o COO). Toca «＋ Aprobación», luego «＋ Acción», elige «Crea una tarea en Operaciones», escribe el título, toca «Guardar borrador» y después «▶ Iniciar corrida». **Debe pasar:** la corrida dice «Espera aprobación» y muestra lo que vas a aprobar; al tocar «Aprobar este paso» queda «Completado» y la tarea aparece en Operaciones.

## Lo que NO está conectado todavía

- Correo.
- Redactor de correos con IA.
- Scraping de leads.
- El modelo que ejecuta los agentes.
- Bot de Telegram: falta crearlo con BotFather y poner su token.
- Enlaces a Drive en las presentaciones.
- Conector de reuniones: Zoom, Meet o Granola.
