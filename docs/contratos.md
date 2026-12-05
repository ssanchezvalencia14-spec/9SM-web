# Contratos entre partes

Lo que cada tarea puede dar por hecho de las otras. Datos y rutas de la base: `docs/datos.md`. Si una tarea necesita cambiar un contrato, lo anota en su PR y avisa al orquestador antes de tocarlo.

## Reglas comunes de `api/`

| Tema | Contrato |
|---|---|
| Sesión | `Authorization: Bearer <idToken>` de Firebase. Web: `Nexo.sesion.token()`. Panel: `firebase.auth().currentUser.getIdToken()` |
| Quién es quién | `c.sesion(req)` (token verificado o `null`), `c.esCliente(tok)` (Google), `c.personal(tok)` (`{ id, admin }` según `personal/{uid}`, o `null`). Nunca se decide por el correo ni por cómo entró la cuenta |
| Cuerpo | JSON. `c.cuerpo(req)` |
| Respuesta correcta | `200` con `{ ok: true, ... }` (o los datos pedidos en un `GET`) |
| Errores | `{ error: 'texto para mostrar' }` con `c.fallo(res, código, texto, extra)`. `400` datos no válidos (con `campo` si aplica), `401` sin sesión, `403` sesión que no sirve para esto, `404` no existe o no es tuyo, `405` método, `409` estado que no lo permite, `500` fallo interno (sin detalles) |
| CORS | `c.cors(req, res)` al empezar (permite `GET, POST, DELETE` y `Authorization`) |
| Avisos a un cliente | `c.avisarCuenta(uid, { tipo, titulo, texto, url? })`: lo deja en Mi cuenta y lo manda a sus celulares |
| Modelo | `api/_modelo.js`: `RUTAS`, `PREMIOS`, `FIDELIDAD_INICIAL`, `whatsapp()`, `errorPorcentajes()`, `sortear()` |
| Límite de Vercel | Plan gratuito: hasta 12 funciones. Hoy hay 8 (`agenda`, `avisar`, `cancelar`, `cuenta`, `fidelidad`, `mis-citas`, `recordatorios`, `suscribir`). Archivos que empiezan por `_` no cuentan |

## `api/cuenta` (tarea 2)

Solo clientes con Google. Sin sesión: `401 { error: 'Inicia sesión' }`. Con sesión que no es de Google: `403`.

| Método | Entrada | Salida | Errores |
|---|---|---|---|
| `GET` | (nada) | `{ uid, nuevo, perfil, proximas, historial }`. `nuevo: true` si no hay `perfil` (pedir WhatsApp). `perfil`: `{ nombre, correo, whatsapp }` o `null`. `proximas` y `historial`: `{ clave: cita }` con los campos de `api/mis-citas`; próximas = `pending` desde hoy (Colombia); historial = el resto, las 50 más recientes | `401`, `403`, `500` |
| `PUT` | `{ nombre, whatsapp }` | `{ ok: true, perfil }`. Limpia el WhatsApp con `whatsapp()`; pone `creado` la primera vez, `actualizado` siempre; `correo` sale del token | `400 { error, campo: 'nombre' \| 'whatsapp' }`, `401`, `403` |
| `DELETE` | (nada) | `{ ok: true, citasDesligadas: n }`. Quita `uid` de sus citas (quedan en la barbería), borra `cuentas/{uid}`, `pushSubs/cuentas/{uid}` y el usuario de Firebase Auth | `401`, `403`, `500` |

El perfil se guarda por `PUT /api/cuenta`. Las reglas también dejan al dueño escribir `cuentas/{uid}/perfil` directo (con los mismos límites), pero la web usa la función.

## `api/cancelar` (ya existe; ampliada en la tarea 0)

`POST { clave, telefono }` como hoy, o `POST { clave }` con la sesión de Google de la cuenta ligada a la cita. Salida `{ ok: true }` o `{ ok: true, yaEstaba: true }`. Errores: `400` sin teléfono ni sesión, `404` no es tuya, `409` ya no se puede o falta menos de una hora.

