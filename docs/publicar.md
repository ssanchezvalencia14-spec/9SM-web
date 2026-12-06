# Publicar (fase 5)

Borrador. Nada de este archivo está ensayado todavía. Nada se ejecuta sin `Publicar autorizado` escrito por la persona.

## Antes de la frase

| Paso | Quién | Estado |
|---|---|---|
| Revisión de seguridad: permisos por rol, secretos, entradas de usuario, datos sensibles (P11) | Orquestador | hecha 2026-12-06: sin hallazgos altos; P28 confirmado y registro con correo apagado por la persona |
| Comprobar en Vercel que existen `FIREBASE_SERVICE_ACCOUNT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `CRON_SECRET` en producción, y `CRON_SECRET` en los secretos de GitHub (sin ver valores) | Orquestador, con permiso | pendiente |
| Pendientes en cero o aceptados por escrito | Orquestador y persona | pendiente |
| Respaldo: exportar la base desde la consola de Firebase y copiar las reglas que hoy están aplicadas | Persona de 9SM | pendiente |
| Anotar el despliegue de producción actual en Vercel (el de `8aaaa2d`) para poder volver | Orquestador | pendiente |
| Subir `version.txt` y `BUILD` por PR (P13) | Orquestador | hecho: 20261206a |
| Registro con correo apagado en Firebase (P28, hecho 2026-12-06) | Persona de 9SM | hecho; hay que volver a encenderlo en el paso 5 |

## Publicar, en este orden (P10)

1. Promover a producción el commit de `main` (pasos en `AGENTS.md`, sección Publicar).
2. `node herramientas/personal.mjs --real`: revisar cada fila y la fecha en que se creó la cuenta.
3. `node herramientas/personal.mjs --real --aplicar`. `FIREBASE_SERVICE_ACCOUNT` va en el entorno, nunca en un archivo ni en el chat.
4. Aplicar `database.rules.json` en Firebase.
5. **Volver a encender «Habilitar creación (registro)»** en Authentication, Configuración, Acciones del usuario: con él apagado, un cliente nuevo no puede crear su cuenta de Google (`auth/admin-restricted-operation`). Es seguro hacerlo solo después del paso 4. Luego activar Google (P04): antes de las reglas nuevas, cualquier cuenta de Google tendría permisos de barbero. La persona, en la consola de Firebase, proyecto `sm-72741`: Authentication, Sign-in method, proveedor Google, activar, elegir correo de soporte y guardar; Authentication, Settings, Authorized domains, agregar `9sm.site`.
6. Probar en producción desde un celular real (P16) y registrar en `docs/pruebas/registro.md`.

## Volver atrás

| Qué falla | Qué hacer |
|---|---|
| La web o `api/` | En Vercel, Instant Rollback o «Promote to Production» sobre el despliegue anotado |
| El panel queda vacío o las reglas niegan de más | Pegar las reglas copiadas antes de publicar |
| Datos dañados | Restaurar el respaldo exportado. Se pierde lo escrito después del respaldo: decidirlo con la persona |

Si se vuelve a la web anterior hay que volver también a las reglas anteriores, y al revés: comprobar en el ensayo qué combinaciones funcionan.

## Operación

| Tema | Guía |
|---|---|
| Alta de cliente | Entra con Google y escribe su WhatsApp |
| Alta de barbero | Crear su cuenta de correo y clave en Firebase, ponerlo en Personalizar web, Barberos, guardar y usar «Dar acceso» |
| Baja de barbero | Borrar `personal/{uid}` en la consola de Firebase |
| Recuperar acceso | Cliente: lo resuelve Google. Barbero: restablecer la clave desde la consola de Firebase |
