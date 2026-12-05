import { test, expect, entrarConGoogle } from './base.mjs';
import { reiniciar } from '../datos.mjs';
import { abrirMiCuenta, alerta, citaEn, conCuentaDeCarla, hoja } from '../datos-cuenta.mjs';

/* Lo que se puede medir de «se ve bien»: nada se sale, los toques miden 44 y
 * la hoja se maneja con teclado, en claro, oscuro y con el texto al doble. */
const desborda = (page, sel) => page.evaluate((sel) => {
  const raiz = document.querySelector(sel);
  const limite = raiz.getBoundingClientRect();
  return [...raiz.querySelectorAll('*')].filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width && (r.right > Math.min(limite.right, innerWidth) + 1 || r.left < Math.max(limite.left, 0) - 1);
  }).map((e) => e.tagName + '.' + e.getAttribute('class'));
}, sel);

for (const caso of [
  { nombre: 'claro', ancho: 412, esquema: 'light', letra: null },
  { nombre: 'oscuro', ancho: 412, esquema: 'dark', letra: null },
  { nombre: 'texto grande en pantalla angosta', ancho: 320, esquema: 'dark', letra: '200%' },
]) {
  test(`cuenta-09 · Mi cuenta se ve y se maneja bien: ${caso.nombre}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: caso.esquema, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: caso.ancho, height: 760 });
    await reiniciar({ cuentas: conCuentaDeCarla(), citas: {
      '-PruebaCarla001': citaEn(30, { code: 'UNO1' }),
      '-PruebaPronto001': citaEn(0.5, { code: 'YAYA' }),
      '-PruebaCarla000': citaEn(-200, { code: 'HECH', status: 'done' }),
    } });
    await entrarConGoogle(page, 'carla');
    if (caso.letra) await page.addStyleTag({ content: `html { font-size: ${caso.letra} !important; }` });
    const boton = await page.locator('#montajeCuentaBoton button').boundingBox();
    expect(boton.x + boton.width).toBeLessThanOrEqual(caso.ancho);
    await abrirMiCuenta(page);
    await expect(page.locator('#cuentaSaludo')).toHaveText('Hola, Carla');
    await expect(page.locator('#cuentaCerrar')).toBeFocused();
    expect(await desborda(page, '#cuentaHoja')).toEqual([]);
    // Toques de 44 × 44 (el botón pequeño los completa con su ::after de 5 px)
    const chicos = await page.evaluate(() => [...document.querySelectorAll('#cuentaHoja button, #cuentaHoja a.btn, #montajeCuentaBoton button')]
      .map((e) => {
        const r = e.getBoundingClientRect();
        return { t: e.textContent.trim() || e.getAttribute('aria-label'), w: r.width, h: r.height + (e.classList.contains('btn--small') ? 10 : 0) };
      })
      .filter((m) => m.w && (m.w < 43.5 || m.h < 43.5)));
    expect(chicos).toEqual([]);
    // Con teclado: la alerta toma el foco y Esc la cierra sin cerrar la cuenta
    await page.locator('#cuentaProximas').getByRole('button', { name: /Cancelar/ }).click();
    await expect(alerta(page).getByRole('button', { name: 'Mantener cita' })).toBeFocused();
    expect(await desborda(page, '#cuentaAlerta')).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(alerta(page)).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(hoja(page)).toBeHidden();
    await expect(page.locator('#montajeCuentaBoton button')).toBeFocused();
    expect(await page.evaluate(() => document.getElementById('top').inert)).toBe(false);
  });
}
