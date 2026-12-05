import { test, expect, entrarConGoogle } from './base.mjs';
import { reiniciar, escribir, cuentaDe, CLIENTES } from '../datos.mjs';
import { abrirMiCuenta, alerta, hoja } from '../datos-cuenta.mjs';
import { abrirTarjeta, carlaCon, entrarSinRecargar, llenos, premio } from '../datos-tarjeta.mjs';

const { carla, nico } = CLIENTES;
const deNico = () => ({ perfil: { ...cuentaDe('carla').perfil, nombre: nico.nombre, correo: nico.correo, whatsapp: '3007770000' }, tarjeta: { sellos: 2, ciclo: 1, total: 2, actualizado: Date.now() } });
const partida = () => reiniciar({ cuentas: { ...carlaCon(7, { premios: { '-SoloCarla0001': premio('mascarilla') } }), [nico.uid]: deNico() } });
const rastro = (page) => page.evaluate(() => {
  const cajas = ['cuentaTarjeta', 'cuentaPremios'].map((id) => document.getElementById(id));
  return { html: cajas.map((c) => c.innerHTML).join(''), escondidas: cajas.every((c) => c.hidden) };
});

test('tarjeta-03 · al salir o cambiar de cuenta no queda nada de la anterior', async ({ page }) => {
  await partida();
  await entrarConGoogle(page, 'carla');
  await abrirTarjeta(page);
  await expect(llenos(page)).toHaveCount(7);
  await expect(page.locator('#fidDisponibles')).toContainText('Mascarilla gratis');

  await page.locator('#cuentaSalir').click();
  await expect(page.locator('#cuentaEntrar')).toBeVisible();
  expect(await rastro(page)).toEqual({ html: '', escondidas: true });
  expect(await page.content()).not.toContain('Mascarilla gratis');
  // Lo que cambie después en la cuenta de Carla ya no llega a esta página
  await escribir(`cuentas/${carla.uid}/tarjeta/sellos`, 8);

  // Entra Nico en la misma página: solo ve lo suyo
  await entrarSinRecargar(page, 'nico');
  await expect(llenos(page)).toHaveCount(2);
  await expect(hoja(page).getByText('No tienes premios disponibles.')).toBeVisible();
  expect(await page.content()).not.toContain('Mascarilla gratis');
  // Y de Carla la base no le entrega nada
  const ajena = await page.evaluate((uid) => firebase.app('booking-public').database().ref('cuentas/' + uid + '/premios').once('value').then(() => 'leyó', (e) => e.code), carla.uid);
  expect(ajena).toBe('PERMISSION_DENIED');

  // Cambio directo de cuenta, sin pasar por «Cerrar sesión»
  await entrarSinRecargar(page, 'carla');
  await expect(llenos(page)).toHaveCount(8);
  await expect(page.locator('.fid-tarjeta')).toHaveCount(1);
  await entrarSinRecargar(page, 'nico');
  await expect(llenos(page)).toHaveCount(2);
  expect(await page.content()).not.toContain('Mascarilla gratis');
});

test('tarjeta-03 · al borrar la cuenta se va la tarjeta; sin cuenta no hay nada', async ({ page }) => {
  await partida();
  await entrarConGoogle(page, 'carla');
  await abrirTarjeta(page);
  await page.locator('#cuentaBorrar').click();
  await alerta(page).getByRole('button', { name: 'Borrar cuenta' }).click();
  await expect(hoja(page).getByText('Tu cuenta se borró.')).toBeVisible();
  expect(await rastro(page)).toEqual({ html: '', escondidas: true });
  await page.keyboard.press('Escape');
  await abrirMiCuenta(page);
  expect(await rastro(page)).toEqual({ html: '', escondidas: true });
});
