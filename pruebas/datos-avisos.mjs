/* Datos y ayudas de las pruebas de avisos (tarea 5): flujos avisos-NN de
 * docs/pruebas/flujos.md. Usa las piezas comunes de pruebas/datos.mjs. */
import { execFile } from 'node:child_process';
import path from 'node:path';
import { expect } from '@playwright/test';
import { cita, cuentaDe, dentroDe, fecha, leer, CLIENTES } from './datos.mjs';
import { irAConfirmar } from './datos-cuenta.mjs';
import { WEB, ACCESO, PUERTOS, PROYECTO, RAIZ, CRON_SECRET } from './entorno.mjs';

export const { carla, nico } = CLIENTES;
const DIA = 24 * 3600e3;

/* Suscripción de un celular de mentira, como la guarda el servidor */
export const subDe = (nombre) => ({ endpoint: 'https://push.invalid/' + nombre, keys: { p256dh: 'p-' + nombre, auth: 'a-' + nombre } });

/* El navegador de pruebas no tiene servicio de avisos: se imita con permiso,
 * service worker y suscripción que se recuerdan entre recargas.
 *   permiso    lo que vale Notification.permission al empezar
 *   respuesta  lo que contesta la persona cuando se le pregunta
 *   sinSoporte el navegador no tiene PushManager */
export async function equipoConAvisos(page, { nombre = 'celular', permiso = 'default', respuesta = 'granted', sinSoporte = false } = {}) {
  await page.addInitScript(({ nombre, permiso, respuesta, sinSoporte }) => {
    if (sinSoporte) { delete window.PushManager; delete window.Notification; return; }
    const leer = (k) => localStorage.getItem('__avisos_' + k);
    const poner = (k, v) => (v == null ? localStorage.removeItem('__avisos_' + k) : localStorage.setItem('__avisos_' + k, v));
    class Notificacion {
      static get permission() { return leer('permiso') || permiso; }
      static requestPermission() {
        window.__preguntas = (window.__preguntas || 0) + 1;
        if (Notificacion.permission === 'default') poner('permiso', respuesta);
        return Promise.resolve(Notificacion.permission);
      }
    }
    const suscripcion = (endpoint) => {
      const n = endpoint.split('/').pop();
      const datos = { endpoint, keys: { p256dh: 'p-' + n, auth: 'a-' + n } };
      return { endpoint, toJSON: () => datos, unsubscribe: () => { poner('sub', null); poner('anuladas', String(Number(leer('anuladas') || 0) + 1)); return Promise.resolve(true); } };
    };
    const registro = {
      pushManager: {
        getSubscription: () => Promise.resolve(leer('sub') ? suscripcion(leer('sub')) : null),
        subscribe: () => {
          const n = Number(leer('anuladas') || 0);
          poner('sub', 'https://push.invalid/' + nombre + (n ? '-' + n : ''));
          return Promise.resolve(suscripcion(leer('sub')));
        },
      },
      getNotifications: () => Promise.resolve([]),
    };
    const sw = { register: () => Promise.resolve(registro), ready: Promise.resolve(registro), getRegistration: () => Promise.resolve(registro), addEventListener() {}, controller: null };
    Object.defineProperty(Navigator.prototype, 'serviceWorker', { configurable: true, get: () => sw });
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Notificacion });
    window.PushManager = window.PushManager || function PushManager() {};
  }, { nombre, permiso, respuesta, sinSoporte });
}

/* Direcciones de los celulares guardados en una ruta de pushSubs */
export async function equiposEn(ruta) {
  return Object.values((await leer(ruta)) || {}).map((s) => s.endpoint).sort();
}

export const avisosEnviados = async (request) => (await request.get(WEB + '/__pruebas/avisos')).json();

export const recordatorios = async (request) => (await request.get(WEB + '/api/recordatorios', { headers: { Authorization: 'Bearer ' + CRON_SECRET } })).json();

/* api/recordatorios en otro proceso (como otra instancia de Vercel) con el
 * reloj puesto hoy a `hora` de Colombia: «ya toca corte» solo sale de día.
 * Devuelve { status, cuerpo, avisos }. */
