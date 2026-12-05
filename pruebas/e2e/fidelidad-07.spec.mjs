import { test, expect } from './base.mjs';
import { reiniciar, leer, tokenBarbero, tokenCliente, tokenIntruso, tokenClienteConClave } from '../datos.mjs';
import { carla, carlaConSellos, citaDeCarla, premio, fidelidad, BARBEROS, FIDELIDAD_INICIAL } from '../datos-fidelidad.mjs';
import { WEB } from '../entorno.mjs';

test('fidelidad-07 · solo el personal sella y canjea; solo el administrador cambia los porcentajes', async ({ request }) => {
  await reiniciar({
    citas: { '-CitaCarlaHech': citaDeCarla({ status: 'done' }), '-CitaCarlaPend': citaDeCarla({ time: '17:00' }) },
    cuentas: { [carla.uid]: carlaConSellos(4, { premios: { '-PremioA': premio('descuento5') } }) },
  });
  const intentos = [
    ['sellar', { clave: '-CitaCarlaHech' }],
    ['premios', { clave: '-CitaCarlaPend' }],
    ['canjear', { clave: '-CitaCarlaPend', premio: '-PremioA' }],
  ];
  // Ligar una clave a la cuenta de Carla invalida sus sesiones anteriores:
  // cada token se pide justo antes de usarlo
  const tokens = {
    sinSesion: async () => null,
    tokenFalso: async () => 'no-es-un-token',
    cliente: () => tokenCliente('carla'),
    intruso: () => tokenIntruso(),
    clienteConClave: () => tokenClienteConClave('carla'),
  };
  for (const [quien, pedir] of Object.entries(tokens)) {
    const tok = await pedir();
    for (const [accion, datos] of intentos) {
      const r = await fidelidad(request, accion, datos, tok);
      expect(r.status, `${quien} · ${accion}`).toBe(tok && quien !== 'tokenFalso' ? 403 : 401);
      expect(r.cuerpo.error).toBeTruthy();
    }
  }
  // Nada cambió
  expect(await leer(`cuentas/${carla.uid}/tarjeta/sellos`)).toBe(4);
  expect(await leer(`cuentas/${carla.uid}/premios/-PremioA/estado`)).toBe('disponible');
  expect(await leer('bookings/-CitaCarlaPend/premio')).toBeNull();

  // Porcentajes: los lee cualquiera con sesión; los guarda solo el administrador
  expect((await fidelidad(request, 'porcentajes', {}, null)).status).toBe(401);
  const cliente = await tokenCliente('carla');
  expect((await fidelidad(request, 'porcentajes', {}, cliente)).cuerpo).toEqual({ ok: true, config: FIDELIDAD_INICIAL });
  const nueva = structuredClone(FIDELIDAD_INICIAL);
  nueva.sorteos.sello5 = { descuento5: 40, descuento10: 30, mascarilla: 25, corteGratis: 5 };
  for (const tok of [cliente, await tokenIntruso('otro@ejemplo.test'), await tokenBarbero(BARBEROS[1].email)]) {
    expect((await fidelidad(request, 'porcentajes', { config: nueva }, tok)).status).toBe(403);
  }
  expect(await leer('fidelidad/config')).toEqual(FIDELIDAD_INICIAL);

  // Errores de forma
  const admin = await tokenBarbero();
  expect((await request.get(WEB + '/api/fidelidad')).status()).toBe(405);
  expect((await fidelidad(request, 'otra', {}, admin)).status).toBe(400);
  expect((await fidelidad(request, 'constructor', {}, admin)).status).toBe(400);
  const r = await fidelidad(request, 'sellar', {}, admin);
  expect(r).toEqual({ status: 400, cuerpo: { error: 'Falta la cita' } });
});
