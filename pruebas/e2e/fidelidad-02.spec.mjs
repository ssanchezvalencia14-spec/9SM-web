import { test, expect, entrarAlPanel } from './base.mjs';
import { reiniciar, leer, BARBEROS, tokenBarbero } from '../datos.mjs';
import { carla, carlaConSellos, citaDeCarla, fidelidad, FIDELIDAD_INICIAL } from '../datos-fidelidad.mjs';

const NOMBRES = { descuento5: 'Descuento del 5 %', descuento10: 'Descuento del 10 %', mascarilla: 'Mascarilla gratis', corteGratis: 'Corte gratis' };

test('fidelidad-02 · en el sello 5 sale un premio que no cambia', async ({ page, request }) => {
  await reiniciar({ citas: { '-CitaCarla0005': citaDeCarla({ barber: 'b2', barberName: BARBEROS[1].name }) }, cuentas: { [carla.uid]: carlaConSellos(4) } });
  await entrarAlPanel(page, BARBEROS[1].email);   // lo atiende b2, barbero sin ser administrador
  await page.locator('.tabbar__item[data-tab="hoy"]').click();
  await page.locator('#appt--CitaCarla0005').getByRole('button', { name: 'Completar' }).click();
  await page.locator('#payTransferencia').click();

  await expect(page.locator('#fidAviso')).toContainText('Carla sumó un sello: 5 de 10');
  await expect(page.locator('#fidAviso')).toContainText('Ganó');
  const premio = await leer(`cuentas/${carla.uid}/premios/-CitaCarla0005`);
  expect(premio).toMatchObject({ sello: 5, ciclo: 1, cita: '-CitaCarla0005', estado: 'disponible', tabla: FIDELIDAD_INICIAL.sorteos.sello5 });
  expect(Object.keys(NOMBRES)).toContain(premio.tipo);
  await expect(page.locator('#fidAviso')).toContainText(NOMBRES[premio.tipo]);
  // Vence a los 60 días
  expect(Math.abs(premio.vence - premio.creado - 60 * 864e5)).toBeLessThan(1000);
  expect(await leer(`cuentas/${carla.uid}/tarjeta`)).toMatchObject({ sellos: 5, ciclo: 1, total: 5 });
  const tipos = Object.values(await leer(`cuentas/${carla.uid}/avisos`)).map((a) => a.tipo).sort();
  expect(tipos).toEqual(['premio', 'sello']);

  // Recargar el panel o volver a pedir el sello no cambia el premio
  await page.reload();
  await expect(page.locator('#panelScreen')).toBeVisible();
  const otra = await fidelidad(request, 'sellar', { clave: '-CitaCarla0005' }, await tokenBarbero());
  expect(otra.cuerpo).toMatchObject({ ok: true, yaEstaba: true, sello: { numero: 5, ciclo: 1 }, premio: { id: '-CitaCarla0005', tipo: premio.tipo, vence: premio.vence } });
  expect(await leer(`cuentas/${carla.uid}/premios/-CitaCarla0005`)).toEqual(premio);
  expect(Object.keys(await leer(`cuentas/${carla.uid}/premios`))).toHaveLength(1);
  expect(Object.keys(await leer(`cuentas/${carla.uid}/avisos`))).toHaveLength(2);
});
