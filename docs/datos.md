# Modelo de datos

Base: Firebase Realtime Database. Reglas: `database.rules.json` (se aplican en Firebase solo al publicar). Pruebas de las reglas: `npm run pruebas:reglas`. Constantes y reglas de negocio puras: `api/_modelo.js`.

## Roles

| Rol | Cómo entra | Cómo lo reconocen las reglas | Cómo lo reconoce `api/` |
|---|---|---|---|
| Sin cuenta | No entra | `auth == null` | Sin `Authorization` |
| Cliente | Google (web pública) | `auth.token.firebase.sign_in_provider === 'google.com'` | `c.esCliente(tok)` |
| Barbero | Correo y clave (panel) | Su `uid` está en `personal/{uid}` | `c.personal(tok)` → `{ id, admin: false }` |
| Administrador | Correo y clave (panel) | Igual que barbero | `c.personal(tok)` → `{ id, admin: true }` |

Antes, cualquier sesión (`auth != null`) tenía los permisos de un barbero. Ahora una cuenta de Google es solo cliente, y ser barbero exige estar en la lista `personal/{uid}`. No basta con entrar con correo y clave: cualquiera puede crear una cuenta así con la clave pública de Firebase, o ligarle una clave a su cuenta de Google. Las reglas no distinguen barbero de administrador; eso lo decide `api/` con `personal/{uid}/admin`.

### Lista del personal (`personal/{uid}`)

`{ id, correo, admin }`: `id` es el del barbero en `siteConfig/config/barbers` (`b1`, `b2`…, o `admin`). La lee solo su dueño; nadie la escribe desde una sesión, ni el administrador. La escriben la consola de Firebase y `herramientas/personal.mjs`, que la arma con los correos de `siteConfig/config/barbers` (y los de respaldo del panel) y las cuentas de correo y clave que existan.

| Momento | Qué hacer |
|---|---|
| Fase 5, antes de aplicar las reglas nuevas | `node herramientas/personal.mjs --real` (muestra el plan) y luego `--real --aplicar`, con `FIREBASE_SERVICE_ACCOUNT` en el entorno. Sin esto el panel se queda sin datos |
| Nuevo barbero | Crear su cuenta de correo y clave en Firebase, ponerlo con su correo en Personalizar web › Barberos y guardar; después, en Personalizar web › Acceso al panel, «Dar acceso» (lo hace `api/fidelidad` › `personal`, siempre como barbero). También sirve correr la herramienta o agregar `personal/{uid}` en la consola. Hasta entonces su panel no ve citas ni le llegan avisos |
| Quitar a un barbero o cambiar quién es administrador | Borrar o editar `personal/{uid}` en la consola (la herramienta no borra). Quitarlo de la configuración del panel no le quita el acceso |

## Árbol

```
bookings/{clave}            cita (ya existía)
clients/{teléfono}          ficha para marketing por teléfono (ya existía)
inventory/{id}              inventario (ya existía)
siteConfig/config, images   configuración de la web (ya existía)
reviews/{id}                reseñas (ya existía)
personal/{uid}              barberos y administradores (nuevo; solo consola o herramienta)
cuentas/{uid}               cuenta de un cliente con Google (nuevo)
  perfil                    lo escribe el cliente
  tarjeta                   lo escribe el servidor
  sellos/{claveCita}        lo escribe el servidor
  premios/{id}              lo escribe el servidor
  avisos/{id}               lo escribe el servidor; el cliente solo marca «leido»
  estado                    lo escribe el servidor
fidelidad/config            porcentajes del sorteo (nuevo; lo escribe el servidor)
pushSubs/citas/{claveCita}/{idSub}    suscripción por cita (ya existía; solo servidor)
pushSubs/barberos/{barberId}/{idSub}  suscripción de barbero (ya existía; solo servidor)
pushSubs/cuentas/{uid}/{idSub}        suscripción de una cuenta (nuevo; solo servidor)
```

## Cita (`bookings/{clave}`)

