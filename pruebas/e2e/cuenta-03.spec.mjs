import { test, expect, entrarConGoogle } from './base.mjs';
import { reiniciar, leer, CLIENTES } from '../datos.mjs';
import { abrirMiCuenta, alerta, citaEn, conCuentaDeCarla, hoja } from '../datos-cuenta.mjs';

test('cuenta-03 · cancelar una cita desde Mi cuenta', async ({ page }) => {
  await reiniciar({ cuentas: conCuentaDeCarla(), citas: {
    '-PruebaCarla001': citaEn(30, { code: 'UNO1' }),
    '-PruebaCarla002': citaEn(80, { code: 'DOS2' }),
  } });
  await entrarConGoogle(page, 'carla');
  await abrirMiCuenta(page);
  const proximas = page.locator('#cuentaProximas .cuenta__cita');
  await expect(proximas).toHaveCount(2);

  await proximas.first().getByRole('button', { name: /Cancelar/ }).click();
  await alerta(page).getByRole('button', { name: 'Mantener cita' }).click();
  await expect(alerta(page)).toBeHidden();
  expect(await leer('bookings/-PruebaCarla001/status')).toBe('pending');

  await proximas.first().getByRole('button', { name: /Cancelar/ }).click();
  await alerta(page).getByRole('button', { name: 'Cancelar cita' }).click();
  await expect(hoja(page).getByText('Cita cancelada. Tu hora quedó libre.')).toBeVisible();
  await expect(proximas).toHaveCount(1);
  await expect(page.locator('#cuentaProximas')).not.toContainText('UNO1');
  await expect(page.locator('#cuentaHistorial .cuenta__cita').filter({ hasText: 'UNO1' })).toContainText('Cancelada');
  expect(await leer('bookings/-PruebaCarla001')).toMatchObject({ status: 'cancelled', cancelledBy: 'cliente', uid: CLIENTES.carla.uid });
  expect(await leer('bookings/-PruebaCarla002/status')).toBe('pending');
  const agenda = await (await page.request.get('/api/agenda')).json();
  expect(Object.keys(agenda)).toEqual(['-PruebaCarla002']);
});
