# Pendientes y decisiones abiertas

## Antes de publicar

| id | Pendiente | Dueño | Estado |
|---|---|---|---|
| P04 | Activar acceso con Google en Firebase y autorizar `9sm.site`. Va **después** de aplicar las reglas nuevas: con las de hoy, cualquier sesión tiene permisos de barbero | Persona de 9SM | abierto |
| P28 | Las reglas de producción dan permisos de barbero a cualquier sesión. Comprobar si hoy se pueden crear cuentas de correo y clave con la clave pública; si se puede, ya hay exposición antes de publicar | Orquestador | abierto. 2026-12-05: captura de la consola con Google y correo y clave habilitados antes de publicar. Se recomendó desactivar la creación de cuentas (Authentication, Configuración, Acciones del usuario) hasta aplicar las reglas nuevas; la web publicada no crea cuentas. Falta confirmación |
| P10 | Publicar en este orden: publicar, correr la herramienta del personal (primero sin `--aplicar`), aplicar reglas. Si no, el panel queda vacío. Detalle en `docs/publicar.md` | Orquestador | abierto |
| P03 | La tabla `clients` permite escritura sin sesión (`database.rules.json`) | Orquestador | corregido en la PR #19, se aplica al publicar |
| P11 | Revisión de seguridad (fase 5, paso 1) | Orquestador | abierto |
| P12 | Ensayar las guías de alta, recuperación, respaldo y reversa de `docs/publicar.md` | Orquestador y persona de 9SM | abierto |
| P13 | Subir `version.txt` y el `BUILD` de cada HTML | Orquestador | abierto, justo antes de publicar |
| P16 | Pruebas a mano con Google real y celular real (entrada, tarjeta, brillo, notificación, panel) | Persona de 9SM | abierto, solo se puede tras P04 y la publicación |

## Decisiones de la persona de 9SM

| id | Pendiente | Estado |
|---|---|---|
| P01 | Hay fecha límite, falta el día. Operación ya confirmada | abierto |
| P17 | Confirmar las reglas de la PR #21: el premio se canjea antes de completar la cita; si se cancela sin pagar vuelve a estar disponible; el corte gratis se cobra en 0; «Dar acceso» solo da rol de barbero | abierto |
| P18 | Confirmar las reglas de la PR #23: «ya toca corte» entre 10 a. m. y 7 p. m., una vez por temporada, no sale con una cita sin cancelar en 21 días; un celular recibe los avisos de una sola cuenta | abierto |

## Técnicos

| id | Pendiente | Dueño | Estado |
|---|---|---|---|
| P06 | Los dos últimos cambios menores de la PR #19 (rutas privadas del servidor local, registros en `.vercelignore`) sin pasar por revisor | Orquestador | abierto, entra en P11 |
| P09 | Quien conozca un teléfono puede cambiar el nombre en `clients` | Orquestador | abierto, entra en P11 |
| P19 | El token de una cuenta borrada sigue vivo hasta 1 hora y las reglas le dejan escribir `cuentas/{uid}/perfil` y crear citas con su `uid` (PR #22) | Orquestador | abierto, entra en P11 |
| P20 | `api/fidelidad` › `personal` no exige `emailVerified`; lo compensa el cuadro de confirmación (PR #21) | Orquestador | abierto, entra en P11 |
| P21 | `api/fidelidad` debe comprobar que la cuenta exista antes de sellar, para no recrear una borrada (PR #22) | Orquestador | abierto, por comprobar en P11 |
| P22 | `c.cors` no permite `PUT`; `api/cuenta` responde su propio `OPTIONS` (PR #22) | Orquestador | abierto, no bloquea |
| P23 | En iPhone la ventana de Google puede bloquearse porque `js/sesion.js` pide el SDK al tocar; revisar también el `authDomain` (PR #22) | Orquestador | abierto, comprobar en P16 |
| P24 | `js/cuenta.js` usa funciones globales de `index.html` (PR #22) | Orquestador | anotado, no bloquea |
| P25 | La web y el panel comparten la suscripción del navegador: si al salir no responde el servidor, se anula también la del panel (PR #23) | Orquestador | anotado, limitación |

## P3 abiertos de las revisiones

| PR | Hallazgo |
|---|---|
| #20 | Si la conexión se detiene a mitad del HTML, la carga se queda puesta. La carga no espera `loadSiteConfig`: con red lenta podría verse el contenido por defecto y luego cambiar |
| #21 | Si el proceso muere tras el sello, no sale el aviso. Ventana mínima en un canje de corte gratis que falla mientras se completa la cita. La hoja de pago puede pisar un valor escrito mientras cargan los premios. La devolución del premio es perezosa (se ve canjeado hasta que un barbero abre la hoja) |
| #22 | El commit `7fbc789` no tuvo revisión independiente; la tarjeta de cliente tras una sesión cerrada en otra parte y la semana del calendario al recuperar la reserva no tienen prueba propia |
| #23 | Con la cuenta borrada y dos fallos seguidos de la base puede quedar `estado/yaTocaEnviado` suelto. Sin prueba propia: restaurar esa marca si falla la entrega y el tiempo límite al activar |
| #24 | Si los datos llegan tras 12 s con el foco en «Intentar de nuevo», el foco se pierde. La prueba «con la hoja quieta» de `tarjeta-02` podría pasar sin el repaso periódico. Al reabrir sin citas se acumula una función de limpieza |

## Excepciones

| id | Excepción | Quién la aprueba |
|---|---|---|
| P02 | El repo está en una cuenta personal y es público; la skill pide la organización `invisual-ship-it` | Persona de 9SM, con `Plan aprobado` (2026-12-04) |
| P26 | La ola 1 (PR #20, #21 y #22) se unió sin `Prueba OK` ni pruebas a mano. Los cruces en `docs/pruebas/flujos.md` no pasaron por revisor | Persona de 9SM, con «haz el merge de todas las fases» en el hilo 03 (2026-12-05) |
| P27 | La ola 2 (PR #23 y #24) se unió con «prueba ok» sin detalle de pasos; Google real y celular real no se podían probar. Los cruces entre ambas no pasaron por revisor | Persona de 9SM, en el hilo 05 (2026-12-05) |

## Cerrados

| id | Pendiente | Cierre |
|---|---|---|
| P05 | Comprobar en una vista previa de Vercel el `installCommand` nuevo | La vista previa de la PR #19 se construyó bien |
| P07 | Apagar la publicación automática de `main` hasta la fase 5 | El último despliegue de producción en GitHub es `8aaaa2d` (PR #18), anterior a las PR #19 a #24 |
| P08 | Un barbero nuevo del panel no tenía acceso sin la herramienta | Resuelto en la PR #21 (Personalizar web, Acceso al panel) |
| P14 | Cambio sin commit en `panel/login.html` de la carpeta principal | Copia en `Desktop\9sm-respaldo-2026-12-05\panel-login` y carpeta actualizada, autorizado por la persona (2026-12-05) |
| P15 | Copias de trabajo y ramas locales ya unidas | Evidencia copiada a `Desktop\9sm-respaldo-2026-12-05\evidencia` (246 archivos, comparados) y borradas 10 copias de trabajo con sus ramas locales; las ramas en GitHub siguen |
