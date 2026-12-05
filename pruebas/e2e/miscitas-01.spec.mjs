import { test, expect, abrirWeb } from './base.mjs';
import { reiniciar, cita, fecha } from '../datos.mjs';

test('miscitas-01 · buscar las citas por teléfono muestra solo las propias', async ({ page }) => {
  await reiniciar({ citas: {
    '-PruebaCita0001': cita({ date: fecha(1), time: '15:15', nombre: 'Ana Prueba', telefono: '300 111 2233', code: 'ANA1' }),
    '-PruebaCita0002': cita({ date: fecha(1), time: '16:00', nombre: 'Luis Prueba', telefono: '300 999 8877', code: 'LUI1', service: '09 Beard' }),
  } });
  await abrirWeb(page);
  await page.evaluate(() => openMyCitas());
  await page.locator('#mcPhoneInput').fill('300 111 2233');
  await page.locator('#mcBuscarBtn').click();
  await expect(page.locator('#mcCardCode')).toHaveText('ANA1');
  await expect(page.locator('#mcCardService')).toHaveText('NEXO Cut');
  await expect(page.locator('#myCitasOverlay')).not.toContainText('09 Beard');
  const mias = await (await page.request.post('/api/mis-citas', { data: { telefono: '3001112233' } })).json();
  expect(Object.keys(mias)).toEqual(['-PruebaCita0001']);
});
