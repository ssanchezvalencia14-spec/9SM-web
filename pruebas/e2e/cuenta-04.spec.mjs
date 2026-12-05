import { test, expect, entrarConGoogle } from './base.mjs';
import { reiniciar, leer, escribir, dentroDe, tokenCliente } from '../datos.mjs';
import { abrirMiCuenta, alerta, citaEn, conCuentaDeCarla, hoja } from '../datos-cuenta.mjs';

test('cuenta-04 · en la última hora no se cancela', async ({ page, request }) => {
  await reiniciar({ cuentas: conCuentaDeCarla(), citas: {
    '-PruebaPronto001': citaEn(0.5, { code: 'YAYA' }),
    '-PruebaLejos0001': citaEn(30, { code: 'LEJO' }),
  } });
  await entrarConGoogle(page, 'carla');
  await abrirMiCuenta(page);
  const pronto = page.locator('#cuentaProximas .cuenta__cita').filter({ hasText: 'YAYA' });
  await expect(pronto).toContainText('Falta menos de 1 hora');
  await expect(pronto.getByRole('button', { name: /Cancelar/ })).toHaveCount(0);
  const r = await request.post('/api/cancelar', { data: { clave: '-PruebaPronto001' }, headers: { Authorization: 'Bearer ' + await tokenCliente('carla') } });
  expect(r.status()).toBe(409);

  // La pantalla quedó atrasada: la cita ya entró en la última hora y el servidor manda
  const lejos = page.locator('#cuentaProximas .cuenta__cita').filter({ hasText: 'LEJO' });
  await lejos.getByRole('button', { name: /Cancelar/ }).click();
  const ya = dentroDe(0.4);
  await escribir('bookings/-PruebaLejos0001/date', ya.date);
  await escribir('bookings/-PruebaLejos0001/time', ya.time);
  await alerta(page).getByRole('button', { name: 'Cancelar cita' }).click();
  await expect(hoja(page).getByText('Falta menos de una hora: llama a la barbería')).toBeVisible();
  await expect(alerta(page)).toBeHidden();
  await expect(lejos).toContainText('Falta menos de 1 hora');
  expect(await leer('bookings/-PruebaLejos0001/status')).toBe('pending');
  expect(await leer('bookings/-PruebaPronto001/status')).toBe('pending');
});
