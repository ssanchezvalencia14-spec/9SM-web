/* Tarjeta negra y premios en Mi cuenta (tarea 4).
 *
 * Dueña: tarea 4 (ola 2). Solo esta tarea escribe aquí y en css/fidelidad.css.
 * Contrato: docs/contratos.md › Web. Lee cuentas/{uid}/tarjeta y premios (solo
 * lectura: los escribe el servidor) y pinta en #cuentaTarjeta y #cuentaPremios,
 * que crea js/cuenta.js. Diseño: docs/muestra/mi-cuenta.html.
 *
 * La hora es la del servidor (.info/serverTimeOffset): un celular con la fecha
 * corrida no da por vencido ni por vigente lo que el panel ve distinto.
 *
 * Dos cosas que la base todavía no dice y aquí se calculan como en api/fidelidad:
 *   - un premio «disponible» cuya fecha pasó está vencido;
 *   - un premio «canjeado» en una cita cancelada sin pagar vuelve a servir (el
 *     servidor lo devuelve cuando el panel lista o canjea premios).
 */
(function () {
  'use strict';
  var S = window.Nexo && window.Nexo.sesion;
  if (!S) return;
  window.Nexo.cargarCss('css/fidelidad.css');

  var ESPERA = 12000;                 // sin respuesta en este tiempo se avisa
  var TOTAL = 10, SORTEOS = [5, 10];  // los mismos de api/_modelo.js
  var NOMBRES = { descuento5: 'Descuento del 5 %', descuento10: 'Descuento del 10 %', mascarilla: 'Mascarilla gratis', corteGratis: 'Corte gratis' };
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  var lectura = null;   // lo que se está leyendo de una cuenta; null = nada en pantalla
  var brillo = null;    // animación de la tarjeta puesta en pantalla

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function icono(n) { return '<svg class="icon" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }

  /* ── Fechas: hora del servidor, en Colombia ── */
  function ahora() { return Date.now() + ((lectura && lectura.desfase) || 0); }
  function diaColombia(ms) { return Math.floor((ms - 5 * 3600e3) / 86400000); }
  function fechaDia(dia) {
    var d = new Date(dia * 86400000);
    var txt = d.getUTCDate() + ' de ' + MESES[d.getUTCMonth()];
    if (d.getUTCFullYear() !== new Date(diaColombia(ahora()) * 86400000).getUTCFullYear()) txt += ' de ' + d.getUTCFullYear();
    return txt;
  }
  function fecha(ms) { return fechaDia(diaColombia(ms)); }
  function vencimiento(ms) {
    var faltan = diaColombia(ms) - diaColombia(ahora());
    if (faltan <= 0) return 'Vence hoy';
    if (faltan === 1) return 'Vence mañana, ' + fecha(ms);
    return 'Vence el ' + fecha(ms) + ' (en ' + faltan + ' días)';
  }

  /* ── Tarjeta ── */
  function sellosDe(t) {
    var n = t && Number(t.sellos);
    return n > 0 ? Math.min(TOTAL, Math.floor(n)) : 0;
  }
  function textoTarjeta(n, ciclo) {
    var sorteo = SORTEOS.filter(function (s) { return s > n; })[0];
    var texto = n + ' de ' + TOTAL + ' sellos.';
    if (!sorteo) return texto + ' Tarjeta completa.';
    if (n === 0 && ciclo > 1) texto = 'Completaste tu tarjeta y empezó una nueva. ' + texto;
    return texto + ' Con ' + (sorteo - n) + ' más juegas por un premio.';
  }
  function pintarTarjeta(t) {
    var caja = $('cuentaTarjeta');
    var tarjeta = caja.querySelector('.fid-tarjeta');
    if (!tarjeta) {
      caja.innerHTML = '<section class="fid-tarjeta">'
        + '<h4 class="fid-tarjeta__nombre">Tarjeta 9SM NEXO</h4>'
        + '<ol class="fid-sellos" aria-hidden="true"></ol>'
        + '<p class="fid-tarjeta__texto"></p>'
        + '<p class="fid-tarjeta__nota">Los círculos 5 y 10 son de premio.</p></section>';
      tarjeta = caja.querySelector('.fid-tarjeta');
      animar(tarjeta);
    }
    caja.hidden = false;
    var n = sellosDe(t), ciclo = (t && Number(t.ciclo)) || 1;
    if (tarjeta.dataset.estado === n + '/' + ciclo) return;
    tarjeta.dataset.estado = n + '/' + ciclo;
    tarjeta.setAttribute('aria-label', 'Tarjeta de fidelidad: ' + n + ' de ' + TOTAL + ' sellos');
    var html = '';
    for (var i = 1; i <= TOTAL; i++) {
      var premio = SORTEOS.indexOf(i) >= 0, lleno = i <= n;
      html += '<li class="fid-sello' + (lleno ? ' fid-sello--lleno' : '') + (premio ? ' fid-sello--premio' : '') + '">'
        + (lleno ? icono('check') : premio ? '<span>Premio</span>' : i) + '</li>';
    }
    tarjeta.querySelector('.fid-sellos').innerHTML = html;
    tarjeta.querySelector('.fid-tarjeta__texto').textContent = textoTarjeta(n, ciclo);
  }

  /* El brillo sigue el dedo o el cursor; sin tocarla, pasa despacio sola. Quieta
     si el equipo pide menos movimiento, y sin gastar nada cuando no se ve. */
  function animar(t) {
    soltarBrillo();
    var quieta = window.matchMedia('(prefers-reduced-motion: reduce)');
    var cuadro = 0, tocando = false, aLaVista = false;
    function poner(x, y, inclinar) {
      t.style.setProperty('--x', (x * 100).toFixed(1) + '%');
      t.style.setProperty('--y', (y * 100).toFixed(1) + '%');
      t.style.setProperty('--rx', ((0.5 - y) * inclinar).toFixed(2) + 'deg');
      t.style.setProperty('--ry', ((x - 0.5) * inclinar).toFixed(2) + 'deg');
    }
    function paso(ms) {
      t.style.setProperty('--giro', ((ms / 18) % 360).toFixed(1) + 'deg');
      if (!tocando) poner(0.5 + Math.sin(ms / 1600) * 0.55, 0.35, 0);
      cuadro = requestAnimationFrame(paso);
    }
    function revisar() {
      var debe = aLaVista && !quieta.matches;
      if (debe && !cuadro) cuadro = requestAnimationFrame(paso);
      else if (!debe && cuadro) { cancelAnimationFrame(cuadro); cuadro = 0; }
      if (quieta.matches) { tocando = false; t.removeAttribute('style'); }
    }
    function mover(e) {
      if (quieta.matches) return;
      var r = t.getBoundingClientRect();
      tocando = true;
      poner(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)), 12);
    }
    function soltar() { tocando = false; }
    t.addEventListener('pointermove', mover);
    t.addEventListener('pointerdown', mover);
    ['pointerleave', 'pointerup', 'pointercancel'].forEach(function (n) { t.addEventListener(n, soltar); });
    var mirador = new IntersectionObserver(function (cambios) { aLaVista = cambios[cambios.length - 1].isIntersecting; revisar(); });
    mirador.observe(t);
    quieta.addEventListener('change', revisar);
    brillo = function () {
      mirador.disconnect();
      quieta.removeEventListener('change', revisar);
      cancelAnimationFrame(cuadro);
    };
  }
  function soltarBrillo() { if (brillo) brillo(); brillo = null; }

  /* ── Premios ── */
  /* Cómo está hoy cada premio: disponibles (el que vence antes, primero) y los
     que ya no sirven (el más reciente, primero) */
  function repartir(premios, citas) {
    var hora = ahora(), sirven = [], pasados = [];
    Object.keys(premios || {}).forEach(function (id) {
      var p = premios[id];
      if (!p) return;
      var estado = p.estado, devuelto = false;
      var cita = estado === 'canjeado' && p.citaCanje ? citas[p.citaCanje] : null;
      if (cita && cita.status === 'cancelled' && !cita.paidAt) { estado = 'disponible'; devuelto = true; }
      if (estado === 'disponible' && !(p.vence > hora)) estado = 'vencido';
      if (estado !== 'disponible' && estado !== 'canjeado' && estado !== 'vencido') return;
      (estado === 'disponible' ? sirven : pasados).push({ p: p, estado: estado, devuelto: devuelto });
    });
    sirven.sort(function (a, b) { return a.p.vence - b.p.vence; });
    pasados.sort(function (a, b) { return (b.p.creado || 0) - (a.p.creado || 0); });
    return { sirven: sirven, pasados: pasados };
  }
  function filaPremio(x) {
    var p = x.p, marca, detalle;
    if (x.estado === 'disponible') {
      marca = ['confirmed', 'check-circle', 'Disponible'];
      detalle = vencimiento(p.vence) + ' · muéstralo al barbero';
      if (x.devuelto) detalle = 'La cita donde lo usaste se canceló: puedes usarlo otra vez. ' + detalle;
    } else if (x.estado === 'canjeado') {
      marca = ['neutral', 'check', 'Usado'];
      detalle = p.canjeadoEn ? 'Lo usaste el ' + fecha(p.canjeadoEn) : 'Ya lo usaste';
    } else {
      marca = ['cancelled', 'clock', 'Vencido'];
      detalle = p.vence ? 'Venció el ' + fecha(p.vence) : 'Ya venció';
    }
    return '<li class="row fid-premio fid-premio--' + x.estado + '"><span class="row__main">'
      + '<span class="row__title' + (x.estado === 'disponible' ? ' row__title--strong' : '') + '">' + esc(NOMBRES[p.tipo] || 'Premio') + '</span>'
      + '<span class="row__subtitle">' + esc(detalle) + '</span></span>'
      + '<span class="badge badge--' + marca[0] + '">' + icono(marca[1]) + marca[2] + '</span></li>';
  }
  function pintarPremios() {
    var caja = $('cuentaPremios'), r = repartir(lectura.premios, lectura.citas || {});
    var html = '<section aria-labelledby="fidPremiosTitulo"><h4 class="list-header" id="fidPremiosTitulo">Mis premios</h4>'
      + (r.sirven.length
        ? '<ul class="list" id="fidDisponibles">' + r.sirven.map(filaPremio).join('') + '</ul>'
          + '<p class="list-footer">Se usa un premio por cita. La cita pagada con corte gratis no suma sello.</p>'
        : '<div class="list"><p class="row fid-vacio"><span class="row__main"><span class="row__title t-secondary">No tienes premios disponibles.</span>'
          + '<span class="row__subtitle">En los sellos 5 y 10 juegas por uno.</span></span></p></div>')
      + '</section>'
      + (r.pasados.length
        ? '<section class="fid-pasados" aria-labelledby="fidPasadosTitulo"><h4 class="list-header" id="fidPasadosTitulo">Usados y vencidos</h4>'
          + '<ul class="list" id="fidPasados">' + r.pasados.map(filaPremio).join('') + '</ul></section>'
        : '');
    if (lectura.htmlPremios !== html || !caja.firstChild) { lectura.htmlPremios = html; caja.innerHTML = html; }
    caja.hidden = false;
  }

  /* ── Lectura de la cuenta ── */
  function vaciar() {
    soltarBrillo();
    ['cuentaTarjeta', 'cuentaPremios'].forEach(function (id) {
      var caja = $(id);
      if (caja) { caja.innerHTML = ''; caja.hidden = true; }
    });
  }
  function dejar() {
    if (!lectura) return;
    var l = lectura;
    lectura = null;
    l.cortar();
    vaciar();
  }
  function completa(l) { return l.tarjeta !== undefined && l.premios !== undefined && l.citas !== undefined; }
  function pintar() {
    if (!lectura || !completa(lectura)) return;
    pintarTarjeta(lectura.tarjeta);
    pintarPremios();
  }
  function fallar(l) {
    if (lectura !== l) return;
    vaciar();
    l.htmlPremios = '';
    var caja = $('cuentaTarjeta');
    caja.innerHTML = '<div class="notice notice--error" role="alert">' + icono('alert') + '<div class="notice__body">'
      + 'No pudimos cargar tu tarjeta ni tus premios. Revisa tu conexión.'
      + '<br><button class="btn btn--gray" type="button" id="fidReintentar">Intentar de nuevo</button></div></div>';
    caja.hidden = false;
    $('fidReintentar').addEventListener('click', function () {
      dejar();
      leer(l.uid);
      var saludo = $('cuentaSaludo');   // el botón que se tocó ya no existe
      if (saludo) saludo.focus({ preventScroll: true });
    });
  }

  function leer(uid) {
    var db;
    var l = { uid: uid, tarjeta: undefined, premios: undefined, citas: undefined, sinCitas: false, desfase: 0, htmlPremios: '', cortes: [] };
    lectura = l;
    var reloj = setTimeout(function () {
      if (completa(l)) return;
      // Las citas dejan de esperarse; si falta lo demás se avisa, y si llega tarde se pinta
      if (l.citas === undefined) seguirSinCitas();
      if (!completa(l)) fallar(l);
    }, ESPERA);
    var minuto = setInterval(pintar, 60000);   // un premio puede vencer con la hoja abierta
    l.cortar = function () {
      clearTimeout(reloj); clearInterval(minuto);
      l.cortes.forEach(function (c) { c(); });
      l.cortes = [];
    };
    var caja = $('cuentaTarjeta');
    caja.innerHTML = '<div class="loading-block" role="status"><span class="spinner"></span>Cargando tu tarjeta…</div>';
    caja.hidden = false;

    function escuchar(ref, campo, siFalla) {
      var alDato = ref.on('value', function (s) {
        if (lectura !== l) return;   // ya salió o cambió de cuenta
        l[campo] = s.val();
        if (campo === 'citas') l.sinCitas = false;
        if (completa(l)) { clearTimeout(reloj); pintar(); }
      }, function (e) {
        if (lectura !== l) return;
        console.error('Fidelidad (' + campo + '):', e && e.message);
        l[campo] = undefined;
        siFalla();
      });
      var cortar = function () { ref.off('value', alDato); };
      l.cortes.push(cortar);
      return cortar;
    }
    // Las citas solo sirven para saber si se canceló la de un premio usado: sin ellas se muestra «Usado»
    function seguirSinCitas() {
      l.citas = {};
      l.sinCitas = true;
      if (completa(l)) { clearTimeout(reloj); pintar(); }
    }
    try {
      db = firebase.app('booking-public').database();
      var roto = function () { clearTimeout(reloj); fallar(l); };
      escuchar(db.ref('cuentas/' + uid + '/tarjeta'), 'tarjeta', roto);
      escuchar(db.ref('cuentas/' + uid + '/premios'), 'premios', roto);
      var cortarCitas;
      l.pedirCitas = function () {   // también al reabrir, si antes no se pudieron leer
        if (cortarCitas) cortarCitas();
        cortarCitas = escuchar(db.ref('bookings').orderByChild('uid').equalTo(uid), 'citas', seguirSinCitas);
      };
      l.pedirCitas();
      var horaServidor = db.ref('.info/serverTimeOffset');
      var alDesfase = horaServidor.on('value', function (s) {
        if (lectura !== l) return;
        l.desfase = Number(s.val()) || 0;
        pintar();
      });
      l.cortes.push(function () { horaServidor.off('value', alDesfase); });
    } catch (e) {
      console.error('Fidelidad:', e);
      clearTimeout(reloj);
      fallar(l);
    }
  }

  document.addEventListener('nexo:cuenta-abierta', function (e) {
    var uid = e.detail && e.detail.uid, usuario = S.usuario();
    if (!uid || !usuario || usuario.uid !== uid || !$('cuentaTarjeta') || !$('cuentaPremios')) return;
    // Si ya se está leyendo y está bien, solo se pone al día; si falló, se empieza otra vez
    if (lectura && lectura.uid === uid && completa(lectura) && $('cuentaTarjeta').querySelector('.fid-tarjeta')) {
      if (lectura.sinCitas) lectura.pedirCitas();
      return pintar();
    }
    dejar();
    leer(uid);
  });
  S.alCambiar(function (u) { if (lectura && (!u || u.uid !== lectura.uid)) dejar(); });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && lectura && $('cuentaTarjeta').querySelector('.fid-tarjeta')) pintar();
  });
})();
