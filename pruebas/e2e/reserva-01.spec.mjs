import { test, expect, abrirWeb } from './base.mjs';
import { reiniciar, leer, fecha } from '../datos.mjs';

test('reserva-01 · un cliente reserva una cita', async ({ page }) => {
  await reiniciar();
  await abrirWeb(page);
  await page.getByRole('button', { name: 'Reservar cita' }).filter({ visible: true }).first().click();
  await page.locator('#barbersGrid .choice').first().click();
  await page.locator('#bSvcGrid').getByRole('radio', { name: /NEXO Cut/ }).click();
  await page.locator('#toCalBtn').click();

  // Mañana: así todas las horas siguen libres sin importar a qué hora se pruebe
  const manana = Number(fecha(1).slice(8));
  const dia = page.locator('#daysStrip button').filter({ has: page.locator('.day__num', { hasText: new RegExp(`^${manana}$`) }) });
  if (!(await dia.count())) await page.locator('#weekNext').click();
  await dia.click();
  const hora = page.locator('#slotsContent .slot:not([disabled])').first();
  const texto = await hora.textContent();
  await hora.click();
  await page.locator('#toConfirmBtn').click();
  await page.locator('#b-nombre').fill('Camila Prueba');
  await page.locator('#b-telefono').fill('300 555 6677');
  await page.locator('#bSubmitBtn').click();

  await expect(page.locator('#bSuccess')).toBeVisible();
  const citas = Object.values(await leer('bookings'));
  expect(citas).toHaveLength(1);
  expect(citas[0]).toMatchObject({ date: fecha(1), nombre: 'Camila Prueba', service: 'NEXO Cut', status: 'pending', barber: 'b1' });

  // La hora deja de estar libre para el siguiente cliente
  await page.reload();
  const agenda = await (await page.request.get('/api/agenda')).json();
  expect(Object.values(agenda).map((c) => c.time)).toContain(citas[0].time);
  expect(texto).toBeTruthy();
});