## `api/fidelidad` (tarea 3)

Todo por `POST { accion, ... }`. `porcentajes` lo puede leer cualquiera con sesión; lo demás es solo del personal (`401` sin sesión, `403` si no es barbero o administrador). Otros errores comunes: `405` si no es `POST`, `400` con acción desconocida o sin `clave`.

| `accion` | Entrada | Salida | Errores |
|---|---|---|---|
| `sellar` | `{ clave }` (cita) | `{ ok: true, sello: { numero, ciclo }, premio: { id, tipo, vence } \| null }`. Sin `uid` en la cita: `{ ok: true, sinCuenta: true }`. Pagada con corte gratis (canjeado de verdad en esa cita, no solo escrito en `bookings/{clave}/premio`): `{ ok: true, sinSello: 'corteGratis' }`. Ya sellada: `{ ok: true, yaEstaba: true, sello, premio }`. El `id` del premio es la clave de la cita que lo dio. Deja `bookings/{clave}/sello` | `404` cita, `409` cita no completada (`status` distinto de `done`) |
| `premios` | `{ clave }` (cita que se está atendiendo) | `{ ok: true, cliente: { nombre }, premios: [{ id, tipo, vence }], premioCita }` con los premios `disponible` y sin vencer de la cuenta de la cita (los vencidos pasan a `vencido`); `premioCita`: el premio ya puesto en esa cita o `null`. Sin cuenta: `premios: []` | `404` |
| `canjear` | `{ clave, premio }` | `{ ok: true, premio: { id, tipo } }`. Solo en una cita `pending` (el premio se usa antes de completar). Primero pone `bookings/{clave}/premio` (transacción: pendiente y sin otro premio) y luego `disponible` → `canjeado` (`canjeadoEn`, `canjeadoPor`, `citaCanje`); si lo segundo falla, deshace lo primero. Repetir el mismo canje en la misma cita responde igual. Si la cita del canje se canceló sin haberse pagado (`paidAt`), el premio vuelve a `disponible` (también al listar con `premios`) y se quita `bookings/{clave}/premio` de la cancelada | `404` cita, premio o cita sin cuenta (un premio de otra cuenta no se encuentra: `404`), `409` ya canjeado, vencido, cita no pendiente o con otro premio |
| `porcentajes` | `{ config }` para guardar (solo administrador); sin `config`, solo lee | `{ ok: true, config }` | `400 { error }` con el texto de `errorPorcentajes()`, `403` si no es administrador |
| `personal` (P08) | Solo administrador. Sin `dar`: lista. `{ dar: id }`: da acceso a ese barbero de `siteConfig/config/barbers` | Lista: `{ ok: true, barberos: [{ id, nombre, correo, estado, creada }] }`, `estado`: `activo`, `sinAcceso`, `sinCuenta`, `noValida` (no es de correo y clave, o es de Google). `dar`: `{ ok: true, barbero }` y escribe `personal/{uid}` con `admin: false` (o el que ya tenía) | `403` si no es administrador, `404` barbero no está o sin correo, `409` sin cuenta o cuenta no válida |

Reglas de negocio: un sello por cita atendida con cuenta; sorteo en el sello 5 y en el 10 con la tabla vigente, guardada en el premio; al 10 la tarjeta vuelve a 0 y sube `ciclo`; el premio vence a los `venceDias`; un premio por cita. Cada sello y cada premio dejan un aviso con `c.avisarCuenta` (solo la primera vez).

Idempotencia: el sello, la tarjeta y el premio se escriben en una sola transacción sobre `cuentas/{uid}`; si la cita ya tiene sello no se toca nada. Dentro de una misma instancia, dos pedidos a la vez de la misma cita comparten el resultado.

