import { test, expect, entrarConGoogle } from './base.mjs';
import { reiniciar } from '../datos.mjs';
import { abrirMiCuenta, hoja } from '../datos-cuenta.mjs';
import { abrirTarjeta, carlaCon, historiaDePremios, llenos, tarjeta } from '../datos-tarjeta.mjs';

/* Hace fallar las lecturas de la base cuya ruta cumpla `patron`:
 * 'negar' responde como las reglas; 'callar' no responde nunca. */
const romper = (page, patron, modo) => page.evaluate(([patron, modo]) => {
  const db = firebase.app('booking-public').database();
  window.__ref ??= db.ref.bind(db);
  db.ref = (ruta) => {
    if (!new RegExp(patron).test(ruta)) return window.__ref(ruta);
    const falso = {
      orderByChild: () => falso, equalTo: () => falso, off() {},
      on(tipo, bien, mal) { if (modo === 'negar') setTimeout(() => mal(new Error('permission_denied')), 50); return bien; },
    };
    return falso;
  };
}, [patron, modo]);
const arreglar = (page) => page.evaluate(() => { firebase.app('booking-public').database().ref = window.__ref; });

test('tarjeta-04 · si la base niega la lectura se dice y se puede reintentar', async ({ page }) => {
  await reiniciar({ cuentas: carlaCon(3) });
  await entrarConGoogle(page, 'carla');
  await romper(page, '/premios$', 'negar');
  await abrirMiCuenta(page);
  const error = page.locator('#cuentaTarjeta').getByRole('alert');
  await expect(error).toContainText('No pudimos cargar tu tarjeta ni tus premios.');
  await expect(tarjeta(page)).toHaveCount(0);
  await expect(page.locator('#cuentaPremios')).toBeHidden();
  // El resto de Mi cuenta sigue funcionando
  await expect(page.locator('#cuentaProximas')).toBeVisible();
  await arreglar(page);
  await page.locator('#fidReintentar').click();
  await expect(llenos(page)).toHaveCount(3);
  await expect(page.locator('#cuentaSaludo')).toBeFocused();
  await expect(hoja(page).getByRole('alert')).toHaveCount(0);
});

test('tarjeta-04 · sin respuesta avisa; cerrar y volver a abrir lo intenta otra vez', async ({ page }) => {
  await reiniciar({ cuentas: carlaCon(3) });
  await entrarConGoogle(page, 'carla');
  await romper(page, '/tarjeta$', 'callar');
  await abrirMiCuenta(page);
  await expect(page.locator('#cuentaTarjeta')).toContainText('Cargando tu tarjeta…');
  await expect(page.locator('#cuentaTarjeta').getByRole('alert')).toBeVisible({ timeout: 20_000 });
  await arreglar(page);
  await page.keyboard.press('Escape');
  await abrirTarjeta(page);
  await expect(llenos(page)).toHaveCount(3);
});

test('tarjeta-04 · sin las citas, los premios usados se muestran como usados', async ({ page }) => {
  const { citas, premios } = historiaDePremios();
  await reiniciar({ cuentas: carlaCon(3, { premios }), citas });
  await entrarConGoogle(page, 'carla');
  await romper(page, '^bookings$', 'negar');
  await abrirTarjeta(page);
  await expect(page.locator('#fidDisponibles .fid-premio')).toHaveCount(1);
  await expect(page.locator('#fidPasados .badge')).toHaveText(['Usado', 'Usado', 'Usado', 'Vencido', 'Vencido']);
  await expect(hoja(page).getByRole('alert')).toHaveCount(0);
  // Al volver a abrir se piden otra vez
  await arreglar(page);
  await page.keyboard.press('Escape');
  await abrirTarjeta(page);
  await expect(page.locator('#fidDisponibles .fid-premio')).toHaveCount(2);
});

test('tarjeta-04 · si solo las citas no responden, la tarjeta se muestra igual', async ({ page }) => {
  const { citas, premios } = historiaDePremios();
  await reiniciar({ cuentas: carlaCon(3, { premios }), citas });
  await entrarConGoogle(page, 'carla');
  await romper(page, '^bookings$', 'callar');
  await abrirMiCuenta(page);
  await expect(llenos(page)).toHaveCount(3, { timeout: 20_000 });
  await expect(page.locator('#fidDisponibles .fid-premio')).toHaveCount(1);
  await expect(hoja(page).getByRole('alert')).toHaveCount(0);
});
