import { test, expect } from './base.mjs';
import { reiniciar, leer, escribir, tokenBarbero, tokenCliente, tokenIntruso, tokenClienteConClave, CLIENTES } from '../datos.mjs';
import { citasMezcladas, conCuentaDeCarla, existeAcceso } from '../datos-cuenta.mjs';

const { carla, nico } = CLIENTES;
const con = (t, data) => ({ headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, data });

test('cuenta-07 · api/cuenta rechaza lo que no debe', async ({ request }) => {
  await reiniciar({ citas: citasMezcladas(), cuentas: conCuentaDeCarla() });
  const antes = { cuentas: await leer('cuentas'), citas: await leer('bookings') };

  for (const metodo of ['get', 'put', 'delete']) {
    const sin = await request[metodo]('/api/cuenta');
    expect(sin.status(), metodo).toBe(401);
    expect(await sin.json()).toEqual({ error: 'Inicia sesión' });
    expect((await request[metodo]('/api/cuenta', con('no-es-un-token'))).status(), metodo).toBe(401);
    for (const t of [await tokenBarbero(), await tokenIntruso(`otro-${metodo}@ejemplo.test`), await tokenClienteConClave('carla')]) {
      expect((await request[metodo]('/api/cuenta', con(t))).status(), metodo).toBe(403);
    }
  }
  expect((await request.post('/api/cuenta', con(await tokenCliente('carla'), {}))).status()).toBe(405);
  const opciones = await request.fetch('/api/cuenta', { method: 'OPTIONS' });
  expect(opciones.status()).toBe(204);
  expect(opciones.headers()['access-control-allow-methods']).toContain('PUT');

  const deNico = await tokenCliente('nico');
  const malos = [
    [{ nombre: '', whatsapp: '3001112233' }, 'nombre'],
    [{ nombre: 'x'.repeat(81), whatsapp: '3001112233' }, 'nombre'],
    [{ nombre: { a: 1 }, whatsapp: '3001112233' }, 'nombre'],
    [{ nombre: 'Nico', whatsapp: '12345' }, 'whatsapp'],
    [{ nombre: 'Nico', whatsapp: '1'.repeat(16) }, 'whatsapp'],
    [{ nombre: 'Nico', whatsapp: ['3001112233'] }, 'whatsapp'],
    ['esto no es JSON', 'nombre'],
  ];
  for (const [data, campo] of malos) {
    const r = await request.put('/api/cuenta', con(deNico, data));
    expect(r.status()).toBe(400);
    expect(await r.json()).toMatchObject({ campo, error: expect.any(String) });
  }
  expect(await leer(`cuentas/${nico.uid}`)).toBeNull();

  // Mandar el uid de otro no sirve: solo cuenta el del token
  const r = await request.put('/api/cuenta', con(deNico, { uid: carla.uid, correo: carla.correo, nombre: 'Nico', whatsapp: '+57 300 777 8899', creado: 1 }));
  expect(await r.json()).toEqual({ ok: true, perfil: { nombre: 'Nico', correo: nico.correo, whatsapp: '573007778899' } });
  expect(await leer(`cuentas/${carla.uid}`)).toEqual(antes.cuentas[carla.uid]);
  expect(await leer(`cuentas/${nico.uid}/perfil/creado`)).toBeGreaterThan(1);
  expect(await leer('bookings')).toEqual(antes.citas);
  expect(await existeAcceso(carla.uid)).toBe(true);

  // Un acceso con clave (como el de un barbero) no se borra aunque entre con Google
  expect((await request.delete('/api/cuenta', con(await tokenCliente('carla')))).status()).toBe(403);
  expect(await existeAcceso(carla.uid)).toBe(true);
  expect(await leer(`cuentas/${carla.uid}/perfil`)).not.toBeNull();

  // Un acceso del equipo no se borra aunque entre con Google
  await escribir(`personal/${nico.uid}`, { id: 'b2', correo: nico.correo, admin: false });
  expect((await request.delete('/api/cuenta', con(deNico))).status()).toBe(403);
  expect(await existeAcceso(nico.uid)).toBe(true);
  expect(await leer(`cuentas/${nico.uid}/perfil`)).not.toBeNull();
});
