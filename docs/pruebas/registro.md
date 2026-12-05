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
| cuenta-01 | WhatsApp la primera vez | automático | Claude (agente 03) | Datos malos no se guardan; el bueno sí y no se repite | Pasó en la corrida completa del 2026-12-05 (44 de 44) | probado automático | salida local de `npm run pruebas` | 2026-12-05 |
| cuenta-02 | Cada cliente ve solo lo suyo | automático | Claude (agente 03) | Solo sus citas; al salir no queda nada | Pasó en la corrida completa del 2026-12-05 (44 de 44) | probado automático | salida local de `npm run pruebas` | 2026-12-05 |
| cuenta-03 | Cancelar desde Mi cuenta | automático | Claude (agente 03) | Cancelada y hora libre | Pasó en la corrida completa del 2026-12-05 (44 de 44) | probado automático | salida local de `npm run pruebas` | 2026-12-05 |
| cuenta-04 | Regla de la última hora | automático | Claude (agente 03) | No se cancela; el servidor responde 409 | Pasó en la corrida completa del 2026-12-05 (44 de 44) | probado automático | salida local de `npm run pruebas` | 2026-12-05 |
| cuenta-05 | Autorrelleno de la reserva | automático | Claude (agente 03) | Datos escritos; sin cuenta sigue igual | Pasó en la corrida completa del 2026-12-05 (44 de 44) | probado automático | salida local de `npm run pruebas` | 2026-12-05 |
| cuenta-06 | Borrar la cuenta | automático | Claude (agente 03) | Cuenta borrada; citas sin enlace | Pasó en la corrida completa del 2026-12-05 (44 de 44) | probado automático | salida local de `npm run pruebas` | 2026-12-05 |
| cuenta-07 | Errores de api/cuenta | automático | Claude (agente 03) | 400, 401, 403 y 405 sin cambiar nada ajeno | Pasó en la corrida completa del 2026-12-05 (44 de 44) | probado automático | salida local de `npm run pruebas` | 2026-12-05 |
| cuenta-08 | Errores en pantalla | automático | Claude (agente 03) | Se explican y se puede reintentar | Pasó en la corrida completa del 2026-12-05 (44 de 44) | probado automático | salida local de `npm run pruebas` | 2026-12-05 |
| cuenta-09 | Claro, oscuro y texto grande | automático | Claude (agente 03) | Nada se sale; toques de 44; teclado | Pasó en la corrida completa del 2026-12-05 (44 de 44) | probado automático | salida local de `npm run pruebas` | 2026-12-05 |
