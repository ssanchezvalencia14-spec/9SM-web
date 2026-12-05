import { test, expect } from './base.mjs';
import { reiniciar, leer, escribir } from '../datos.mjs';
import { avisosEnviados, carla, citaDe, cita, dentroDe, dosCuentas, recordatorios, recordatoriosALas, subDe } from '../datos-avisos.mjs';

test('avisos-04 · los recordatorios llegan también a la cuenta, sin repetir celular ni duplicarse', async ({ request }) => {
  const borrada = { uid: 'cuenta-borrada', nombre: 'Ya No', whatsapp: '3001112222' };
  await reiniciar({
    citas: {
      '-CitaCarla0001': citaDe(carla),
      '-CitaAnonima01': cita({ ...dentroDe(21), nombre: 'Ana Prueba', telefono: '3001112233' }),
      '-CitaBorrada01': citaDe(borrada, dentroDe(22)),
    },
    avisosDe: ['-CitaAnonima01', '-CitaBorrada01'],
    cuentas: dosCuentas(),
  });
  // El celular de Carla está en la cita y en la cuenta; además tiene un PC
  await escribir('pushSubs/citas/-CitaCarla0001/a', subDe('celular-carla'));
  await escribir(`pushSubs/cuentas/${carla.uid}`, { a: subDe('celular-carla'), b: subDe('pc-carla') });
  await escribir(`pushSubs/cuentas/${borrada.uid}/a`, subDe('celular-borrado'));

  // Tres llamadas a la vez al mismo servidor y otra repetida después
  const juntas = await Promise.all([recordatorios(request), recordatorios(request), recordatorios(request)]);
  expect(juntas.reduce((n, r) => n + r.enviados, 0)).toBe(3);
  expect(await recordatorios(request)).toEqual({ ok: true, enviados: 0 });
  expect((await avisosEnviados(request)).map((a) => a.endpoint).sort()).toEqual([
    'https://push.invalid/-CitaAnonima01', 'https://push.invalid/-CitaBorrada01',
    'https://push.invalid/celular-carla', 'https://push.invalid/pc-carla',
  ]);
  const lista = Object.values(await leer(`cuentas/${carla.uid}/avisos`));
  expect(lista).toHaveLength(1);
  expect(lista[0]).toMatchObject({ tipo: 'recordatorio', titulo: 'Recordatorio de tu cita', leido: false });
  // Nada se escribe para una cuenta que ya no existe
  expect(await leer(`cuentas/${borrada.uid}`)).toBeNull();

  // Una cita nueva a menos de dos horas, pedida a la vez al servidor: un solo aviso
  await escribir('bookings/-CitaCarla0002', citaDe(carla, dentroDe(1.5)));
  const dos = await Promise.all([recordatorios(request), recordatorios(request)]);
  expect(dos.reduce((n, r) => n + r.enviados, 0)).toBe(1);
  expect(Object.values(await leer(`cuentas/${carla.uid}/avisos`))).toHaveLength(2);

  // Dos instancias distintas (procesos aparte) a la vez: solo decide la transacción
  await escribir('bookings/-CitaCarla0003', citaDe(carla, dentroDe(1)));
  const instancias = await Promise.all([recordatoriosALas(Number(dentroDe(0).time.slice(0, 2))), recordatoriosALas(Number(dentroDe(0).time.slice(0, 2)))]);
  expect(instancias.reduce((n, r) => n + r.cuerpo.enviados, 0)).toBe(1);
  expect(instancias.flatMap((r) => r.avisos).filter((a) => a.tag === 'rec--CitaCarla0003' && a.url === '/').map((a) => a.endpoint).sort())
    .toEqual(['https://push.invalid/celular-carla', 'https://push.invalid/pc-carla']);
  expect(Object.values(await leer(`cuentas/${carla.uid}/avisos`))).toHaveLength(3);
});
