/* Entrada con Google compartida (tarea 0, docs/contratos.md › Web).
 *
 * La usan js/cuenta.js, js/fidelidad.js y js/avisos.js. Ningún otro archivo
 * habla con Firebase Auth en la web pública.
 *
 * Para no hacer más lenta la carga, el SDK de accesos no se pide al abrir la
 * página: solo cuando el cliente toca «Entrar» o cuando ya había entrado antes
 * en este navegador (marca 9sm_sesion en localStorage).
 *
 *   Nexo.sesion.listo            promesa: el usuario al abrir (o null)
 *   Nexo.sesion.usuario()        { uid, nombre, correo, foto } o null
 *   Nexo.sesion.entrar()         abre Google; promesa con el usuario
 *   Nexo.sesion.salir()
 *   Nexo.sesion.token(forzar)    idToken para api/ (Authorization: Bearer) o null
 *   Nexo.sesion.alCambiar(fn)    fn(usuario|null) en cada cambio; devuelve cómo quitarla
 *   Nexo.sesion.paraReservar()   { uid, token } o null; nunca falla ni tarda más de 4 s
 *   Nexo.cargarCss(ruta)         añade una hoja de estilos una sola vez
 *
 * Además avisa con el evento de documento «nexo:sesion» ({ detail: { usuario } }).
 */
(function () {
  'use strict';
  var SDK_AUTH = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js';
  var APP = 'booking-public';      // la app de Firebase que crea index.html
  var MARCA = '9sm_sesion';
  var ESPERA_MAX = 4000;

  var usuario = null;
  var oyentes = [];
  var carga = null;                // promesa del SDK y del primer estado

  function marca(valor) {
    try { if (valor) localStorage.setItem(MARCA, valor); else localStorage.removeItem(MARCA); } catch (e) {}
  }
  function hayMarca() {
    try { return !!localStorage.getItem(MARCA); } catch (e) { return false; }
  }

  function aUsuario(u) {
    // Solo cuentas de Google son de clientes
    if (!u || !u.providerData || !u.providerData.some(function (p) { return p && p.providerId === 'google.com'; })) return null;
    return { uid: u.uid, nombre: u.displayName || '', correo: u.email || '', foto: u.photoURL || '' };
  }

  function cambiar(u) {
    usuario = aUsuario(u);
    marca(usuario ? '1' : null);
    oyentes.slice().forEach(function (fn) { try { fn(usuario); } catch (e) { console.error(e); } });
    document.dispatchEvent(new CustomEvent('nexo:sesion', { detail: { usuario: usuario } }));
  }

  function auth() { return firebase.app(APP).auth(); }

  function cargar() {
    if (carga) return carga;
    carga = new Promise(function (ok, mal) {
      if (firebase.auth) return ok();
      var s = document.createElement('script');
      s.src = SDK_AUTH;
      s.async = true;
      s.onload = function () { ok(); };
      s.onerror = function () { mal(new Error('No se pudo cargar el acceso con Google')); };
      document.head.appendChild(s);
    }).then(function () {
      var a = auth();
      // Pruebas locales: pruebas/desvio.mjs deja la dirección del emulador
      if (window.__nexoPruebas) { try { a.useEmulator(window.__nexoPruebas.acceso, { disableWarnings: true }); } catch (e) {} }
      a.languageCode = 'es';
      return new Promise(function (ok) {
        var primera = true;
        a.onAuthStateChanged(function (u) {
          cambiar(u);
          if (primera) { primera = false; ok(a); }
        });
      });
    });
    carga.catch(function () { carga = null; });
    return carga;
  }

  function conLimite(promesa, ms) {
    return Promise.race([promesa, new Promise(function (ok) { setTimeout(function () { ok(null); }, ms); })]);
  }

  var listo = hayMarca()
    ? conLimite(cargar().then(function () { return usuario; }), ESPERA_MAX).catch(function () { return null; })
    : Promise.resolve(null);

  function entrar() {
    return cargar().then(function (a) {
      var proveedor = new firebase.auth.GoogleAuthProvider();
      proveedor.setCustomParameters({ prompt: 'select_account' });
      return a.signInWithPopup(proveedor).catch(function (e) {
        // Navegadores dentro de otras apps bloquean la ventana: se va y se vuelve
        if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) {
          marca('redirigiendo');
          return a.signInWithRedirect(proveedor);
        }
        throw e;
      });
    }).then(function () { return usuario; });
  }

  function salir() {
    return carga ? carga.then(function (a) { return a.signOut(); }) : Promise.resolve();
  }

  function token(forzar) {
    if (!usuario || !carga) return Promise.resolve(null);
    return carga.then(function (a) { return a.currentUser ? a.currentUser.getIdToken(!!forzar) : null; });
  }

  function alCambiar(fn) {
    oyentes.push(fn);
    return function () { oyentes = oyentes.filter(function (x) { return x !== fn; }); };
  }

  /* Lo que index.html necesita para ligar una reserva a la cuenta. Si algo
     falla, la reserva sigue sin cuenta, como hoy. */
  function paraReservar() {
    if (!usuario && !hayMarca()) return Promise.resolve(null);
    return conLimite(listo.then(function () {
      if (!usuario) return null;
      var uid = usuario.uid;
      return token(false).then(function (t) { return t ? { uid: uid, token: t } : null; });
    }), ESPERA_MAX).catch(function () { return null; });
  }

  var hojas = {};
  function cargarCss(ruta) {
    if (hojas[ruta]) return;
    hojas[ruta] = true;
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = ruta;
    document.head.appendChild(l);
  }

  window.Nexo = window.Nexo || {};
  window.Nexo.sesion = {
    listo: listo,
    usuario: function () { return usuario; },
    entrar: entrar,
    salir: salir,
    token: token,
    alCambiar: alCambiar,
    paraReservar: paraReservar
  };
  window.Nexo.cargarCss = cargarCss;
})();
