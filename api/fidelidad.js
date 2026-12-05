/* Sellos, sorteo, canje y porcentajes (tarea 3). Contrato:
 * docs/contratos.md › api/fidelidad. Modelo y reglas de negocio puras en
 * api/_modelo.js.
 *
 * Dueña: tarea 3 (ola 1). Hasta entonces responde 501.
 */
const c = require('./_comun');

module.exports = async function(req, res) {
  if (c.cors(req, res)) return;
  return c.fallo(res, 501, 'Todavía no disponible');
};
