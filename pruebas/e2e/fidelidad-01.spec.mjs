import { test, expect, entrarAlPanel } from './base.mjs';
import { reiniciar, leer } from '../datos.mjs';
import { carla, carlaConSellos, citaDeCarla, citaSinCuenta } from '../datos-fidelidad.mjs';

test('fidelidad-01 · completar una cita con cuenta suma un sello', async ({ page }) => {
  await reiniciar({
    citas: { '-CitaCarla0001': citaDeCarla(), '-CitaAnonima01': citaSinCuenta() },
    cuentas: { [carla.uid]: carlaConSellos(2) },
  });
  await entrarAlPanel(page);
  await page.locator('.tabbar__item[data-tab="hoy"]').click();
  const fila = page.locator('#appt--CitaCarla0001');
  await fila.getByRole('button', { name: 'Completar' }).click();
  await expect(page.locator('#payPremios')).toBeHidden();   // Carla no tiene premios
  await page.locator('#payEfectivo').click();

  await expect(page.locator('#fidAviso')).toContainText('Carla sumó un sello: 3 de 10');
  await expect(fila).toContainText('Sello 3/10');
  expect(await leer(`cuentas/${carla.uid}/tarjeta`)).toMatchObject({ sellos: 3, ciclo: 1, total: 3 });
  expect(await leer(`cuentas/${carla.uid}/sellos/-CitaCarla0001`)).toMatchObject({ numero: 3, ciclo: 1 });
  expect(await leer('bookings/-CitaCarla0001/sello')).toMatchObject({ numero: 3, ciclo: 1 });
  expect(await leer(`cuentas/${carla.uid}/premios`)).toBeNull();
  const avisos = Object.values(await leer(`cuentas/${carla.uid}/avisos`));
  expect(avisos).toEqual([expect.objectContaining({ tipo: 'sello', titulo: 'Sumaste un sello', leido: false })]);

  // Una cita sin cuenta se completa igual y no suma nada
  await page.locator('#appt--CitaAnonima01').getByRole('button', { name: 'Completar' }).click();
  await page.locator('#payEfectivo').click();
  await expect(page.locator('#appt--CitaAnonima01')).toContainText('Completada · Efectivo');
  await expect(page.locator('#appt--CitaAnonima01')).not.toContainText('Sello');
  expect(await leer('bookings/-CitaAnonima01/sello')).toBeNull();
  expect(await leer(`cuentas/${carla.uid}/tarjeta/sellos`)).toBe(3);
});
