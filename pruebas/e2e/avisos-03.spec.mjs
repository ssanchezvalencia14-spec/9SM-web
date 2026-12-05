import { test, expect, entrarConGoogle } from './base.mjs';
import { reiniciar, leer, escribir } from '../datos.mjs';
import { abrirMiCuenta, hoja } from '../datos-cuenta.mjs';
import { aviso, carla, dosCuentas, equipoConAvisos, equiposEn } from '../datos-avisos.mjs';

test('avisos-03 · la lista de Mi cuenta, marcar leídos y activar o desactivar ahí', async ({ page }) => {
  await equipoConAvisos(page);
  const avisos = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [`-Aviso${n}`, aviso(`Aviso ${n}`, n, { leido: n > 3 })]));
  await reiniciar({ cuentas: dosCuentas({ avisos }, { avisos: { '-AvisoNico': aviso('Secreto de Nico') } }) });
  await entrarConGoogle(page, 'carla');
  await abrirMiCuenta(page);

  const lista = page.locator('#avisosLista');
  await expect(lista.locator('li')).toHaveCount(5);
  await expect(lista.locator('li').first()).toContainText('Aviso 1');
  await expect(lista.locator('.badge')).toHaveText(['Nuevo', 'Nuevo', 'Nuevo']);
  await expect(hoja(page)).not.toContainText('Secreto de Nico');

  await lista.getByRole('button', { name: /Aviso 2/ }).click();
  await expect(lista.locator('.badge')).toHaveCount(2);
  await expect.poll(() => leer(`cuentas/${carla.uid}/avisos/-Aviso2/leido`)).toBe(true);
  await lista.getByRole('button', { name: 'Marcar todos como leídos' }).click();
  await expect(lista.locator('.badge')).toHaveCount(0);
  await expect.poll(async () => Object.values(await leer(`cuentas/${carla.uid}/avisos`)).every((a) => a.leido)).toBe(true);
  await lista.getByRole('button', { name: 'Ver todos los avisos (7)' }).click();
  await expect(lista.locator('li')).toHaveCount(7);

  // Un aviso nuevo aparece sin recargar
  await escribir(`cuentas/${carla.uid}/avisos/-AvisoNuevo`, aviso('Recién llegado'));
  await expect(lista.locator('li').first()).toContainText('Recién llegado');

  // Activar y desactivar desde Mi cuenta
  const equipo = page.locator('#avisosEquipo');
  await equipo.getByRole('button', { name: /Activar avisos en este equipo/ }).click();
  await expect(equipo).toContainText('Activados en este equipo');
  expect(await equiposEn(`pushSubs/cuentas/${carla.uid}`)).toEqual(['https://push.invalid/celular']);
  await equipo.getByRole('button', { name: 'Desactivar en este equipo' }).click();
  await expect(equipo.getByRole('button', { name: /Activar avisos en este equipo/ })).toBeVisible();
  expect(await leer(`pushSubs/cuentas/${carla.uid}`)).toBeNull();
  expect(await leer(`cuentas/${carla.uid}/estado/avisosActivos`)).toBeNull();
  // Desactivados a propósito: al recargar no vuelven solos
  await page.reload();
  await expect(page.locator('#carga')).toHaveCount(0);
  await abrirMiCuenta(page);
  await expect(equipo.getByRole('button', { name: /Activar avisos en este equipo/ })).toBeVisible();
  await page.waitForTimeout(800);
  expect(await leer(`pushSubs/cuentas/${carla.uid}`)).toBeNull();

  // Con otro equipo activado se dice, y desactivar este no apaga la cuenta
  await escribir(`pushSubs/cuentas/${carla.uid}/otro`, { endpoint: 'https://push.invalid/pc', keys: { p256dh: 'x', auth: 'y' } });
  await escribir(`cuentas/${carla.uid}/estado/avisosActivos`, 123);
  await expect(equipo).toContainText('Ya los activaste en otro equipo');
  await equipo.getByRole('button', { name: /Activar avisos en este equipo/ }).click();
  await expect(equipo).toContainText('Activados en este equipo');
  await equipo.getByRole('button', { name: 'Desactivar en este equipo' }).click();
  await expect(equipo.getByRole('button', { name: /Activar avisos/ })).toBeVisible();
  expect(await equiposEn(`pushSubs/cuentas/${carla.uid}`)).toEqual(['https://push.invalid/pc']);
  expect(await leer(`cuentas/${carla.uid}/estado/avisosActivos`)).toBe(123);

  // Sin avisos
  await escribir(`cuentas/${carla.uid}/avisos`, null);
  await expect(lista).toContainText('Aquí verás tus recordatorios, sellos y premios.');
});
