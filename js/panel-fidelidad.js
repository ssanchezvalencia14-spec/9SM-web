/* Panel: sello al completar, canje de premios y porcentajes del sorteo
 * (tarea 3).
 *
 * Dueña: tarea 3 (ola 1). Contrato: docs/contratos.md › Panel y
 * api/fidelidad.js. El panel avisa con el evento «nexo:cita-completada»
 * ({ detail: { clave, cita } }) cuando una cita queda completada y pagada.
 *
 * Lo que usa de panel-barbero.html: auth, allAppointments, currentBarber,
 * hasAdminRights, escHtml, formatCOP, servicePrice. Lo que el panel llama de
 * aquí: NexoFidelidad.abrirPago, .alCargarCitas, .abrirPorcentajes, .insignias.
 *
 * Todo lo que decide (sello, sorteo, canje) lo hace el servidor; aquí solo se
 * pide y se muestra. Si el sello no se pudo pedir (sin red, panel cerrado), el
 * barrido de alCargarCitas lo vuelve a pedir: sellar es idempotente.
 */
(function() {
  'use strict';

  var PREMIOS = { descuento5: 'Descuento del 5 %', descuento10: 'Descuento del 10 %', mascarilla: 'Mascarilla gratis', corteGratis: 'Corte gratis' };
  var DESCUENTO = { descuento5: 5, descuento10: 10 };
  var SELLOS_POR_TARJETA = 10;
  var BARRIDO_DIAS = 30;                 // citas completadas recientes que se revisan
  var enCurso = {};                      // clave → promesa de sellar en esta sesión

  /* «const auth» del panel no cuelga de window, pero se ve desde aquí */
  function sesionPanel() { return (typeof auth !== 'undefined' && auth) ? auth.currentUser : null; }
  function nombrePremio(t) { return PREMIOS[t] || t; }
  function esc(s) { return window.escHtml ? window.escHtml(s) : String(s == null ? '' : s); }
  function fechaCorta(ms) {
    return new Date(ms).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' });
  }

  /* POST a api/fidelidad con la sesión del panel */
  function llamar(accion, datos) {
    var u = sesionPanel();
    if (!u) return Promise.reject(Object.assign(new Error('Sin sesión'), { codigo: 401 }));
    return u.getIdToken().then(function(tok) {
      return fetch('/api/fidelidad', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
        body: JSON.stringify(Object.assign({ accion: accion }, datos || {}))
      });
    }).then(function(r) {
      return r.json().catch(function() { return {}; }).then(function(j) {
        if (!r.ok) throw Object.assign(new Error(j.error || 'No se pudo completar'), { codigo: r.status });
        return j;
      });
    });
  }

  /* ── Aviso flotante (resultado del sello) ── */
  function avisar(html, tipo, ms) {
    var caja = document.getElementById('fidAviso');
    if (!caja) {
      caja = document.createElement('div');
      caja.id = 'fidAviso';
      caja.className = 'fid-aviso';
      caja.setAttribute('role', 'status');
      caja.setAttribute('aria-live', 'polite');
      document.body.appendChild(caja);
    }
    var icono = tipo === 'error' ? 'i-alert' : 'i-check-circle';
    caja.innerHTML = '<div class="notice notice--' + (tipo || 'success') + '"><svg class="icon" aria-hidden="true"><use href="#' + icono + '"/></svg>'
      + '<div class="notice__body">' + html + '</div>'
      + '<button class="icon-btn" type="button" aria-label="Cerrar aviso" onclick="NexoFidelidad.cerrarAviso()"><svg class="icon" aria-hidden="true"><use href="#i-xmark"/></svg></button></div>';
    caja.hidden = false;
    clearTimeout(avisar.t);
    avisar.t = setTimeout(cerrarAviso, ms || 8000);
  }
  function cerrarAviso() { var c = document.getElementById('fidAviso'); if (c) c.hidden = true; }

  /* ── Sello al completar ──
     pedirSello guarda la petición por cita: el barrido y el evento de
     completar comparten la misma respuesta, así el aviso sale una vez y con
     el resultado real aunque el barrido haya llegado antes. */
  function pedirSello(clave) {
    if (enCurso[clave]) return enCurso[clave];
    var intentar = function(n) {
      return llamar('sellar', { clave: clave }).catch(function(e) {
        // 409: la cita no está completada; 401/403/404: no hay nada que reintentar
        if (e.codigo && e.codigo < 500) throw e;
        if (n >= 2) throw e;
        return new Promise(function(ok) { setTimeout(ok, 1500 * (n + 1)); }).then(function() { return intentar(n + 1); });
      });
    };
    enCurso[clave] = intentar(0).catch(function(e) {
      if (!(e.codigo && e.codigo < 500)) delete enCurso[clave];   // sin red: el barrido lo reintenta
      throw e;
    });
    return enCurso[clave];
  }

  function mostrarSello(r, cita) {
    var quien = esc(String(cita.nombre || '').trim().split(/\s+/)[0] || 'El cliente');
    if (r.sinSello === 'corteGratis') {
      avisar('<strong>Corte gratis usado.</strong> Esta cita no suma sello.', 'info');
    } else if (r.sello && !r.yaEstaba) {
      var txt = '<strong>' + quien + ' sumó un sello:</strong> ' + r.sello.numero + ' de ' + SELLOS_POR_TARJETA + '.';
      if (r.premio) txt += '<br>Ganó <strong>' + esc(nombrePremio(r.premio.tipo)) + '</strong> para su próxima cita (vence el ' + fechaCorta(r.premio.vence) + ').';
      if (r.sello.numero === SELLOS_POR_TARJETA) txt += '<br>Completó la tarjeta: empieza una nueva.';
      avisar(txt, 'success', r.premio ? 15000 : 8000);
    }
  }

  document.addEventListener('nexo:cita-completada', function(e) {
    var d = e.detail || {};
    if (!d.clave || !d.cita || !d.cita.uid) return;   // sin cuenta no hay sello
    pedirSello(d.clave).then(function(r) { mostrarSello(r, d.cita); }, function(e) {
      if (e.codigo && e.codigo < 500) avisar('No se pudo sumar el sello: ' + esc(e.message), 'error');
      else avisar('No se pudo sumar el sello ahora. Se pide otra vez solo al volver la conexión.', 'warning');
    });
  });

  /* Citas completadas con cuenta que todavía no tienen sello (sin red al
     completar, u otro dispositivo con una versión vieja del panel). No
     muestra nada: el aviso lo da el evento de completar. */
  function alCargarCitas(citas) {
    if (!sesionPanel()) return;
    var desde = new Date(Date.now() - BARRIDO_DIAS * 864e5).toISOString().slice(0, 10);
    var pendientes = (citas || []).filter(function(a) {
      return a && a.status === 'done' && a.uid && !a.sello && a.date >= desde && !enCurso[a._key];
    }).slice(0, 10);
    pendientes.reduce(function(p, a) {
      return p.then(function() { return pedirSello(a._key).catch(function() {}); });
    }, Promise.resolve());
  }

  /* ── Premios en la hoja de pago ── */
  var pago = null;   // { clave, cita, completar }

  function botonesPago(activos) {
    ['payEfectivo', 'payTransferencia'].forEach(function(id) {
      var b = document.getElementById(id);
      if (!b) return;
      b.disabled = !activos;
      if (activos) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true');
    });
  }

  function pintarPremios(html) {
    var caja = document.getElementById('payPremios');
    if (!caja) return;
    caja.innerHTML = html || '';
    caja.hidden = !html;
  }

  function filaUsado(p) {
    return '<p class="fid-premios__titulo">Premio de esta cita</p>'
      + '<p class="fid-premio fid-premio--usado"><svg class="icon" aria-hidden="true"><use href="#i-check-circle"/></svg>'
      + '<span><strong>' + esc(nombrePremio(p.tipo)) + '</strong> usado</span></p>';
  }

  /* Valor sugerido con el premio: descuento sobre el precio de lista, corte
     gratis en 0. Sirve al usarlo y al reabrir la hoja con el premio ya puesto. */
  function sugerirMonto(cita, tipo) {
    var monto = document.getElementById('payMonto');
    if (!monto || !cita) return;
    if (Number(cita.paidAmount) > 0) return;   // ya se registró un valor: se respeta
    var lista = window.servicePrice ? window.servicePrice(cita.service, cita.barber) : 0;
    if (tipo === 'corteGratis') monto.value = 0;
    else if (DESCUENTO[tipo] && lista) monto.value = Math.round(lista * (100 - DESCUENTO[tipo]) / 100);
  }

  function abrirPago(clave, cita, completar) {
    pago = { clave: clave, cita: cita, completar: !!completar };
    botonesPago(true);
    if (!cita || !cita.uid) { pintarPremios(''); return; }
    if (cita.premio) { pintarPremios(filaUsado(cita.premio)); sugerirMonto(cita, cita.premio.tipo); return; }
    if (!completar) { pintarPremios(''); return; }
    pintarPremios('<p class="fid-premios__titulo">Premios del cliente</p><p class="fid-premios__nota">Buscando premios…</p>');
    var yo = pago;
    llamar('premios', { clave: clave }).then(function(r) {
      if (pago !== yo) return;
      if (r.premioCita) { yo.cita.premio = r.premioCita; pintarPremios(filaUsado(r.premioCita)); sugerirMonto(yo.cita, r.premioCita.tipo); return; }
      if (!r.premios || !r.premios.length) { pintarPremios(''); return; }
      pintarPremios('<p class="fid-premios__titulo">Premios de ' + esc(r.cliente && r.cliente.nombre || 'el cliente') + '</p>'
        + '<p class="fid-premios__nota">Uno por cita. Úsalo antes de elegir cómo pagó.</p>'
        + r.premios.map(function(p) {
          return '<div class="fid-premio"><span><strong>' + esc(nombrePremio(p.tipo)) + '</strong><small>Vence el ' + fechaCorta(p.vence) + '</small></span>'
            + '<button class="btn btn--tinted btn--small" type="button" data-premio="' + esc(p.id) + '" data-tipo="' + esc(p.tipo) + '">Usar</button></div>';
        }).join('')
        + '<p class="fid-premios__error" role="alert" hidden></p>');
    }).catch(function() {
      if (pago !== yo) return;
      pintarPremios('<p class="fid-premios__nota">No se pudieron cargar los premios del cliente.</p>');
    });
  }

  function usarPremio(boton) {
    if (!pago) return;
    var yo = pago, id = boton.getAttribute('data-premio'), tipo = boton.getAttribute('data-tipo');
    var caja = document.getElementById('payPremios');
    caja.querySelectorAll('button[data-premio]').forEach(function(b) { b.disabled = true; });
    boton.classList.add('is-loading'); boton.innerHTML = '<span class="spinner"></span>Usando…';
    botonesPago(false);
    llamar('canjear', { clave: yo.clave, premio: id }).then(function(r) {
      if (pago !== yo) return;
      yo.cita.premio = r.premio;
      pintarPremios(filaUsado(r.premio));
      sugerirMonto(yo.cita, r.premio.tipo);
      botonesPago(true);
      // El botón «Usar» ya no existe: el foco pasa al siguiente paso
      var sig = document.getElementById('payEfectivo');
      if (sig) sig.focus();
    }).catch(function(e) {
      if (pago !== yo) return;
      botonesPago(true);
      caja.querySelectorAll('button[data-premio]').forEach(function(b) { b.disabled = false; });
      boton.classList.remove('is-loading'); boton.textContent = 'Usar';
      boton.focus();
      var err = caja.querySelector('.fid-premios__error');
      if (err) { err.textContent = e.message || 'No se pudo usar el premio'; err.hidden = false; }
    });
  }

  document.addEventListener('click', function(e) {
    var b = e.target.closest && e.target.closest('#payPremios button[data-premio]');
    if (b && !b.disabled) usarPremio(b);
  });

  /* ── Insignias de la fila de una cita ── */
  function insignias(a) {
    var h = '';
    if (a && a.premio && a.premio.tipo) {
      h += '<span class="badge badge--neutral"><svg class="icon" aria-hidden="true"><use href="#i-star"/></svg>' + esc(nombrePremio(a.premio.tipo)) + '</span>';
    }
    if (a && a.status === 'done' && a.sello && a.sello.numero) {
      h += '<span class="badge badge--neutral"><svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>Sello ' + esc(a.sello.numero) + '/' + SELLOS_POR_TARJETA + '</span>';
    }
    return h;
  }

  /* ── Porcentajes del sorteo (solo administrador) ── */
  var SORTEOS = [['sello5', 'Sello 5'], ['sello10', 'Sello 10']];

  function abrirPorcentajes() {
    var vista = document.getElementById('fidelidadView');
    if (!vista) return;
    var form = document.getElementById('fidForm');
    form.hidden = true;
    estado('Cargando…', '');
    llamar('porcentajes').then(function(r) {
      pintarFormulario(r.config);
      form.hidden = false;
      estado('', '');
    }).catch(function(e) { estado(e.message || 'No se pudieron cargar los porcentajes', 'err'); });
  }

  function pintarFormulario(cfg) {
    var host = document.getElementById('fidSorteos');
    host.innerHTML = SORTEOS.map(function(s) {
      var tabla = (cfg.sorteos && cfg.sorteos[s[0]]) || {};
      return '<fieldset class="fid-sorteo" data-sorteo="' + s[0] + '"><legend class="list-header fid-sorteo__titulo">' + s[1] + '</legend><div class="card">'
        + Object.keys(PREMIOS).map(function(t) {
          var id = 'fid-' + s[0] + '-' + t;
          return '<div class="fid-fila"><label for="' + id + '">' + PREMIOS[t] + '</label>'
            + '<div class="field__control fid-fila__control"><input class="field__input" type="number" inputmode="numeric" min="0" max="100" step="1" id="' + id + '" data-tipo="' + t + '" value="' + (Number(tabla[t]) || 0) + '"><span class="field__suffix">%</span></div></div>';
        }).join('')
        + '<p class="fid-suma" aria-live="polite"></p></div></fieldset>';
    }).join('');
    document.getElementById('fidVence').value = cfg.venceDias || 60;
    var quien = cfg.actualizadoPor && cfg.actualizadoPor !== 'inicial'
      ? 'Último cambio: ' + new Date(cfg.actualizado).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' })
      : 'Son los porcentajes con los que arrancó la barbería.';
    document.getElementById('fidActualizado').textContent = quien;
    sumas();
  }

  function leerFormulario() {
    var cfg = { sorteos: {}, venceDias: parseInt(document.getElementById('fidVence').value, 10) };
    document.querySelectorAll('#fidSorteos [data-sorteo]').forEach(function(fs) {
      var t = {};
      fs.querySelectorAll('input[data-tipo]').forEach(function(i) {
        var v = i.value.trim() === '' ? 0 : Number(i.value);
        t[i.getAttribute('data-tipo')] = v;
      });
      cfg.sorteos[fs.getAttribute('data-sorteo')] = t;
    });
    return cfg;
  }

  /* Suma en vivo de cada sorteo: debe dar 100 */
  function sumas() {
    var bien = true;
    document.querySelectorAll('#fidSorteos [data-sorteo]').forEach(function(fs) {
      var suma = 0, valido = true;
      fs.querySelectorAll('input[data-tipo]').forEach(function(i) {
        var v = i.value.trim() === '' ? 0 : Number(i.value);
        var ok = Number.isInteger(v) && v >= 0 && v <= 100;
        i.closest('.fid-fila').classList.toggle('field--error', !ok);
        if (!ok) valido = false;
        suma += ok ? v : 0;
      });
      var p = fs.querySelector('.fid-suma');
      var cuadra = valido && suma === 100;
      if (!cuadra) bien = false;
      p.className = 'fid-suma status-inline ' + (cuadra ? 'status-inline--success' : 'status-inline--error');
      p.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#' + (cuadra ? 'i-check-circle' : 'i-alert') + '"/></svg>'
        + (valido ? 'Suman ' + suma + ' %' + (cuadra ? '' : ': deben sumar 100') : 'Usa números enteros de 0 a 100');
    });
    var dias = parseInt(document.getElementById('fidVence').value, 10);
    var diasOk = dias >= 1 && dias <= 365;
    document.getElementById('fidVenceField').classList.toggle('field--error', !diasOk);
    var btn = document.getElementById('fidGuardar');
    if (btn) btn.disabled = !(bien && diasOk);
    return bien && diasOk;
  }

  function guardarPorcentajes() {
    if (!sumas()) { estado('Revisa los valores marcados', 'err'); return; }
    var btn = document.getElementById('fidGuardar');
    btn.disabled = true;
    estado('Guardando…', '');
    llamar('porcentajes', { config: leerFormulario() }).then(function(r) {
      pintarFormulario(r.config);
      estado('Guardado. Los próximos sorteos usan estos porcentajes.', 'ok');
    }).catch(function(e) {
      estado(e.message || 'No se pudo guardar', 'err');
      sumas();
    });
  }

  function estado(texto, cls) {
    var el = document.getElementById('fidMsg');
    if (!el) return;
    if (window.pintarEstado) window.pintarEstado(el, texto, cls);
    else { el.textContent = texto; el.hidden = !texto; }
  }

  document.addEventListener('input', function(e) {
    if (e.target.closest && e.target.closest('#fidelidadView')) sumas();
  });

  /* ── Acceso al panel de los barberos (P08, Personalizar web) ──
     El servidor decide; aquí solo se muestra el estado y se pide confirmar
     con la fecha en que se creó la cuenta (si no cuadra, alguien pudo
     registrar el correo del barbero antes que la barbería). */
  var ESTADOS = {
    activo: ['badge--done', 'i-check', 'Con acceso'],
    sinAcceso: ['badge--pending', 'i-clock', 'Sin acceso'],
    sinCuenta: ['badge--blocked', 'i-alert', 'Falta su cuenta en Firebase'],
    noValida: ['badge--cancelled', 'i-alert', 'La cuenta no es de correo y clave']
  };
  var accesoFilas = [];

  function accesoCargar() {
    var host = document.getElementById('accesoLista');
    if (!host) return;
    host.innerHTML = '<li class="row"><span class="row__main"><span class="row__title t-secondary">Revisando…</span></span></li>';
    llamar('personal').then(function(r) {
      accesoFilas = r.barberos || [];
      if (!accesoFilas.length) { host.innerHTML = '<li class="row"><span class="row__main"><span class="row__title t-secondary">Ningún barbero tiene correo de acceso.</span></span></li>'; return; }
      host.innerHTML = accesoFilas.map(function(b) {
        var e = ESTADOS[b.estado] || ESTADOS.sinCuenta;
        var accion = b.estado === 'sinAcceso'
          ? '<button class="btn btn--tinted btn--small" type="button" data-acceso="' + esc(b.id) + '">Dar acceso</button>' : '';
        return '<li class="row fid-acceso" data-acceso-fila="' + esc(b.id) + '"><span class="row__main"><span class="row__title">' + esc(b.nombre) + '</span>'
          + '<span class="row__subtitle">' + esc(b.correo) + '</span></span>'
          + '<span class="fid-acceso__lado"><span class="badge ' + e[0] + '"><svg class="icon" aria-hidden="true"><use href="#' + e[1] + '"/></svg>' + e[2] + '</span>' + accion + '</span></li>';
      }).join('');
    }).catch(function(e) {
      host.innerHTML = '<li class="row"><span class="row__main"><span class="row__title t-secondary">' + esc(e.message || 'No se pudo revisar el acceso') + '</span></span></li>';
    });
  }

  function accesoDar(id) {
    var b = accesoFilas.find(function(x) { return x.id === id; });
    if (!b || !window.alertaPedir) return;
    var creada = b.creada ? new Date(b.creada).toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Bogota' }) : 'en fecha desconocida';
    window.alertaPedir({
      titulo: '¿Dar acceso al panel a ' + b.nombre + '?',
      texto: 'La cuenta ' + b.correo + ' se creó el ' + creada + '. Confírmalo solo si la creó la barbería. Entra como barbero, sin permisos de administrador.',
      si: 'Dar acceso', no: 'Cancelar', normal: true,
      alConfirmar: function() {
        llamar('personal', { dar: id }).then(accesoCargar).catch(function(e) {
          window.alertaPedir({ titulo: 'No se pudo dar acceso', texto: e.message || '', si: 'Reintentar', no: 'Cerrar', normal: true, alConfirmar: function() { accesoDar(id); } });
        });
      }
    });
  }

  document.addEventListener('click', function(e) {
    var b = e.target.closest && e.target.closest('#accesoLista button[data-acceso]');
    if (b) accesoDar(b.getAttribute('data-acceso'));
  });

  window.NexoFidelidad = {
    accesoCargar: accesoCargar,
    abrirPago: abrirPago,
    alCargarCitas: alCargarCitas,
    abrirPorcentajes: abrirPorcentajes,
    guardarPorcentajes: guardarPorcentajes,
    insignias: insignias,
    cerrarAviso: cerrarAviso
  };
})();