## `api/suscribir` (tarea 5 la amplía)

| `rol` | Entrada | Salida |
|---|---|---|
| `cliente` (hoy) | `{ sub, claves }` | `{ ok: true, citas: n }` |
| `barbero` (hoy; endurecido en la tarea 0) | `{ sub, idToken }` | `{ ok: true, barbero: id }`; `403` si su `uid` no está en `personal/` |
| `cuenta` (tarea 5) | `{ sub }` con `Authorization` de Google | `{ ok: true }`. Guarda en `pushSubs/cuentas/{uid}/{idSub}` y pone `cuentas/{uid}/estado/avisosActivos`. Ese celular sale de las demás cuentas (recibe los de una sola). `401`/`403` como `api/cuenta`; también `401` si la cuenta ya se borró |
| `cuenta` con `quitar` (tarea 5) | `{ sub, uid, quitar: true, apagar? }`, sin sesión: vale tener la suscripción completa | `{ ok: true }` siempre. Quita ese celular de la cuenta y de las citas de esa cuenta; no toca citas sin cuenta ni el panel; no crea nada. Con `apagar` y la sesión de esa cuenta, si no queda ningún celular borra `estado/avisosActivos`. `400` con `uid` no válido |

## `api/recordatorios` y `api/avisar` (tarea 5)

| Función | Cambio |
|---|---|
| `recordatorios` | Además de `pushSubs/citas/{clave}`, manda a `pushSubs/cuentas/{uid}` si la cita tiene `uid`, sin repetir un mismo celular, y deja el aviso (`recordatorio`) en Mi cuenta. Entre las 10 a. m. y las 7 p. m. (Colombia) manda «ya toca corte» a las cuentas con avisos activos cuya `estado/ultimaReserva` tiene 21 días o más, sin citas pendientes por venir ni citas sin cancelar en esos 21 días; marca `estado/yaTocaEnviado` y sale una sola vez por temporada sin reservar. Si la cuenta ya no existe no se escribe nada. Mismo `Authorization: Bearer CRON_SECRET` y misma salida `{ ok, enviados }` |
| `avisar` | En `nueva`, si la cita tiene `uid`, actualiza `cuentas/{uid}/estado/ultimaReserva`. En `cancelada`, avisa también a la cuenta (celulares sin repetir y aviso `cancelada` en Mi cuenta). Las piezas comunes de avisos están en `api/_avisos.js` |

## Web (`index.html` y su copia)

Ninguna tarea de las olas 1 y 2, salvo la 1 (bloque de carga), edita `index.html`. Todo se monta desde su archivo.

| Pieza | Contrato |
|---|---|
| `js/sesion.js` | `window.Nexo.sesion`: `listo`, `usuario()`, `entrar()`, `salir()`, `token(forzar)`, `alCambiar(fn)`, `paraReservar()`, y `Nexo.cargarCss(ruta)`. Detalle en la cabecera del archivo. Solo cuentas de Google cuentan como cliente |
| Evento `nexo:sesion` | `detail: { usuario }` cada vez que cambia la sesión |
| Evento `nexo:reserva` | Lo lanza `index.html` al confirmar una reserva. `detail: { claves, codigo, fechas, hora, servicio, barbero, nombre, telefono }`. Si había sesión, las citas ya llevan `uid` |
| Evento `nexo:cuenta-abierta` | Lo lanza `js/cuenta.js` al pintar Mi cuenta. `detail: { uid }`. Ya existen `#cuentaTarjeta`, `#cuentaPremios` y `#cuentaAvisos` |
| Datos de la cuenta | Lectura en tiempo real: `firebase.app('booking-public').database().ref('cuentas/' + uid)`. Citas propias: `.ref('bookings').orderByChild('uid').equalTo(uid)` |
| Estilos | Cada archivo `js/x.js` carga su `css/x.css` con `Nexo.cargarCss('css/x.css')`. Tokens de `diseno/tokens.css` |

