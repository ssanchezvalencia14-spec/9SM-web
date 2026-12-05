/* Reescribe una página para que use los emuladores. Si no lo consigue, falla:
 * es preferible no servirla a que escriba en la base real. */
import { PROYECTO, NS, PUERTOS, ACCESO } from './entorno.mjs';

const REAL = 'https://sm-72741-default-rtdb.firebaseio.com';
const FICTICIA = `https://${NS}.firebaseio.com`;
const DESVIO = `<script>
/* js/sesion.js carga los accesos más tarde: así sabe que debe usar el emulador */
window.__nexoPruebas = { acceso: '${ACCESO}' };
(function () {
  var original = firebase.initializeApp.bind(firebase);
  firebase.initializeApp = function (cfg, nombre) {
    var app = original(Object.assign({}, cfg, { apiKey: 'demo-key', projectId: '${PROYECTO}', authDomain: '${PROYECTO}.firebaseapp.com', databaseURL: '${FICTICIA}' }), nombre);
    app.database().useEmulator('127.0.0.1', ${PUERTOS.base});
    if (app.auth) app.auth().useEmulator('${ACCESO}', { disableWarnings: true });
    return app;
  };
})();
</script>`;

export function paraPruebas(html, nombre = 'la página') {
  if (!/firebase/i.test(html) || !/sm-72741/.test(html)) return html;
  const sdk = [...html.matchAll(/<script[^>]+firebasejs\/[^>]+><\/script>/g)].pop();
  if (!sdk) throw new Error(`No se pudo desviar ${nombre}: no encuentro el SDK de Firebase`);
  const fin = sdk.index + sdk[0].length;
  html = html.slice(0, fin) + '\n' + DESVIO + html.slice(fin);
  html = html.replace(/(FB_URL\s*=\s*)'[^']*'/, "$1'/__db'").split(REAL).join(FICTICIA);
  if (html.includes('sm-72741-default-rtdb')) throw new Error(`No se pudo desviar ${nombre}: sigue apuntando a la base real`);
  return html;
}
