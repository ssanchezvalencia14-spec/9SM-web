/* Reinicia la base de pruebas y deja los datos de partida.
 *   node pruebas/datos.mjs        (con los emuladores encendidos)
 * Las fechas se calculan desde hoy, en hora de Colombia.
 *
 * Roles de prueba (docs/datos.md):
 *   administrador  barbero1@9smnexo.com  (b1, correo y clave, en personal/{uid})
 *   barbero        barbero2@9smnexo.com  (b2, correo y clave, en personal/{uid})
 *   cliente        cliente1@ejemplo.test (Carla, entra con Google, ya tiene WhatsApp)
 *   cliente nuevo  cliente2@ejemplo.test (Nico, entra con Google por primera vez)
 *   sin cuenta     reserva con nombre y teléfono, como hoy
 */
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { PROYECTO, NS, BASE, ACCESO, WEB, CLAVE_BARBERO } from './entorno.mjs';

const HORA = 3600e3;
const DIA = 24 * HORA;
/* Fecha «AAAA-MM-DD» en Colombia, a `dias` de hoy */
export const fecha = (dias = 0) => new Date(Date.now() - 5 * HORA + dias * DIA).toISOString().slice(0, 10);
/* Fecha y hora en Colombia dentro de `horas` */
export function dentroDe(horas) {
  const iso = new Date(Date.now() - 5 * HORA + horas * HORA).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

const horario = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, { active: true, start: '10:00', end: '19:00' }]));
export const BARBEROS = [
  { id: 'b1', name: 'Sebastian Montoya Garcia', role: 'Head Barber', init: 'SM', email: 'barbero1@9smnexo.com', admin: true, slotMinutes: 45, schedule: horario },
  { id: 'b2', name: 'Miguel Angel Zuluaga', role: 'Barber', init: 'MA', email: 'barbero2@9smnexo.com', slotMinutes: 45, schedule: horario },
];

/* Clientes con cuenta de Google. El uid es fijo para poder escribir pruebas. */
export const CLIENTES = {
  carla: { uid: 'cliente-carla', google: 'g-carla', nombre: 'Carla Cliente', correo: 'cliente1@ejemplo.test', whatsapp: '3004445566' },
  nico: { uid: 'cliente-nico', google: 'g-nico', nombre: 'Nico Nuevo', correo: 'cliente2@ejemplo.test' },
};

/* Porcentajes del sorteo con los que arranca la barbería (docs/ficha.md) */
export const { FIDELIDAD_INICIAL } = createRequire(import.meta.url)('../api/_modelo.js');

export function cita(datos) {
  return { barber: 'b1', barberName: BARBEROS[0].name, service: 'NEXO Cut', mins: 50, status: 'pending', code: 'PRUE', ts: Date.now(), ...datos };
}

async function pedir(url, opciones) {
  const r = await fetch(url, opciones);
  if (!r.ok) throw new Error(`${opciones?.method || 'GET'} ${url} → ${r.status} ${await r.text()}`);
  return r.json();
}
const dueno = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };

export const leer = (ruta) => pedir(`${BASE}/${ruta}.json?ns=${NS}`, { headers: dueno });
export const escribir = (ruta, valor) => pedir(`${BASE}/${ruta}.json?ns=${NS}`, { method: 'PUT', headers: dueno, body: JSON.stringify(valor) });

/* La base y los accesos no arrancan a la vez */
async function esperar(url) {
  for (let i = 0; i < 60; i++) {
    try { await fetch(url); return; } catch { await new Promise((ok) => setTimeout(ok, 500)); }
  }
  throw new Error('No responde ' + url + ': ¿están encendidos los emuladores?');
}

const accesos = (ruta) => `${ACCESO}/identitytoolkit.googleapis.com/v1/${ruta}`;

/* Token de sesión de un barbero (correo y clave), como el que obtiene el panel */
export async function tokenBarbero(correo = BARBEROS[0].email) {
  const r = await pedir(accesos('accounts:signInWithPassword?key=demo-key'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: correo, password: CLAVE_BARBERO, returnSecureToken: true }),
  });
  return r.idToken;
}

/* Token de sesión de un cliente que entra con Google (el emulador acepta un
 * id_token de Google sin firmar) */
export async function tokenCliente(clave = 'carla') {
  const c = CLIENTES[clave];
  const r = await pedir(accesos('accounts:signInWithIdp?key=demo-key'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      postBody: 'providerId=google.com&id_token=' + encodeURIComponent(JSON.stringify({ sub: c.google, email: c.correo, email_verified: true, name: c.nombre })),
      requestUri: 'http://localhost', returnSecureToken: true,
    }),
  });
  if (r.localId !== c.uid) throw new Error(`Se esperaba el uid ${c.uid} y llegó ${r.localId}`);
  return r.idToken;
}

/* Ataques que las reglas deben parar (revisión de la tarea 0):
 * alguien crea su propia cuenta de correo y clave con la clave pública... */
