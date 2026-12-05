# Plan

Estado: `Plan aprobado` el 2026-12-04. Incluye la excepción de dejar el repo en la cuenta personal (P02).

## Tareas
| # | Tarea | Zona | Toca compartido | Depende de | Ola | Hecho cuando (visto en pantalla) |
|---|---|---|---|---|---|---|
| 0 | Base común: base de pruebas (ya hecha), modelo de datos y reglas, contratos de `api/`, entrada con Google compartida, puntos de montaje y archivos `js/` vacíos, puertos configurables, publicación automática apagada | Todo | Sí | `Ficha aprobada` | 0 | Los 6 flujos pasan y la web se ve igual |
| 1 | Carga corta, una vez por visita | Bloque de carga de `index.html` y su copia | No | 0 | 1 | La carga se va en unos 2 s y no repite |
| 2 | Mi cuenta: WhatsApp, próximas, historial, autorrelleno, borrar cuenta | `js/cuenta.js`, `api/cuenta.js` | No | 0 | 1 | Un cliente entra y ve solo lo suyo |
| 3 | Sellos, sorteo, canje y porcentajes en el panel | `api/fidelidad.js`, `panel-barbero.html` | No | 0 | 1 | Completar una cita suma sello; el premio se canjea una sola vez |
| 4 | Tarjeta negra y premios en Mi cuenta | `js/fidelidad.js`, `css/fidelidad.css` | No | 2, 3 | 2 | La tarjeta muestra sellos y premios reales |
| 5 | Avisos: activar una vez, lista, "ya toca corte" a los 21 días | `js/avisos.js`, `api/suscribir.js`, `api/recordatorios.js` | No | 2 | 2 | Una cita nueva queda con avisos sin volver a activarlos |

Zona común: `docs/`, `pruebas/`. `version.txt` y `BUILD` solo los sube el orquestador.

## Agentes
| Hilo | Rol | Tarea | Modelo | Esfuerzo |
|---|---|---|---|---|
| 01 | Arquitecto · Base común | 0 | Opus | alto |
| 02 | Frontend · Carga corta | 1 | Sonnet | medio |
| 03 | Frontend · Mi cuenta | 2 | Sonnet | medio |
| 04 | Backend · Fidelidad y panel | 3 | Opus | alto |
| 05 | Frontend · Tarjeta | 4 | Sonnet | medio |
| 06 | Integración · Avisos | 5 | Sonnet | medio |

## Recursos
| Hilo | Puertos (web, base, accesos) | Base de pruebas |
|---|---|---|
| 01 | 5310, 9310, 9311 | propia, local |
| 02 / 05 | 5320, 9320, 9321 | propia, local |
| 03 / 06 | 5330, 9330, 9331 | propia, local |
| 04 | 5340, 9340, 9341 | propia, local |

## Cuentas y conexiones
| Qué | Estado |
|---|---|
| GitHub | sesión activa en cuenta personal; repo público fuera de `invisual-ship-it` (P02) |
| Vercel | publica solo al unir a `main`; se apaga en la tarea 0 hasta la fase 5 (P07) |
| Firebase, acceso con Google | lo activa la persona antes de publicar (P04) |
| Producción | las reglas nuevas se aplican después de publicar |
