# 9SM NEXO

Sitio estático (`index.html`, `panel-barbero.html`) con funciones en `api/` (Vercel) y Firebase Realtime Database. `web-9sm-nexo.html` es copia exacta de `index.html`. El diseño aprobado está en `diseno/`.

Al publicar cambios en las páginas, sube `version.txt` y el `BUILD` de cada HTML. Los cambios de `database.rules.json` se aplican en Firebase después de publicar.

## Herramientas

| Herramienta | Para qué | Comando |
|---|---|---|
| Firebase Emulator Suite (`firebase-tools`) | Base de datos y accesos de prueba, proyecto ficticio `demo-9sm` | `npm run emuladores` |
| Java 21 en `~/.cache/9sm-java` | Lo necesita el emulador de la base | `npm run java` (una vez por computador) |
| Servidor local (`pruebas/servidor.mjs`) | Sirve la web y `api/` contra los emuladores | `npm run local` en http://127.0.0.1:5310 |
| Reinicio de la base de pruebas | Datos de partida conocidos | `npm run base:reiniciar` (con emuladores y servidor encendidos) |
| Playwright | Matriz de flujos | `npm run pruebas` |
| Revisión del computador | Dice qué falta | `npm run doctor` |

Preparar un computador nuevo: `npm install`, `npm run java`, `npx playwright install chromium`, `npm run doctor`.

Para recorrer la app a mano: `npm run emuladores`, `npm run local` y `npm run base:reiniciar` en tres terminales. Barberos de prueba: `barbero1@9smnexo.com` (administrador) y `barbero2@9smnexo.com`, clave `prueba123`.

## Verificación

1. `npm run chequeo` (sintaxis de `api/`, `pruebas/` y los scripts de las páginas).
2. `npm run pruebas` (enciende emuladores y servidor, corre toda `docs/pruebas/flujos.md`). Los puertos 5310, 9310 y 9311 deben estar libres.

La base de pruebas nunca es la real: el servidor local reescribe el HTML al servirlo y las pruebas fallan si la página intenta llegar a `sm-72741` o a `9sm.site`. Las notificaciones push no salen: quedan en `/__pruebas/avisos`.
