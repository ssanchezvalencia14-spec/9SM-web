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

/* Deja al cliente con la sesión de Google abierta en la web, como si hubiera
 * entrado antes en este navegador. Usa el emulador de accesos, que acepta un
 * id_token de Google sin firmar. Después recarga y espera a Nexo.sesion. */
export async function entrarConGoogle(page, clave = 'carla') {
  const { CLIENTES } = await import('../datos.mjs');
  const c = CLIENTES[clave];
  await abrirWeb(page);
  await page.evaluate(async (c) => {
    await new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js';
      s.onload = ok; s.onerror = mal;
      document.head.appendChild(s);
    });
    const auth = firebase.app('booking-public').auth();
    auth.useEmulator(window.__nexoPruebas.acceso, { disableWarnings: true });
    await auth.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(JSON.stringify({ sub: c.google, email: c.correo, email_verified: true, name: c.nombre })));
    localStorage.setItem('9sm_sesion', '1');
  }, c);
  await abrirWeb(page);
  const uid = await page.evaluate(() => window.Nexo.sesion.listo.then((u) => u && u.uid));
  expect(uid, 'la sesión de Google no quedó abierta').toBe(c.uid);
}
