/* Datos y ayudas de las pruebas de fidelidad (tarea 3): flujos fidelidad-NN
 * de docs/pruebas/flujos.md. Usa las piezas comunes de pruebas/datos.mjs. */
import { cita, fecha, cuentaDe, CLIENTES, BARBEROS, FIDELIDAD_INICIAL } from './datos.mjs';
import { WEB, ACCESO, CLAVE_BARBERO, PUERTOS, PROYECTO, RAIZ } from './entorno.mjs';
import { execFile } from 'node:child_process';
import path from 'node:path';

const DIA = 24 * 3600e3;
export const carla = CLIENTES.carla;

/* Cita de Carla (con su uid). Por omisión hoy, pendiente, con b1. */
export function citaDeCarla(datos = {}) {
  return cita({ date: fecha(0), time: '15:15', nombre: carla.nombre, telefono: carla.whatsapp, uid: carla.uid, code: 'CARL', ...datos });
}
/* Cita sin cuenta */
export function citaSinCuenta(datos = {}) {
  return cita({ date: fecha(0), time: '16:00', nombre: 'Ana Prueba', telefono: '300 111 2233', ...datos });
}

/* Cuenta de Carla con `n` sellos en la tarjeta actual (ciclo 1) */
export function carlaConSellos(n, extra = {}) {
  const ahora = Date.now();
  const sellos = Object.fromEntries(Array.from({ length: n }, (_, i) => [`-SelloViejo00${i + 1}`, { numero: i + 1, ciclo: 1, ts: ahora - (40 - i) * DIA }]));
  return cuentaDe('carla', { tarjeta: { sellos: n, ciclo: 1, total: n, actualizado: ahora - DIA }, sellos, ...extra });
}

/* Premio de Carla listo para canjear */
export function premio(tipo = 'descuento10', datos = {}) {
  const ahora = Date.now();
  return { tipo, sello: 5, ciclo: 1, cita: '-SelloViejo005', creado: ahora - 5 * DIA, vence: ahora + 55 * DIA, estado: 'disponible', tabla: FIDELIDAD_INICIAL.sorteos.sello5, ...datos };
}

/* Tabla con un solo premio al 100 % en los dos sorteos */
export function tablaFija(tipo, venceDias = 60) {
  const t = { descuento5: 0, descuento10: 0, mascarilla: 0, corteGratis: 0, [tipo]: 100 };
  return { sorteos: { sello5: { ...t }, sello10: { ...t } }, venceDias, actualizado: 0, actualizadoPor: 'inicial' };
}

/* POST a api/fidelidad desde una prueba (fixture `request` de Playwright) */
export async function fidelidad(request, accion, datos = {}, token) {
  const r = await request.post(WEB + '/api/fidelidad', {
    data: { accion, ...datos },
    headers: token ? { Authorization: 'Bearer ' + token } : {},
  });
  let cuerpo = null;
  try { cuerpo = await r.json(); } catch { cuerpo = null; }
  return { status: r.status(), cuerpo };
}

/* Cuenta de correo y clave de un barbero nuevo, como la crea la barbería en Firebase */
export async function crearCuentaBarbero(correo) {
  const r = await fetch(`${ACCESO}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: correo, password: CLAVE_BARBERO, returnSecureToken: true }),
  });
  if (!r.ok) throw new Error('No se pudo crear la cuenta ' + correo + ': ' + r.status);
  return (await r.json()).localId;
}

export { BARBEROS, CLIENTES, FIDELIDAD_INICIAL, fecha, cita };

/* Sella una cita desde otro proceso de Node, como otra instancia de Vercel:
   sin el Map de pedidos en curso del servidor local, solo con la transacción */
export function sellarEnOtraInstancia(clave) {
  const codigo = `require(${JSON.stringify(path.join(RAIZ, 'api', 'fidelidad.js'))})._sellarCita(process.env.CLAVE_CITA)
    .then((r) => { console.log(JSON.stringify(r)); process.exit(0); }, (e) => { console.error(e.message); process.exit(1); });`;
  const env = { ...process.env, FIREBASE_DATABASE_EMULATOR_HOST: '127.0.0.1:' + PUERTOS.base, FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:' + PUERTOS.acceso, GCLOUD_PROJECT: PROYECTO, CLAVE_CITA: clave };
  return new Promise((ok, mal) => execFile(process.execPath, ['-e', codigo], { env, cwd: RAIZ }, (e, out, err) => (e ? mal(new Error(err || e.message)) : ok(JSON.parse(out.trim().split('\n').pop())))));
}