Campos de hoy: `date` (AAAA-MM-DD, Colombia), `time` (HH:MM), `mins`, `barber`, `barberName`, `service`, `nombre`, `telefono`, `status` (`pending`, `done`, `cancelled`, `blocked`), `code`, `ts`, serie (`seriesId`, `seriesEvery`, `seriesIndex`, `seriesTotal`), pago (`paymentMethod`, `paidAt`, `paidBy`, `paidAmount`), cancelación (`cancelledAt`, `cancelledBy`), avisos (`avisoNueva`, `avisoCancelada`, `rec24`, `rec2`).

| Campo nuevo | Tipo | Quién lo escribe | Para qué |
|---|---|---|---|
| `uid` | texto | La web al reservar con sesión de Google. Las reglas exigen que sea el `uid` de quien reserva | Liga la cita a la cuenta. Solo estas citas cuentan para sellos (ficha: «Qué cuenta») |
| `premio` | `{ id, tipo }` | `api/fidelidad` al canjear (solo con la cita `pending`) | Premio usado en esta cita. Una cita usa como mucho uno. Ni sin sesión ni con Google se puede crear una cita que ya lo traiga |
| `sello` | `{ numero, ciclo, ts }` o `{ sinSello: 'corteGratis', ts }` | `api/fidelidad` al sellar | Marca para el panel: muestra «Sello n/10» y sabe qué citas completadas siguen sin sello. Las reglas impiden que un cliente lo cree; la verdad está en `cuentas/{uid}/sellos` |

Quién lee: barbero y administrador, todo. Cliente: solo con la consulta `orderByChild('uid').equalTo(suUid)` (REST: `bookings.json?orderBy="uid"&equalTo="<uid>"&auth=<idToken>`). Hay índice en `uid`.

Quién escribe: barbero y administrador, todo. Sin cuenta o cliente: solo crear una cita nueva `pending` con `date`, `time` y `telefono`, solo con los campos que manda la web (`date`, `time`, `mins`, `barber`, `barberName`, `service`, `nombre`, `telefono`, `status`, `code`, `ts`, la serie y `uid`) y con `uid` solo si es el propio. Así nadie crea una cita con avisos marcados como enviados, pagos, `premio` o `sello`.

## Ficha por teléfono (`clients/{teléfono}`), P03

La web la escribe sin sesión al reservar (`PUT`, clave = dígitos del teléfono). Ahora solo se acepta así: clave de 7 a 15 dígitos, con `nombre` (1 a 80 letras) y `telefono` (hasta 25), y `ultimaCita` (AAAA-MM-DD) opcional; nada más. No se puede borrar, leer ni escribir la lista entera sin ser barbero. Riesgo que queda: alguien que conozca un teléfono puede cambiar el nombre de esa ficha. Para cerrarlo del todo, la ficha la tendría que escribir el servidor (queda en la propuesta de pendientes).

## Cuenta (`cuentas/{uid}`)

Lee: el dueño de la cuenta, barberos y administrador. Nadie más.

### `perfil` (lo escribe el cliente)

| Campo | Tipo | Regla |
|---|---|---|
| `nombre` | texto | 1 a 80 |
| `correo` | texto | hasta 120 (el de Google) |
| `whatsapp` | texto | solo dígitos, 10 a 15 (ej. `3001234567` o `573001234567`). Se pide la primera vez |
| `creado` | número (ms) | obligatorio, no en el futuro |
| `actualizado` | número (ms) | no en el futuro |

Solo lo escribe el propio cliente con sesión de Google. Si falta `perfil`, la cuenta es nueva: hay que pedir el WhatsApp.

### `tarjeta` (solo servidor)

`{ sellos, ciclo, total, actualizado }`. `sellos` va de 0 a 9 en la tarjeta actual; al llegar a 10 hay sorteo y vuelve a 0 con `ciclo + 1`. `total` cuenta todos los sellos de la cuenta. Todos empiezan en 0 (ficha). Si no existe, se trata como `{ sellos: 0, ciclo: 1, total: 0 }`.

### `sellos/{claveCita}` (solo servidor)

`{ numero, ciclo, ts }`. Uno por cita atendida (`status: 'done'`) con `uid` de la cuenta. La clave es la de la cita: así una cita no da dos sellos (se crea con transacción). No suma la cita pagada con un premio `corteGratis` (ficha).

### `premios/{id}` (solo servidor)

