import { test, expect, entrarConGoogle } from './base.mjs';
import { reiniciar } from '../datos.mjs';
import { abrirTarjeta, carlaCon, historiaDePremios, tarjeta } from '../datos-tarjeta.mjs';

const partida = () => {
  const { citas, premios } = historiaDePremios();
  return reiniciar({ cuentas: carlaCon(6, { premios }), citas });
};
const variable = (page, nombre) => tarjeta(page).evaluate((t, n) => t.style.getPropertyValue(n), nombre);
/* Elementos que se salen de la hoja, y letras que se salen de su círculo */
const desbordes = (page) => page.evaluate(() => {
  const limite = document.querySelector('#cuentaHoja').getBoundingClientRect();
  const fuera = [...document.querySelectorAll('#cuentaTarjeta *, #cuentaPremios *')].filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width && !e.closest('svg:not(:scope)') && (r.right > Math.min(limite.right, innerWidth) + 1 || r.left < Math.max(limite.left, 0) - 1);
  }).map((e) => e.tagName + '.' + e.getAttribute('class'));
  const letras = [...document.querySelectorAll('.fid-sello span')].filter((s) => s.getBoundingClientRect().width > s.parentElement.getBoundingClientRect().width - 2).length;
  return { fuera, letras };
});

for (const caso of [
  { nombre: 'claro', ancho: 412, esquema: 'light' },
  { nombre: 'oscuro', ancho: 412, esquema: 'dark' },
  { nombre: 'texto grande en pantalla angosta', ancho: 320, esquema: 'dark', letra: '200%' },
  { nombre: 'PC', ancho: 1440, alto: 900, esquema: 'light' },
  { nombre: 'más contraste', ancho: 412, esquema: 'dark', contraste: 'more' },
]) {
  test(`tarjeta-05 · la tarjeta y los premios se ven bien: ${caso.nombre}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: caso.esquema, reducedMotion: 'reduce', contrast: caso.contraste || 'no-preference' });
    await page.setViewportSize({ width: caso.ancho, height: caso.alto || 760 });
    await partida();
    await entrarConGoogle(page, 'carla');
    if (caso.letra) await page.addStyleTag({ content: `html { font-size: ${caso.letra} !important; }` });
    await abrirTarjeta(page);
    await expect(page.locator('#fidPasados')).toBeVisible();
    expect(await desbordes(page)).toEqual({ fuera: [], letras: 0 });
    // La tarjeta es negra en claro y en oscuro
    await expect(tarjeta(page)).toHaveCSS('color', 'rgb(245, 245, 247)');
    expect(await tarjeta(page).evaluate((t) => getComputedStyle(t).backgroundImage + getComputedStyle(t).backgroundColor)).toMatch(/rgb\(5, 5, 6\)|rgb\(0, 0, 0\)/);
  });
}

test('tarjeta-05 · el borde gira y el brillo sigue el cursor', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await partida();
  await entrarConGoogle(page, 'carla');
  await abrirTarjeta(page);
  await expect(tarjeta(page)).toHaveCSS('animation-name', 'fid-halo');
  const antes = await variable(page, '--giro');
  await expect.poll(() => variable(page, '--giro')).not.toBe(antes);
  // El brillo se queda donde está el puntero
  // Se mide y se mueve a la vez: la hoja puede estar todavía deslizándose
  await tarjeta(page).evaluate((t) => {
    const r = t.getBoundingClientRect();
    t.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + r.width * 0.8, clientY: r.top + r.height * 0.25 }));
  });
  await expect.poll(() => variable(page, '--x')).toBe('80.0%');
  expect(await variable(page, '--y')).toBe('25.0%');
  await tarjeta(page).dispatchEvent('pointerleave');
  await expect.poll(() => variable(page, '--x')).not.toBe('80.0%');
  // Con la hoja cerrada no se gasta batería
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const quieto = await variable(page, '--giro');
  await page.waitForTimeout(300);
  expect(await variable(page, '--giro')).toBe(quieto);
});

test('tarjeta-05 · quieta si el equipo pide menos movimiento, también si se pide con la hoja abierta', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await partida();
  await entrarConGoogle(page, 'carla');
  await abrirTarjeta(page);
  await expect.poll(() => variable(page, '--giro')).not.toBe('');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => tarjeta(page).getAttribute('style')).toBeNull();
  await expect(tarjeta(page)).toHaveCSS('animation-name', 'none');
  await expect(tarjeta(page)).toHaveCSS('transform', 'none');
  await tarjeta(page).dispatchEvent('pointermove', { clientX: 100, clientY: 100 });
  await page.waitForTimeout(200);
  expect(await tarjeta(page).getAttribute('style')).toBeNull();
});
