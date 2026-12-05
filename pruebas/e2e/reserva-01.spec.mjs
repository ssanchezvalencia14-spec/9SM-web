import { test, expect, abrirWeb } from './base.mjs';
import { reiniciar, leer, fecha } from '../datos.mjs';

test('reserva-01 · un cliente reserva una cita', async ({ page }) => {
  await reiniciar();
  // Mañana: así todas las horas siguen libres sin importar a qué hora se pruebe
  const manana = Number(fecha(1).slice(8));
  async function verHorasDeManana() {
    await abrirWeb(page);
    await page.getByRole('button', { name: 'Reservar cita' }).filter({ visible: true }).first().click();
    await page.locator('#barbersGrid .choice').first().click();
    await page.locator('#bSvcGrid').getByRole('radio', { name: /NEXO Cut/ }).click();
    await page.locator('#toCalBtn').click();
    const dia = page.locator('#daysStrip button').filter({ has: page.locator('.day__num', { hasText: new RegExp(`^${manana}$`) }) });
    if (!(await dia.count())) await page.locator('#weekNext').click();
    await dia.click();
  }

  await verHorasDeManana();
  const hora = page.locator('#slotsContent .slot:not([disabled])').first();
  const texto = (await hora.textContent()).trim();
  await hora.click();
  await page.locator('#toConfirmBtn').click();
  await page.locator('#b-nombre').fill('Camila Prueba');
  await page.locator('#b-telefono').fill('300 555 6677');
  await page.locator('#bSubmitBtn').click();

  await expect(page.locator('#bSuccess')).toBeVisible();
  const citas = Object.values(await leer('bookings'));
  expect(citas).toHaveLength(1);
  expect(citas[0]).toMatchObject({ date: fecha(1), nombre: 'Camila Prueba', service: 'NEXO Cut', status: 'pending', barber: 'b1' });
  expect(await page.evaluate((t) => fmt12(t), citas[0].time)).toBe(texto);

  // Otro cliente (sin nada guardado) ya no puede elegir esa hora
  await page.evaluate(() => localStorage.clear());
  await verHorasDeManana();
  await expect(page.locator('#slotsContent .slot', { hasText: texto })).toBeDisabled();
});
