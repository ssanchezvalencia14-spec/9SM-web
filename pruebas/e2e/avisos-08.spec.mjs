import { test, expect } from './base.mjs';
import { reiniciar, leer, escribir, tokenCliente, tokenBarbero, tokenIntruso, tokenClienteConClave } from '../datos.mjs';
import { existeAcceso } from '../datos-cuenta.mjs';
import { carla, citaDe, dosCuentas, equiposEn, nico, subDe, suscribir } from '../datos-avisos.mjs';

const ruta = `pushSubs/cuentas/${carla.uid}`;

test('avisos-08 · errores de api/suscribir con la cuenta, y nada para una cuenta borrada', async ({ request }) => {
  await reiniciar({ cuentas: dosCuentas(), citas: { '-CitaCarla0001': citaDe(carla) } });
  const sub = subDe('celular');
  const pedir = (datos, tok) => suscribir(request, { rol: 'cuenta', sub, ...datos }, tok);

  expect((await pedir({})).status).toBe(401);
  expect((await pedir({}, 'falso')).status).toBe(401);
  expect((await pedir({}, await tokenBarbero())).status).toBe(403);
  expect((await pedir({}, await tokenIntruso())).status).toBe(403);
  expect((await pedir({ sub: { endpoint: 'http://inseguro', keys: sub.keys } }, await tokenCliente('carla'))).status).toBe(400);
  expect((await request.get('/api/suscribir')).status()).toBe(405);
  expect(await leer('pushSubs/cuentas')).toBeNull();

  // El uid sale del token: no se puede activar en la cuenta de otro
  const tok = await tokenCliente('carla');
  expect(await pedir({ uid: nico.uid }, tok)).toEqual({ status: 200, cuerpo: { ok: true } });
  expect(await equiposEn(ruta)).toEqual([sub.endpoint]);
  expect(await leer(`pushSubs/cuentas/${nico.uid}`)).toBeNull();
  const desde = await leer(`cuentas/${carla.uid}/estado/avisosActivos`);
  expect((await pedir({}, tok)).status).toBe(200);
  expect(await leer(`cuentas/${carla.uid}/estado/avisosActivos`)).toBe(desde);
  expect(Object.keys(await leer(ruta))).toHaveLength(1);

  // Quitar: hace falta la suscripción completa; sin sesión no se apaga la cuenta
  expect((await pedir({ quitar: true, uid: '../x' })).status).toBe(400);
  expect((await pedir({ quitar: true, uid: carla.uid, sub: { endpoint: sub.endpoint, keys: { p256dh: 'p', auth: 'otra' } } })).status).toBe(200);
  expect(await equiposEn(ruta)).toEqual([sub.endpoint]);
  expect((await pedir({ quitar: true, apagar: true, uid: carla.uid }, await tokenCliente('nico'))).status).toBe(200);
  expect(await leer(ruta)).toBeNull();
  expect(await leer(`cuentas/${carla.uid}/estado/avisosActivos`)).toBe(desde);
  expect((await pedir({ quitar: true, uid: 'no-existe' })).status).toBe(200);
  expect(await leer('cuentas/no-existe')).toBeNull();

  // Cuenta borrada con el token todavía vigente: no se escribe nada
  expect((await pedir({}, tok)).status).toBe(200);
  await escribir('pushSubs/citas/-CitaCarla0001/x', sub);
  expect((await request.delete('/api/cuenta', { headers: { Authorization: 'Bearer ' + tok } })).status()).toBe(200);
  expect(await existeAcceso(carla.uid)).toBe(false);
  expect((await pedir({}, tok)).status).toBe(401);
  expect((await pedir({ quitar: true, apagar: true, uid: carla.uid }, tok)).status).toBe(200);
  expect(await leer(`cuentas/${carla.uid}`)).toBeNull();
  expect(await leer(ruta)).toBeNull();

  // Una cuenta de Google con una clave ligada tampoco sirve entrando con la clave
  expect((await pedir({}, await tokenClienteConClave('nico'))).status).toBe(403);
});