export function recordatoriosALas(hora = 15) {
  const ahora = Date.parse(`${fecha(0)}T${String(hora).padStart(2, '0')}:00:00-05:00`);
  const codigo = `
    const webpush = require('web-push'); const avisos = [];
    webpush.setVapidDetails = () => {};
    webpush.sendNotification = async (s, c) => { avisos.push({ endpoint: s.endpoint, ...JSON.parse(c) }); };
    const real = Date.now.bind(Date), inicio = real();
    Date.now = () => ${ahora} + (real() - inicio);
    const res = { c: 200, status(c) { this.c = c; return this; }, json(o) { process.stdout.write(JSON.stringify({ status: this.c, cuerpo: o, avisos })); process.exit(0); } };
    require(${JSON.stringify(path.join(RAIZ, 'api', 'recordatorios.js'))})({ headers: { authorization: 'Bearer ' + process.env.CRON_SECRET } }, res);`;
  const env = { ...process.env, FIREBASE_DATABASE_EMULATOR_HOST: '127.0.0.1:' + PUERTOS.base, FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:' + PUERTOS.acceso, GCLOUD_PROJECT: PROYECTO, CRON_SECRET };
  delete env.FIREBASE_SERVICE_ACCOUNT;
  return new Promise((ok, mal) => execFile(process.execPath, ['-e', codigo], { env, cwd: RAIZ, timeout: 30_000 }, (e, out, err) => (e ? mal(new Error(err || e.message)) : ok(JSON.parse(out)))));
}

/* POST a api/suscribir */
export async function suscribir(request, datos, token) {
  const r = await request.post(WEB + '/api/suscribir', { data: datos, headers: token ? { Authorization: 'Bearer ' + token } : {} });
  return { status: r.status(), cuerpo: await r.json().catch(() => null) };
}

export const citaDe = (cliente, datos = {}) => cita({ ...dentroDe(20), nombre: cliente.nombre, telefono: cliente.whatsapp || '3007770000', uid: cliente.uid, ...datos });

/* Cuentas de Carla y Nico, ambas con WhatsApp */
export function dosCuentas(extraCarla = {}, extraNico = {}) {
  return {
    [carla.uid]: cuentaDe('carla', extraCarla),
    [nico.uid]: { ...cuentaDe('nico', extraNico), perfil: { nombre: nico.nombre, correo: nico.correo, whatsapp: '3007770000', creado: Date.now() - DIA } },
  };
}

export const aviso = (titulo, hace = 0, extra = {}) => ({ tipo: 'recordatorio', titulo, texto: 'Texto de ' + titulo, ts: Date.now() - hace * DIA, leido: false, ...extra });

export async function cerrarSesion(page) {
  if (!(await page.locator('#cuentaHoja').isVisible())) await page.locator('#montajeCuentaBoton button').click();
  await page.locator('#cuentaSalir').click();
  await expect(page.locator('#cuentaFuera')).toBeVisible();
}

/* Accesos de Google con esos uid, para cuentas inventadas en una prueba */
export async function crearAccesos(uids) {
  const r = await fetch(`${ACCESO}/identitytoolkit.googleapis.com/v1/projects/${PROYECTO}/accounts:batchCreate`, {
    method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ users: uids.map((u) => ({ localId: u, email: u + '@ejemplo.test', providerUserInfo: [{ providerId: 'google.com', rawId: 'g-' + u, email: u + '@ejemplo.test' }] })) }),
  });
  if (!r.ok) throw new Error('No se pudieron crear los accesos: ' + r.status);
}

/* Reserva con la sesión abierta: espera a que la cuenta escriba los datos */
export async function reservarConCuenta(page) {
  await irAConfirmar(page);
  await expect(page.locator('#b-telefono')).toHaveValue(/^3/);
  await page.locator('#bSubmitBtn').click();
  await expect(page.locator('#bSuccess')).toBeVisible();
}

/* Con una sesión abierta, entra otra cuenta de Google sin cerrar la anterior */
export async function cambiarDeCuenta(page, clave) {
  const c = CLIENTES[clave];
  await page.evaluate((c) => firebase.app('booking-public').auth()
    .signInWithCredential(firebase.auth.GoogleAuthProvider.credential(JSON.stringify({ sub: c.google, email: c.correo, email_verified: true, name: c.nombre }))), c);
  await expect.poll(() => page.evaluate(() => (window.Nexo.sesion.usuario() || {}).uid)).toBe(c.uid);
}

export { cita, cuentaDe, dentroDe, fecha };
