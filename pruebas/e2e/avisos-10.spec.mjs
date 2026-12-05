import { test, expect, entrarConGoogle } from './base.mjs';
import { reiniciar } from '../datos.mjs';
import { abrirMiCuenta } from '../datos-cuenta.mjs';
import { aviso, dosCuentas, equipoConAvisos, reservarConCuenta } from '../datos-avisos.mjs';

/* Nada se sale a los lados, los toques miden 44 y el foco no se pierde */
const revisar = (page, sel) => page.evaluate((sel) => {
  const raiz = document.querySelector(sel), limite = raiz.getBoundingClientRect();
  const todos = [...raiz.querySelectorAll('*')].filter((e) => !e.classList.contains('avisos__oculto') && e.getBoundingClientRect().width);
  return {
    fuera: todos.filter((e) => { const r = e.getBoundingClientRect(); return r.right > Math.min(limite.right, innerWidth) + 1 || r.left < Math.max(limite.left, 0) - 1; }).map((e) => e.tagName + '.' + e.getAttribute('class')),
    chicos: todos.filter((e) => e.tagName === 'BUTTON').map((e) => ({ t: e.textContent.trim(), r: e.getBoundingClientRect() })).filter((m) => m.r.height < 43.5 || m.r.width < 43.5).map((m) => m.t),
  };
}, sel);

/* Textos por debajo de 4,5:1 (3:1 si son grandes), con las capas de fondo compuestas */
const contraste = (page, sel) => page.evaluate((sel) => {
  const lienzo = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { lienzo.clearRect(0, 0, 1, 1); lienzo.fillStyle = c; lienzo.fillRect(0, 0, 1, 1); const d = lienzo.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const sobre = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const fondo = (e) => {
    const capas = [];
    for (; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] > 0) capas.push(c); if (c[3] >= 0.99) break; }
    return capas.reverse().reduce((b, a) => sobre(a, b), [255, 255, 255, 1]);
  };
  const luz = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  return [...document.querySelector(sel).querySelectorAll('*')].filter((e) => !e.classList.contains('avisos__oculto') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
    .map((e) => {
      const estilo = getComputedStyle(e), f = fondo(e), t = sobre(rgba(estilo.color), f);
      const [a, b] = [luz(t), luz(f)].sort((x, y) => y - x);
      const grande = parseFloat(estilo.fontSize) >= 24 || (parseFloat(estilo.fontSize) >= 18.6 && Number(estilo.fontWeight) >= 700);
      return { t: e.textContent.trim().slice(0, 30), r: Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100, min: grande ? 3 : 4.5 };
    }).filter((m) => m.r < m.min);
}, sel);

/* La hoja entra con un fundido: se espera a que termine antes de la foto */
async function foto(page, ruta) {
  await page.waitForTimeout(700);
  await page.screenshot({ path: ruta });
}

for (const caso of [
  { nombre: 'claro', ancho: 412, esquema: 'light', letra: null },
  { nombre: 'oscuro', ancho: 412, esquema: 'dark', letra: null },
  { nombre: 'computador', ancho: 1440, esquema: 'dark', letra: null },
  { nombre: 'texto grande en pantalla angosta', ancho: 320, esquema: 'light', letra: '200%' },
]) {
  test(`avisos-10 · los avisos se ven y se manejan bien: ${caso.nombre}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: caso.esquema, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: caso.ancho, height: 760 });
    await equipoConAvisos(page);
    await reiniciar({ cuentas: dosCuentas({ avisos: {
      '-A1': aviso('Recordatorio de tu cita', 0), '-A2': aviso('Ganaste un premio', 2), '-A3': aviso('Ya toca corte', 30, { leido: true }),
    } }) });
    await entrarConGoogle(page, 'carla');
    if (caso.letra) await page.addStyleTag({ content: `html { font-size: ${caso.letra} !important; }` });

    await reservarConCuenta(page);
    const montaje = page.locator('#montajeAvisosReserva');
    await expect(montaje.getByRole('button', { name: /Activar avisos/ })).toBeVisible();
    expect(await revisar(page, '#montajeAvisosReserva')).toEqual({ fuera: [], chicos: [] });
    await page.waitForTimeout(700);
    expect(await contraste(page, '#montajeAvisosReserva')).toEqual([]);
    await montaje.scrollIntoViewIfNeeded();
    await foto(page, `evidencia/tarea5/${caso.nombre}-1-cita-sin-activar.png`);
    await montaje.getByRole('button', { name: /Activar avisos/ }).focus();
    await page.keyboard.press('Enter');
    await expect(montaje).toContainText('Avisos activados');
    await expect(montaje.locator('.notice')).toBeFocused();
    expect(await contraste(page, '#montajeAvisosReserva')).toEqual([]);
    await foto(page, `evidencia/tarea5/${caso.nombre}-2-cita-activada.png`);
    await page.locator('#bListoBtn').click();

    await abrirMiCuenta(page);
    await expect(page.locator('#avisosEquipo')).toContainText('Activados en este equipo');
    await page.locator('#cuentaAvisos').scrollIntoViewIfNeeded();
    expect(await revisar(page, '#cuentaAvisos')).toEqual({ fuera: [], chicos: [] });
    await page.waitForTimeout(700);
    expect(await contraste(page, '#cuentaAvisos')).toEqual([]);
    await page.locator('#avisosTitulo').evaluate((e) => e.scrollIntoView());
    await foto(page, `evidencia/tarea5/${caso.nombre}-3-mi-cuenta.png`);
    await page.locator('#avisosEquipo').getByRole('button', { name: 'Desactivar en este equipo' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#avisosEquipo').getByRole('button', { name: /Activar avisos/ })).toBeFocused();
    await foto(page, `evidencia/tarea5/${caso.nombre}-4-desactivados.png`);
  });
}
