import { test, expect, entrarAlPanel } from './base.mjs';
import { reiniciar, leer, cita, fecha } from '../datos.mjs';

test('panel-02 · registrar el pago deja la cita pagada', async ({ page }) => {
  await reiniciar({ citas: { '-PruebaCita0001': cita({ date: fecha(0), time: '15:15', nombre: 'Ana Prueba', telefono: '300 111 2233' }) } });
  await entrarAlPanel(page);
  await page.locator('.tabbar__item[data-tab="hoy"]').click();
  await page.locator('#appt--PruebaCita0001').getByRole('button', { name: 'Completar' }).click();
  await page.locator('#payEfectivo').click();
  await expect(page.locator('#appt--PruebaCita0001')).toContainText('Completada · Efectivo');
  expect(await leer('bookings/-PruebaCita0001')).toMatchObject({ status: 'done', paymentMethod: 'efectivo', paidBy: 'b1', paidAmount: 35000 });
});
