import { test, expect } from './base.mjs';
import { reiniciar, leer, tokenBarbero } from '../datos.mjs';
import { carla, carlaConSellos, citaDeCarla, citaSinCuenta, premio, fidelidad, CLIENTES, cita, fecha } from '../datos-fidelidad.mjs';
import { cuentaDe, escribir } from '../datos.mjs';

test('fidelidad-06 · canje: uno por cita, una sola vez, sin vencer y del mismo cliente', async ({ request }) => {
  const nico = CLIENTES.nico;
  await reiniciar({
    citas: {
      '-CitaCarla0A01': citaDeCarla(),
      '-CitaCarla0A02': citaDeCarla({ time: '16:00' }),
      '-CitaCarla0A03': citaDeCarla({ time: '17:00' }),
      '-CitaCarla0A04': citaDeCarla({ time: '18:00' }),
      '-CitaCarla0A05': citaDeCarla({ time: '18:45' }),
      '-CitaCarlaHech': citaDeCarla({ time: '10:00', status: 'done' }),
      '-CitaNico00001': cita({ date: fecha(0), time: '11:00', nombre: 'Nico Nuevo', telefono: '3009990000', uid: nico.uid }),
      '-CitaAnonima01': citaSinCuenta(),
    },
    cuentas: {
      [carla.uid]: carlaConSellos(3, { premios: {
        '-PremioA': premio('descuento5'),
        '-PremioB': premio('mascarilla'),
        '-PremioViejo': premio('descuento10', { creado: Date.now() - 61 * 864e5, vence: Date.now() - 864e5 }),
        '-PremioGratis': premio('corteGratis'),
        '-PremioGratis2': premio('corteGratis'),
      } }),
      [nico.uid]: cuentaDe('nico'),
    },
  });
  const tok = await tokenBarbero();
  const canjear = (clave, id) => fidelidad(request, 'canjear', { clave, premio: id }, tok);

  // El mismo premio en dos citas a la vez: solo una lo usa
  const [a, b] = await Promise.all([canjear('-CitaCarla0A01', '-PremioA'), canjear('-CitaCarla0A02', '-PremioA')]);
  expect([a.status, b.status].sort()).toEqual([200, 409]);
  const usada = a.status === 200 ? '-CitaCarla0A01' : '-CitaCarla0A02';
  const libre = usada === '-CitaCarla0A01' ? '-CitaCarla0A02' : '-CitaCarla0A01';
  expect(await leer(`cuentas/${carla.uid}/premios/-PremioA`)).toMatchObject({ estado: 'canjeado', citaCanje: usada, canjeadoPor: 'b1' });
  expect(await leer(`bookings/${libre}/premio`)).toBeNull();
  // Repetir el mismo canje en la misma cita no cambia nada
  expect((await canjear(usada, '-PremioA')).cuerpo).toEqual({ ok: true, premio: { id: '-PremioA', tipo: 'descuento5' } });

  // Dos premios distintos en la misma cita: no se acumulan
  expect((await canjear(usada, '-PremioB')).cuerpo).toEqual({ error: 'Esta cita ya tiene un premio: Descuento del 5 %' });
  expect(await leer(`cuentas/${carla.uid}/premios/-PremioB/estado`)).toBe('disponible');
  const [c1, c2] = await Promise.all([canjear('-CitaCarla0A03', '-PremioB'), canjear('-CitaCarla0A03', '-PremioGratis')]);
  expect([c1.status, c2.status].sort()).toEqual([200, 409]);
  const puesto = await leer('bookings/-CitaCarla0A03/premio');
  const otroId = puesto.id === '-PremioB' ? '-PremioGratis' : '-PremioB';
  expect(await leer(`cuentas/${carla.uid}/premios/${puesto.id}/estado`)).toBe('canjeado');
  expect(await leer(`cuentas/${carla.uid}/premios/${otroId}/estado`)).toBe('disponible');

  // Vencido, de otra cuenta, cita sin cuenta, cita ya completada
  expect(await canjear('-CitaCarla0A04', '-PremioViejo')).toEqual({ status: 409, cuerpo: { error: 'Ese premio ya venció' } });
  expect(await leer(`cuentas/${carla.uid}/premios/-PremioViejo/estado`)).toBe('vencido');
  expect(await leer('bookings/-CitaCarla0A04/premio')).toBeNull();
  expect((await canjear('-CitaNico00001', otroId)).status).toBe(404);
  expect((await canjear('-CitaAnonima01', otroId)).status).toBe(404);
  expect((await canjear('-CitaCarlaHech', otroId)).cuerpo).toEqual({ error: 'El premio se canjea antes de completar la cita' });
  expect((await canjear('-NoExiste00001', otroId)).status).toBe(404);
  expect((await canjear('-CitaCarla0A04', '-NoExiste')).status).toBe(404);
  expect((await canjear('-CitaCarla0A04', '')).status).toBe(400);
  expect(await leer(`cuentas/${carla.uid}/premios/${otroId}/estado`)).toBe('disponible');

  // Los premios que ve el panel: solo disponibles y sin vencer
  const lista = await fidelidad(request, 'premios', { clave: '-CitaCarla0A04' }, tok);
  expect(lista.cuerpo.premios.map((p) => p.id).sort()).toEqual([otroId, '-PremioGratis2'].sort());
  expect((await fidelidad(request, 'premios', { clave: '-CitaAnonima01' }, tok)).cuerpo).toMatchObject({ ok: true, premios: [] });

  // La cita pagada con corte gratis no suma sello
  expect((await canjear('-CitaCarla0A05', '-PremioGratis2')).cuerpo).toEqual({ ok: true, premio: { id: '-PremioGratis2', tipo: 'corteGratis' } });
  await escribir('bookings/-CitaCarla0A05/status', 'done');
  expect((await fidelidad(request, 'sellar', { clave: '-CitaCarla0A05' }, tok)).cuerpo).toEqual({ ok: true, sinSello: 'corteGratis' });
  expect(await leer(`cuentas/${carla.uid}/tarjeta/sellos`)).toBe(3);
  expect(await leer(`cuentas/${carla.uid}/sellos/-CitaCarla0A05`)).toBeNull();
  expect(await leer('bookings/-CitaCarla0A05/sello')).toMatchObject({ sinSello: 'corteGratis' });
});

