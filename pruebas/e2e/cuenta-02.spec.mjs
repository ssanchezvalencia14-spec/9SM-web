import { test, expect, abrirWeb, entrarConGoogle } from './base.mjs';
import { reiniciar, tokenCliente, CLIENTES } from '../datos.mjs';
import { abrirMiCuenta, citasMezcladas, conCuentaDeCarla, hoja } from '../datos-cuenta.mjs';

const { carla, nico } = CLIENTES;

test('cuenta-02 · cada cliente ve solo lo suyo', async ({ page, request }) => {
  await reiniciar({ citas: citasMezcladas(), cuentas: conCuentaDeCarla() });

  const pedir = async (quien) => (await request.get('/api/cuenta', { headers: { Authorization: 'Bearer ' + await tokenCliente(quien) } })).json();
  const deCarla = await pedir('carla');
  expect(deCarla).toMatchObject({ uid: carla.uid, nuevo: false, perfil: { whatsapp: carla.whatsapp } });
  expect(Object.keys(deCarla.proximas)).toEqual(['-PruebaCarla001']);
  expect(Object.keys(deCarla.historial)).toEqual(['-PruebaCarla000', '-PruebaCarla00C']);
  expect(deCarla.proximas['-PruebaCarla001']).not.toHaveProperty('uid');
  const deNico = await pedir('nico');
  expect(deNico).toMatchObject({ nuevo: true, perfil: null, historial: {} });
  expect(Object.keys(deNico.proximas)).toEqual(['-PruebaNico0001']);

  await entrarConGoogle(page, 'carla');
  await page.evaluate(() => {
    window.__abiertas = [];
    document.addEventListener('nexo:cuenta-abierta', (e) => window.__abiertas.push(e.detail.uid));
  });
  await abrirMiCuenta(page);
  await expect(page.locator('#cuentaSaludo')).toHaveText('Hola, Carla');
  await expect(page.locator('#cuentaProximas .cuenta__cita')).toHaveCount(1);
  await expect(page.locator('#cuentaProximas')).toContainText('CPRX');
  await expect(page.locator('#cuentaHistorial .cuenta__cita')).toHaveCount(2);
  await expect(page.locator('#cuentaHistorial')).toContainText('Atendida');
  await expect(page.locator('#cuentaHistorial')).toContainText('Cancelada');
  await expect(hoja(page)).not.toContainText(/NICO|ANON|Ana Prueba/);
  // Puntos de montaje: la tarjeta (tarea 4) vacía y escondida; los avisos (tarea 5) ya se pintan
  await expect(page.locator('#cuentaHoja #cuentaAvisos')).toBeVisible();
  for (const id of ['#cuentaTarjeta', '#cuentaPremios']) {
    await expect(page.locator('#cuentaHoja ' + id)).toBeHidden();
    await expect(page.locator(id)).toBeEmpty();
  }
  expect(await page.evaluate(() => window.__abiertas)).toEqual([carla.uid]);

  // Otra persona va a usar el navegador: al salir no queda nada de Carla
  await page.evaluate((c) => {
    localStorage.setItem('9sm_client', JSON.stringify({ nombre: c.nombre, telefono: '300 444 5566' }));
    localStorage.setItem('9sm_bookings', JSON.stringify([
      { uid: c.uid, code: 'CPRX', date: '2099-01-01', time: '10:00', telefono: '300 444 5566' },
      { code: 'OTRA', date: '2099-01-01', time: '11:00', telefono: '300 111 2233' },
    ]));
  }, carla);
  await page.locator('#cuentaSalir').click();
  await expect(page.locator('#cuentaEntrar')).toBeVisible();
  await expect(hoja(page)).not.toContainText(/Carla|CPRX|CHEC/);
  expect(await page.content()).not.toContain(carla.correo);
  const local = await page.evaluate(() => ({ cliente: localStorage.getItem('9sm_client'), citas: JSON.parse(localStorage.getItem('9sm_bookings')) }));
  expect(local.cliente).toBeNull();
  expect(local.citas.map((b) => b.code)).toEqual(['OTRA']);

  await entrarConGoogle(page, 'nico');
  await abrirMiCuenta(page);
  await expect(hoja(page).getByText('Falta tu WhatsApp')).toBeVisible();
  await expect(hoja(page)).not.toContainText(/Carla|CPRX/);
});

test('cuenta-02 · desde el menú y desde «Mis citas» se llega a Mi cuenta', async ({ page }) => {
  await reiniciar({ citas: citasMezcladas(), cuentas: conCuentaDeCarla() });
  await entrarConGoogle(page, 'carla');
  await page.locator('#menuBtn').click();
  await page.locator('#montajeCuentaMenu button').click();
  await expect(page.locator('#mobileMenu')).toBeHidden();
  await expect(page.locator('#cuentaSaludo')).toHaveText('Hola, Carla');
  await page.keyboard.press('Escape');
  await expect(hoja(page)).toBeHidden();
  await page.evaluate(() => openMyCitas());
  await page.locator('#montajeCuentaMisCitas button').click();
  await expect(page.locator('#myCitasOverlay')).toBeHidden();
  await expect(page.locator('#cuentaSaludo')).toHaveText('Hola, Carla');
  // «Reservar cita» cierra la cuenta y abre la reserva
  await page.locator('#cuentaReservar').click();
  await expect(hoja(page)).toBeHidden();
  await expect(page.locator('#bookingOverlay')).toBeVisible();
});

test('cuenta-02 · si la sesión se cerró en otra parte, el navegador olvida sus datos', async ({ page }) => {
  await reiniciar();
  await abrirWeb(page);
  // Quedó la marca de una sesión que Google ya no reconoce (cuenta borrada en otro celular)
  await page.evaluate((c) => {
    localStorage.setItem('9sm_sesion', '1');
    localStorage.setItem('9sm_cuenta_uid', c.uid);
    localStorage.setItem('9sm_client', JSON.stringify({ nombre: c.nombre, telefono: '300 444 5566' }));
    localStorage.setItem('9sm_bookings', JSON.stringify([{ uid: c.uid, code: 'CPRX', date: '2099-01-01', time: '10:00', telefono: '300 444 5566' }]));
  }, carla);
  await abrirWeb(page);
  await expect.poll(() => page.evaluate(() => [localStorage.getItem('9sm_client'), localStorage.getItem('9sm_bookings'), localStorage.getItem('9sm_cuenta_uid')])).toEqual([null, '[]', null]);
});

test('cuenta-02 · sin cuenta no se pide nada ni se cargan los accesos', async ({ page }) => {
  await reiniciar();
  const accesos = [];
  page.on('request', (r) => { if (/firebase-auth|\/api\/cuenta/.test(r.url())) accesos.push(r.url()); });
  await abrirWeb(page);
  await abrirMiCuenta(page);
  await expect(page.locator('#cuentaEntrar')).toBeVisible();
  await expect(hoja(page)).toContainText('Reservar sin cuenta sigue igual');
  expect(accesos).toEqual([]);
});
