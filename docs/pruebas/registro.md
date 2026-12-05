# Registro de pruebas

| id | Qué | Tipo | Quién | Esperado | Obtenido | Estado | Evidencia | Fecha |
|---|---|---|---|---|---|---|---|---|
| reserva-01 | Reservar una cita | automático | Claude | Cita pendiente y hora ocupada | Pasó en la corrida del 2026-12-04 | probado automático | salida local de `npm run pruebas` | 2026-12-04 |
| miscitas-01 | Buscar por teléfono | automático | Claude | Solo las propias | Pasó en la corrida del 2026-12-04 | probado automático | salida local de `npm run pruebas` | 2026-12-04 |
| miscitas-02 | Cancelar | automático | Claude | Cancelada y hora libre | Pasó en la corrida del 2026-12-04 | probado automático | salida local de `npm run pruebas` | 2026-12-04 |
| avisos-01 | Recordatorios | automático | Claude | 2 avisos y luego 0 | Pasó en la corrida del 2026-12-04 | probado automático | salida local de `npm run pruebas` | 2026-12-04 |
| panel-01 | Agenda del barbero | automático | Claude | Solo su cita | Pasó en la corrida del 2026-12-04 | probado automático | salida local de `npm run pruebas` | 2026-12-04 |
| panel-02 | Registrar pago | automático | Claude | Completada en efectivo | Pasó en la corrida del 2026-12-04 | probado automático | salida local de `npm run pruebas` | 2026-12-04 |
| ola0 | Base común (PR #19) | automático | Agente 01 | 22 pruebas y 12 capturas iguales | 22 de 22; una prueba de la ventana de Google fue intermitente (2 de 3) y tras corregirla pasó 5 de 5 | probado automático | PR #19, sección Evidencia | 2026-12-04 |
