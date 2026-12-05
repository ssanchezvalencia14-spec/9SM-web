/* Avisos de la cuenta (tarea 5): activar una vez, lista de avisos y
 * «ya toca corte».
 *
 * Dueña: tarea 5 (ola 2). Solo esta tarea escribe aquí y en css/avisos.css.
 * Contrato: docs/contratos.md › Web. Pinta en #cuentaAvisos (lo crea
 * js/cuenta.js) y en #montajeAvisosReserva (pantalla de cita confirmada).
 * Escucha «nexo:reserva» para dejar avisos en las citas nuevas.
 *
 * Un celular recibe los avisos de una sola cuenta. Al cerrar la sesión o
 * cambiar de cuenta deja de recibir los de la anterior; si esa cuenta vuelve a
 * entrar aquí, se reactivan solos (no hay que activarlos otra vez).
 *
 * Usa de index.html: pushSuscribir, pushDisponible, pushEsIphoneSinInstalar y
 * pushErrorTxt (la misma suscripción que el botón de la cita).
 */
(function () {
  'use strict';
  var S = window.Nexo && window.Nexo.sesion;
  if (!S) return;
  window.Nexo.cargarCss('css/avisos.css');

  var GUARDADO = '9sm_avisos';
  var ESPERA = 10000;
  var VISIBLES = 5;
  var memoria = null;       // por si el navegador no deja guardar
  var visto;                // uid ya atendido (undefined: aún no se sabe)
  var ocupado = '';         // 'activar' | 'desactivar'
  var fallo = '';
  var escucha = null;       // { uid, quitar, avisos, estado, error }
  var verTodos = false;
  var reserva = null;       // { claves } de la cita recién confirmada con cuenta

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function icono(n) { return '<svg class="icon" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function uidActual() { var u = S.usuario(); return u ? u.uid : null; }

  /* ── Lo que recuerda este navegador ──
     activo:     { uid, sub, ok }  la cuenta que recibe avisos aquí
     cuentas:    [uid]             las que ya los activaron aquí
     pendientes: [{ uid, sub }]    celulares por quitar de una cuenta */
  function leer() {
    var g = null;
    try { g = JSON.parse(localStorage.getItem(GUARDADO) || 'null'); } catch (e) { g = memoria; }
    g = g || memoria || {};
    return { activo: g.activo || null, cuentas: g.cuentas || [], pendientes: g.pendientes || [] };
  }
  function cambiarGuardado(fn) {
    var g = leer();
    fn(g);
    memoria = g;
    try { localStorage.setItem(GUARDADO, JSON.stringify(g)); } catch (e) {}
  }
  function activoAqui(uid) {
    var a = leer().activo;
    return !!(a && a.ok && a.uid === uid && window.Notification && Notification.permission === 'granted');
  }

  /* Por qué este equipo no puede recibir avisos: '' si puede */
  function impedimento() {
    if (typeof window.pushDisponible !== 'function' || !window.pushDisponible()) {
      return typeof window.pushEsIphoneSinInstalar === 'function' && window.pushEsIphoneSinInstalar() ? 'iphone' : 'no';
    }
    return Notification.permission === 'denied' ? 'denegado' : '';
  }
  function textoError(err) {
    return typeof window.pushErrorTxt === 'function' ? window.pushErrorTxt(err) : 'No se pudieron activar. Inténtalo de nuevo.';
  }

  /* ── Servidor ── */
  function limite(promesa) {
    return Promise.race([promesa, new Promise(function (ok, mal) { setTimeout(function () { mal(new Error('tarde')); }, ESPERA); })]);
  }
  function pedir(cuerpo, token) {
    var ctrl = new AbortController();
    var reloj = setTimeout(function () { ctrl.abort(); }, ESPERA);
    var cabeceras = { 'Content-Type': 'application/json' };
    if (token) cabeceras.Authorization = 'Bearer ' + token;
    return fetch('/api/suscribir', { method: 'POST', headers: cabeceras, body: JSON.stringify(cuerpo), keepalive: true, signal: ctrl.signal })
      .then(function (r) {
        clearTimeout(reloj);
        if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { codigo: r.status });
        return r.json();
      }, function (e) { clearTimeout(reloj); throw e; });
  }

  /* Los cambios de suscripción van uno detrás de otro */
  var turno = Promise.resolve();
  function enCola(fn) {
    var p = turno.then(fn);
    turno = p.catch(function () {});
    return p;
  }

  function vincular(uid, sub) {
    if (uidActual() !== uid) return Promise.resolve();
    // Se anota antes de pedirlo: si la página se cierra a medias, igual se sabe qué quitar
    cambiarGuardado(function (g) {
      var antes = g.activo;
      g.pendientes = g.pendientes.filter(function (p) { return !(p.uid === uid && p.sub.endpoint === sub.endpoint); });
      g.activo = { uid: uid, sub: sub, ok: !!(antes && antes.ok && antes.uid === uid && antes.sub.endpoint === sub.endpoint) };
    });
    function enviar(forzar) {
      return S.token(forzar).then(function (t) {
        if (!t || uidActual() !== uid) throw Object.assign(new Error('sin sesión'), { codigo: 401 });
        return pedir({ rol: 'cuenta', sub: sub }, t);
      });
    }
    return enviar(false).catch(function (e) { if (e.codigo === 401) return enviar(true); throw e; }).then(function () {
      cambiarGuardado(function (g) {
        if (g.activo && g.activo.uid === uid) g.activo.ok = true;
        if (g.cuentas.indexOf(uid) < 0) g.cuentas.push(uid);
      });
    });
  }

  function registro() {
    if (!navigator.serviceWorker || !navigator.serviceWorker.getRegistration) return Promise.resolve(null);
    return limite(navigator.serviceWorker.getRegistration('/'));
  }
  /* Último recurso sin conexión: este navegador anula su suscripción, así no le
     llega nada de la cuenta anterior aunque el servidor aún no lo sepa */
  function anularAqui(endpoint) {
    return registro().then(function (reg) {
      return reg && reg.pushManager.getSubscription().then(function (s) {
        if (!s || s.endpoint !== endpoint) return null;
        // El panel usa la misma suscripción: que vuelva a ofrecer activarla
        try { localStorage.removeItem('9sm_push_panel'); } catch (e) {}
        return s.unsubscribe();
      });
    }).catch(function () {});
  }
  /* Las notificaciones de la web que sigan a la vista también se van */
  function cerrarNotificaciones() {
    registro().then(function (reg) {
      return reg && reg.getNotifications && reg.getNotifications().then(function (lista) {
        lista.forEach(function (n) { if (!n.data || n.data.url !== '/panel-barbero.html') n.close(); });
      });
    }).catch(function () {});
  }

  function vaciarPendientes() {
    return leer().pendientes.reduce(function (antes, p) {
      return antes.then(function () {
        // Pudo volver a entrar y quedar vinculada mientras esperaba
        var sigue = leer().pendientes.some(function (x) { return x.uid === p.uid && x.sub.endpoint === p.sub.endpoint; });
        if (!sigue) return null;
        return pedir({ rol: 'cuenta', quitar: true, uid: p.uid, sub: p.sub }).then(function () {
          cambiarGuardado(function (g) {
            g.pendientes = g.pendientes.filter(function (x) { return !(x.uid === p.uid && x.sub.endpoint === p.sub.endpoint); });
          });
        }, function () {
          var a = leer().activo;
          return a && a.sub.endpoint === p.sub.endpoint ? null : anularAqui(p.sub.endpoint);
        });
      });
    }, Promise.resolve());
  }

  /* La cuenta ya los había activado en este equipo: vuelven sin preguntar */
  function reactivar(uid) {
    if (uidActual() !== uid || leer().cuentas.indexOf(uid) < 0 || impedimento() || Notification.permission !== 'granted') return Promise.resolve();
    return limite(window.pushSuscribir()).then(function (sub) { return vincular(uid, sub); }).catch(function () {});
  }

  /* ── Cambio de sesión ── */
  function alUsuario(u) {
    var uid = u ? u.uid : null;
    if (visto === uid) return;
    visto = uid;
    ocupado = ''; fallo = ''; verTodos = false; reserva = null;
    dejarDeEscuchar();
    var a = leer().activo;
    if (a && a.uid !== uid) {
      cambiarGuardado(function (g) { g.pendientes.push({ uid: a.uid, sub: a.sub }); g.activo = null; });
      cerrarNotificaciones();
    }
    pintarReserva();
    enCola(vaciarPendientes);
    if (uid) enCola(function () { return reactivar(uid); }).then(pintar);
  }

  /* ── Activar y desactivar ── */
  function activar() {
    var uid = uidActual();
    if (!uid || ocupado || impedimento()) return pintar();
    ocupado = 'activar'; fallo = '';
    // Se llama directo desde el toque: si no, el navegador no pide el permiso
    var permiso = conPlazo(window.pushSuscribir());
    pintar();
    permiso.then(function (sub) {
      return enCola(function () { return vincular(uid, sub); });
    }).catch(function (e) {
      if (uidActual() !== uid) return;
      fallo = e && e.codigo === 401 ? 'Tu sesión venció. Cierra sesión y entra de nuevo con Google.' : textoError(e);
    }).then(function () {
      if (uidActual() !== uid) return;
      ocupado = '';
      pintar();
      enfocar();
    });
  }
  /* La persona puede tardar en contestar el permiso; una vez concedido, si el
     navegador no entrega la suscripción se avisa y se puede reintentar */
  function conPlazo(promesa) {
    return new Promise(function (ok, mal) {
      var desde = 0;
      var reloj = setInterval(function () {
        if (!window.Notification || Notification.permission !== 'granted') return;
        desde = desde || Date.now();
        if (Date.now() - desde >= ESPERA) { clearInterval(reloj); mal(new Error('tarde')); }
      }, 500);
      promesa.then(function (v) { clearInterval(reloj); ok(v); }, function (e) { clearInterval(reloj); mal(e); });
    });
  }
  function desactivar() {
    var uid = uidActual(), a = leer().activo;
    if (!uid || ocupado || !a || a.uid !== uid) return;
    ocupado = 'desactivar'; fallo = '';
    pintar();
    enCola(function () {
      return S.token(false).then(function (t) {
        return pedir({ rol: 'cuenta', quitar: true, apagar: true, uid: uid, sub: a.sub }, t);
      }).then(function () {
        cambiarGuardado(function (g) {
          g.activo = null;
          g.cuentas = g.cuentas.filter(function (x) { return x !== uid; });
        });
      });
    }).catch(function () {
      if (uidActual() === uid) fallo = 'No se pudieron desactivar. Revisa tu conexión e inténtalo de nuevo.';
    }).then(function () {
      if (uidActual() !== uid) return;
      ocupado = '';
      pintar();
      enfocar();
    });
  }
  /* El botón tocado se repinta: el foco no se pierde */
  var origen = null;
  function enfocar() {
    if (!origen || !$(origen)) return;
    var destino = $(origen).querySelector('button') || $(origen).querySelector('[tabindex]');
    if (destino) destino.focus({ preventScroll: true });
  }

  /* ── Pintar ── */
  var pintado = {};
  function pintarEn(el, html) {
    if (pintado[el.id] === html && (el.firstChild || !html)) return;
    pintado[el.id] = html;
    el.innerHTML = html;
  }
  function nota(tipo, texto, rol) {
    return '<div class="notice notice--' + tipo + ' avisos__nota"' + (rol ? ' role="' + rol + '"' : '') + ' tabindex="-1">'
      + icono(tipo === 'success' ? 'check-circle' : tipo === 'error' ? 'alert' : 'info') + '<div class="notice__body">' + esc(texto) + '</div></div>';
  }
  function filaActivar(titulo, texto) {
    var cargando = ocupado === 'activar';
    return '<div class="list"><button class="row row--icon" type="button" data-avisos="activar"' + (cargando ? ' aria-disabled="true"' : '') + '>'
      + '<span class="row__icon">' + (cargando ? '<span class="spinner"></span>' : icono('bell')) + '</span><span class="row__main">'
      + '<span class="row__title row__title--strong">' + (cargando ? 'Activando…' : titulo) + '</span>'
      + '<span class="row__subtitle">' + texto + '</span></span><span class="row__chevron">' + icono('chevron-right') + '</span></button></div>';
  }
  function bloqueEquipo(uid, enReserva) {
    var no = impedimento();
    if (no) return nota('info', textoError(new Error(no)));
    var error = fallo ? nota('error', fallo, 'alert') : '';
    if (activoAqui(uid)) {
      if (enReserva) return nota('success', 'Avisos activados: te recordaremos esta cita. No tienes que activarlos otra vez.', 'status');
      return '<div class="list"><p class="row row--icon avisos__estado" tabindex="-1"><span class="row__icon">' + icono('check-circle') + '</span><span class="row__main">'
        + '<span class="row__title row__title--strong">Activados en este equipo</span>'
        + '<span class="row__subtitle">Te avisamos de tus citas, también de las próximas que reserves.</span></span></p></div>'
        + '<button class="btn btn--plain btn--block avisos__apagar" type="button" data-avisos="desactivar"' + (ocupado ? ' aria-disabled="true"' : '') + '>'
        + (ocupado === 'desactivar' ? '<span class="spinner"></span>Desactivando…' : 'Desactivar en este equipo') + '</button>' + error;
    }
    var enOtro = escucha && escucha.uid === uid && escucha.estado && escucha.estado.avisosActivos;
    return filaActivar('Activar avisos en este equipo', enOtro
      ? 'Ya los activaste en otro equipo. Actívalos también aquí.'
      : 'Una sola vez: sirven para esta y tus próximas citas.') + error;
  }

  /* Cita confirmada: con la cuenta activada aquí no hay nada que tocar */
  function pintarReserva() {
    var m = $('montajeAvisosReserva'), boton = $('bAvisarBtn'), uid = uidActual();
    if (!m) return;
    var con = !!(reserva && uid && reserva.uid === uid);
    if (boton) boton.hidden = con;
    pintarEn(m, con ? bloqueEquipo(uid, true) : '');
    m.hidden = !con;
  }

  function cuando(ts) {
    var d = new Date(ts);
    if (!ts || isNaN(d)) return '';
    return d.toLocaleString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  }
  function filaAviso(a) {
    var dentro = '<span class="row__main"><span class="row__title' + (a.leido ? '' : ' row__title--strong') + '">' + esc(a.titulo) + '</span>'
      + '<span class="row__subtitle">' + esc(a.texto) + '</span><span class="row__subtitle avisos__fecha">' + esc(cuando(a.ts)) + '</span></span>';
    return '<li data-aviso="' + esc(a.id) + '">' + (a.leido
      ? '<p class="row avisos__aviso" tabindex="-1">' + dentro + '</p>'
      : '<button class="row avisos__aviso" type="button" data-avisos="leer" data-id="' + esc(a.id) + '">' + dentro
        + '<span class="badge badge--pending">Nuevo</span><span class="avisos__oculto">Marcar como leído</span></button>') + '</li>';
  }
  function filaTexto(texto) {
    return '<div class="list"><p class="row"><span class="row__main"><span class="row__title t-secondary">' + texto + '</span></span></p></div>';
  }
  function htmlLista() {
    if (escucha.error) {
      return filaTexto('No pudimos cargar tus avisos.') + '<button class="btn btn--plain btn--block" type="button" data-avisos="reintentar">Intentar de nuevo</button>';
    }
    if (!escucha.avisos) return filaTexto('Cargando avisos…');
    var todos = Object.keys(escucha.avisos).map(function (id) { return Object.assign({ id: id }, escucha.avisos[id]); })
      .filter(function (a) { return a.titulo; })
      .sort(function (a, z) { return (z.ts || 0) - (a.ts || 0); });
    if (!todos.length) return filaTexto('Aquí verás tus recordatorios, sellos y premios.');
    var nuevos = todos.filter(function (a) { return !a.leido; }).length;
    var visibles = verTodos ? todos : todos.slice(0, VISIBLES);
    return '<ul class="list">' + visibles.map(filaAviso).join('') + '</ul>'
      + (todos.length > visibles.length ? '<button class="btn btn--plain btn--block" type="button" data-avisos="ver-todos">Ver todos los avisos (' + todos.length + ')</button>' : '')
      + (nuevos > 1 ? '<button class="btn btn--plain btn--block" type="button" data-avisos="leer-todos">Marcar todos como leídos</button>' : '');
  }
  function pintarCuenta() {
    var m = $('cuentaAvisos'), uid = uidActual();
    if (!m || !escucha || escucha.uid !== uid) return;
    if (!$('avisosEquipo')) {
      pintado.avisosEquipo = pintado.avisosLista = null;
      m.innerHTML = '<section class="avisos" aria-labelledby="avisosTitulo"><h4 class="list-header" id="avisosTitulo" tabindex="-1">Avisos</h4>'
        + '<div id="avisosEquipo"></div><div id="avisosLista"></div></section>';
      m.hidden = false;
    }
    pintarEn($('avisosEquipo'), bloqueEquipo(uid, false));
    pintarEn($('avisosLista'), htmlLista());
  }
  function pintar() { pintarCuenta(); pintarReserva(); }

  /* ── Lista de avisos en tiempo real ── */
  function ref(uid, ruta) { return firebase.app('booking-public').database().ref('cuentas/' + uid + '/' + ruta); }
  function dejarDeEscuchar() {
    if (escucha) escucha.quitar();
    escucha = null;
  }
  function escuchar(uid) {
    if (escucha && escucha.uid === uid && !escucha.error) return;
    dejarDeEscuchar();
    var e = { uid: uid, avisos: null, estado: null, error: false };
    var avisos = ref(uid, 'avisos'), estado = ref(uid, 'estado');
    var alAvisos = function (s) { if (escucha !== e) return; e.avisos = s.val() || {}; pintar(); };
    var alEstado = function (s) { if (escucha !== e) return; e.estado = s.val() || {}; pintar(); };
    e.quitar = function () { avisos.off('value', alAvisos); estado.off('value', alEstado); };
    escucha = e;
    avisos.on('value', alAvisos, function () { if (escucha !== e) return; e.error = true; pintar(); });
    estado.on('value', alEstado, function () {});
  }
  function marcarLeidos(ids) {
    var uid = uidActual();
    if (!uid || !escucha || escucha.uid !== uid) return;
    ids.forEach(function (id) {
      ref(uid, 'avisos/' + id + '/leido').set(true).catch(function (e) { console.warn('No se pudo marcar el aviso:', e); });
    });
  }

  /* ── Eventos ── */
  function tocar(zona, e) {
    var b = e.target.closest('[data-avisos]');
    if (!b || b.getAttribute('aria-disabled') === 'true') return;
    var que = b.dataset.avisos;
    origen = zona;
    if (que === 'activar') activar();
    else if (que === 'desactivar') desactivar();
    else if (que === 'ver-todos') { verTodos = true; pintar(); $('avisosTitulo').focus({ preventScroll: true }); }
    else if (que === 'reintentar') { var uid = uidActual(); if (uid) escuchar(uid); pintar(); $('avisosTitulo').focus({ preventScroll: true }); }
    else if (que === 'leer') {
      marcarLeidos([b.dataset.id]);
      var fila = document.querySelector('#avisosLista li[data-aviso="' + b.dataset.id + '"] .row');
      if (fila) fila.focus({ preventScroll: true });
    } else if (que === 'leer-todos') {
      marcarLeidos(Object.keys(escucha.avisos || {}).filter(function (id) { return !escucha.avisos[id].leido; }));
      $('avisosTitulo').focus({ preventScroll: true });
    }
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest('#cuentaAvisos')) tocar('avisosEquipo', e);
    else if (e.target.closest('#montajeAvisosReserva')) tocar('montajeAvisosReserva', e);
  });

  document.addEventListener('nexo:cuenta-abierta', function (e) {
    var uid = e.detail && e.detail.uid;
    if (!uid || uid !== uidActual()) return;
    fallo = '';
    escuchar(uid);
    pintar();
  });

  /* Las citas hechas con la sesión ya llevan uid: la cuenta las cubre. Si
     alguna quedó sin cuenta, se deja el botón de siempre, cita por cita. */
  function ligadas(d, uid) {
    try {
      var citas = JSON.parse(localStorage.getItem('9sm_bookings') || '[]').filter(function (b) {
        return b && b.code === d.codigo && (d.fechas || []).indexOf(b.date) >= 0 && b.time === d.hora;
      });
      return citas.length > 0 && citas.every(function (b) { return b.uid === uid; });
    } catch (e) { return false; }
  }
  document.addEventListener('nexo:reserva', function (e) {
    var d = e.detail || {}, uid = uidActual();
    reserva = uid && ligadas(d, uid) ? { uid: uid } : null;
    fallo = '';
    if (reserva) {
      escuchar(uid);
      enCola(function () { return reactivar(uid); }).then(pintar);
    }
    pintarReserva();
  });

  window.addEventListener('online', function () {
    enCola(vaciarPendientes);
    var uid = uidActual();
    if (uid) enCola(function () { return reactivar(uid); }).then(pintar);
  });
  // Pudo cambiar el permiso en los ajustes del navegador
  document.addEventListener('visibilitychange', function () { if (!document.hidden) pintar(); });

  S.alCambiar(alUsuario);
  S.listo.then(function () {
    // Sin marca de sesión es seguro que nadie ha entrado; con marca se espera a Google
    var marca = null;
    try { marca = localStorage.getItem('9sm_sesion'); } catch (e) {}
    if (S.usuario() || !marca) alUsuario(S.usuario());
  });
})();
