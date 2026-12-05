import { test, expect, entrarAlPanel } from './base.mjs';
import { reiniciar, leer } from '../datos.mjs';
import { carla, carlaConSellos, citaDeCarla, premio } from '../datos-fidelidad.mjs';

test('fidelidad-11 · con corte gratis la cita se cobra en 0 y no suma sello', async ({ page }) => {
  await reiniciar({
    citas: { '-CitaCarlaGrat': citaDeCarla() },
    cuentas: { [carla.uid]: carlaConSellos(7, { premios: { '-PremioGratis': premio('corteGratis', { sello: 10 }) } }) },
  });
  await entrarAlPanel(page);
  await page.locator('.tabbar__item[data-tab="hoy"]').click();
  await page.locator('#appt--CitaCarlaGrat').getByRole('button', { name: 'Completar' }).click();
  await page.locator('#payPremios').getByRole('button', { name: 'Usar' }).click();
  await expect(page.locator('#payPremios')).toContainText(/Premio usado en esta cita\s*Corte gratis/);
  await expect(page.locator('#payMonto')).toHaveValue('0');
  await expect(page.locator('#payEfectivo')).toBeFocused();
  // Cierra la hoja sin pagar y la vuelve a abrir: el premio sigue puesto y el valor en 0
  await page.getByRole('button', { name: 'Volver' }).click();
  await page.locator('#appt--CitaCarlaGrat').getByRole('button', { name: 'Completar' }).click();
  await expect(page.locator('#payPremios')).toContainText(/Premio usado en esta cita\s*Corte gratis/);
  await expect(page.locator('#payMonto')).toHaveValue('0');
  await page.locator('#payEfectivo').click();
  await expect(page.locator('#fidAviso')).toContainText('Corte gratis usado. Esta cita no suma sello.');
  const fila = page.locator('#appt--CitaCarlaGrat');
  await expect(fila).toContainText('Corte gratis');
  await expect(fila).not.toContainText('Sello');
  expect(await leer('bookings/-CitaCarlaGrat')).toMatchObject({ status: 'done', paidAmount: 0, premio: { id: '-PremioGratis', tipo: 'corteGratis' }, sello: { sinSello: 'corteGratis' } });
  expect(await leer(`cuentas/${carla.uid}/tarjeta`)).toMatchObject({ sellos: 7, total: 7 });
});
