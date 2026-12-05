/* Piezas compartidas de api/ que deja la base común: modelo (api/_modelo.js),
 * quién es personal, cancelar con la cuenta y avisos a una cuenta. */
import { test, expect } from '@playwright/test';
import { createRequire } from 'node:module';
import { PUERTOS, PROYECTO } from '../entorno.mjs';
import { reiniciar, leer, cita, dentroDe, cuentaDe, CLIENTES, BARBEROS, tokenBarbero, tokenCliente, tokenIntruso, tokenClienteConClave } from '../datos.mjs';
import { planPersonal } from '../../herramientas/personal.mjs';

const require = createRequire(import.meta.url);
const modelo = require('../../api/_modelo.js');
// api/_comun.js usa los emuladores igual que el servidor local
Object.assign(process.env, { FIREBASE_DATABASE_EMULATOR_HOST: '127.0.0.1:' + PUERTOS.base, FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:' + PUERTOS.acceso, GCLOUD_PROJECT: PROYECTO });
const comun = require('../../api/_comun.js');
const sub = { endpoint: 'https://push.invalid/prueba', keys: { p256dh: 'x', auth: 'y' } };

test('modelo · porcentajes iniciales válidos y sorteo según la tabla', () => {
  expect(modelo.errorPorcentajes(modelo.FIDELIDAD_INICIAL)).toBeNull();
  const malo = structuredClone(modelo.FIDELIDAD_INICIAL);
  malo.sorteos.sello5.corteGratis = 6;
  expect(modelo.errorPorcentajes(malo)).toMatch(/suman 101/);
  malo.sorteos.sello5.corteGratis = 5; malo.sorteos.sello5.otro = 0;
  expect(modelo.errorPorcentajes(malo)).toMatch(/desconocido/);
  const t5 = modelo.FIDELIDAD_INICIAL.sorteos.sello5;     // 50 / 20 / 25 / 5
  expect(modelo.sortear(t5, 0)).toBe('descuento5');
  expect(modelo.sortear(t5, 0.4999)).toBe('descuento5');
  expect(modelo.sortear(t5, 0.5)).toBe('descuento10');
  expect(modelo.sortear(t5, 0.7)).toBe('mascarilla');
  expect(modelo.sortear(t5, 0.96)).toBe('corteGratis');
  expect(modelo.sortear(modelo.FIDELIDAD_INICIAL.sorteos.sello10, 0)).toBe('descuento10');   // 0 % de 5 %
  expect(modelo.whatsapp('300 444 5566')).toBe('3004445566');
  expect(modelo.whatsapp('+57 300 444 5566')).toBe('573004445566');
  expect(modelo.whatsapp('12345')).toBeNull();
});

test('api/suscribir · una cuenta de Google no se suscribe como barbero', async ({ request }) => {
  await reiniciar();
  const cliente = await request.post('/api/suscribir', { data: { rol: 'barbero', sub, idToken: await tokenCliente('carla') } });
  expect(cliente.status()).toBe(403);
  const falso = await request.post('/api/suscribir', { data: { rol: 'barbero', sub, idToken: 'no-es-un-token' } });
  expect(falso.status()).toBe(403);
  const intruso = await request.post('/api/suscribir', { data: { rol: 'barbero', sub, idToken: await tokenIntruso('barbero3@9smnexo.com') } });
  expect(intruso.status()).toBe(403);
  const barbero = await request.post('/api/suscribir', { data: { rol: 'barbero', sub, idToken: await tokenBarbero(BARBEROS[1].email) } });
  expect(await barbero.json()).toEqual({ ok: true, barbero: 'b2' });
  expect(Object.keys(await leer('pushSubs/barberos'))).toEqual(['b2']);
  expect(CLIENTES.carla.uid).toBe('cliente-carla');
});

test('api/cancelar · con la sesión de la cuenta, sin teléfono', async ({ request }) => {
  const carla = CLIENTES.carla;
  await reiniciar({ citas: {
    '-PruebaCarla001': cita({ ...dentroDe(30), nombre: carla.nombre, telefono: carla.whatsapp, uid: carla.uid }),
    '-PruebaAnonima1': cita({ ...dentroDe(30), nombre: 'Ana Prueba', telefono: '300 111 2233' }),
  } });
  const conToken = (t) => ({ headers: { Authorization: 'Bearer ' + t } });
  const deNico = await tokenCliente('nico'), deCarla = await tokenCliente('carla');
  expect((await request.post('/api/cancelar', { data: { clave: '-PruebaCarla001' } })).status()).toBe(400);
  expect((await request.post('/api/cancelar', { data: { clave: '-PruebaCarla001' }, ...conToken(deNico) })).status()).toBe(404);
  expect((await request.post('/api/cancelar', { data: { clave: '-PruebaAnonima1' }, ...conToken(deCarla) })).status()).toBe(404);
  expect((await request.post('/api/cancelar', { data: { clave: '-PruebaCarla001' }, ...conToken(await tokenBarbero()) })).status()).toBe(404);
  expect(await (await request.post('/api/cancelar', { data: { clave: '-PruebaCarla001' }, ...conToken(deCarla) })).json()).toEqual({ ok: true });
  expect(await leer('bookings/-PruebaCarla001/status')).toBe('cancelled');
  expect(await leer('bookings/-PruebaAnonima1/status')).toBe('pending');
  // Sin cuenta sigue igual: con el teléfono
  expect(await (await request.post('/api/cancelar', { data: { clave: '-PruebaAnonima1', telefono: '3001112233' } })).json()).toEqual({ ok: true });
});

test('api/_comun · personal y avisos a una cuenta', async () => {
  await reiniciar({ cuentas: { [CLIENTES.carla.uid]: cuentaDe('carla') } });
  const cliente = await comun.verificar(await tokenCliente('carla'));
  expect(comun.esCliente(cliente)).toBe(true);
  expect(await comun.personal(cliente)).toBeNull();
  expect(await comun.personal(await comun.verificar(await tokenBarbero(BARBEROS[0].email)))).toEqual({ id: 'b1', admin: true });
  expect(await comun.personal(await comun.verificar(await tokenBarbero(BARBEROS[1].email)))).toEqual({ id: 'b2', admin: false });
  expect(await comun.verificar('no-es-un-token')).toBeNull();
  expect(await comun.personal(await comun.verificar(await tokenIntruso()))).toBeNull();
  expect(await comun.personal(await comun.verificar(await tokenClienteConClave('carla')))).toBeNull();
  const id = await comun.avisarCuenta(CLIENTES.carla.uid, { tipo: 'premio', titulo: 'Ganaste un premio', texto: 'Prueba' });
  expect(await leer(`cuentas/${CLIENTES.carla.uid}/avisos/${id}`)).toMatchObject({ tipo: 'premio', titulo: 'Ganaste un premio', leido: false });
  expect(await comun.avisarCuenta('../otra/ruta', { tipo: 'x', titulo: 'x', texto: 'x' })).toBeNull();
});

test('herramientas/personal · llena la lista del personal desde la configuración', async ({ request }) => {
  await reiniciar({ conPersonal: false });
  await tokenIntruso('barbero3@9smnexo.com');      // correo de respaldo del panel, pero cuenta ajena: igual es correo y clave
  await tokenCliente('carla');
  const leerCitas = async () => (await request.get(`/__db/bookings.json?auth=${await tokenBarbero(BARBEROS[1].email)}`)).status();
  expect(await leerCitas()).toBe(401);             // sin lista, ni el barbero entra: por eso va antes de aplicar las reglas
  const { plan, notas } = await planPersonal();
  const porId = Object.fromEntries(Object.values(plan).map((p) => [p.id, p]));
  expect(Object.keys(porId).sort()).toEqual(['b1', 'b2', 'b3']);
  expect(porId.b1).toMatchObject({ correo: 'barbero1@9smnexo.com', admin: true });
  expect(porId.b2.admin).toBe(false);
  expect(notas.join(' ')).toMatch(/admin@9smnexo.com: sin cuenta/);
  await comun.db().ref('personal').update(plan);
  expect(await leerCitas()).toBe(200);
});
