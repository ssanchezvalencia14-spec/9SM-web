# 9SM NEXO

Sitio estático (`index.html`, `panel-barbero.html`) con funciones en `api/` (Vercel) y Firebase Realtime Database. `web-9sm-nexo.html` es copia exacta de `index.html`. El diseño aprobado está en `diseno/`.

Antes de cambiar algo lee `docs/ficha.md`, `docs/plan.md`, `docs/datos.md` (modelo de datos y roles) y `docs/contratos.md` (qué archivo es de qué tarea, rutas de `api/`, puntos de montaje y eventos).

Al publicar cambios en las páginas, sube `version.txt` y el `BUILD` de cada HTML. Los cambios de `database.rules.json` se aplican en Firebase después de publicar.

## Herramientas

| Herramienta | Para qué | Comando |
|---|---|---|
| Firebase Emulator Suite (`firebase-tools`) | Base de datos y accesos de prueba, proyecto ficticio `demo-9sm` | `npm run emuladores` |
| Java 21 en `~/.cache/9sm-java` | Lo necesita el emulador de la base | `npm run java` (una vez por computador) |
| Servidor local (`pruebas/servidor.mjs`) | Sirve la web y `api/` contra los emuladores | `npm run local` |
| Reinicio de la base de pruebas | Datos demo con todos los roles | `npm run base:reiniciar` (con emuladores y servidor encendidos) |
| Playwright | Matriz de flujos y reglas de la base | `npm run pruebas` |
| Comparación visual | «Se ve igual que antes» | `npm run pantallas` (ver abajo) |
| Puertos del worktree | Cada hilo usa los suyos | `npm run puertos -- 5320` |
| Revisión del computador | Dice qué falta | `npm run doctor` |
| Lista del personal | Quién es barbero o administrador para las reglas y `api/` | `node herramientas/personal.mjs` (ver Publicar) |

Preparar un computador o worktree nuevo: `npm install`, `npm run java`, `npx playwright install chromium`, `npm run puertos -- <puerto web de tu hilo>` (tabla Recursos de `docs/plan.md`) y `npm run doctor`.

## Puertos

Cada hilo tiene sus puertos en `docs/plan.md`. `npm run puertos -- 5320` deja web 5320, base 9320 y accesos 9321 en `.puertos.local.json` (ignorado por git); sin ese archivo se usan 5310, 9310 y 9311. También se pueden pasar `PUERTO_WEB`, `PUERTO_BASE` y `PUERTO_ACCESO`. Emuladores, servidor, datos y pruebas leen los mismos puertos de `pruebas/entorno.mjs`.

## Recorrer la app a mano

`npm run emuladores`, `npm run local` y `npm run base:reiniciar` en tres terminales; la web queda en `http://127.0.0.1:<puerto web>`.

| Rol | Cómo entrar |
|---|---|
| Administrador | Panel, `barbero1@9smnexo.com`, clave `prueba123` |
| Barbero | Panel, `barbero2@9smnexo.com`, clave `prueba123` |
| Cliente | Web, «Entrar con Google»: la ventana del emulador lista a Carla (`cliente1@ejemplo.test`, con historia) y a Nico (`cliente2@ejemplo.test`, nuevo) |
| Sin cuenta | Web, reservar con nombre y teléfono |

## Verificación

1. `npm run chequeo` (sintaxis de `api/`, `js/`, `pruebas/` y los scripts de las páginas).
2. `npm run pruebas` (enciende emuladores y servidor y corre todo). `npm run pruebas:flujos` corre solo `docs/pruebas/flujos.md`; `npm run pruebas:reglas`, solo las reglas de la base por rol y las piezas comunes de `api/`. Los puertos de tu hilo deben estar libres.
3. Si cambias algo que se ve: con emuladores y servidor encendidos, `npm run pantallas -- --update-snapshots` en la versión de antes y `npm run pantallas` en la nueva. Compara web y panel en celular y PC; las capturas quedan en `evidencia/pantallas/` (ignorada por git).

La base de pruebas nunca es la real: el servidor local reescribe el HTML al servirlo y las pruebas fallan si la página intenta llegar a `sm-72741` o a `9sm.site`. Las notificaciones push no salen: quedan en `/__pruebas/avisos`. La ventana de Google del emulador carga estilos de `unpkg.com`: la prueba `cuenta-00` necesita internet.

## Publicar

`vercel.json` apaga la publicación automática de `main` (`git.deploymentEnabled.main: false`) hasta la fase 5. Las ramas siguen creando vistas previas. Unir una PR a `main` ya no publica. Para publicar a mano, con `Publicar autorizado`:

1. En Vercel, Deployments, elegir la vista previa del commit de `main` que se quiere publicar (o la de la PR) y usar «Promote to Production». Vercel la reconstruye con las variables de producción.
2. O, desde una copia de `main` enlazada al proyecto con la CLI de Vercel: `vercel deploy --prod`.
3. Antes de aplicar las reglas nuevas, llenar la lista del personal: `node herramientas/personal.mjs --real` (muestra el plan con la fecha en que se creó cada cuenta: confirma que cada una es del barbero antes de seguir) y `--real --aplicar`, con `FIREBASE_SERVICE_ACCOUNT` en el entorno (nunca en un archivo). Sin esa lista los barberos no ven nada en el panel.
4. Aplicar `database.rules.json` en Firebase y probar en producción (panel con un barbero y web con y sin cuenta).

Para volver a la publicación automática, quitar el bloque `git` de `vercel.json`.
