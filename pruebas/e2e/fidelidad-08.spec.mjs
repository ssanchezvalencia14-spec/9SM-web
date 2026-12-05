import { test, expect, entrarAlPanel } from './base.mjs';
import { reiniciar, leer, escribir, tokenBarbero } from '../datos.mjs';
import { carla, carlaConSellos, citaDeCarla, fidelidad, BARBEROS, FIDELIDAD_INICIAL } from '../datos-fidelidad.mjs';

test('fidelidad-08 · el administrador cambia los porcentajes y el sorteo los usa', async ({ page, request }) => {
  await reiniciar({
    citas: { '-CitaCarla0005': citaDeCarla() },
    cuentas: { [carla.uid]: carlaConSellos(4) },
  });
  await entrarAlPanel(page);
  await page.locator('#mbnMas').click();
  await page.locator('[data-mas="fidelidad"]').click();
  await expect(page.locator('#mainTitle')).toHaveText('Fidelidad');
  const s5 = page.locator('[data-sorteo="sello5"]');
  await expect(s5.getByLabel('Descuento del 5 %')).toHaveValue('50');
  await expect(s5).toContainText('Suman 100 %');
  await expect(page.locator('#fidVence')).toHaveValue('60');

  // Si no suman 100 no deja guardar
  await s5.getByLabel('Corte gratis').fill('6');
  await expect(s5).toContainText('Suman 101 %: deben sumar 100');
  await expect(page.locator('#fidGuardar')).toBeDisabled();
  await s5.getByLabel('Corte gratis').fill('2.5');
  await expect(s5).toContainText('Usa números enteros de 0 a 100');

  // Todo al corte gratis en el sello 5 y 30 días
  await s5.getByLabel('Descuento del 5 %').fill('0');
  await s5.getByLabel('Descuento del 10 %').fill('0');
  await s5.getByLabel('Mascarilla gratis').fill('0');
  await s5.getByLabel('Corte gratis').fill('100');
  await page.locator('#fidVence').fill('30');
  await expect(page.locator('#fidGuardar')).toBeEnabled();
  await page.locator('#fidGuardar').click();
  await expect(page.locator('#fidMsg')).toContainText('Guardado');
  const cfg = await leer('fidelidad/config');
  expect(cfg).toMatchObject({ venceDias: 30, actualizadoPor: 'b1', sorteos: { sello5: { descuento5: 0, descuento10: 0, mascarilla: 0, corteGratis: 100 }, sello10: FIDELIDAD_INICIAL.sorteos.sello10 } });
  expect(cfg.actualizado).toBeGreaterThan(Date.now() - 60_000);

  // El siguiente sorteo usa la tabla nueva y la guarda en el premio. Se cierra
  // el panel antes: si no, su barrido sellaría la cita al verla completada.
  await page.goto('about:blank');
  await escribir('bookings/-CitaCarla0005/status', 'done');
  const r = await fidelidad(request, 'sellar', { clave: '-CitaCarla0005' }, await tokenBarbero());
  expect(r.cuerpo.premio.tipo).toBe('corteGratis');
  const p = await leer(`cuentas/${carla.uid}/premios/-CitaCarla0005`);
  expect(p.tabla).toEqual(cfg.sorteos.sello5);
  expect(Math.abs(p.vence - p.creado - 30 * 864e5)).toBeLessThan(1000);

  // Un valor no válido que llega directo al servidor se rechaza con su motivo
  const malo = structuredClone(cfg); malo.sorteos.sello10.corteGratis = 41;
  expect(await fidelidad(request, 'porcentajes', { config: malo }, await tokenBarbero())).toEqual({ status: 400, cuerpo: { error: 'Los porcentajes de sello10 suman 101, deben sumar 100' } });

  // Un barbero que no es administrador no ve la pantalla
  await page.goto('/panel-barbero.html');
  await expect(page.locator('#panelScreen')).toBeVisible();
  await page.evaluate(() => firebase.auth().signOut());
  await entrarAlPanel(page, BARBEROS[1].email);
  await page.locator('#mbnMas').click();
  await expect(page.locator('[data-mas="fidelidad"]')).toBeHidden();
  await page.goto('/panel-barbero.html#fidelidad');
  await expect(page.locator('#panelScreen')).toBeVisible();
  await expect(page.locator('#fidelidadView')).toBeHidden();
});
