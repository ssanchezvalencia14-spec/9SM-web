/* Piezas comunes: ninguna prueba puede tocar la base ni la web reales. */
import { test as base, expect } from '@playwright/test';

export const test = base.extend({
  page: async ({ page }, use) => {
    const reales = [];
    await page.context().route(/sm-72741|9sm\.site/, (ruta) => { reales.push(ruta.request().url()); return ruta.abort(); });
    // La base en tiempo real viaja por WebSocket, que route() no intercepta
    await page.context().routeWebSocket(/sm-72741|9sm\.site/, (ws) => { reales.push(ws.url()); ws.close(); });
    await use(page);
    expect(reales, 'la prueba intentó usar los servicios reales').toEqual([]);
  },
});
export { expect };

export async function abrirWeb(page) {
  await page.goto('/');
  await expect(page.locator('#carga')).toHaveCount(0, { timeout: 30_000 });
}

export async function entrarAlPanel(page, correo = 'barbero1@9smnexo.com') {
  const { CLAVE_BARBERO } = await import('../entorno.mjs');
  await page.goto('/panel-barbero.html');
  await page.locator('#loginEmail').fill(correo);
  await page.locator('#loginPass').fill(CLAVE_BARBERO);
  await page.locator('#loginBtn').click();
  await expect(page.locator('#panelScreen')).toBeVisible();
}
