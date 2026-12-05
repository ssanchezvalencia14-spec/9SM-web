# Ficha · 9SM: carga corta, cuentas, avisos y fidelidad

Estado: `Ficha aprobada` el 2026-12-04, con el pedido de que el borde de la tarjeta también brille (incluido en la muestra). Pantalla de muestra: `docs/muestra/mi-cuenta.html`.

| Campo | Contenido |
|---|---|
| Problema | La carga inicial tarda más de 7 s. El cliente no tiene cuenta: busca sus citas por teléfono. No hay fidelización |
| Resultado | La web abre en unos 2 s (una vez por visita), el cliente ve citas, avisos y premios en su cuenta, y vuelve por la tarjeta |
| Usuarios y roles | Cliente (celular), barbero (panel), administrador (panel) |
| Antes y después | Antes: reserva y busca por teléfono. Después: entra con Google (opcional), reserva con datos rellenados, activa avisos una vez y junta sellos |
| Partes | Carga corta · entrada con Google · Mi cuenta (próximas, historial, tarjeta, premios, avisos) · sello al completar cita · sorteo en el servidor · canje en el panel · porcentajes editables por el administrador |
| Diseño | Manda `diseno/` (Apple HIG, acento grafito, apariencia del sistema), aprobado el 19-11-2026. La tarjeta de fidelidad es negra, con borde plateado que brilla (reflejo giratorio y halo) y brillo que sigue el dedo o el cursor, en modo claro y oscuro (quieto si el celular pide menos movimiento) |
| Datos sensibles | Nombre, correo, WhatsApp, historial. Cada cliente lee solo lo suyo; sellos y premios solo los escribe el servidor |
| Listo cuando | Los criterios de abajo se ven en pantalla |

## Reglas de negocio (dueño: la persona de 9SM)

| Regla | Detalle |
|---|---|
| Cuenta | Google; se pide el WhatsApp la primera vez. Reservar sin cuenta sigue posible |
| Qué cuenta | Solo citas reservadas con la sesión iniciada |
| Sello | 1 por cita atendida; no suma la pagada con corte gratis |
| Inicio | Todos empiezan en 0 |
| Sorteo | En el sello 5 y en el 10; al llegar a 10 la tarjeta reinicia |
| Premio | Vence a los 60 días, uno por cita, no se acumula, lo canjea el barbero |
| Avisos | Se activan una vez por cuenta; lista de avisos en Mi cuenta; "ya toca corte" a los 21 días sin reservar |

| Premio | Sello 5 | Sello 10 |
|---|---|---|
| Descuento 5 % | 50 % | 0 % |
| Descuento 10 % | 20 % | 30 % |
| Mascarilla | 25 % | 30 % |
| Corte gratis | 5 % | 40 % |

## Operación (confirmada el 2026-12-04)

| Tema | Decisión |
|---|---|
| Alta | El cliente entra con Google; los barberos siguen como hoy |
| Recuperar acceso | Lo resuelve Google; no hay contraseña propia |
| Borrar cuenta | El cliente la borra desde Mi cuenta; sus citas quedan en la barbería sin enlace a la cuenta |
| Sellos a mano | No: todos empiezan en 0 y solo suman las citas atendidas |

## Listo cuando
1. La carga desaparece en unos 2 s y no vuelve a salir en la misma visita.
2. Un cliente entra con Google, guarda su WhatsApp y ve solo sus citas.
3. Al completar una cita en el panel aparece el sello en Mi cuenta.
4. En el sello 5 y en el 10 sale un premio que no cambia al recargar.
5. El barbero canjea un premio y no se puede usar dos veces.
6. Los avisos se activan una vez y sirven para las citas siguientes.
