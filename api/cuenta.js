/* Cuenta del cliente (tarea 2): perfil con WhatsApp, citas propias y borrar
 * la cuenta. Contrato: docs/contratos.md › api/cuenta.
 *
 * Dueña: tarea 2 (ola 1). Hasta entonces responde 501.
 */
const c = require('./_comun');

module.exports = async function(req, res) {
  if (c.cors(req, res)) return;
  return c.fallo(res, 501, 'Todavía no disponible');
};