export async function tokenIntruso(correo = 'intruso@ejemplo.test') {
  const r = await pedir(accesos('accounts:signUp?key=demo-key'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: correo, password: 'intruso123', returnSecureToken: true }),
  });
  return r.idToken;
}
/* ...o un cliente de Google le liga una clave a su cuenta y entra con ella */
export async function tokenClienteConClave(clave = 'carla') {
  const c = CLIENTES[clave];
  await pedir(accesos('accounts:update?key=demo-key'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: await tokenCliente(clave), email: c.correo, password: 'ligada123', returnSecureToken: true }),
  });
  const r = await pedir(accesos('accounts:signInWithPassword?key=demo-key'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: c.correo, password: 'ligada123', returnSecureToken: true }),
  });
  if (r.localId !== c.uid) throw new Error('La clave no quedó en la misma cuenta');
  return r.idToken;
}

/* Cuenta de un cliente lista en la base: perfil con WhatsApp y tarjeta en 0 */
export function cuentaDe(clave, extra = {}) {
  const c = CLIENTES[clave];
  return {
    perfil: { nombre: c.nombre, correo: c.correo, whatsapp: c.whatsapp, creado: Date.now() - 30 * DIA, actualizado: Date.now() - 30 * DIA },
    tarjeta: { sellos: 0, ciclo: 1, total: 0, actualizado: Date.now() - 30 * DIA },
    ...extra,
  };
}

/* Deja la base como se pide. `cuentas` va por uid (CLIENTES.x.uid). */
/* `conPersonal: false` deja vacía la lista personal/{uid}, como la base real
 * antes de correr herramientas/personal.mjs. */
export async function reiniciar({ citas = {}, avisosDe = [], cuentas = {}, fidelidad = FIDELIDAD_INICIAL, conPersonal = true } = {}) {
  await esperar(ACCESO);
  await pedir(`${ACCESO}/emulator/v1/projects/${PROYECTO}/accounts`, { method: 'DELETE' });
  const personal = {};
  for (const b of BARBEROS) {
    const r = await pedir(accesos('accounts:signUp?key=demo-key'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: b.email, password: CLAVE_BARBERO }),
    });
    personal[r.localId] = { id: b.id, correo: b.email, admin: b.admin === true };
  }
  await pedir(accesos(`projects/${PROYECTO}/accounts:batchCreate`), {
    method: 'POST', headers: dueno,
    body: JSON.stringify({ users: Object.values(CLIENTES).map((c) => ({
      localId: c.uid, email: c.correo, emailVerified: true, displayName: c.nombre,
      providerUserInfo: [{ providerId: 'google.com', rawId: c.google, email: c.correo, displayName: c.nombre }],
    })) }),
  });
  const subs = Object.fromEntries(avisosDe.map((k) => [k, { sub1: { endpoint: 'https://push.invalid/' + k, keys: { p256dh: 'x', auth: 'y' } } }]));
  await escribir('', {
    siteConfig: { config: { barbers: BARBEROS } },
    bookings: citas,
    pushSubs: { citas: subs },
    cuentas,
    fidelidad: { config: fidelidad },
    personal: conPersonal ? personal : {},
  });
  await fetch(WEB + '/__pruebas/avisos', { method: 'DELETE' }).catch(() => {});
}

/* Datos para recorrer la app a mano: todos los roles y una cuenta con historia */
export async function reiniciarDemo() {
  const carla = CLIENTES.carla;
  const ahora = Date.now();
  await reiniciar({
    citas: {
      '-PruebaCita0001': cita({ date: fecha(1), time: '15:15', nombre: 'Ana Prueba', telefono: '300 111 2233' }),
      '-PruebaCita0002': cita({ date: fecha(1), time: '16:00', nombre: 'Luis Prueba', telefono: '300 999 8877', barber: 'b2', barberName: BARBEROS[1].name }),
      '-PruebaCarla001': cita({ date: fecha(2), time: '11:30', nombre: carla.nombre, telefono: carla.whatsapp, uid: carla.uid, code: 'CAR1' }),
      '-PruebaCarla000': cita({ date: fecha(-10), time: '10:45', nombre: carla.nombre, telefono: carla.whatsapp, uid: carla.uid, code: 'CAR0', status: 'done', paymentMethod: 'efectivo', paidBy: 'b1', paidAmount: 35000 }),
    },
    cuentas: {
      [carla.uid]: cuentaDe('carla', {
        tarjeta: { sellos: 5, ciclo: 1, total: 5, actualizado: ahora - 10 * DIA },
        sellos: Object.fromEntries([1, 2, 3, 4, 5].map((n) => [n === 5 ? '-PruebaCarla000' : `-PruebaVieja00${n}`, { numero: n, ciclo: 1, ts: ahora - (60 - n * 10) * DIA }])),
        premios: { '-PremioCarla01': { tipo: 'descuento10', sello: 5, ciclo: 1, cita: '-PruebaCarla000', creado: ahora - 10 * DIA, vence: ahora + 50 * DIA, estado: 'disponible' } },
        avisos: { '-AvisoCarla001': { tipo: 'premio', titulo: 'Ganaste un premio', texto: 'Descuento del 10 % en tu próxima cita.', ts: ahora - 10 * DIA, leido: false } },
        estado: { avisosActivos: null, ultimaReserva: fecha(0) },
      }),
    },
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await reiniciarDemo();
  console.log('Base de pruebas reiniciada con datos demo');
}
