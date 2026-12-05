# Pendientes y decisiones abiertas

| id | Pendiente | Dueño | Estado |
|---|---|---|---|
| P01 | Hay fecha límite, falta el día. Operación ya confirmada | Persona de 9SM | abierto |
| P02 | El repo está en una cuenta personal y es público; la skill pide la organización `invisual-ship-it` | Persona de 9SM | excepción aprobada por la persona con `Plan aprobado` (2026-12-04) |
| P03 | La tabla `clients` permite escritura sin sesión (`database.rules.json`) | Orquestador | corregido en la PR #19, se aplica al publicar |
| P04 | Activar acceso con Google en Firebase y autorizar `9sm.site` | Persona de 9SM | antes de publicar |
| P05 | Comprobar en una vista previa de Vercel el `installCommand` nuevo | Orquestador | la vista previa de la PR #19 se construyó bien |
| P06 | Los dos últimos cambios menores (rutas privadas del servidor local, registros en .vercelignore) sin pasar por revisor | Orquestador | abierto |
| P07 | Apagar la publicación automática de `main` en Vercel hasta la fase 5 y comprobar cómo se publica a mano | Orquestador | abierto |
| P08 | Un barbero nuevo del panel no tiene acceso hasta correr `herramientas/personal.mjs` | Orquestador | abierto |
| P09 | Quien conozca un teléfono puede cambiar el nombre en `clients` | Orquestador | abierto |
| P10 | Al publicar, en este orden: publicar, correr la herramienta del personal (primero sin `--aplicar`), aplicar reglas. Si no, el panel queda vacío | Orquestador | antes de publicar |