| Punto de montaje (`index.html`) | Dónde | Dueña |
|---|---|---|
| `#montajeCuentaBoton` | Barra de arriba, antes del botón de menú | Tarea 2 |
| `#montajeCuentaMenu` | Menú del celular, debajo de «Mis citas» | Tarea 2 |
| `#montajeCuentaReserva` | Paso Confirmar, encima de «Tus datos» | Tarea 2 |
| `#montajeCuentaMisCitas` | Hoja Mis citas, encima de la búsqueda por teléfono | Tarea 2 |
| `#montajeCuenta` | Final de la página: hoja Mi cuenta | Tarea 2 |
| `#cuentaTarjeta`, `#cuentaPremios` | Dentro de Mi cuenta (los crea la tarea 2) | Tarea 4 |
| `#cuentaAvisos` | Dentro de Mi cuenta (lo crea la tarea 2) | Tarea 5 |
| `#montajeAvisosReserva` | Cita confirmada, sobre el texto de avisos | Tarea 5 |

Todos empiezan con `hidden`: así la web se ve igual mientras estén vacíos. Quien pinta algo dentro quita el `hidden`.

## Panel (`panel-barbero.html`, tarea 3)

| Pieza | Contrato |
|---|---|
| `js/panel-fidelidad.js` | Archivo de la tarea 3, ya cargado al final del panel |
| Evento `nexo:cita-completada` | El panel lo lanza al guardar el pago de una cita que se completa. `detail: { clave, cita }`. La tarea 3 llama ahí a `sellar`. Además, cada vez que llegan las citas, el panel pide `sellar` para las completadas con `uid` de los últimos 30 días que siguen sin `sello` (sin red al completar, otro equipo con un panel viejo) |
| `window.NexoFidelidad` | Lo deja `js/panel-fidelidad.js`: `abrirPago(clave, cita, completar)` (premios en la hoja de pago, `#payPremios`), `alCargarCitas(citas)`, `insignias(cita)` (sello y premio en la fila), `abrirPorcentajes()` (pestaña Fidelidad, `#fidelidadView`), `accesoCargar()` (Personalizar web › Acceso al panel, `#accesoLista`) |
| Administrador | El panel decide qué mostrar con `siteConfig/config/barbers` y `BARBER_MAP`; el servidor decide con `personal/{uid}/admin` (`c.personal`). La pantalla de porcentajes se muestra a quien el panel trate como administrador, y el servidor responde `403` si no lo es en `personal/` |

## Archivos por tarea

| Tarea | Ola | Archivos |
|---|---|---|
| 1 Carga corta | 1 | Bloque de carga de `index.html` y su copia |
| 2 Mi cuenta | 1 | `js/cuenta.js`, `css/cuenta.css`, `api/cuenta.js` |
| 3 Fidelidad y panel | 1 | `api/fidelidad.js`, `panel-barbero.html`, `js/panel-fidelidad.js` |
| 4 Tarjeta | 2 | `js/fidelidad.js`, `css/fidelidad.css` |
| 5 Avisos | 2 | `js/avisos.js`, `css/avisos.css`, `api/suscribir.js`, `api/recordatorios.js`, `api/avisar.js`, `api/_avisos.js` |

Zona común de todas: `docs/` (salvo `tablero.md`, `pendientes.md` y `bitacora-skill.md`) y `pruebas/`. Para no chocar en la misma ola, cada tarea agrega archivos propios (`pruebas/e2e/<id>.spec.mjs` y, si necesita datos o ayudas nuevas, `pruebas/datos-<tarea>.mjs`) y no edita los compartidos (`pruebas/datos.mjs`, `pruebas/e2e/base.mjs`, `pruebas/entorno.mjs`); si hace falta, lo anota en su PR. `api/_comun.js` y `api/_modelo.js` son de la base común: si una tarea necesita cambiarlos, lo anota en su PR.
