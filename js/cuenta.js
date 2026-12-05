/* Mi cuenta (tarea 2): WhatsApp la primera vez, próximas citas, historial,
 * autorrelleno de la reserva y borrar cuenta.
 *
 * Dueña: tarea 2 (ola 1). Solo esta tarea escribe aquí y en css/cuenta.css.
 * Contrato: docs/contratos.md › Web. Usa Nexo.sesion (js/sesion.js) y
 * api/cuenta.js. Monta su interfaz en los puntos de index.html:
 *   #montajeCuentaBoton    barra de arriba, antes del botón de menú
 *   #montajeCuentaMenu     menú del celular, debajo de «Mis citas»
 *   #montajeCuentaReserva  paso Confirmar de la reserva, encima de los datos
 *   #montajeCuentaMisCitas hoja «Mis citas», encima de la búsqueda por teléfono
 *   #montajeCuenta         hoja «Mi cuenta» (al final de la página)
 * Todos empiezan con el atributo hidden: quítalo al pintar algo dentro.
 * Dentro de «Mi cuenta» deja los contenedores #cuentaTarjeta, #cuentaPremios
 * (tarea 4) y #cuentaAvisos (tarea 5) y avisa con el evento «nexo:cuenta-abierta».
 */
(function () {
  'use strict';
  var S = window.Nexo && window.Nexo.sesion;
  var raiz = document.getElementById('montajeCuenta');
  if (!S || !raiz) return;
  window.Nexo.cargarCss('css/cuenta.css');

  var MIN_CANCELAR = 60;           // el mismo plazo que api/cancelar
  var HISTORIAL_VISIBLE = 5;
  var ULTIMA = '9sm_cuenta_uid';    // quién usó este navegador por última vez
  var VOLVER = '9sm_cuenta_volver'; // la entrada con redirección recarga la página
  var DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  var usuario = null;     // el de Nexo.sesion
  var datos = null;       // respuesta de GET api/cuenta de ese usuario
  var pendiente = null;   // GET en curso
  var version = 0;        // sube con cada cambio: un GET anterior ya no vale
  var fallo = '';         // no se pudo cargar
  var nota = null;        // { tipo: 'success' | 'error', texto }
  var editando = false;
  var verTodo = false;
  var anunciado = false;  // «nexo:cuenta-abierta» ya salió en esta apertura
  var entrando = false;
  var errorEntrada = '';
  var restaurando = true; // mientras Nexo.sesion.listo no responde
  var vistaPintada = '';
  var focoAntes = null;
  var abrirAlLlegar = false; // se volvió de Google y la sesión aún no responde
  var alerta = null;      // { confirmar, ocupada }

  /* ── Utilidades ── */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function icono(n) { return '<svg class="icon" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function primerNombre(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
  function digitos(t) { return String(t || '').replace(/\D/g, ''); }
  /* El campo ya lleva «+57» delante: 573001234567 se muestra 300 123 4567 */
  function telBonito(t) {
    var d = digitos(t);
    if (d.length === 12 && d.indexOf('57') === 0) d = d.slice(2);
    return d.length === 10 ? d.slice(0, 3) + ' ' + d.slice(3, 6) + ' ' + d.slice(6) : d;
  }
  function hora12(t) {
    var p = String(t || '').split(':').map(Number);
    if (p.length < 2 || isNaN(p[0])) return '';
    return (p[0] % 12 || 12) + ':' + String(p[1]).padStart(2, '0') + (p[0] < 12 ? ' a. m.' : ' p. m.');
  }
  function hoy() { return new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10); }
  function fechaLarga(k) {
    var p = String(k || '').split('-').map(Number);
    if (p.length !== 3) return String(k || '');
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    var txt = DIAS[d.getUTCDay()] + ' ' + p[2] + ' de ' + MESES[p[1] - 1];
    if (p[0] !== Number(hoy().slice(0, 4))) txt += ' de ' + p[0];
    return k === hoy() ? 'Hoy, ' + txt.charAt(0).toLowerCase() + txt.slice(1) : txt;
  }
  function minutosHasta(cita) {
    var f = String(cita.date || '').split('-').map(Number), h = String(cita.time || '').split(':').map(Number);
    if (f.length !== 3 || h.length < 2) return Infinity;
    return (Date.UTC(f[0], f[1] - 1, f[2], h[0] + 5, h[1]) - Date.now()) / 60000;
  }
  function lista(obj) {
    return Object.keys(obj || {}).map(function (k) { return Object.assign({ clave: k }, obj[k]); });
  }
  function aviso(tipo, texto) {
    return '<div class="notice notice--' + tipo + ' cuenta__nota" role="' + (tipo === 'error' ? 'alert' : 'status') + '">'
      + icono(tipo === 'error' ? 'alert' : 'check-circle') + '<div class="notice__body">' + esc(texto) + '</div></div>';
  }
  function ocupado(boton, si, texto) {
    if (!boton) return;
    if (si) {
      if (!boton.dataset.texto) boton.dataset.texto = boton.textContent;
      boton.classList.add('is-loading');
      boton.setAttribute('aria-disabled', 'true');
      boton.innerHTML = '<span class="spinner"></span>' + esc(texto);
    } else if (boton.dataset.texto) {
      boton.classList.remove('is-loading');
      boton.removeAttribute('aria-disabled');
      boton.textContent = boton.dataset.texto;
      delete boton.dataset.texto;
    }
  }

  /* ── api/cuenta y api/cancelar ── */
  function pedirApi(ruta, metodo, cuerpo, forzar) {
    var mio = usuario && usuario.uid;
    return S.token(forzar).then(function (t) {
      if (!t || !usuario || usuario.uid !== mio) throw { codigo: 401 };
      var ctrl = new AbortController();
      var reloj = setTimeout(function () { ctrl.abort(); }, 12000);
      var cabeceras = { Authorization: 'Bearer ' + t };
      if (cuerpo) cabeceras['Content-Type'] = 'application/json';
      return fetch(ruta, { method: metodo, headers: cabeceras, body: cuerpo ? JSON.stringify(cuerpo) : undefined, cache: 'no-store', signal: ctrl.signal })
        .then(function (r) {
          return r.json().catch(function (e) { if (r.ok) throw e; return {}; }).then(function (j) {
            clearTimeout(reloj);
            // La cuenta cambió mientras se esperaba: la respuesta ya no es de quien mira
            if (!usuario || usuario.uid !== mio) throw { ajena: true };
            if (r.status === 401 && !forzar) return pedirApi(ruta, metodo, cuerpo, true);
            if (!r.ok) throw { codigo: r.status, mensaje: j.error, campo: j.campo };
            return j;
          });
        }, function (e) { clearTimeout(reloj); throw e; });
    });
  }

  function sesionVencida() {
    nota = { tipo: 'error', texto: 'Tu sesión venció. Entra de nuevo con Google.' };
    S.salir().catch(function () {});
  }

  /* Datos de la cuenta; `forzar` vuelve a pedirlos aunque ya estén */
  function pedir(forzar) {
    if (!usuario) return Promise.resolve(null);
    if (pendiente) return pendiente;
    if (datos && !forzar) return Promise.resolve(datos);
    var mio = usuario.uid, antes = version;
    fallo = '';
    var p = pedirApi('/api/cuenta', 'GET').then(function (d) {
      if (pendiente === p) pendiente = null;
      if (antes !== version || !d || d.uid !== mio) return null;
      datos = d;
      if (nota && nota.deCarga) nota = null;
      pintar();
      return d;
    }).catch(function (e) {
      if (pendiente === p) pendiente = null;
      if (antes !== version || (e && e.ajena)) return null;
      if (e && e.codigo === 401) { sesionVencida(); return null; }
      fallo = (e && e.mensaje) || 'Revisa tu conexión y vuelve a intentarlo.';
      // Con datos ya en pantalla no se borra nada: solo se avisa
      if (datos) nota = { tipo: 'error', texto: 'No pudimos actualizar tus citas. ' + fallo, deCarga: true };
      pintar();
      return null;
    });
    pendiente = p;
    pintar();
    return p;
  }

  function huboCambio() { version++; pendiente = null; }

  /* ── Hoja «Mi cuenta» ── */
  raiz.innerHTML =
    '<div class="scrim" id="cuentaScrim" hidden></div>'
    + '<div class="sheet sheet--full sheet--grouped cuenta" id="cuentaHoja" role="dialog" aria-modal="true" aria-labelledby="cuentaTitulo" hidden>'
    + '<div class="sheet__grabber" aria-hidden="true"></div>'
    + '<div class="sheet__bar"><span></span><h2 class="sheet__title" id="cuentaTitulo">Mi cuenta</h2>'
    + '<button class="icon-btn icon-btn--filled" type="button" id="cuentaCerrar" aria-label="Cerrar">' + icono('xmark') + '</button></div>'
    + '<div class="sheet__body" id="cuentaCuerpo">'
    +   '<div id="cuentaNota"></div>'
    +   '<div id="cuentaFuera" hidden><div class="empty"><div class="empty__icon">' + icono('person') + '</div>'
    +     '<p class="empty__title">Tu cuenta 9SM NEXO</p>'
    +     '<p class="empty__text">Entra con Google para ver tus citas y reservar con tus datos ya escritos. Reservar sin cuenta sigue igual.</p></div></div>'
    +   '<div id="cuentaCargando" hidden><div class="loading-block" role="status"><span class="spinner spinner--lg"></span>Cargando tu cuenta…</div></div>'
    +   '<div id="cuentaFallo" hidden><div class="empty"><div class="empty__icon empty__icon--error">' + icono('wifi-off') + '</div>'
    +     '<p class="empty__title">No pudimos cargar tu cuenta</p><p class="empty__text" id="cuentaFalloTexto"></p>'
    +     '<div class="empty__actions"><button class="btn btn--gray" type="button" id="cuentaSalirFallo">Cerrar sesión</button></div></div></div>'
    +   '<form id="cuentaPerfil" novalidate hidden>'
    +     '<h3 class="t-title-2 cuenta__titulo" id="cuentaPerfilTitulo" tabindex="-1"></h3>'
    +     '<p class="t-callout t-secondary cuenta__texto" id="cuentaPerfilTexto"></p>'
    +     '<div class="form">'
    +       '<div class="field" id="cuentaNombreCampo"><label class="field__label" for="cuenta-nombre">Nombre</label><div class="field__control"><input class="field__input" id="cuenta-nombre" type="text" autocomplete="name" maxlength="80" placeholder="Nombre y apellido" aria-describedby="cuenta-nombre-error"></div><p class="field__error" id="cuenta-nombre-error" hidden>' + icono('alert') + '<span></span></p></div>'
    +       '<div class="field" id="cuentaTelCampo"><label class="field__label" for="cuenta-whatsapp">WhatsApp</label><div class="field__control"><span class="field__suffix">+57</span><input class="field__input" id="cuenta-whatsapp" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="300 123 4567" aria-describedby="cuenta-whatsapp-error"></div><p class="field__error" id="cuenta-whatsapp-error" hidden>' + icono('alert') + '<span></span></p></div>'
    +     '</div>'
    +     '<div class="cuenta__acciones"><button class="btn btn--plain btn--block" type="button" id="cuentaPerfilCancelar">Cancelar</button>'
    +     '<button class="btn btn--plain btn--block" type="button" id="cuentaPerfilSalir">Cerrar sesión</button>'
    +     '<button class="btn btn--plain btn--destructive btn--block" type="button" id="cuentaPerfilBorrar">Borrar mi cuenta</button></div>'
    +   '</form>'
    +   '<div id="cuentaPrincipal" hidden>'
    +     '<h3 class="t-large-title cuenta__saludo" id="cuentaSaludo" tabindex="-1"></h3>'
    +     '<div id="cuentaTarjeta" hidden></div>'    // tarea 4
    +     '<div id="cuentaPremios" hidden></div>'    // tarea 4
    +     '<section class="cuenta__bloque" aria-labelledby="cuentaProximasTitulo"><h4 class="list-header" id="cuentaProximasTitulo">Próximas citas</h4><div id="cuentaProximas"></div></section>'
    +     '<div id="cuentaAvisos" hidden></div>'     // tarea 5
    +     '<section class="cuenta__bloque" aria-labelledby="cuentaHistorialTitulo"><h4 class="list-header" id="cuentaHistorialTitulo" tabindex="-1">Historial</h4><div id="cuentaHistorial"></div></section>'
    +     '<section class="cuenta__bloque" aria-labelledby="cuentaDatosTitulo"><h4 class="list-header" id="cuentaDatosTitulo">Mis datos</h4><div id="cuentaDatos"></div></section>'
    +     '<section class="cuenta__bloque"><div class="list">'
    +       '<button class="row row--icon" type="button" id="cuentaSalir"><span class="row__icon">' + icono('logout') + '</span><span class="row__main"><span class="row__title">Cerrar sesión</span></span></button></div>'
    +       '<button class="btn btn--plain btn--destructive btn--block cuenta__borrar" type="button" id="cuentaBorrar">Borrar mi cuenta</button>'
    +     '</section>'
    +   '</div>'
    + '</div>'
    + '<div class="sheet__footer" id="cuentaPie" hidden>'
    +   '<button class="btn btn--filled btn--large btn--block" type="button" id="cuentaEntrar" hidden>Entrar con Google</button>'
    +   '<button class="btn btn--filled btn--large btn--block" type="button" id="cuentaReintentar" hidden>Intentar de nuevo</button>'
    +   '<button class="btn btn--filled btn--large btn--block" type="submit" form="cuentaPerfil" id="cuentaGuardar" hidden>Guardar</button>'
    +   '<button class="btn btn--filled btn--large btn--block" type="button" id="cuentaReservar" hidden>Reservar cita</button>'
    + '</div></div>'
    + '<div class="scrim alert-scrim" id="cuentaAlertaScrim" hidden></div>'
    + '<div class="alert cuenta-alerta" id="cuentaAlerta" role="alertdialog" aria-modal="true" aria-labelledby="cuentaAlertaTitulo" aria-describedby="cuentaAlertaTexto" hidden>'
    +   '<p class="alert__title" id="cuentaAlertaTitulo"></p><p class="alert__text" id="cuentaAlertaTexto"></p>'
    +   '<p class="field__error cuenta-alerta__error" id="cuentaAlertaError" role="alert" hidden></p>'
    +   '<div class="alert__actions"><button class="btn btn--destructive btn--block" type="button" id="cuentaAlertaSi"></button>'
    +   '<button class="btn btn--gray btn--block" type="button" id="cuentaAlertaNo"></button></div></div>';
  raiz.hidden = false;

  var hoja = $('cuentaHoja');
  function abierta() { return !hoja.hidden; }

  function vista() {
    if (!usuario) return restaurando ? 'cargando' : 'fuera';
    if (!datos) return fallo && !pendiente ? 'fallo' : 'cargando';
    return datos.nuevo || editando ? 'perfil' : 'principal';
  }

  function pintar() {
    pintarBotones();
    pintarMontajes();
    if (!abierta()) return;
    var v = vista(), cambio = v !== vistaPintada;
    vistaPintada = v;
    $('cuentaFuera').hidden = v !== 'fuera';
    $('cuentaCargando').hidden = v !== 'cargando';
    $('cuentaFallo').hidden = v !== 'fallo';
    $('cuentaPerfil').hidden = v !== 'perfil';
    $('cuentaPrincipal').hidden = v !== 'principal';
    $('cuentaEntrar').hidden = v !== 'fuera';
    $('cuentaReintentar').hidden = v !== 'fallo';
    $('cuentaGuardar').hidden = v !== 'perfil';
    $('cuentaReservar').hidden = v !== 'principal';
    $('cuentaPie').hidden = v === 'cargando';
    var texto = errorEntrada && v === 'fuera' ? { tipo: 'error', texto: errorEntrada } : nota;
    var html = texto ? aviso(texto.tipo, texto.texto) : '';
    pintarEn('cuentaNota', html);
    ocupado($('cuentaEntrar'), entrando, 'Abriendo Google…');
    if (v === 'fallo') $('cuentaFalloTexto').textContent = fallo;
    if (v === 'perfil' && cambio) prepararPerfil();
    if (v === 'principal') pintarPrincipal();
    if (cambio) $('cuentaCuerpo').scrollTop = 0;
  }

  var pintado = {};       // último HTML de cada zona, para no repintar de más
  function pintarEn(id, html) {
    var el = $(id);
    if (pintado[id] === html && (el.firstChild || !html)) return false;
    pintado[id] = html;
    el.innerHTML = html;
    return true;
  }

  function pintarPrincipal() {
    var p = datos.perfil;
    $('cuentaSaludo').textContent = 'Hola, ' + primerNombre(p.nombre);

    var proximas = lista(datos.proximas);
    pintarEn('cuentaProximas', proximas.length
      ? '<ul class="list">' + proximas.map(filaProxima).join('') + '</ul>'
        + '<p class="list-footer">Puedes cancelar hasta 1 hora antes.</p>'
      : '<div class="list"><p class="row"><span class="row__main"><span class="row__title t-secondary">No tienes citas próximas.</span></span></p></div>');

    var historial = lista(datos.historial);
    var visibles = verTodo ? historial : historial.slice(0, HISTORIAL_VISIBLE);
    pintarEn('cuentaHistorial', historial.length
      ? '<ul class="list">' + visibles.map(filaHistorial).join('') + '</ul>'
        + (historial.length > visibles.length ? '<button class="btn btn--plain btn--block" type="button" data-accion="ver-todo">Ver todo el historial (' + historial.length + ')</button>' : '')
      : '<div class="list"><p class="row"><span class="row__main"><span class="row__title t-secondary">Aquí quedarán tus citas pasadas.</span></span></p></div>');

    pintarEn('cuentaDatos', '<ul class="list">'
      + dato('Nombre', p.nombre) + dato('WhatsApp', '+57 ' + telBonito(p.whatsapp)) + dato('Correo', p.correo || usuario.correo)
      + '<li><button class="row" type="button" data-accion="editar"><span class="row__main"><span class="row__title">Cambiar mis datos</span></span><span class="row__chevron">' + icono('chevron-right') + '</span></button></li></ul>');

    if (!anunciado) {
      anunciado = true;
      document.dispatchEvent(new CustomEvent('nexo:cuenta-abierta', { detail: { uid: datos.uid } }));
    }
  }
  function dato(nombre, valor) {
    return '<li class="row cuenta__dato"><span class="row__main"><span class="row__title">' + nombre + '</span></span><span class="row__detail">' + esc(valor) + '</span></li>';
  }
  function detalleCita(c) {
    return esc(c.service || 'Cita') + (c.barberName ? ' con ' + esc(primerNombre(c.barberName)) : '') + (c.code ? ' · código ' + esc(c.code) : '');
  }
  function filaProxima(c) {
    var faltan = minutosHasta(c), extra = '', accion = '';
    if (faltan >= MIN_CANCELAR) {
      accion = '<button class="btn btn--destructive btn--small" type="button" data-accion="cancelar" data-clave="' + esc(c.clave) + '" aria-label="Cancelar la cita del ' + esc(fechaLarga(c.date) + ' a las ' + hora12(c.time)) + '">Cancelar</button>';
    } else if (faltan > 0) {
      extra = 'Falta menos de 1 hora: ya no se puede cancelar desde aquí. Si no puedes llegar, avísale a la barbería.';
      var wa = typeof window.mcWaLink === 'function' ? window.mcWaLink(c) : null;
      if (wa) accion = '<a class="btn btn--gray btn--small" href="' + esc(wa) + '" target="_blank" rel="noopener">Avisar por WhatsApp</a>';
    } else {
      extra = 'La hora de esta cita ya pasó.';
    }
    return '<li class="row cuenta__cita" data-clave="' + esc(c.clave) + '"><span class="row__main">'
      + '<span class="row__title row__title--strong">' + esc(fechaLarga(c.date) + ', ' + hora12(c.time)) + '</span>'
      + '<span class="row__subtitle">' + detalleCita(c) + '</span>'
      + (extra ? '<span class="row__subtitle">' + extra + '</span>' : '') + '</span>' + accion + '</li>';
  }
  function filaHistorial(c) {
    var estado = c.status === 'done' ? ['done', 'check', 'Atendida'] : c.status === 'cancelled' ? ['cancelled', 'xmark', 'Cancelada'] : ['neutral', 'clock', 'Pasada'];
    return '<li class="row cuenta__cita" data-clave="' + esc(c.clave) + '"><span class="row__main">'
      + '<span class="row__title">' + esc(fechaLarga(c.date) + ', ' + hora12(c.time)) + '</span>'
      + '<span class="row__subtitle">' + detalleCita(c) + '</span></span>'
      + '<span class="badge badge--' + estado[0] + '">' + icono(estado[1]) + estado[2] + '</span></li>';
  }

  function abrir() {
    if (typeof window.closeBooking === 'function') window.closeBooking();
    if (typeof window.closeMyCitas === 'function') window.closeMyCitas();
    if (typeof window.closeMobileMenu === 'function') window.closeMobileMenu();
    if (!abierta()) {
      focoAntes = document.activeElement;
      anunciado = false; editando = false; verTodo = false; vistaPintada = ''; errorEntrada = '';
      $('cuentaScrim').hidden = false;
      hoja.hidden = false;
      document.body.style.overflow = 'hidden';
      var app = $('top');
      if (app) app.inert = true;
    }
    pintar();
    if (usuario) pedir(true);
    $('cuentaCerrar').focus();
  }

  function cerrar() {
    if (!abierta()) return;
    cerrarAlerta(true);
    hoja.hidden = true;
    $('cuentaScrim').hidden = true;
    document.body.style.overflow = '';
    var app = $('top');
    if (app) app.inert = false;
    nota = null; editando = false;
    var destino = focoAntes && focoAntes.isConnected && focoAntes.offsetParent !== null ? focoAntes : document.querySelector('#montajeCuentaBoton button');
    if (destino) destino.focus();
  }

  /* ── Entrar y salir ── */
  function marcaVolver(adonde) {
    try { if (adonde) sessionStorage.setItem(VOLVER, JSON.stringify(adonde)); else sessionStorage.removeItem(VOLVER); } catch (e) {}
  }
  /* Lo elegido en la reserva, para no perderlo si Google recarga la página */
  function reservaElegida() {
    try {
      var d = bState.selDate;
      var escrito = {};
      if (!$('bClientNew').hidden) ['b-nombre', 'b-telefono'].forEach(function (id) { if ($(id).dataset.propio && $(id).value) escrito[id] = $(id).value; });
      return { a: 'reserva', barbero: bState.selBarber, servicio: bState.selService, hora: bState.selTime, dia: [d.getFullYear(), d.getMonth(), d.getDate()],
        repetir: bRecur.every, veces: bRecur.count, escrito: escrito };
    } catch (e) { return null; }
  }
  function volverAReserva(r) {
    try {
      window.openBooking(r.servicio);
      bState.selBarber = r.barbero; bState.selTime = r.hora;
      bState.selDate = new Date(r.dia[0], r.dia[1], r.dia[2]);
      bState.weekOffset = Math.max(0, Math.floor((bState.selDate - window.bGetMonday(0)) / (7 * 86400000)));
      window.bGoToView(3);
      window.bRecurPickCount(r.veces);
      window.bRecurPick(r.repetir);
      // Con la agenda al día se vuelve a mirar qué fechas de la serie están libres
      window.bLoadBookings().then(function () { if (enConfirmar()) window.bRecurPick(r.repetir); });
      Object.keys(r.escrito || {}).forEach(function (id) {
        $(id).value = r.escrito[id];
        $(id).dataset.propio = '1';
        $('bClientReturn').hidden = true;
        $('bClientNew').hidden = false;
      });
    } catch (e) { console.error('No se pudo recuperar la reserva:', e); }
  }
  function volverDeGoogle() {
    var adonde = null;
    try { adonde = JSON.parse(sessionStorage.getItem(VOLVER) || 'null'); } catch (e) {}
    if (!adonde) return;
    marcaVolver(null);
    if (adonde.a === 'reserva') volverAReserva(adonde);
    else if (usuario) abrir();
    else abrirAlLlegar = true;
  }
  /* Se llama directo desde el clic: si no, el navegador bloquea la ventana */
  function entrar(volver) {
    if (entrando) return;
    entrando = true; errorEntrada = ''; nota = null;
    marcaVolver(volver);
    var intento = S.entrar();
    pintar();
    intento.then(function (u) {
      // Con redirección todavía no hay usuario: la marca se queda para la vuelta
      if (u) marcaVolver(null);
      entrando = false; pintar();
    }).catch(function (e) {
      entrando = false; marcaVolver(null);
      var codigo = (e && e.code) || '';
      if (!/popup-closed-by-user|cancelled-popup-request|user-cancelled/.test(codigo)) {
        console.error('Entrada con Google:', e);
        errorEntrada = /operation-not-allowed|unauthorized-domain/.test(codigo)
          ? 'La entrada con Google todavía no está activada en esta dirección.'
          : 'No pudimos entrar con Google. Revisa tu internet e inténtalo de nuevo.';
      }
      pintar();
    });
  }
  function salir() {
    S.salir().then(function () { nota = null; pintar(); }).catch(function () {
      nota = { tipo: 'error', texto: 'No pudimos cerrar la sesión. Inténtalo de nuevo.' };
      pintar();
    });
  }

  /* Al salir o borrar la cuenta, este navegador olvida sus datos: en un
     celular prestado nadie más los ve en la reserva ni en «Mis citas». */
  function olvidar(uid, perfil) {
    try {
      var telefonos = perfil ? [telBonito(perfil.whatsapp)] : [];
      var citas = JSON.parse(localStorage.getItem('9sm_bookings') || '[]');
      var quedan = citas.filter(function (b) {
        if (!b || b.uid !== uid) return true;
        telefonos.push(telBonito(b.telefono));
        return false;
      });
      localStorage.setItem('9sm_bookings', JSON.stringify(quedan));
      var cliente = JSON.parse(localStorage.getItem('9sm_client') || 'null');
      if (cliente && telefonos.indexOf(telBonito(cliente.telefono)) >= 0) localStorage.removeItem('9sm_client');
    } catch (e) {}
  }

  function ultimaCuenta(uid) {
    try {
      if (uid === undefined) return localStorage.getItem(ULTIMA);
      if (uid) localStorage.setItem(ULTIMA, uid); else localStorage.removeItem(ULTIMA);
    } catch (e) {}
    return null;
  }

  function cambiarUsuario(u) {
    var antes = usuario;
    if ((antes && antes.uid) === (u && u.uid)) { usuario = u; return; }
    var perfilAntes = datos && datos.perfil;
    usuario = u;
    datos = null; pendiente = null; fallo = ''; editando = false; verTodo = false; anunciado = false; vistaPintada = ''; errorEntrada = '';
    // Nada de la cuenta anterior se queda en pantalla
    $('cuentaPerfilTitulo').textContent = '';
    ['cuentaTarjeta', 'cuentaPremios', 'cuentaAvisos'].forEach(function (id) { $(id).innerHTML = ''; $(id).hidden = true; });
    ['cuentaSaludo', 'cuentaProximas', 'cuentaHistorial', 'cuentaDatos'].forEach(function (id) { $(id).textContent = ''; delete pintado[id]; });
    $('cuenta-nombre').value = ''; $('cuenta-whatsapp').value = '';
    cerrarAlerta(true);
    if (antes) { olvidar(antes.uid, perfilAntes); vaciarReserva(); }
    ultimaCuenta(u ? u.uid : null);
    if (u) nota = null;
    pintar();
    if (u) {
      if (abrirAlLlegar && $('bookingOverlay').hidden) abrir();
      abrirAlLlegar = false;
      if (abierta()) pedir(true);
      if (enConfirmar()) rellenar();
    }
  }

  /* ── Perfil (WhatsApp la primera vez, o cambiar los datos) ── */
  function errorCampo(campo, input, texto) {
    $(campo).classList.toggle('field--error', !!texto);
    var p = $(input + '-error');
    p.hidden = !texto;
    p.querySelector('span').textContent = texto || '';
    if (texto) $(input).setAttribute('aria-invalid', 'true'); else $(input).removeAttribute('aria-invalid');
  }
  function prepararPerfil() {
    var p = datos.perfil;
    $('cuentaPerfilTitulo').textContent = p ? 'Mis datos' : 'Falta tu WhatsApp';
    $('cuentaPerfilTexto').textContent = p ? 'Con estos datos llenamos tus próximas reservas.' : 'Es la única vez que te lo pedimos. Con él te confirmamos las citas.';
    $('cuenta-nombre').value = p ? p.nombre : String(usuario.nombre || '').slice(0, 80);
    $('cuenta-whatsapp').value = p ? telBonito(p.whatsapp) : '';
    $('cuentaPerfilCancelar').hidden = !p;
    $('cuentaPerfilSalir').hidden = !!p;
    $('cuentaPerfilBorrar').hidden = !!p;
    errorCampo('cuentaNombreCampo', 'cuenta-nombre', '');
    errorCampo('cuentaTelCampo', 'cuenta-whatsapp', '');
    ocupado($('cuentaGuardar'), false);
  }
  function guardarPerfil(e) {
    e.preventDefault();
    var boton = $('cuentaGuardar');
    if (boton.classList.contains('is-loading') || !datos) return;
    var nombre = $('cuenta-nombre').value.trim(), tel = digitos($('cuenta-whatsapp').value);
    var malNombre = nombre ? '' : 'Escribe tu nombre.';
    var malTel = tel.length >= 10 && tel.length <= 15 ? '' : 'Escribe tu WhatsApp con 10 dígitos, por ejemplo 300 123 4567.';
    errorCampo('cuentaNombreCampo', 'cuenta-nombre', malNombre);
    errorCampo('cuentaTelCampo', 'cuenta-whatsapp', malTel);
    if (malNombre || malTel) { $(malNombre ? 'cuenta-nombre' : 'cuenta-whatsapp').focus(); return; }
    nota = null; pintar();
    ocupado(boton, true, 'Guardando…');
    pedirApi('/api/cuenta', 'PUT', { nombre: nombre, whatsapp: tel }).then(function (r) {
      ocupado(boton, false);
      huboCambio();
      var primera = !datos.perfil;
      datos.perfil = r.perfil; datos.nuevo = false; editando = false;
      nota = { tipo: 'success', texto: primera ? 'Listo, tu cuenta quedó creada.' : 'Datos guardados.' };
      pintar();
      $('cuentaSaludo').focus();
    }).catch(function (err) {
      ocupado(boton, false);
      if (err && err.ajena) return;
      if (err && err.codigo === 401) return sesionVencida();
      if (err && err.campo === 'nombre') return errorCampo('cuentaNombreCampo', 'cuenta-nombre', err.mensaje);
      if (err && err.campo === 'whatsapp') return errorCampo('cuentaTelCampo', 'cuenta-whatsapp', err.mensaje);
      nota = { tipo: 'error', texto: 'No se guardaron tus datos. ' + ((err && err.mensaje) || 'Revisa tu conexión y vuelve a intentarlo.') };
      pintar();
      $('cuentaCuerpo').scrollTop = 0;
    });
  }

  /* ── Alerta de confirmación (acciones que no se deshacen) ── */
  function abrirAlerta(o) {
    alerta = { confirmar: o.confirmar, ocupada: false, foco: document.activeElement };
    $('cuentaAlertaTitulo').textContent = o.titulo;
    $('cuentaAlertaTexto').textContent = o.texto;
    $('cuentaAlertaError').hidden = true;
    ocupado($('cuentaAlertaSi'), false);
    $('cuentaAlertaSi').textContent = o.si;
    $('cuentaAlertaNo').textContent = o.no;
    $('cuentaAlertaNo').disabled = false;
    $('cuentaAlertaScrim').hidden = false;
    $('cuentaAlerta').hidden = false;
    hoja.inert = true;
    $('cuentaAlertaNo').focus();
  }
  function cerrarAlerta(forzar) {
    if (!alerta || (alerta.ocupada && !forzar)) return;
    var foco = alerta.foco;
    alerta = null;
    $('cuentaAlerta').hidden = true;
    $('cuentaAlertaScrim').hidden = true;
    hoja.inert = false;
    if (abierta()) (foco && foco.isConnected && foco.offsetParent !== null ? foco : $('cuentaCerrar')).focus();
  }
  function alertaOcupada(texto) {
    alerta.ocupada = true;
    $('cuentaAlertaError').hidden = true;
    $('cuentaAlertaNo').disabled = true;
    ocupado($('cuentaAlertaSi'), true, texto);
  }
  function alertaError(texto) {
    if (!alerta) return;
    alerta.ocupada = false;
    $('cuentaAlertaNo').disabled = false;
    ocupado($('cuentaAlertaSi'), false);
    $('cuentaAlertaError').textContent = texto;
    $('cuentaAlertaError').hidden = false;
  }

  /* ── Cancelar una cita ── */
  /* «Mis citas» y la agenda miran la copia local: se marca igual allá */
  function cancelarLocal(cita) {
    try {
      var citas = JSON.parse(localStorage.getItem('9sm_bookings') || '[]');
      citas.forEach(function (b) {
        if (b && b.code === cita.code && b.date === cita.date && b.time === cita.time) b.status = 'cancelled';
      });
      localStorage.setItem('9sm_bookings', JSON.stringify(citas));
    } catch (e) {}
  }
  function despuesDeCancelar(tipo, texto) {
    cerrarAlerta(true);
    nota = { tipo: tipo, texto: texto };
    huboCambio();
    pintar();
    // El botón que se tocó ya no existe: el foco va al saludo
    $('cuentaSaludo').focus({ preventScroll: true });
    $('cuentaCuerpo').scrollTop = 0;
    pedir(true);
  }
  function preguntarCancelar(clave) {
    var cita = datos && datos.proximas[clave];
    if (!cita) return;
    nota = null; pintar();
    abrirAlerta({
      titulo: '¿Cancelar tu cita del ' + fechaLarga(cita.date).toLowerCase().replace(/^hoy, /, '') + ' a las ' + hora12(cita.time) + '?',
      texto: 'Tu hora quedará libre para otra persona. No se puede deshacer.',
      si: 'Cancelar cita', no: 'Mantener cita',
      confirmar: function () {
        // Se vuelve a mirar: pudo dejar la pantalla abierta hasta la última hora
        if (minutosHasta(cita) < MIN_CANCELAR) return despuesDeCancelar('error', 'Falta menos de una hora: ya no se puede cancelar desde aquí. Llama a la barbería.');
        alertaOcupada('Cancelando…');
        pedirApi('/api/cancelar', 'POST', { clave: clave }).then(function () {
          cancelarLocal(cita);
          huboCambio();
          delete datos.proximas[clave];
          despuesDeCancelar('success', 'Cita cancelada. Tu hora quedó libre.');
        }).catch(function (e) {
          if (e && e.ajena) return;
          if (e && e.codigo === 401) return sesionVencida();
          if (e && (e.codigo === 404 || e.codigo === 409)) return despuesDeCancelar('error', e.mensaje || 'Esa cita ya no se puede cancelar.');
          alertaError('No se pudo cancelar la cita. Revisa tu conexión y vuelve a intentarlo.');
        });
      }
    });
  }

  /* ── Borrar la cuenta ── */
  function preguntarBorrar() {
    nota = null; pintar();
    abrirAlerta({
      titulo: '¿Borrar tu cuenta?',
      texto: 'Se borran tus datos, sellos, premios y avisos. Tus citas siguen reservadas en la barbería, sin tu cuenta: si no vas a ir, cancélalas antes. No se puede deshacer.',
      si: 'Borrar cuenta', no: 'Conservar cuenta',
      confirmar: function () {
        alertaOcupada('Borrando…');
        pedirApi('/api/cuenta', 'DELETE').then(function () {
          var uid = usuario.uid, perfil = datos && datos.perfil;
          olvidar(uid, perfil);
          return S.salir().catch(function () {}).then(function () {
            cerrarAlerta(true);
            nota = { tipo: 'success', texto: 'Tu cuenta se borró. Tus citas siguen en la barbería.' };
            pintar();
          });
        }).catch(function (e) {
          if (e && e.ajena) return;
          if (e && e.codigo === 401) return sesionVencida();
          alertaError((e && e.codigo === 403 && e.mensaje) || 'No se pudo borrar la cuenta. Inténtalo de nuevo.');
        });
      }
    });
  }

  /* ── Botón de la barra y del menú ── */
  function pintarBotones() {
    var barra = $('montajeCuentaBoton'), menu = $('montajeCuentaMenu');
    var quien = usuario ? usuario.uid : '';
    if (barra && barra.dataset.quien !== quien) {
      barra.dataset.quien = quien;
      var inicial = usuario ? (primerNombre(usuario.nombre || usuario.correo).charAt(0) || '·').toUpperCase() : '';
      barra.innerHTML = '<button class="icon-btn cuenta-boton" type="button" aria-haspopup="dialog" aria-label="' + (usuario ? 'Mi cuenta' : 'Entrar a mi cuenta') + '">'
        + (usuario ? '<span class="avatar avatar--sm cuenta-boton__inicial" aria-hidden="true">' + esc(inicial) + '</span>' : icono('person')) + '</button>';
      barra.querySelector('button').addEventListener('click', abrir);
      barra.hidden = false;
    }
    if (menu && !menu.firstChild) {
      menu.innerHTML = '<button class="btn btn--gray btn--large btn--block" type="button">' + icono('person') + 'Mi cuenta</button>';
      menu.firstChild.addEventListener('click', abrir);
      menu.hidden = false;
    }
  }

  /* ── Montajes en la reserva y en «Mis citas» ── */
  function fila(accion, titulo, texto) {
    return '<div class="list cuenta-montaje"><button class="row row--icon" type="button" data-accion="' + accion + '"' + (entrando && accion === 'entrar' ? ' aria-disabled="true"' : '') + '>'
      + '<span class="row__icon">' + icono('person') + '</span><span class="row__main"><span class="row__title row__title--strong">' + titulo + '</span>'
      + '<span class="row__subtitle">' + texto + '</span></span><span class="row__chevron">' + icono('chevron-right') + '</span></button></div>';
  }
  function poner(id, html) {
    var m = $(id);
    if (m && pintarEn(id, html)) m.hidden = !html;
  }
  function pintarMontajes() {
    var error = errorEntrada ? aviso('error', errorEntrada) : '';
    var entrada = entrando ? 'Abriendo Google…' : 'Entrar con Google';
    if (!usuario) {
      poner('montajeCuentaReserva', fila('entrar', entrada, 'Opcional: llenamos tus datos y la cita queda en tu cuenta.') + error);
      poner('montajeCuentaMisCitas', fila('entrar', entrada, 'Ve todas tus citas sin buscarlas por teléfono.') + error);
      return;
    }
    var correo = esc(usuario.correo);
    poner('montajeCuentaReserva', '<div class="list cuenta-montaje"><p class="row row--icon"><span class="row__icon">' + icono('person') + '</span><span class="row__main">'
      + '<span class="row__title row__title--strong">Reservas con tu cuenta</span><span class="row__subtitle">' + correo + '</span>'
      + (datos && datos.nuevo ? '<span class="row__subtitle">Al confirmar con un WhatsApp de 10 dígitos, lo guardamos en tu cuenta.</span>' : '')
      + '</span></p></div>');
    poner('montajeCuentaMisCitas', fila('ver', 'Ver Mi cuenta', 'Tus próximas citas y tu historial'));
  }

  /* ── Autorrelleno de la reserva ── */
  function enConfirmar() {
    var hojaReserva = $('bookingOverlay'), paso = $('bview-3'), listo = $('bSuccess');
    return !!(hojaReserva && paso && !hojaReserva.hidden && !paso.hidden && listo && listo.hidden);
  }
  /* Solo se escribe en los campos que el cliente no tocó */
  function escribir(id, valor) {
    var i = $(id);
    if (!i || !valor || i.dataset.propio) return;
    i.value = valor;
  }
  function rellenar() {
    pintarMontajes();
    if (!usuario) return;
    pedir(false).then(function (d) {
      var enviar = $('bSubmitBtn');
      if (!d || !enConfirmar() || (enviar && enviar.classList.contains('is-loading'))) return;
      var guardado = $('bClientReturn'), nuevo = $('bClientNew');
      // Una cuenta sin WhatsApp lo escribe: lo guardado en el navegador puede ser de otra persona
      escribir('b-nombre', d.perfil ? d.perfil.nombre : String(usuario.nombre || '').slice(0, 80));
      if (d.perfil) escribir('b-telefono', telBonito(d.perfil.whatsapp));
      guardado.hidden = true;
      nuevo.hidden = false;
      [['bNombreField', 'b-nombre', 'b-nombre-error'], ['bTelField', 'b-telefono', 'b-telefono-error']].forEach(function (c) {
        if ($(c[1]).value && typeof window.bErrorCampo === 'function') window.bErrorCampo(c[0], c[1], c[2], false);
      });
    });
  }
  function vaciarReserva() {
    var confirmada = $('bSuccess') && !$('bSuccess').hidden && !$('bview-3').hidden && !$('bookingOverlay').hidden;
    if (confirmada) window.closeBooking();
    ['b-nombre', 'b-telefono'].forEach(function (id) {
      var i = $(id);
      if (!i) return;
      i.value = '';
      delete i.dataset.propio;
    });
    ['bRetNombre', 'bRetTel', 'bRetInitial', 'bSuccessSub', 'bSuccessDetails', 'mcCardFecha', 'mcCardHora', 'mcCardCode', 'mcSerie'].forEach(function (id) {
      if ($(id)) $(id).textContent = '';
    });
    if ($('bClientReturn') && $('bClientNew')) { $('bClientReturn').hidden = true; $('bClientNew').hidden = false; }
  }
  ['b-nombre', 'b-telefono'].forEach(function (id) {
    var i = $(id);
    if (i) i.addEventListener('input', function () { if (i.value) i.dataset.propio = '1'; else delete i.dataset.propio; });
  });
  if ($('bview-3')) new MutationObserver(function () { if (enConfirmar()) rellenar(); }).observe($('bview-3'), { attributes: true, attributeFilter: ['hidden'] });

  /* Primera reserva de una cuenta sin WhatsApp: el de la reserva queda guardado */
  document.addEventListener('nexo:reserva', function (e) {
    var d = e.detail || {};
    // La reserva ya quedó: lo que se escriba en la próxima vuelve a empezar
    ['b-nombre', 'b-telefono'].forEach(function (id) { if ($(id)) delete $(id).dataset.propio; });
    if (!usuario) return;
    // Solo vale lo escrito en el formulario, no la tarjeta guardada en el navegador
    var escrito = !!($('bClientReturn') && $('bClientReturn').hidden);
    pedir(false).then(function (cuenta) {
      if (!cuenta) return null;
      var tel = digitos(d.telefono);
      var guardar = escrito && cuenta.nuevo && d.nombre && tel.length >= 10 && tel.length <= 15
        ? pedirApi('/api/cuenta', 'PUT', { nombre: String(d.nombre).slice(0, 80), whatsapp: tel })
        : Promise.resolve();
      return guardar.then(function () { huboCambio(); return pedir(true); });
    }).catch(function () { /* la cita ya quedó; el WhatsApp se pide en Mi cuenta */ });
  });

  /* ── Clics ── */
  $('cuentaCerrar').addEventListener('click', cerrar);
  $('cuentaScrim').addEventListener('click', cerrar);
  $('cuentaEntrar').addEventListener('click', function () { entrar({ a: 'cuenta' }); });
  $('cuentaReintentar').addEventListener('click', function () { nota = null; pedir(true); });
  $('cuentaReservar').addEventListener('click', function () { cerrar(); window.openBooking(); });
  $('cuentaSalir').addEventListener('click', salir);
  $('cuentaSalirFallo').addEventListener('click', salir);
  $('cuentaPerfilSalir').addEventListener('click', salir);
  $('cuentaPerfilCancelar').addEventListener('click', function () { editando = false; nota = null; pintar(); $('cuentaSaludo').focus(); });
  $('cuentaPerfil').addEventListener('submit', guardarPerfil);
  $('cuentaBorrar').addEventListener('click', preguntarBorrar);
  $('cuentaPerfilBorrar').addEventListener('click', preguntarBorrar);
  $('cuentaAlertaNo').addEventListener('click', function () { cerrarAlerta(); });
  $('cuentaAlertaSi').addEventListener('click', function () { if (alerta && !alerta.ocupada) alerta.confirmar(); });
  $('cuentaPrincipal').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-accion]');
    if (!b) return;
    if (b.dataset.accion === 'cancelar') preguntarCancelar(b.dataset.clave);
    else if (b.dataset.accion === 'editar') { editando = true; nota = null; pintar(); $('cuentaPerfilTitulo').focus(); }
    else if (b.dataset.accion === 'ver-todo') { verTodo = true; pintar(); $('cuentaHistorialTitulo').focus({ preventScroll: true }); }
  });
  if ($('montajeCuentaReserva')) $('montajeCuentaReserva').addEventListener('click', function (e) {
    if (e.target.closest('[data-accion="entrar"]')) entrar(reservaElegida());
  });
  if ($('montajeCuentaMisCitas')) $('montajeCuentaMisCitas').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-accion]');
    if (!b) return;
    if (b.dataset.accion === 'entrar') entrar({ a: 'cuenta' });
    abrir();
  });
  // En captura: Esc cierra primero lo de la cuenta y la página no hace nada más
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !abierta()) return;
    e.stopPropagation();
    if (alerta) cerrarAlerta(); else cerrar();
  }, true);
  // Una hoja abierta mucho rato: el botón de cancelar se va en la última hora
  setInterval(function () { if (abierta() && !alerta && vista() === 'principal') pintarPrincipal(); }, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && abierta() && usuario && !alerta && !editando) pedir(true); });

  /* ── Arranque ── */
  // Solo aquí «sin usuario» es la respuesta de Google, no una espera agotada
  S.alCambiar(function (u) {
    var ultima = ultimaCuenta();
    if (!u && !usuario && ultima) {
      olvidar(ultima, null); ultimaCuenta(null);
      // La tarjeta de «cliente guardado» ya no tiene datos detrás: se vuelve al formulario
      if (typeof window.getSavedClient === 'function' && !window.getSavedClient() && $('bClientReturn') && !$('bClientReturn').hidden) vaciarReserva();
    }
    cambiarUsuario(u);
  });
  pintar();
  S.listo.then(function () {
    restaurando = false;
    cambiarUsuario(S.usuario());
    pintar();
    volverDeGoogle();
  });
})();
