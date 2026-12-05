import { test, expect, entrarConGoogle } from './base.mjs';
import { reiniciar, escribir, leer, CLIENTES } from '../datos.mjs';
import { abrirTarjeta, carlaCon, historiaDePremios, premio, DIA } from '../datos-tarjeta.mjs';

const { carla } = CLIENTES;

test('tarjeta-02 · disponibles, usados y vencidos se distinguen', async ({ page }) => {
  const { citas, premios } = historiaDePremios();
  await reiniciar({ cuentas: carlaCon(6, { premios }), citas });
  await entrarConGoogle(page, 'carla');
  await abrirTarjeta(page);

  const sirven = page.locator('#fidDisponibles .fid-premio');
  await expect(sirven).toHaveCount(2);
  // El que vence antes va primero: el devuelto por la cita cancelada sin pagar
  await expect(sirven.nth(0)).toContainText('Corte gratis');
  await expect(sirven.nth(0)).toContainText('La cita donde lo usaste se canceló: puedes usarlo otra vez.');
  await expect(sirven.nth(0)).toContainText('(en 10 días)');
  await expect(sirven.nth(1)).toContainText('Mascarilla gratis');
  await expect(sirven.nth(1)).toContainText(/Vence el \d+ de \S+( de \d{4})? \(en 50 días\) · muéstralo al barbero/);
  await expect(sirven.locator('.badge')).toHaveText(['Disponible', 'Disponible']);

  const pasados = page.locator('#fidPasados .fid-premio');
  await expect(pasados.locator('.badge')).toHaveText(['Usado', 'Usado', 'Vencido', 'Vencido']);
  await expect(pasados.nth(0)).toContainText(/Descuento del 10 %\s*Lo usaste el/);
  await expect(pasados.nth(1)).toContainText(/Mascarilla gratis\s*Lo usaste el/); // cancelada pero ya pagada
  await expect(pasados.nth(2)).toContainText(/Descuento del 5 %\s*Venció el/);
  // Nada solo por color: cada etiqueta lleva icono y el vencido va tachado
  await expect(page.locator('#cuentaPremios .badge svg')).toHaveCount(6);
  await expect(pasados.nth(2).locator('.row__title')).toHaveCSS('text-decoration-line', 'line-through');
  await expect(pasados.nth(0).locator('.row__title')).toHaveCSS('text-decoration-line', 'none');

  // La web solo lee: la base queda como estaba
  expect(await leer(`cuentas/${carla.uid}/premios/-Pasado0000001/estado`)).toBe('disponible');
  expect(await leer(`cuentas/${carla.uid}/premios/-Devuelto00001/estado`)).toBe('canjeado');

  // El panel canjea y el servidor devuelve: la lista cambia sola
  await escribir(`cuentas/${carla.uid}/premios/-Disponible001/estado`, 'canjeado');
  await expect(sirven).toHaveCount(1);
  await expect(pasados).toHaveCount(5);
});

test('tarjeta-02 · con la hoja quieta, el premio vencido se quita solo', async ({ page }) => {
  // El repaso de cada minuto, acelerado
  await page.addInitScript(() => { const real = window.setInterval; window.setInterval = (fn, ms, ...a) => real(fn, ms === 60000 ? 250 : ms, ...a); });
  await reiniciar({ cuentas: carlaCon(5, { premios: { '-CasiVence0001': premio('mascarilla', { vence: Date.now() + DIA }) } }) });
  await entrarConGoogle(page, 'carla');
  await abrirTarjeta(page);
  await expect(page.locator('#fidDisponibles .fid-premio')).toHaveCount(1);
  // Ya con la hoja abierta, al premio le quedan segundos
  await escribir(`cuentas/${carla.uid}/premios/-CasiVence0001/vence`, Date.now() + 4000);
  await expect(page.locator('#fidDisponibles')).toContainText(/Vence (hoy|mañana)/);
  await expect(page.locator('#fidPasados .badge')).toHaveText(['Vencido'], { timeout: 40_000 });
});

test('tarjeta-02 · un celular con la fecha adelantada no da por vencido un premio vigente', async ({ page }) => {
  await reiniciar({ cuentas: carlaCon(5, { premios: { '-Vigente000001': premio('mascarilla', { vence: Date.now() + DIA }) } }) });
  // El reloj del celular entero va 3 días adelante, como si estuviera mal puesto
  await page.addInitScript(() => {
    const Real = Date, corrido = () => Real.now() + 3 * 86400000;
    window.Date = class extends Real {
      constructor(...a) { if (a.length) super(...a); else super(corrido()); }
      static now() { return corrido(); }
    };
  });
  await entrarConGoogle(page, 'carla');
  await abrirTarjeta(page);
  await expect(page.locator('#fidDisponibles')).toContainText('Vence mañana');
  await expect(page.locator('#fidPasados')).toHaveCount(0);
});

test('tarjeta-02 · un premio que vence con la hoja abierta deja de ofrecerse', async ({ page }) => {
  await reiniciar({ cuentas: carlaCon(5, { premios: { '-CasiVence0001': premio('mascarilla', { vence: Date.now() + DIA }) } }) });
  await entrarConGoogle(page, 'carla');
  await abrirTarjeta(page);
  await expect(page.locator('#fidDisponibles')).toContainText('Vence mañana');
  // Pasan dos días y el cliente vuelve a la pestaña
  await page.evaluate(() => {
    const real = Date.now.bind(Date);
    Date.now = () => real() + 2 * 86400000;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('#fidDisponibles')).toHaveCount(0);
  await expect(page.locator('#fidPasados .badge')).toHaveText(['Vencido']);
});