test('fidelidad-06 · un corte gratis escrito a mano no quita el sello y un premio de una cita cancelada vuelve', async ({ request }) => {
  await reiniciar({
    citas: {
      '-CitaCarlaMano': citaDeCarla({ time: '09:00', status: 'done', premio: { id: '-Inventado', tipo: 'corteGratis' } }),
      '-CitaCarla0A06': citaDeCarla({ time: '19:30' }),
      '-CitaCarla0A07': citaDeCarla({ time: '20:00' }),
      '-CitaCarlaPaga': citaDeCarla({ time: '20:30', status: 'cancelled', paidAt: Date.now(), premio: { id: '-PremioDado', tipo: 'corteGratis' } }),
    },
    cuentas: { [carla.uid]: carlaConSellos(3, { premios: {
      '-PremioCancel': premio('mascarilla'),
      '-PremioDado': premio('corteGratis', { estado: 'canjeado', citaCanje: '-CitaCarlaPaga', canjeadoPor: 'b1', canjeadoEn: Date.now() }),
    } }) },
  });
  const tok = await tokenBarbero();
  // Un barbero puede escribir bookings/{clave}/premio en la base, pero eso no quita el sello
  expect((await fidelidad(request, 'sellar', { clave: '-CitaCarlaMano' }, tok)).cuerpo).toMatchObject({ ok: true, sello: { numero: 4 } });
  expect(await leer(`cuentas/${carla.uid}/tarjeta/sellos`)).toBe(4);

  // Premio usado en una cita que luego se cancela: vuelve a estar disponible
  expect((await fidelidad(request, 'canjear', { clave: '-CitaCarla0A06', premio: '-PremioCancel' }, tok)).status).toBe(200);
  expect((await fidelidad(request, 'premios', { clave: '-CitaCarla0A07' }, tok)).cuerpo.premios).toEqual([]);
  await escribir('bookings/-CitaCarla0A06/status', 'cancelled');
  const lista = await fidelidad(request, 'premios', { clave: '-CitaCarla0A07' }, tok);
  expect(lista.cuerpo.premios.map((p) => p.id)).toEqual(['-PremioCancel']);
  expect(await leer(`cuentas/${carla.uid}/premios/-PremioCancel`)).toMatchObject({ estado: 'disponible', liberado: { cita: '-CitaCarla0A06' } });
  expect(await leer(`cuentas/${carla.uid}/premios/-PremioCancel/citaCanje`)).toBeNull();
  expect(await leer('bookings/-CitaCarla0A06/premio')).toBeNull();
  expect((await fidelidad(request, 'canjear', { clave: '-CitaCarla0A07', premio: '-PremioCancel' }, tok)).cuerpo).toEqual({ ok: true, premio: { id: '-PremioCancel', tipo: 'mascarilla' } });
  // Si la cita alcanzó a pagarse antes de cancelarla, el servicio se dio: el premio no vuelve
  expect(await leer(`cuentas/${carla.uid}/premios/-PremioDado/estado`)).toBe('canjeado');
  expect(await leer('bookings/-CitaCarlaPaga/premio')).toMatchObject({ id: '-PremioDado' });
});
