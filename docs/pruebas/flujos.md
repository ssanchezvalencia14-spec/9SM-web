# Matriz de flujos

Cada fila es un flujo que el verificador prueba en cada ciclo. Tiene una prueba automática en `pruebas/e2e/<id>.spec.mjs` que reinicia la base de pruebas, deja los datos de partida, sigue los pasos y comprueba el resultado. Se pasa solo si pasan todas.

- `id`: fijo y único (`modulo-NN`). No se reutiliza aunque se borre la fila.
- `pantalla del diseño`: el id de `diseno/pantallas.md`.
- `datos de partida`: con qué queda la base de pruebas antes de este flujo. Siempre hay dos barberos (b1 administrador, b2) y dos clientes con cuenta de Google (Carla y Nico, ver `pruebas/datos.mjs`).

| id | flujo | pantalla del diseño | datos de partida | pasos | resultado esperado |
|---|---|---|---|---|---|
| reserva-01 | Un cliente reserva una cita | web-reserva-confirmada | sin citas | Elige barbero, NEXO Cut, mañana, la primera hora libre, escribe nombre y WhatsApp y confirma | Cita confirmada, guardada como pendiente y la hora ya no está libre |
| miscitas-01 | Buscar las citas por teléfono | web-mis-citas | dos citas mañana de dos teléfonos distintos | En Mis citas escribe un teléfono y busca | Ve solo la suya |
| miscitas-02 | Cancelar una cita | web-mis-citas-cancelada | una cita mañana | Busca por teléfono, cancela y confirma | Queda cancelada por el cliente y la hora vuelve a estar libre |
| avisos-01 | Recordatorios de citas | sin pantalla (api/recordatorios) | citas dentro de 2, 20 y 40 horas, con avisos activados | Ejecutar los recordatorios dos veces con la clave | La primera manda 2 avisos, la segunda ninguno; sin clave responde 401 |
| panel-01 | Un barbero entra al panel | panel-hoy | una cita hoy de b1 y otra de b2 | Entra como b2 y abre Hoy | Ve su cita y no la de b1 |
| panel-02 | Registrar el pago de una cita | panel-cita-pago | una cita hoy de b1 | Entra como b1, abre Hoy, Completar, Efectivo | La cita queda completada y pagada en efectivo por 35.000 |
| cuenta-00 | Entrar con Google y reservar con la cuenta (base común) | sin pantalla nueva (web-reserva-confirmada) | sin citas; clientes Carla y Nico con cuenta de Google | Entra con Google (ventana del emulador), reserva NEXO Cut mañana y sale | La cita queda con el uid de Carla, ella la ve con la consulta por uid y, al salir, la sesión se cierra y no se recuerda. Si la base rechaza la sesión, la cita queda igual, sin cuenta |
| carga-01 | La carga inicial dura unos 2 s y sale una vez por visita | web (pantalla de carga) | base de pruebas recién reiniciada | Abre la web en celular y en PC en modo oscuro, espera, recarga y abre otra pestaña; repite con una foto que tarda, con «menos movimiento» y con el almacenamiento bloqueado | Se va en unos 2 s mostrando el logo, no repite al recargar, vuelve en una visita nueva, no destapa la página antes de que cargue (tope de 7 s) y con «menos movimiento» queda quieta y se va en 1 s |
