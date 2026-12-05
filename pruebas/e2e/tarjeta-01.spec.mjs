import { test, expect, entrarConGoogle } from './base.mjs';
import { reiniciar, escribir, cuentaDe, tokenBarbero, CLIENTES } from '../datos.mjs';
import { WEB } from '../entorno.mjs';
import { hoja } from '../datos-cuenta.mjs';
import { abrirTarjeta, carlaCon, citaDeCarla, llenos, tarjeta } from '../datos-tarjeta.mjs';

const { carla, nico } = CLIENTES;
const texto = (page) => page.locator('.fid-tarjeta__texto');

test('tarjeta-01 · la tarjeta muestra los sellos reales y se pone al día sola', async ({ page, request }) => {
  await reiniciar({ cuentas: carlaCon(4), citas: { '-CitaDeHoy0001': citaDeCarla({ status: 'done' }) } });
  await entrarConGoogle(page, 'carla');
  await abrirTarjeta(page);
  await expect(llenos(page)).toHaveCount(4);
  await expect(page.locator('.fid-sello')).toHaveCount(10);
  await expect(page.locator('.fid-sello--premio:not(.fid-sello--lleno)')).toHaveText(['Premio', 'Premio']);
  await expect(texto(page)).toHaveText('4 de 10 sellos. Con 1 más juegas por un premio.');
  await expect(tarjeta(page)).toHaveAttribute('aria-label', 'Tarjeta de fidelidad: 4 de 10 sellos');
  await expect(hoja(page).getByText('No tienes premios disponibles.')).toBeVisible();

  // El barbero completa la cita: con la hoja abierta aparecen el sello y el premio
  const r = await request.post(WEB + '/api/fidelidad', { data: { accion: 'sellar', clave: '-CitaDeHoy0001' }, headers: { Authorization: 'Bearer ' + await tokenBarbero() } });
  expect(r.status()).toBe(200);
  await expect(llenos(page)).toHaveCount(5);
  await expect(texto(page)).toHaveText('5 de 10 sellos. Con 5 más juegas por un premio.');
  await expect(page.locator('#fidDisponibles .fid-premio')).toHaveCount(1);
  await expect(page.locator('#fidDisponibles')).toContainText('(en 60 días)');

  await escribir(`cuentas/${carla.uid}/tarjeta`, { sellos: 9, ciclo: 1, total: 9, actualizado: Date.now() });
  await expect(llenos(page)).toHaveCount(9);
  await expect(texto(page)).toHaveText('9 de 10 sellos. Con 1 más juegas por un premio.');
  await escribir(`cuentas/${carla.uid}/tarjeta`, { sellos: 0, ciclo: 2, total: 10, actualizado: Date.now() });
  await expect(llenos(page)).toHaveCount(0);
  await expect(texto(page)).toHaveText('Completaste tu tarjeta y empezó una nueva. 0 de 10 sellos. Con 5 más juegas por un premio.');

  // Cerrar y volver a abrir no duplica nada
  await page.keyboard.press('Escape');
  await abrirTarjeta(page);
  await expect(page.locator('.fid-tarjeta')).toHaveCount(1);
  await expect(page.locator('#fidDisponibles .fid-premio')).toHaveCount(1);
});

test('tarjeta-01 · una cuenta sin sellos empieza en 0', async ({ page }) => {
  await reiniciar({ cuentas: { [nico.uid]: { perfil: cuentaDe('carla').perfil } } });
  await entrarConGoogle(page, 'nico');
  await abrirTarjeta(page);
  await expect(llenos(page)).toHaveCount(0);
  await expect(texto(page)).toHaveText('0 de 10 sellos. Con 5 más juegas por un premio.');
  await expect(hoja(page).getByText('En los sellos 5 y 10 juegas por uno.')).toBeVisible();
  await expect(page.locator('#fidPasados')).toHaveCount(0);
});
