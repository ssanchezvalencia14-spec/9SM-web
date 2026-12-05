/* Reinicia la base de pruebas y deja los datos de partida.
 *   node pruebas/datos.mjs        (con los emuladores encendidos)
 * Las fechas se calculan desde hoy, en hora de Colombia.
 */
import { pathToFileURL } from 'node:url';
import { PROYECTO, NS, BASE, ACCESO, WEB, CLAVE_BARBERO } from './entorno.mjs';

const HORA = 3600e3;
/* Fecha «AAAA-MM-DD» en Colombia, a `dias` de hoy */
export const fecha = (dias = 0) => new Date(Date.now() - 5 * HORA + dias * 24 * HORA).toISOString().slice(0, 10);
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

export async function reiniciar({ citas = {}, avisosDe = [] } = {}) {
  await esperar(ACCESO);
  await pedir(`${ACCESO}/emulator/v1/projects/${PROYECTO}/accounts`, { method: 'DELETE' });
  for (const b of BARBEROS) {
    await pedir(`${ACCESO}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: b.email, password: CLAVE_BARBERO }),
    });
  }
  const subs = Object.fromEntries(avisosDe.map((k) => [k, { sub1: { endpoint: 'https://push.invalid/' + k, keys: { p256dh: 'x', auth: 'y' } } }]));
  await escribir('', {
    siteConfig: { config: { barbers: BARBEROS } },
    bookings: citas,
    pushSubs: { citas: subs },
  });
  await fetch(WEB + '/__pruebas/avisos', { method: 'DELETE' }).catch(() => {});
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await reiniciar({ citas: {
    '-PruebaCita0001': cita({ date: fecha(1), time: '15:15', nombre: 'Ana Prueba', telefono: '300 111 2233' }),
    '-PruebaCita0002': cita({ date: fecha(1), time: '16:00', nombre: 'Luis Prueba', telefono: '300 999 8877' }),
  } });
  console.log('Base de pruebas reiniciada');
}
