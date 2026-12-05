/* La pantalla de carga: unos 2 s, una vez por visita, quieta con «menos
 * movimiento» y sin destapar una página a medio cargar. */
import { devices } from '@playwright/test';
import { test, expect } from './base.mjs';
import { reiniciar } from '../datos.mjs';

/* Anota, con el reloj de la página, cuándo aparece la carga, cuándo entra el
 * logo, cuándo termina de cargar la página y cuándo desaparece la carga */
function cronometrar(page) {
  return page.addInitScript(() => {
    const m = window.__carga = {};
    addEventListener('load', () => { m.load = performance.now(); });
    new MutationObserver(() => {
      const el = document.getElementById('carga'), ahora = performance.now();
      if (el && !el.closest('.carga-vista')) {
        m.aparece ??= ahora;
        if (el.classList.contains('fase-logo')) m.logo ??= ahora;
        if (el.classList.contains('fase-salida')) m.salida ??= ahora;
      }
      if (!el && m.aparece !== undefined) m.fuera ??= ahora;
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  });
}
const marcas = (page) => page.evaluate(() => window.__carga);
const carga = (page) => page.locator('#carga');

/* Deja una foto de la página sin responder hasta que se llame a soltar() */
async function retener(page) {
  let soltar;
  const espera = new Promise((ok) => { soltar = ok; });
  await page.route('**/assets/g03.jpg', async (ruta) => { await espera; await ruta.continue().catch(() => {}); });
  return soltar;
}

test.beforeEach(async () => { await reiniciar(); });

// El navegador lo pone el proyecto; del equipo solo se toma la pantalla y el tacto
const { defaultBrowserType, ...escritorio } = devices['Desktop Chrome'];

for (const [nombre, equipo] of [['celular', {}], ['PC', { ...escritorio, viewport: { width: 1440, height: 900 } }]]) test.describe(nombre, () => {
  test.use(equipo);
  test(`carga-01 · en ${nombre}, modo oscuro, se va en unos 2 s y no repite al recargar`, async ({ page, context }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await cronometrar(page);
    await page.goto('/', { waitUntil: 'commit' });
    await expect(carga(page)).toBeVisible();
    await expect(carga(page)).toHaveCount(0, { timeout: 15_000 });

    const m = await marcas(page);
    // 2 s desde que aparece; si la página tarda en cargar, unos 1,3 s desde que termina
    const previsto = Math.max(2000, m.load - m.aparece + 1300);
    expect(m.fuera - m.aparece).toBeGreaterThan(1500);
    expect(m.fuera - m.aparece).toBeLessThan(previsto + 600);
    expect(m.salida - m.logo, 'el logo se ve antes de salir').toBeGreaterThan(500);
    await expect(page.locator('body')).not.toHaveClass(/cargando/);
    await expect(page.getByRole('button', { name: 'Reservar cita' }).filter({ visible: true }).first()).toBeVisible();

    // Recargar en la misma visita: ni se pinta ni bloquea el desplazamiento
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(carga(page)).toHaveCount(0, { timeout: 100 });
    expect((await marcas(page)).aparece).toBeUndefined();
    await expect(page.locator('body')).not.toHaveClass(/cargando/);

    // Una visita nueva (otra pestaña abierta desde cero) vuelve a mostrarla
    const otra = await context.newPage();
    await otra.goto('/', { waitUntil: 'commit' });
    await expect(otra.locator('#carga')).toBeVisible();
    await otra.close();
  });
});

test('carga-01 · si la página no ha cargado, la tormenta espera', async ({ page }) => {
  const soltar = await retener(page);
  await cronometrar(page);
  await page.goto('/', { waitUntil: 'commit' });
  await expect(carga(page)).toBeVisible();
  await page.waitForTimeout(3500);
  await expect(carga(page)).toBeVisible();
  await expect(carga(page)).not.toHaveClass(/fase-/);
  soltar();
  // El logo llega a verse de verdad: imagen cargada y opaca antes de la salida
  await page.waitForFunction(() => {
    const el = document.querySelector('#carga.fase-logo:not(.fase-salida)');
    return el && el.querySelector('.carga__logo img').naturalWidth > 0 && Number(getComputedStyle(el.querySelector('.carga__logo')).opacity) > 0.9;
  }, null, { polling: 'raf', timeout: 5000 });
  await expect(carga(page)).toHaveCount(0, { timeout: 5000 });
  const m = await marcas(page);
  expect(m.salida - m.logo).toBeGreaterThan(500);
  expect(m.fuera).toBeGreaterThan(m.load);
});

test('carga-01 · un recurso colgado no la deja para siempre', async ({ page }) => {
  const soltar = await retener(page);
  await page.goto('/', { waitUntil: 'commit' });
  await expect(carga(page)).toBeVisible();
  await page.waitForTimeout(5500);
  await expect(carga(page)).toBeVisible();
  await expect(carga(page)).toHaveCount(0, { timeout: 7000 });
  soltar();
});

test('carga-01 · si recargan mientras espera, vuelve a cubrir la página', async ({ page }) => {
  const soltar = await retener(page);
  await page.goto('/', { waitUntil: 'commit' });
  await expect(carga(page)).toBeVisible();
  await page.waitForTimeout(1500);
  await page.reload({ waitUntil: 'commit' });
  await expect(carga(page)).toBeVisible();
  soltar();
  await expect(carga(page)).toHaveCount(0, { timeout: 8000 });
});

test('carga-01 · con «menos movimiento» el logo está quieto y no destapa la página a medio cargar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const soltar = await retener(page);
  await page.goto('/', { waitUntil: 'commit' });
  await expect(carga(page)).toHaveClass(/fase-logo/);
  await page.waitForTimeout(2000);
  await expect(carga(page)).toBeVisible();
  await expect(carga(page)).not.toHaveClass(/fase-salida/);
  const quieto = await page.evaluate(() => ({
    lienzo: getComputedStyle(document.getElementById('lienzo')).display,
    animaciones: document.getElementById('carga').getAnimations({ subtree: true }).length,
    logo: getComputedStyle(document.querySelector('.carga__logo')).opacity,
  }));
  expect(quieto).toEqual({ lienzo: 'none', animaciones: 0, logo: '1' });
  soltar();
  await expect(carga(page)).toHaveCount(0, { timeout: 5000 });
});

test('carga-01 · con «menos movimiento» se va en 1 s', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await cronometrar(page);
  await page.goto('/', { waitUntil: 'commit' });
  // Se espera la marca: justo al abrir, «no hay carga» también sería cierto
  await page.waitForFunction(() => window.__carga?.fuera, null, { timeout: 15_000 });
  const m = await marcas(page);
  expect(m.fuera - m.aparece).toBeLessThan(Math.max(1000, m.load - m.aparece + 300) + 600);
});

test('carga-01 · sin almacenamiento del navegador la página abre igual', async ({ page }) => {
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await page.addInitScript(() => {
    const bloqueado = () => { throw new DOMException('bloqueado', 'SecurityError'); };
    const original = Storage.prototype.getItem, guardar = Storage.prototype.setItem;
    Storage.prototype.getItem = function (k) { return k === '9sm_carga' ? bloqueado() : original.call(this, k); };
    Storage.prototype.setItem = function (k, v) { return k === '9sm_carga' ? bloqueado() : guardar.call(this, k, v); };
  });
  await page.goto('/', { waitUntil: 'commit' });
  await expect(carga(page)).toBeVisible();
  await expect(carga(page)).toHaveCount(0, { timeout: 15_000 });
  expect(errores).toEqual([]);
});
