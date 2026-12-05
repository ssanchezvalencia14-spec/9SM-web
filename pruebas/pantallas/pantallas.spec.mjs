/* Capturas de las pantallas principales para comparar antes y después. */
import { test, expect, abrirWeb, entrarAlPanel } from '../e2e/base.mjs';
import { reiniciar, cita, fecha } from '../datos.mjs';

const tapar = (page) => [page.locator('video'), page.locator('canvas')];

test.beforeEach(async () => {
  await reiniciar({ citas: {
    '-PruebaCita0001': cita({ date: fecha(0), time: '15:15', nombre: 'Ana Prueba', telefono: '300 111 2233', code: 'ANA1' }),
    '-PruebaCita0002': cita({ date: fecha(1), time: '16:00', nombre: 'Luis Prueba', telefono: '300 999 8877', barber: 'b2', barberName: 'Miguel Angel Zuluaga' }),
  } });
});

test('web', async ({ page }) => {
  await abrirWeb(page);
  await page.waitForTimeout(1500);
  await expect(page).toHaveScreenshot('web-inicio.png', { mask: tapar(page) });
  await page.locator('#servicios').scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await expect(page).toHaveScreenshot('web-servicios.png', { mask: tapar(page) });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('button', { name: /Reservar/ }).filter({ visible: true }).first().click();
  await page.waitForTimeout(800);
  await expect(page).toHaveScreenshot('web-reserva.png', { mask: tapar(page) });
  await page.goto('/');
  await expect(page.locator('#carga')).toHaveCount(0, { timeout: 30_000 });
  await page.evaluate(() => openMyCitas());
  await page.waitForTimeout(800);
  await expect(page).toHaveScreenshot('web-mis-citas.png', { mask: tapar(page) });
});

test('panel', async ({ page }) => {
  await page.goto('/panel-barbero.html');
  await page.waitForTimeout(800);
  await expect(page).toHaveScreenshot('panel-entrada.png');
  await entrarAlPanel(page);
  await page.locator('.tabbar__item[data-tab="hoy"], .sidebar__item[data-nav="hoy"]').filter({ visible: true }).first().click();
  await page.waitForTimeout(800);
  await expect(page).toHaveScreenshot('panel-hoy.png');
});
