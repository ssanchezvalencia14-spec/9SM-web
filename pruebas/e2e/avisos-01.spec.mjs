import { test, expect } from './base.mjs';
import { reiniciar, leer, cita, dentroDe } from '../datos.mjs';
import { CRON_SECRET } from '../entorno.mjs';

test('avisos-01 · los recordatorios salen una sola vez por cita próxima', async ({ page }) => {
  await reiniciar({
    citas: {
      '-PruebaPronto001': cita({ ...dentroDe(2), nombre: 'Ana Prueba', telefono: '300 111 2233' }),
      '-PruebaManana001': cita({ ...dentroDe(20), nombre: 'Luis Prueba', telefono: '300 999 8877' }),
      '-PruebaLejos0001': cita({ ...dentroDe(40), nombre: 'Sara Prueba', telefono: '300 444 5566' }),
    },
    avisosDe: ['-PruebaPronto001', '-PruebaManana001', '-PruebaLejos0001'],
  });
  const correr = () => page.request.get('/api/recordatorios', { headers: { Authorization: 'Bearer ' + CRON_SECRET } });

  expect((await page.request.get('/api/recordatorios')).status()).toBe(401);
  expect(await (await correr()).json()).toEqual({ ok: true, enviados: 2 });
  expect(await (await correr()).json()).toEqual({ ok: true, enviados: 0 });

  const avisos = await (await page.request.get('/__pruebas/avisos')).json();
  expect(avisos.map((a) => a.endpoint).sort()).toEqual(['https://push.invalid/-PruebaManana001', 'https://push.invalid/-PruebaPronto001']);
  expect(await leer('bookings/-PruebaPronto001/rec2')).toBeTruthy();
  expect(await leer('bookings/-PruebaLejos0001/rec24')).toBeNull();
});
