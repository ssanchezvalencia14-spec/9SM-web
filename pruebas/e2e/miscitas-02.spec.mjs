import { test, expect, abrirWeb } from './base.mjs';
import { reiniciar, leer, cita, fecha } from '../datos.mjs';

test('miscitas-02 · cancelar una cita libera la hora', async ({ page }) => {
  await reiniciar({ citas: { '-PruebaCita0001': cita({ date: fecha(1), time: '15:15', nombre: 'Ana Prueba', telefono: '300 111 2233' }) } });
  await abrirWeb(page);
  await page.evaluate(() => openMyCitas());
  await page.locator('#mcPhoneInput').fill('300 111 2233');
  await page.locator('#mcBuscarBtn').click();
  await page.locator('#mcCardActions button').first().click();
  await page.locator('#mcAlert').getByRole('button', { name: 'Cancelar cita' }).click();
  await expect(page.locator('#mcDone')).toBeVisible();
  expect(await leer('bookings/-PruebaCita0001')).toMatchObject({ status: 'cancelled', cancelledBy: 'cliente' });
  const agenda = await (await page.request.get('/api/agenda')).json();
  expect(Object.keys(agenda)).toEqual([]);
});
