/* Modelo de datos de cuentas y fidelidad (docs/datos.md).
 * Lo comparten las funciones de api/ y las pruebas. No toca la base: solo
 * nombres, valores iniciales y reglas de negocio que no dependen de nadie. */

/* Rutas en la base */
const RUTAS = {
  cuenta: function(uid) { return 'cuentas/' + uid; },
  perfil: function(uid) { return 'cuentas/' + uid + '/perfil'; },
  tarjeta: function(uid) { return 'cuentas/' + uid + '/tarjeta'; },
  sello: function(uid, clave) { return 'cuentas/' + uid + '/sellos/' + clave; },
  premios: function(uid) { return 'cuentas/' + uid + '/premios'; },
  avisos: function(uid) { return 'cuentas/' + uid + '/avisos'; },
  estado: function(uid) { return 'cuentas/' + uid + '/estado'; },
  subsCuenta: function(uid) { return 'pushSubs/cuentas/' + uid; },
  fidelidad: 'fidelidad/config'
};

/* Premios del sorteo: clave → nombre que ve el cliente */
const PREMIOS = {
  descuento5: 'Descuento del 5 %',
  descuento10: 'Descuento del 10 %',
  mascarilla: 'Mascarilla gratis',
  corteGratis: 'Corte gratis'
};
const SELLOS_POR_TARJETA = 10;
const SELLOS_CON_SORTEO = [5, 10];

/* Porcentajes con los que arranca la barbería (docs/ficha.md). El
 * administrador los cambia desde el panel; cada sorteo suma 100. */
const FIDELIDAD_INICIAL = {
  sorteos: {
    sello5: { descuento5: 50, descuento10: 20, mascarilla: 25, corteGratis: 5 },
    sello10: { descuento5: 0, descuento10: 30, mascarilla: 30, corteGratis: 40 }
  },
  venceDias: 60,
  actualizado: 0,
  actualizadoPor: 'inicial'
};

/* WhatsApp: solo dígitos, de 10 a 15 (ej. 3001234567 o 573001234567).
 * Devuelve el número limpio o null si no sirve. */
function whatsapp(texto) {
  const d = String(texto == null ? '' : texto).replace(/\D/g, '');
  return d.length >= 10 && d.length <= 15 ? d : null;
}

/* Revisa una configuración de porcentajes. Devuelve el error en palabras o null. */
function errorPorcentajes(cfg) {
  if (!cfg || typeof cfg !== 'object' || !cfg.sorteos) return 'Faltan los porcentajes';
  for (const sorteo of ['sello5', 'sello10']) {
    const tabla = cfg.sorteos[sorteo];
    if (!tabla || typeof tabla !== 'object') return 'Falta el sorteo ' + sorteo;
    let suma = 0;
    for (const tipo of Object.keys(PREMIOS)) {
      const v = tabla[tipo];
      if (!Number.isInteger(v) || v < 0 || v > 100) return 'Porcentaje no válido en ' + sorteo + ' para ' + PREMIOS[tipo];
      suma += v;
    }
    if (Object.keys(tabla).some(function(k) { return !PREMIOS[k]; })) return 'Premio desconocido en ' + sorteo;
    if (suma !== 100) return 'Los porcentajes de ' + sorteo + ' suman ' + suma + ', deben sumar 100';
  }
  if (!Number.isInteger(cfg.venceDias) || cfg.venceDias < 1 || cfg.venceDias > 365) return 'Los días de vencimiento deben ir de 1 a 365';
  return null;
}

/* Elige un premio según la tabla del sorteo. `azar` es un número en [0, 1). */
function sortear(tabla, azar) {
  let acumulado = 0;
  const tipos = Object.keys(PREMIOS);
  for (const tipo of tipos) {
    acumulado += (tabla[tipo] || 0) / 100;
    if (azar < acumulado) return tipo;
  }
  // Redondeo: el último premio con probabilidad mayor que cero
  return tipos.filter(function(t) { return (tabla[t] || 0) > 0; }).pop() || null;
}

module.exports = { RUTAS, PREMIOS, SELLOS_POR_TARJETA, SELLOS_CON_SORTEO, FIDELIDAD_INICIAL, whatsapp, errorPorcentajes, sortear };