| Campo | Tipo | Detalle |
|---|---|---|
| `tipo` | texto | `descuento5`, `descuento10`, `mascarilla`, `corteGratis` (`PREMIOS` en `api/_modelo.js`) |
| `sello` | 5 o 10 | sorteo que lo dio |
| `ciclo` | número | tarjeta en la que salió |
| `cita` | clave | cita que dio el sello |
| `creado`, `vence` | ms | `vence = creado + venceDias` (60 días al empezar) |
| `estado` | texto | `disponible`, `canjeado`, `vencido` |
| `canjeadoEn`, `canjeadoPor`, `citaCanje` | ms, id de barbero, clave | al canjear |
| `liberado` | `{ cita, ts }` | si la cita del canje se canceló sin pagarse, el premio vuelve a `disponible` (se revisa al listar o canjear) |
| `tabla` | objeto | porcentajes con los que se sorteó (para que el resultado no cambie ni se discuta) |

El id del premio es la clave de la cita que dio el sello. El sorteo se hace una sola vez en el servidor y se guarda: recargar no cambia el premio. Se canjea una sola vez (transacción `disponible` → `canjeado`). Uno por cita y no se acumulan: una cita lleva como mucho un premio.

### `avisos/{id}` (lo escribe el servidor; el cliente marca leído)

`{ tipo, titulo, texto, ts, leido, url? }`. `tipo`: `premio`, `sello`, `cita`, `recordatorio`, `yaToca`, `cancelada`. El cliente solo puede poner `leido` en `true`/`false` en un aviso que ya existe.

### `estado` (solo servidor)

`{ avisosActivos, ultimaReserva, yaTocaEnviado }`. `avisosActivos`: ms en que activó los avisos (una vez por cuenta) o `null`. `ultimaReserva`: AAAA-MM-DD de la última cita reservada con la cuenta (para «ya toca corte» a los 21 días). `yaTocaEnviado`: AAAA-MM-DD del último «ya toca corte», para no repetirlo.

## Porcentajes (`fidelidad/config`, solo servidor)

```json
{
  "sorteos": {
    "sello5":  { "descuento5": 50, "descuento10": 20, "mascarilla": 25, "corteGratis": 5 },
    "sello10": { "descuento5": 0,  "descuento10": 30, "mascarilla": 30, "corteGratis": 40 }
  },
  "venceDias": 60,
  "actualizado": 0,
  "actualizadoPor": "inicial"
}
```

Cada sorteo suma 100, con enteros de 0 a 100 (`errorPorcentajes`). Las claves son `sello5` y `sello10`, no `5` y `10`: la base convierte en lista los objetos con claves numéricas. Lo lee cualquiera con sesión; lo cambia solo el administrador a través de `api/fidelidad`. Si no existe, vale `FIDELIDAD_INICIAL`.

## Borrar cuenta (ficha › Operación)

Lo hace `api/cuenta` (DELETE): quita `uid` de las citas de la cuenta (las citas quedan en la barbería), borra `cuentas/{uid}` y `pushSubs/cuentas/{uid}`, y borra el usuario de Firebase Auth.

## Datos demo (`pruebas/datos.mjs`)

| Rol | Cuenta | Clave |
|---|---|---|
| Administrador | `barbero1@9smnexo.com` (b1, en `personal/`) | `prueba123` |
| Barbero | `barbero2@9smnexo.com` (b2, en `personal/`) | `prueba123` |
| Cliente con historia | Carla, `cliente1@ejemplo.test`, uid `cliente-carla`, WhatsApp 3004445566 | Google (ventana del emulador) |
| Cliente nuevo | Nico, `cliente2@ejemplo.test`, uid `cliente-nico`, sin perfil | Google |
| Sin cuenta | Reserva con nombre y teléfono | No aplica |

`npm run base:reiniciar` deja además dos citas sin cuenta mañana, una cita próxima de Carla, una atendida con su quinto sello, un premio disponible y un aviso sin leer. Las pruebas usan `reiniciar({ citas, cuentas, conPersonal, ... })`, `tokenCliente('carla')`, `tokenBarbero(correo)`, los ataques `tokenIntruso()` y `tokenClienteConClave('carla')` y, en el navegador, `entrarConGoogle(page, 'carla')` de `pruebas/e2e/base.mjs`.
