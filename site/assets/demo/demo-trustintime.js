/* ==========================================================================
   Demo de TrustInTime · /demo-trustintime
   Réplica en el navegador de la app web de TrustInTime (control horario):
   fichar entrada, pausa y salida con un reloj acelerado, cuadrante semanal,
   solicitud y aprobación de ausencias e informe de jornada en PDF y CSV.
   Todo es local: no hay fetch, ni formularios que se envíen, ni almacenamiento
   persistente. El estado vive en sessionStorage y solo contiene datos
   inventados. El PDF se dibuja con window.TCDemoPDF (demo-pdf.js).
   ========================================================================== */
(function () {
  'use strict';

  var root = document.querySelector('[data-tit]');
  if (!root) return;
  var PDF = window.TCDemoPDF;
  var KEY = 'tc-demo-trustintime';

  /* ---------------- Datos inventados ---------------- */
  var COMPANY = { name: 'Tu Empresa Demo, S.L.', nif: 'DEMO-B-00000000 (ficticio)', center: 'Oficina Ceuta (demo)' };

  /* Turnos tipo, en minutos desde medianoche. */
  var SHIFTS = {
    P: { label: 'Partida', segs: [[540, 810], [1020, 1230]], pause: 0, cls: 'p' },
    M: { label: 'Mañana', segs: [[420, 930]], pause: 30, cls: 'm' },
    T: { label: 'Tarde', segs: [[810, 1320]], pause: 30, cls: 't' },
    S: { label: 'Sábado', segs: [[540, 780]], pause: 0, cls: 'm' }
  };
  /* Semana de lunes a domingo; '-' es libre. */
  var EMPLOYEES = [
    { id: 'e1', name: 'Laura Gómez Prieto', short: 'Laura', ini: 'LG', role: 'Administración', nif: 'DEMO-0001-A', week: ['P', 'P', 'P', 'P', 'P', '-', '-'], me: true },
    { id: 'e2', name: 'Daniel Ruiz Navas', short: 'Daniel', ini: 'DR', role: 'Almacén', nif: 'DEMO-0002-B', week: ['M', 'M', 'M', 'M', 'M', '-', '-'] },
    { id: 'e3', name: 'Sofía Benítez Lara', short: 'Sofía', ini: 'SB', role: 'Atención al cliente', nif: 'DEMO-0003-C', week: ['M', 'M', 'T', 'T', 'M', '-', '-'] },
    { id: 'e4', name: 'Hugo Martín Ceballos', short: 'Hugo', ini: 'HM', role: 'Reparto', nif: 'DEMO-0004-D', week: ['M', 'M', 'M', 'M', '-', 'S', '-'] },
    { id: 'e5', name: 'Nerea Castillo Vidal', short: 'Nerea', ini: 'NC', role: 'Atención al cliente', nif: 'DEMO-0005-E', week: ['T', 'T', 'M', 'M', 'T', '-', '-'] }
  ];
  var EMP = {}; EMPLOYEES.forEach(function (e) { EMP[e.id] = e; });
  var ME = EMPLOYEES[0];
  var VAC_TOTAL = 22; /* días laborables al año (30 naturales) */
  var ABS_TYPES = { vac: 'Vacaciones', ap: 'Asuntos propios', med: 'Cita médica' };

  /* ---------------- Fechas ---------------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
  function dow(d) { return (d.getDay() + 6) % 7; } /* 0 = lunes */
  function monday(d) { return addDays(d, -dow(d)); }
  var NOW = new Date();
  var TODAY_D = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate());
  var TODAY = iso(TODAY_D);
  var YEAR = TODAY_D.getFullYear();
  var DOW = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
  var DOW_L = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  var MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function fdate(s) { var d = parse(s); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); }
  function fshort(s) { var d = parse(s); return DOW[dow(d)] + ' ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1); }
  function hm(min) { min = Math.round(min); return pad(Math.floor(min / 60) % 24) + ':' + pad(min % 60); }
  function hms(sec) { sec = Math.floor(sec); return pad(Math.floor(sec / 3600)) + ':' + pad(Math.floor(sec / 60) % 60) + ':' + pad(sec % 60); }
  function dur(min) { min = Math.max(0, Math.round(min)); var h = Math.floor(min / 60), m = min % 60; return h ? h + ' h ' + pad(m) + ' min' : m + ' min'; }
  function durShort(min) { min = Math.max(0, Math.round(min)); return Math.floor(min / 60) + ' h ' + pad(min % 60); }
  function workdays(from, to) {
    var n = 0, d = parse(from), end = parse(to);
    while (d <= end) { if (dow(d) < 5) n++; d = addDays(d, 1); }
    return n;
  }
  function nextWeekday(d) { while (dow(d) > 4) d = addDays(d, 1); return d; }

  /* ---------------- Utilidades ---------------- */
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function jit(key, lo, hi) { return lo + (hash(key) % (hi - lo + 1)); }
  var ICO = {
    chev: '<svg class="tit-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
    moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
    sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>',
    stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>',
    dl: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>',
    left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
    right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>'
  };

  /* ---------------- Ausencias de partida ---------------- */
  function seedAbsences() {
    var out = [];
    var lauraA = monday(addDays(TODAY_D, -63));
    if (lauraA.getFullYear() === YEAR) out.push({ id: 'a1', emp: 'e1', type: 'vac', from: iso(lauraA), to: iso(addDays(lauraA, 4)), status: 'ok', note: 'Semana de vacaciones' });
    var lauraB = monday(addDays(TODAY_D, -150));
    if (lauraB.getFullYear() === YEAR) out.push({ id: 'a2', emp: 'e1', type: 'vac', from: iso(addDays(lauraB, 2)), to: iso(addDays(lauraB, 4)), status: 'ok', note: 'Puente' });
    var lauraC = nextWeekday(addDays(TODAY_D, -40));
    out.push({ id: 'a3', emp: 'e1', type: 'med', from: iso(lauraC), to: iso(lauraC), status: 'bad', note: 'Cambiada a otro día' });
    /* Daniel: jueves y viernes de esta semana, aprobada. */
    var mon = monday(TODAY_D);
    out.push({ id: 'a4', emp: 'e2', type: 'vac', from: iso(addDays(mon, 3)), to: iso(addDays(mon, 4)), status: 'ok', note: 'Viaje familiar' });
    /* Pendientes para que las apruebes tú. */
    var nm = addDays(mon, 7);
    out.push({ id: 'a5', emp: 'e3', type: 'vac', from: iso(nm), to: iso(addDays(nm, 1)), status: 'pend', note: 'Dos días la semana que viene' });
    var hd = nextWeekday(addDays(TODAY_D, 3));
    out.push({ id: 'a6', emp: 'e4', type: 'ap', from: iso(hd), to: iso(hd), status: 'pend', note: 'Gestión en el ayuntamiento' });
    return out;
  }

  /* ---------------- Estado (sessionStorage, solo datos de demo) ---------------- */
  var START_SEC = 8 * 3600 + 52 * 60;
  var state = {
    route: 'turnos', day: TODAY, sim: START_SEC, speed: 60, punches: [],
    abs: seedAbsences(), seq: 10, theme: 'light', done: {}, filter: 'all',
    calMonth: TODAY.slice(0, 7), weekOff: 0, rep: { period: 'week', emp: 'all' }, naSection: ''
  };
  try {
    var saved = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object' && saved.day === TODAY) { for (var k in saved) if (k in state) state[k] = saved[k]; }
  } catch (e) { /* sin estado previo */ }
  function persist() { try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* modo privado: sigue en memoria */ } }

  /* ---------------- Jornada ---------------- */
  function absenceOn(empId, date) {
    for (var i = 0; i < state.abs.length; i++) {
      var a = state.abs[i];
      if (a.emp === empId && a.status === 'ok' && a.from <= date && date <= a.to) return a;
    }
    return null;
  }
  function pendingOn(empId, date) {
    for (var i = 0; i < state.abs.length; i++) {
      var a = state.abs[i];
      if (a.emp === empId && a.status === 'pend' && a.from <= date && date <= a.to) return a;
    }
    return null;
  }
  function shiftOf(emp, date) { var c = emp.week[dow(parse(date))]; return c === '-' ? null : SHIFTS[c]; }
  function plannedMin(sh) { if (!sh) return 0; var t = 0; sh.segs.forEach(function (s) { t += s[1] - s[0]; }); return t - sh.pause; }

  /* Registro inventado y estable de un día pasado: pequeñas variaciones de
     minutos alrededor del turno, siempre iguales para la misma fecha. */
  function record(emp, date) {
    var sh = shiftOf(emp, date);
    if (!sh) return null;
    var ab = absenceOn(emp.id, date);
    if (ab) return { abs: ab };
    var segs = sh.segs.map(function (s, i) {
      var k = emp.id + date + i;
      return [s[0] + jit(k + 'a', -7, 3), s[1] + jit(k + 'b', -1, 9)];
    });
    var pause = sh.pause ? sh.pause + jit(emp.id + date + 'p', 0, 6) : 0;
    var worked = 0; segs.forEach(function (s) { worked += s[1] - s[0]; });
    return { segs: segs, pause: pause, worked: worked - pause, shift: sh };
  }

  /* Fichajes de hoy de Laura (los tuyos) */
  function myStatus() {
    var last = state.punches[state.punches.length - 1];
    if (!last || last.k === 'out') return 'out';
    if (last.k === 'pause') return 'pause';
    return 'in';
  }
  function myShifts() {
    var list = [], cur = null;
    state.punches.forEach(function (p) {
      if (p.k === 'in') { cur = { start: p.t, end: null, pauses: [], pauseOpen: null }; list.push(cur); }
      else if (!cur) return;
      else if (p.k === 'pause') cur.pauseOpen = p.t;
      else if (p.k === 'resume') { cur.pauses.push([cur.pauseOpen, p.t]); cur.pauseOpen = null; }
      else if (p.k === 'out') { if (cur.pauseOpen != null) { cur.pauses.push([cur.pauseOpen, p.t]); cur.pauseOpen = null; } cur.end = p.t; cur = null; }
    });
    return list.map(function (s) {
      var end = s.end == null ? state.sim : s.end;
      var pz = 0; s.pauses.forEach(function (q) { pz += q[1] - q[0]; });
      if (s.pauseOpen != null) pz += state.sim - s.pauseOpen;
      return { start: s.start, end: s.end, pauseSec: pz, workSec: Math.max(0, end - s.start - pz), open: s.end == null, paused: s.pauseOpen != null };
    });
  }
  function myTodaySec() { var t = 0; myShifts().forEach(function (s) { t += s.workSec; }); return t; }
  function workedMinRange(emp, from, to) {
    var t = 0, d = parse(from), end = parse(to);
    while (d <= end) {
      var s = iso(d);
      if (s < TODAY) { var r = record(emp, s); if (r && !r.abs) t += r.worked; }
      else if (s === TODAY && emp.me) t += myTodaySec() / 60;
      d = addDays(d, 1);
    }
    return t;
  }
  function plannedRange(emp, from, to) {
    var t = 0, d = parse(from), end = parse(to);
    while (d <= end) { var s = iso(d); if (!absenceOn(emp.id, s)) t += plannedMin(shiftOf(emp, s)); d = addDays(d, 1); }
    return t;
  }
  /* Estado de otra persona según la hora simulada */
  function otherNow(emp) {
    var ab = absenceOn(emp.id, TODAY);
    if (ab) return { st: 'vac', label: ABS_TYPES[ab.type] };
    var sh = shiftOf(emp, TODAY);
    if (!sh) return { st: 'off', label: 'Libre hoy' };
    var m = state.sim / 60; /* variaciones estables para hoy */
    var segs = sh.segs.map(function (s, i) { var k = emp.id + TODAY + i; return [s[0] + jit(k + 'a', -7, 3), s[1] + jit(k + 'b', -1, 9)]; });
    var worked = 0, inNow = false, pauseNow = false, firstIn = null;
    segs.forEach(function (s) {
      if (m >= s[0]) { if (firstIn == null) firstIn = s[0]; worked += Math.min(m, s[1]) - s[0]; }
      if (m >= s[0] && m < s[1]) inNow = true;
    });
    if (sh.pause && inNow) {
      var mid = Math.round((sh.segs[0][0] + sh.segs[0][1]) / 2 / 15) * 15;
      if (m >= mid && m < mid + sh.pause) pauseNow = true;
      if (m >= mid) worked -= Math.min(m - mid, sh.pause);
    } else if (sh.pause && firstIn != null && m >= segs[0][1]) worked -= sh.pause;
    if (pauseNow) return { st: 'pause', label: 'En pausa', first: firstIn, worked: worked };
    if (inNow) return { st: 'in', label: 'Trabajando', first: firstIn, worked: worked };
    if (firstIn == null) return { st: 'later', label: 'Entra a las ' + hm(sh.segs[0][0]), worked: 0 };
    return { st: 'out', label: m >= segs[segs.length - 1][1] ? 'Jornada terminada' : 'Fuera (jornada partida)', first: firstIn, worked: worked };
  }

  /* ---------------- Menús ---------------- */
  var MENUS = {
    mine: { label: 'Mis servicios', items: [
      { go: 'turnos', label: 'Mis turnos', sub: 'Fichar y ver tus horas' },
      { go: 'ausencias', label: 'Mis ausencias', sub: 'Vacaciones y permisos' },
      { na: 'Mis bajas médicas', label: 'Mis bajas médicas', sub: 'App completa' },
      { na: 'Mis documentos', label: 'Mis documentos', sub: 'App completa' }
    ] },
    admin: { label: 'Servicios de admin', items: [
      { go: 'semana', label: 'Cuadrante semanal', sub: 'Turnos del equipo' },
      { go: 'equipo', label: 'Equipo ahora', sub: 'Quién está trabajando' },
      { go: 'aprobar', label: 'Aprobar ausencias', sub: 'Solicitudes pendientes' },
      { go: 'informe', label: 'Informes', sub: 'Registro de jornada en PDF y CSV' },
      { na: 'Editar turnos', label: 'Editar turnos', sub: 'App completa' },
      { na: 'Geolocalización y centros', label: 'Geolocalización y centros', sub: 'App completa' },
      { notice: 'usuarios', label: 'Gestionar usuarios', sub: 'Altas y bajas del equipo' }
    ] }
  };
  var ROUTE_MENU = { turnos: 'mine', ausencias: 'mine', semana: 'admin', equipo: 'admin', aprobar: 'admin', informe: 'admin' };

  function pendingCount() { return state.abs.filter(function (a) { return a.status === 'pend'; }).length; }

  /* ---------------- Armazón ---------------- */
  function shell() {
    root.innerHTML =
      '<div class="tit' + (state.theme === 'dark' ? ' tit--dark' : '') + '" data-app>' +
        '<p class="tit-banner" role="note"><b>VERSIÓN DEMO</b> — equipo y horas inventados. El reloj va acelerado y nada se guarda ni se envía.</p>' +
        '<header class="tit-bar">' +
          '<button type="button" class="tit-logo" data-go="turnos" aria-label="TrustInTime, ir a Mis turnos"><img src="/assets/trustintime-logo.png" alt="" width="34" height="34"><span>Trust in Time</span></button>' +
          '<nav class="tit-nav" aria-label="Menú de la app">' +
            '<button type="button" class="tit-pill" data-menu-btn="mine" aria-expanded="false">Mis servicios ' + ICO.chev + '</button>' +
            '<button type="button" class="tit-pill" data-menu-btn="admin" aria-expanded="false">Servicios de admin ' + ICO.chev + '</button>' +
            '<button type="button" class="tit-pill tit-pill--link tit-hide-sm" data-notice="permisos">Admin: Permisos</button>' +
            '<button type="button" class="tit-pill tit-pill--link tit-hide-sm" data-notice="usuarios">Admin: Gestionar usuarios</button>' +
          '</nav>' +
          '<div class="tit-end">' +
            '<button type="button" class="tit-round" data-theme-toggle aria-label="Cambiar tema claro u oscuro">' + (state.theme === 'dark' ? ICO.sun : ICO.moon) + '</button>' +
            '<span class="tit-lang" title="La demo está solo en español">ES<i>/</i><i>EN</i></span>' +
            '<button type="button" class="tit-round" data-go="aprobar" aria-label="Avisos: solicitudes pendientes" data-bell>' + ICO.bell + '</button>' +
            '<span class="tit-user"><span class="tit-av">' + ME.ini + '</span><span>' + esc(ME.short) + '</span></span>' +
          '</div>' +
          '<div class="tit-menu" data-menu hidden role="menu"></div>' +
        '</header>' +
        '<main class="tit-content tit-scroll" data-content tabindex="-1"></main>' +
        '<div class="tit-modal" data-modal hidden></div>' +
        '<div data-toast-host></div>' +
      '</div>';
    render();
  }

  function app() { return root.querySelector('[data-app]'); }

  function render() {
    var c = root.querySelector('[data-content]');
    if (!c) return;
    var r = state.route;
    var html = r === 'turnos' ? viewTurnos() : r === 'semana' ? viewSemana() : r === 'ausencias' ? viewAusencias() :
      r === 'aprobar' ? viewAprobar() : r === 'equipo' ? viewEquipo() : r === 'informe' ? viewInforme() : viewNA();
    c.innerHTML = '<div class="tit-page">' + html + '</div>';
    root.querySelectorAll('[data-menu-btn]').forEach(function (b) { b.classList.toggle('is-active', ROUTE_MENU[r] === b.getAttribute('data-menu-btn')); });
    var bell = root.querySelector('[data-bell]');
    var n = pendingCount();
    bell.innerHTML = ICO.bell + (n ? '<span class="tit-badge">' + n + '</span>' : '');
    syncSteps();
    live();
  }

  function go(route) {
    closeMenu();
    state.route = route; persist(); render();
    var c = root.querySelector('[data-content]'); if (c) c.scrollTop = 0;
    if (route === 'semana') markDone('2');
  }

  /* ---------------- Vistas ---------------- */
  function viewTurnos() {
    var sh = shiftOf(ME, TODAY), ab = absenceOn(ME.id, TODAY);
    var today = ab ? 'Hoy tienes <b>' + esc(ABS_TYPES[ab.type].toLowerCase()) + '</b>.' :
      sh ? 'Horario de hoy: <b>' + sh.segs.map(function (s) { return hm(s[0]) + '–' + hm(s[1]); }).join(' y ') + '</b> <span class="tit-tag">' + (sh === SHIFTS.P ? 'Jornada partida' : 'Jornada continua') + '</span>' :
      'Hoy no tienes turno. Puedes fichar igualmente para probar.';
    var mon = iso(monday(TODAY_D)), sun = iso(addDays(monday(TODAY_D), 6));
    var m1 = TODAY.slice(0, 8) + '01', mEnd = iso(new Date(YEAR, TODAY_D.getMonth() + 1, 0));
    return '' +
      '<div class="tit-head"><div><h2>Mis turnos</h2><p>Hola, ' + esc(ME.short) + '. Ficha con los botones del reloj y mira cómo se suman tus horas.</p><p class="tit-tz">Zona horaria: Europe/Madrid · ' + DOW_L[dow(TODAY_D)] + ', ' + TODAY_D.getDate() + ' de ' + MONTHS[TODAY_D.getMonth()] + '</p></div></div>' +
      '<div class="tit-card tit-today">' + today + '</div>' +
      '<div class="tit-row3">' +
        '<section class="tit-card" aria-labelledby="tit-clock-t">' +
          '<h3 id="tit-clock-t">Reloj</h3>' +
          '<p class="tit-clock__t" data-live="clock" aria-live="off">' + hms(state.sim) + '</p>' +
          '<p class="tit-clock__st" data-live="status"></p>' +
          '<div class="tit-actions" data-live="actions"></div>' +
          '<div class="tit-speed"><span>Velocidad del reloj:</span>' +
            '<span class="tit-seg" role="group" aria-label="Velocidad del reloj">' +
              [[1, 'Real'], [60, '×60'], [600, '×600']].map(function (o) { return '<button type="button" data-speed="' + o[0] + '" class="' + (state.speed === o[0] ? 'is-on' : '') + '" aria-pressed="' + (state.speed === o[0]) + '">' + o[1] + '</button>'; }).join('') +
            '</span>' +
            '<button type="button" class="tit-btn tit-btn--ghost tit-btn--sm" data-skip="60">+1 h</button>' +
            '<button type="button" class="tit-btn tit-btn--ghost tit-btn--sm" data-reset-day>Reiniciar día</button>' +
          '</div>' +
          '<p class="tit-card__sub" style="margin-top:6px">Con ×60, cada segundo real es un minuto de jornada.</p>' +
        '</section>' +
        statCard('Horas esta semana', 'week', mon, sun) +
        statCard('Horas este mes', 'month', m1, mEnd) +
      '</div>' +
      '<section class="tit-card" aria-labelledby="tit-recent-t">' +
        '<h3 id="tit-recent-t">Turnos recientes</h3>' +
        '<div class="tit-table-wrap"><table class="tit-table"><thead><tr><th>Fecha</th><th>Comenzó a las</th><th>Finalizó a las</th><th class="num">Pausas</th><th class="num">Duración</th><th>Estado</th><th class="tit-hide-sm">Origen</th></tr></thead>' +
        '<tbody data-live="recent"></tbody></table></div>' +
      '</section>';
  }
  function statCard(title, key, from, to) {
    var plan = plannedRange(ME, from, to);
    return '<section class="tit-card"><p class="tit-stat__k">' + title + '</p>' +
      '<p class="tit-stat__v" data-live="' + key + '">0 h 00</p>' +
      '<div class="tit-bar-track" role="progressbar" aria-label="' + title + '" aria-valuemin="0" aria-valuemax="100" data-live="' + key + '-bar"><div class="tit-bar-fill" style="width:0%"></div></div>' +
      '<p class="tit-stat__note">Previstas: ' + durShort(plan) + ' · <span data-live="' + key + '-left"></span></p>' +
      '<p class="tit-card__sub" style="display:none" data-plan="' + key + '" data-from="' + from + '" data-to="' + to + '" data-planned="' + plan + '"></p></section>';
  }

  function recentRows() {
    var rows = [];
    myShifts().slice().reverse().forEach(function (s) {
      var st = s.open ? (s.paused ? '<span class="tit-tag tit-tag--warn">En pausa</span>' : '<span class="tit-tag">En curso</span>') : '<span class="tit-tag tit-tag--ok">Completado</span>';
      rows.push('<tr><td>Hoy</td><td>' + hm(s.start / 60) + '</td><td>' + (s.open ? '—' : hm(s.end / 60)) + '</td><td class="num">' + (s.pauseSec ? dur(s.pauseSec / 60) : '—') + '</td><td class="num"><b>' + dur(s.workSec / 60) + '</b></td><td>' + st + '</td><td class="tit-hide-sm"><span class="tit-tag tit-tag--off">Web</span></td></tr>');
    });
    var d = addDays(TODAY_D, -1), n = 0, guard = 0;
    while (n < 3 && guard++ < 20) {
      var s = iso(d), r = record(ME, s);
      if (r && r.abs) { rows.push('<tr><td>' + fshort(s) + '</td><td colspan="4">' + esc(ABS_TYPES[r.abs.type]) + '</td><td><span class="tit-tag tit-tag--vio">Ausencia</span></td><td class="tit-hide-sm"></td></tr>'); n++; }
      else if (r) {
        r.segs.slice().reverse().forEach(function (sg, i) {
          var pz = i === r.segs.length - 1 ? r.pause : 0;
          rows.push('<tr><td>' + fshort(s) + '</td><td>' + hm(sg[0]) + '</td><td>' + hm(sg[1]) + '</td><td class="num">' + (pz ? dur(pz) : '—') + '</td><td class="num">' + dur(sg[1] - sg[0] - pz) + '</td><td><span class="tit-tag tit-tag--ok">Completado</span></td><td class="tit-hide-sm"><span class="tit-tag tit-tag--off">' + (jit(s + i, 0, 3) ? 'Web' : 'Móvil') + '</span></td></tr>');
        });
        n++;
      }
      d = addDays(d, -1);
    }
    return rows.join('') || '<tr><td colspan="7" class="tit-empty">Todavía no hay turnos.</td></tr>';
  }

  function viewSemana() {
    var mon = addDays(monday(TODAY_D), state.weekOff * 7);
    var days = []; for (var i = 0; i < 7; i++) days.push(iso(addDays(mon, i)));
    var head = '<div></div>' + days.map(function (s) { var d = parse(s); return '<div class="tit-week__h' + (s === TODAY ? ' is-today' : '') + '">' + DOW[dow(d)] + ' ' + d.getDate() + '</div>'; }).join('');
    var body = EMPLOYEES.map(function (e) {
      var tot = 0;
      var cells = days.map(function (s) {
        var sh = shiftOf(e, s), ab = absenceOn(e.id, s), pe = pendingOn(e.id, s);
        if (ab) return '<div class="tit-shift tit-shift--vac"><b>' + esc(ABS_TYPES[ab.type]) + '</b>Aprobada</div>';
        if (!sh) return '<div class="tit-shift tit-shift--off">Libre</div>';
        var times = sh.segs.map(function (g) { return hm(g[0]) + '–' + hm(g[1]); }).join('<br>');
        var extra = '';
        if (s < TODAY) { var r = record(e, s); tot += r.worked; extra = '<br>✓ ' + durShort(r.worked); }
        else if (s === TODAY) {
          if (e.me) { var w = myTodaySec() / 60; tot += w; extra = '<br>' + (myStatus() === 'out' && !w ? 'Sin fichar' : '⏱ ' + durShort(w)); }
          else { var o = otherNow(e); tot += o.worked || 0; extra = '<br>' + esc(o.label); }
        }
        if (pe) return '<div class="tit-shift tit-shift--pend"><b>' + sh.label + ' · pendiente</b>' + times + '</div>';
        return '<div class="tit-shift tit-shift--' + sh.cls + '"><b>' + sh.label + '</b>' + times + extra + '</div>';
      }).join('');
      var plan = plannedRange(e, days[0], days[6]);
      return '<div class="tit-week__who"><span class="tit-av tit-av--sm">' + e.ini + '</span><span>' + esc(e.short) + (e.me ? ' (tú)' : '') + '<small style="display:block;color:var(--ink-3);font-weight:400">' + (state.weekOff <= 0 ? durShort(tot) + ' de ' : '') + durShort(plan) + '</small></span></div>' + cells;
    }).join('');
    var label = state.weekOff === 0 ? 'Esta semana' : state.weekOff === -1 ? 'Semana pasada' : state.weekOff === 1 ? 'Semana que viene' : (state.weekOff > 0 ? 'Dentro de ' + state.weekOff + ' semanas' : 'Hace ' + (-state.weekOff) + ' semanas');
    return '' +
      '<div class="tit-head"><div><h2>Cuadrante semanal</h2><p>Turnos del equipo, horas fichadas y ausencias en una sola vista.</p></div>' +
        '<div class="tit-actions"><button type="button" class="tit-btn tit-btn--ghost tit-btn--sm" data-week="-1" aria-label="Semana anterior"' + (state.weekOff <= -3 ? ' disabled' : '') + '>' + ICO.left + '</button>' +
        '<b style="min-width:150px;text-align:center;font-size:.84rem">' + label + ' · ' + fdate(days[0]).slice(0, 5) + '–' + fdate(days[6]).slice(0, 5) + '</b>' +
        '<button type="button" class="tit-btn tit-btn--ghost tit-btn--sm" data-week="1" aria-label="Semana siguiente"' + (state.weekOff >= 3 ? ' disabled' : '') + '>' + ICO.right + '</button></div></div>' +
      '<section class="tit-card"><div class="tit-table-wrap"><div class="tit-week" role="table" aria-label="Cuadrante de la semana">' + head + body + '</div></div>' +
      '<div class="tit-legend"><span><i style="background:#ecfeff;border-color:#a5f3fc"></i>Mañana</span><span><i style="background:#eef2ff;border-color:#c7d2fe"></i>Tarde</span><span><i style="background:#f0fdf4;border-color:#bbf7d0"></i>Partida</span><span><i style="background:#f5f3ff;border-color:#ddd6fe"></i>Ausencia aprobada</span><span><i style="background:#fffbeb;border-color:#fde68a"></i>Ausencia pendiente</span><span>✓ horas fichadas</span></div></section>' +
      '<div class="tit-note">En la app completa arrastras turnos, copias semanas y el equipo recibe el cuadrante en el móvil. En la demo solo se consulta.</div>';
  }

  function myVacUsed(y) {
    var t = 0; state.abs.forEach(function (a) { if (a.emp === ME.id && a.type === 'vac' && a.status === 'ok' && a.from.slice(0, 4) === String(y)) t += workdays(a.from, a.to); }); return t;
  }
  function myVacPending(y) {
    var t = 0; state.abs.forEach(function (a) { if (a.emp === ME.id && a.type === 'vac' && a.status === 'pend' && a.from.slice(0, 4) === String(y)) t += workdays(a.from, a.to); }); return t;
  }
  var STATUS = { pend: ['Pendiente', 'tit-tag--warn'], ok: ['Aprobado', 'tit-tag--ok'], bad: ['Rechazado', 'tit-tag--bad'], cancel: ['Cancelado', 'tit-tag--off'] };
  function statusTag(s) { return '<span class="tit-tag ' + STATUS[s][1] + '">' + STATUS[s][0] + '</span>'; }

  function viewAusencias() {
    var by = +state.calMonth.slice(0, 4), used = myVacUsed(by), pend = myVacPending(by), left = VAC_TOTAL - used;
    var mine = state.abs.filter(function (a) { return a.emp === ME.id; }).sort(function (a, b) { return a.from < b.from ? 1 : -1; });
    var shown = mine.filter(function (a) { return state.filter === 'all' || a.status === state.filter; });
    var rows = shown.map(function (a) {
      return '<tr><td>' + esc(ABS_TYPES[a.type]) + '</td><td>' + fdate(a.from) + '</td><td>' + fdate(a.to) + '</td><td class="num">' + workdays(a.from, a.to) + '</td><td>' + statusTag(a.status) + '</td><td>' +
        (a.status === 'pend' ? '<button type="button" class="tit-btn tit-btn--ghost tit-btn--sm" data-cancel="' + a.id + '">Cancelar</button>' : '<span class="tit-card__sub">' + esc(a.note || '') + '</span>') + '</td></tr>';
    }).join('') || '<tr><td colspan="6" class="tit-empty">No hay solicitudes con este filtro.</td></tr>';
    var pct = Math.min(100, Math.round(used / VAC_TOTAL * 100));
    return '' +
      '<div class="tit-head"><div><h2>Mis ausencias</h2><p>Pide vacaciones o permisos. Tu responsable las aprueba y aparecen en el cuadrante.</p></div>' +
        '<button type="button" class="tit-btn tit-btn--blue" data-new-abs>' + ICO.plus + ' Solicitar nueva ausencia</button></div>' +
      '<div class="tit-row2">' +
        '<section class="tit-card"><h3>Vacaciones · año ' + by + '</h3>' +
          '<div class="tit-bal">' +
            '<div><span>Restantes</span><strong>' + left + '</strong><small>días laborables</small></div>' +
            '<div><span>Usados</span><strong>' + used + '</strong><small>aprobados</small></div>' +
            '<div><span>Total asignado</span><strong>' + VAC_TOTAL + '</strong><small>30 días naturales</small></div>' +
            '<div><span>Pendientes</span><strong>' + pend + '</strong><small>por aprobar</small></div>' +
          '</div>' +
          '<div class="tit-bar-track" role="progressbar" aria-label="Vacaciones usadas" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><div class="tit-bar-fill" style="width:' + pct + '%"></div></div>' +
          '<p class="tit-stat__note">Has usado el ' + pct + ' % de tus vacaciones de ' + by + '. El año cambia con el calendario.</p>' +
        '</section>' +
        '<section class="tit-card">' + calendar() + '</section>' +
      '</div>' +
      '<section class="tit-card"><div class="tit-head"><h3>Mis solicitudes de ausencia</h3>' +
        '<div class="tit-filters" role="group" aria-label="Filtrar solicitudes">' +
          [['all', 'Todas'], ['pend', 'Pendiente'], ['ok', 'Aprobado'], ['bad', 'Rechazado'], ['cancel', 'Cancelado']].map(function (f) { return '<button type="button" data-filter="' + f[0] + '" class="' + (state.filter === f[0] ? 'is-on' : '') + '" aria-pressed="' + (state.filter === f[0]) + '">' + f[1] + '</button>'; }).join('') +
        '</div></div>' +
        '<div class="tit-table-wrap"><table class="tit-table"><thead><tr><th>Tipo</th><th>Desde</th><th>Hasta</th><th class="num">Días</th><th>Estado</th><th>Detalles</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '</section>';
  }

  function calendar() {
    var p = state.calMonth.split('-'), y = +p[0], m = +p[1] - 1;
    var first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate();
    var cells = ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(function (d) { return '<div class="tit-cal__h">' + d + '</div>'; }).join('');
    for (var i = 0; i < dow(first); i++) cells += '<div></div>';
    for (var dd = 1; dd <= days; dd++) {
      var s = y + '-' + pad(m + 1) + '-' + pad(dd), cls = '', title = '';
      var wk = dow(new Date(y, m, dd)) > 4;
      state.abs.forEach(function (a) {
        if (a.emp === ME.id && a.from <= s && s <= a.to && !wk && a.status !== 'cancel') {
          cls = a.status === 'ok' ? 'is-ok' : a.status === 'pend' ? 'is-pend' : 'is-bad';
          title = ABS_TYPES[a.type] + ' · ' + STATUS[a.status][0];
        }
      });
      if (wk) cls += ' is-off';
      if (s === TODAY) cls += ' is-today';
      cells += '<div class="tit-cal__d ' + cls + '"' + (title ? ' title="' + esc(title) + '"' : '') + '>' + dd + '</div>';
    }
    return '<div class="tit-cal__nav"><button type="button" class="tit-btn tit-btn--ghost tit-btn--sm" data-cal="-1" aria-label="Mes anterior">' + ICO.left + '</button><b>' + MONTHS[m].charAt(0).toUpperCase() + MONTHS[m].slice(1) + ' ' + y + '</b><button type="button" class="tit-btn tit-btn--ghost tit-btn--sm" data-cal="1" aria-label="Mes siguiente">' + ICO.right + '</button></div>' +
      '<div class="tit-cal">' + cells + '</div>' +
      '<div class="tit-legend"><span><i style="background:#dcfce7"></i>Aprobada</span><span><i style="background:#e0f2fe"></i>Solicitada</span><span><i style="background:#fef3c7"></i>Rechazada</span></div>';
  }

  function viewAprobar() {
    var pend = state.abs.filter(function (a) { return a.status === 'pend'; });
    var done = state.abs.filter(function (a) { return a.status === 'ok' || a.status === 'bad'; }).sort(function (a, b) { return a.from < b.from ? 1 : -1; }).slice(0, 6);
    function who(a) { var e = EMP[a.emp]; return '<div class="tit-who"><span class="tit-av tit-av--sm">' + e.ini + '</span><span>' + esc(e.name) + (e.me ? ' (tú)' : '') + '<small>' + esc(e.role) + '</small></span></div>'; }
    var rowsP = pend.map(function (a) {
      return '<tr><td>' + who(a) + '</td><td>' + esc(ABS_TYPES[a.type]) + '</td><td>' + fdate(a.from) + (a.to !== a.from ? ' – ' + fdate(a.to) : '') + '</td><td class="num">' + workdays(a.from, a.to) + '</td><td class="tit-hide-sm">' + esc(a.note || '—') + '</td><td><div class="tit-actions">' +
        '<button type="button" class="tit-btn tit-btn--sm" data-approve="' + a.id + '">Aprobar</button>' +
        '<button type="button" class="tit-btn tit-btn--ghost tit-btn--sm" data-reject="' + a.id + '">Rechazar</button></div></td></tr>';
    }).join('') || '<tr><td colspan="6" class="tit-empty">No hay solicitudes pendientes. Pide una desde «Mis ausencias» y vuelve aquí para aprobarla.</td></tr>';
    var rowsD = done.map(function (a) {
      return '<tr><td>' + who(a) + '</td><td>' + esc(ABS_TYPES[a.type]) + '</td><td>' + fdate(a.from) + (a.to !== a.from ? ' – ' + fdate(a.to) : '') + '</td><td class="num">' + workdays(a.from, a.to) + '</td><td>' + statusTag(a.status) + '</td></tr>';
    }).join('');
    return '' +
      '<div class="tit-head"><div><h2>Aprobar ausencias</h2><p>Lo que apruebes se descuenta del saldo de la persona y aparece en el cuadrante.</p></div>' +
        '<button type="button" class="tit-btn tit-btn--ghost" data-go="ausencias">Ir a Mis ausencias</button></div>' +
      '<section class="tit-card"><h3>Pendientes (' + pend.length + ')</h3><div class="tit-table-wrap"><table class="tit-table"><thead><tr><th>Persona</th><th>Tipo</th><th>Fechas</th><th class="num">Días</th><th class="tit-hide-sm">Comentario</th><th>Acción</th></tr></thead><tbody>' + rowsP + '</tbody></table></div></section>' +
      '<section class="tit-card"><h3>Últimas decisiones</h3><div class="tit-table-wrap"><table class="tit-table"><thead><tr><th>Persona</th><th>Tipo</th><th>Fechas</th><th class="num">Días</th><th>Estado</th></tr></thead><tbody>' + rowsD + '</tbody></table></div></section>';
  }

  function viewEquipo() {
    return '' +
      '<div class="tit-head"><div><h2>Equipo ahora</h2><p>Quién está trabajando a la hora del reloj de la demo (<b data-live="clock-s">' + hms(state.sim).slice(0, 5) + '</b>).</p></div>' +
        '<button type="button" class="tit-btn tit-btn--ghost" data-go="turnos">Ir al reloj</button></div>' +
      '<section class="tit-card"><div class="tit-table-wrap"><table class="tit-table"><thead><tr><th>Persona</th><th>Estado</th><th>Entrada</th><th class="num">Horas hoy</th><th class="tit-hide-sm">Turno</th></tr></thead><tbody data-live="team"></tbody></table></div></section>' +
      '<div class="tit-note">Sube la velocidad del reloj en «Mis turnos» y vuelve aquí: verás entrar y salir al equipo según su turno.</div>';
  }
  function teamRows() {
    return EMPLOYEES.map(function (e) {
      var sh = shiftOf(e, TODAY), st, first = '—', worked = 0;
      if (e.me) {
        var s = myStatus(), sl = myShifts();
        st = s === 'in' ? ['Trabajando', 'tit-tag--ok'] : s === 'pause' ? ['En pausa', 'tit-tag--warn'] : [sl.length ? 'Fuera' : 'Sin fichar', 'tit-tag--off'];
        if (sl.length) first = hm(sl[0].start / 60);
        worked = myTodaySec() / 60;
      } else {
        var o = otherNow(e);
        st = [o.label, o.st === 'in' ? 'tit-tag--ok' : o.st === 'pause' ? 'tit-tag--warn' : o.st === 'vac' ? 'tit-tag--vio' : 'tit-tag--off'];
        if (o.first != null) first = hm(o.first);
        worked = o.worked || 0;
      }
      return '<tr><td><div class="tit-who"><span class="tit-av tit-av--sm">' + e.ini + '</span><span>' + esc(e.name) + (e.me ? ' (tú)' : '') + '<small>' + esc(e.role) + '</small></span></div></td>' +
        '<td><span class="tit-tag ' + st[1] + '">' + esc(st[0]) + '</span></td><td>' + first + '</td><td class="num">' + durShort(worked) + '</td>' +
        '<td class="tit-hide-sm">' + (sh ? sh.label + ' · ' + sh.segs.map(function (g) { return hm(g[0]) + '–' + hm(g[1]); }).join(' y ') : 'Libre') + '</td></tr>';
    }).join('');
  }

  /* ---------------- Informe ---------------- */
  function repRange() {
    var p = state.rep.period, mon = monday(TODAY_D);
    if (p === 'prev') return { from: iso(addDays(mon, -7)), to: iso(addDays(mon, -1)), label: 'Semana pasada' };
    if (p === 'month') return { from: TODAY.slice(0, 8) + '01', to: TODAY, label: 'Este mes (hasta hoy)' };
    return { from: iso(mon), to: TODAY, label: 'Esta semana (hasta hoy)' };
  }
  function repData() {
    var r = repRange();
    var emps = state.rep.emp === 'all' ? EMPLOYEES : [EMP[state.rep.emp]];
    return { range: r, emps: emps.map(function (e) {
      var rows = [], tot = 0, days = 0, absd = 0, d = parse(r.from), end = parse(r.to);
      while (d <= end) {
        var s = iso(d), sh = shiftOf(e, s), ab = absenceOn(e.id, s);
        if (ab && sh) { rows.push({ date: s, abs: ABS_TYPES[ab.type] + ' (aprobada)' }); absd++; }
        else if (s < TODAY) {
          var rec = record(e, s);
          if (rec) { rows.push({ date: s, ins: rec.segs.map(function (g) { return hm(g[0]); }), outs: rec.segs.map(function (g) { return hm(g[1]); }), pause: rec.pause, worked: rec.worked }); tot += rec.worked; days++; }
        } else if (s === TODAY && e.me) {
          var sl = myShifts();
          if (sl.length) {
            var pz = 0, w = 0; sl.forEach(function (x) { pz += x.pauseSec / 60; w += x.workSec / 60; });
            rows.push({ date: s, ins: sl.map(function (x) { return hm(x.start / 60); }), outs: sl.map(function (x) { return x.open ? 'en curso' : hm(x.end / 60); }), pause: Math.round(pz), worked: Math.round(w), live: true });
            tot += w; days++;
          }
        }
        d = addDays(d, 1);
      }
      return { emp: e, rows: rows, total: tot, days: days, absDays: absd, planned: plannedRange(e, r.from, r.to) };
    }) };
  }
  function viewInforme() {
    var data = repData();
    var rows = data.emps.map(function (x) {
      return '<tr><td><div class="tit-who"><span class="tit-av tit-av--sm">' + x.emp.ini + '</span><span>' + esc(x.emp.name) + '<small>' + esc(x.emp.role) + '</small></span></div></td><td class="num">' + x.days + '</td><td class="num"><b>' + durShort(x.total) + '</b></td><td class="num tit-hide-sm">' + durShort(x.planned) + '</td><td class="num">' + x.absDays + '</td></tr>';
    }).join('');
    return '' +
      '<div class="tit-head"><div><h2>Informes</h2><p>El registro diario de jornada de tu equipo, listo para la Inspección de Trabajo o para tu gestoría.</p></div></div>' +
      '<section class="tit-card">' +
        '<div class="tit-grid2" style="max-width:560px">' +
          '<label class="tit-field">Periodo<select class="tit-input" data-rep="period">' +
            [['week', 'Esta semana (hasta hoy)'], ['prev', 'Semana pasada'], ['month', 'Este mes (hasta hoy)']].map(function (o) { return '<option value="' + o[0] + '"' + (state.rep.period === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
          '</select></label>' +
          '<label class="tit-field">Persona<select class="tit-input" data-rep="emp"><option value="all">Todo el equipo</option>' +
            EMPLOYEES.map(function (e) { return '<option value="' + e.id + '"' + (state.rep.emp === e.id ? ' selected' : '') + '>' + esc(e.name) + '</option>'; }).join('') +
          '</select></label>' +
        '</div>' +
        '<div class="tit-table-wrap"><table class="tit-table"><thead><tr><th>Persona</th><th class="num">Días fichados</th><th class="num">Horas</th><th class="num tit-hide-sm">Previstas</th><th class="num">Días de ausencia</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div class="tit-actions" style="margin-top:14px">' +
          '<button type="button" class="tit-btn" data-export="pdf">' + ICO.dl + ' Exportar informe (PDF)</button>' +
          '<button type="button" class="tit-btn tit-btn--ghost" data-export="csv">' + ICO.dl + ' Exportar CSV</button>' +
        '</div>' +
      '</section>' +
      '<div class="tit-note tit-note--warn">Informe de demostración: personas y horas inventadas. El PDF y el CSV llevan la marca «DEMO» y no sirven como registro de jornada real.</div>';
  }

  function viewNA() {
    return '<div class="tit-card tit-empty" style="padding:40px 20px"><h2 style="font-size:1.15rem;color:var(--ink);margin-bottom:6px">' + esc(state.naSection || 'Sección') + '</h2>' +
      '<p>No incluido en la demo. Esta sección está en la app completa. En la demo puedes fichar, ver el cuadrante, pedir y aprobar ausencias y exportar el informe.</p>' +
      '<div class="tit-actions" style="justify-content:center;margin-top:14px"><button type="button" class="tit-btn" data-go="turnos">Ir al reloj</button><a class="tit-btn tit-btn--ghost" href="/contacto">Pedir acceso</a></div></div>';
  }

  /* ---------------- Partes en vivo (cada tic del reloj) ---------------- */
  function setText(sel, txt) { var el = root.querySelector('[data-live="' + sel + '"]'); if (el && el.textContent !== txt) el.textContent = txt; }
  var lastActions = '', lastRecent = '', lastTeam = '';
  function live() {
    setText('clock', hms(state.sim));
    setText('clock-s', hms(state.sim).slice(0, 5));
    var st = myStatus();
    var stEl = root.querySelector('[data-live="status"]');
    if (stEl) {
      var html = st === 'in' ? '<span class="tit-dot tit-dot--in"></span> Trabajando · hoy llevas ' + dur(myTodaySec() / 60) :
        st === 'pause' ? '<span class="tit-dot tit-dot--pause"></span> En pausa · hoy llevas ' + dur(myTodaySec() / 60) :
        '<span class="tit-dot"></span> Fuera' + (state.punches.length ? ' · hoy llevas ' + dur(myTodaySec() / 60) : ' · todavía no has fichado');
      if (stEl.innerHTML !== html) stEl.innerHTML = html;
    }
    var act = root.querySelector('[data-live="actions"]');
    if (act) {
      var endDay = state.sim >= 86399;
      var a = st === 'out' ? '<button type="button" class="tit-btn" data-punch="in"' + (endDay ? ' disabled' : '') + '>' + ICO.play + ' Registrar entrada</button>' :
        st === 'in' ? '<button type="button" class="tit-btn tit-btn--amber" data-punch="pause">' + ICO.pause + ' Iniciar pausa</button><button type="button" class="tit-btn tit-btn--red" data-punch="out">' + ICO.stop + ' Registrar salida</button>' :
        '<button type="button" class="tit-btn" data-punch="resume">' + ICO.play + ' Volver de la pausa</button><button type="button" class="tit-btn tit-btn--red" data-punch="out">' + ICO.stop + ' Registrar salida</button>';
      if (a !== lastActions || !act.innerHTML) { act.innerHTML = a; lastActions = a; }
    }
    ['week', 'month'].forEach(function (k) {
      var meta = root.querySelector('[data-plan="' + k + '"]');
      if (!meta) return;
      var w = workedMinRange(ME, meta.getAttribute('data-from'), TODAY), plan = +meta.getAttribute('data-planned');
      setText(k, durShort(w));
      var pct = plan ? Math.min(100, w / plan * 100) : 0;
      var bar = root.querySelector('[data-live="' + k + '-bar"]');
      if (bar) { bar.firstChild.style.width = pct.toFixed(1) + '%'; bar.setAttribute('aria-valuenow', Math.round(pct)); }
      setText(k + '-left', plan > w ? 'te faltan ' + durShort(plan - w) : 'objetivo cumplido');
    });
    var rec = root.querySelector('[data-live="recent"]');
    if (rec) { var r = recentRows(); if (r !== lastRecent || !rec.innerHTML) { rec.innerHTML = r; lastRecent = r; } }
    var team = root.querySelector('[data-live="team"]');
    if (team) { var t = teamRows(); if (t !== lastTeam || !team.innerHTML) { team.innerHTML = t; lastTeam = t; } }
  }

  /* Reloj acelerado: avanza solo mientras la pestaña está visible. */
  var lastTick = performance.now(), persistAt = 0;
  setInterval(function () {
    var now = performance.now(), dt = (now - lastTick) / 1000; lastTick = now;
    if (document.hidden) return;
    if (state.sim < 86399) {
      state.sim = Math.min(86399, state.sim + dt * state.speed);
      if (state.sim >= 86399) toast('Fin del día en la demo. Pulsa «Reiniciar día» para volver a empezar.');
    }
    live();
    if (now - persistAt > 3000) { persistAt = now; persist(); }
  }, 250);

  /* ---------------- Acciones ---------------- */
  function punch(k) {
    state.punches.push({ t: Math.floor(state.sim), k: k });
    var t = hms(state.sim).slice(0, 5);
    var msg = k === 'in' ? 'Entrada registrada a las ' + t : k === 'pause' ? 'Pausa iniciada a las ' + t : k === 'resume' ? 'Pausa terminada a las ' + t : 'Salida registrada a las ' + t;
    toast(msg + ' · Oficina Ceuta (demo)');
    if (k === 'in') markDone('1');
    persist(); lastActions = ''; live();
  }

  function openNewAbsence() {
    var start = iso(nextWeekday(addDays(TODAY_D, 14)));
    var end = iso(addDays(parse(start), 2));
    openModal(
      '<form class="tit-modal__panel" data-abs-form novalidate role="dialog" aria-modal="true" aria-labelledby="tit-abs-t">' +
        '<h3 id="tit-abs-t">Solicitar nueva ausencia</h3>' +
        '<p>Elige el tipo y las fechas. Se cuentan los días laborables, de lunes a viernes.</p>' +
        '<label class="tit-field">Tipo<select class="tit-input" name="type">' + Object.keys(ABS_TYPES).map(function (k) { return '<option value="' + k + '">' + ABS_TYPES[k] + '</option>'; }).join('') + '</select></label>' +
        '<div class="tit-grid2"><label class="tit-field">Desde<input class="tit-input" type="date" name="from" value="' + start + '" min="' + TODAY + '"></label>' +
        '<label class="tit-field">Hasta<input class="tit-input" type="date" name="to" value="' + end + '" min="' + TODAY + '"></label></div>' +
        '<label class="tit-field">Comentario (opcional)<textarea class="tit-input" name="note" maxlength="120" placeholder="Por ejemplo: viaje familiar"></textarea></label>' +
        '<p class="tit-card__sub" data-abs-count></p>' +
        '<p class="tit-err" data-abs-err role="alert"></p>' +
        '<div class="tit-actions" style="justify-content:flex-end"><button type="button" class="tit-btn tit-btn--ghost" data-close>Cancelar</button><button type="submit" class="tit-btn tit-btn--blue">Enviar solicitud</button></div>' +
        '<p class="tit-card__sub">En la demo la solicitud no sale de tu navegador: la aprobarás tú mismo desde «Aprobar ausencias».</p>' +
      '</form>');
    updateAbsCount();
  }
  function absValues() {
    var f = root.querySelector('[data-abs-form]');
    return { type: f.elements.type.value, from: f.elements.from.value, to: f.elements.to.value, note: f.elements.note.value.trim().slice(0, 120) };
  }
  function absProblem(v) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.from) || !/^\d{4}-\d{2}-\d{2}$/.test(v.to)) return 'Elige las dos fechas.';
    if (v.from < TODAY) return 'La fecha de inicio no puede ser anterior a hoy.';
    if (v.to < v.from) return 'La fecha de fin es anterior a la de inicio.';
    if (parse(v.to) - parse(v.from) > 60 * 86400000) return 'En la demo, una ausencia puede durar como mucho dos meses.';
    var n = workdays(v.from, v.to);
    if (!n) return 'Esas fechas caen en fin de semana: no hay días laborables que pedir.';
    for (var i = 0; i < state.abs.length; i++) {
      var a = state.abs[i];
      if (a.emp === ME.id && (a.status === 'ok' || a.status === 'pend') && a.from <= v.to && v.from <= a.to) return 'Ya tienes una ausencia ' + (a.status === 'ok' ? 'aprobada' : 'pendiente') + ' en esas fechas.';
    }
    var vy = v.from.slice(0, 4), free = VAC_TOTAL - myVacUsed(vy) - myVacPending(vy);
    if (v.type === 'vac' && v.to.slice(0, 4) !== vy) return 'Pide las vacaciones de cada año por separado: termina el 31/12 y empieza otra el 01/01.';
    if (v.type === 'vac' && n > free) return 'No te quedan días suficientes en ' + vy + ': pides ' + n + ' y tienes ' + free + ' libres.';
    return '';
  }
  function updateAbsCount() {
    var el = root.querySelector('[data-abs-count]'); if (!el) return;
    var v = absValues(), p = absProblem(v);
    el.textContent = p ? '' : 'Pides ' + workdays(v.from, v.to) + ' día' + (workdays(v.from, v.to) === 1 ? '' : 's') + ' laborable' + (workdays(v.from, v.to) === 1 ? '' : 's') + '.';
    root.querySelector('[data-abs-err]').textContent = p;
  }
  function submitAbsence() {
    var v = absValues(), p = absProblem(v);
    if (p) { root.querySelector('[data-abs-err]').textContent = p; return; }
    state.seq++;
    state.abs.push({ id: 'n' + state.seq, emp: ME.id, type: v.type, from: v.from, to: v.to, status: 'pend', note: v.note || 'Solicitada en la demo' });
    state.calMonth = v.from.slice(0, 7);
    state.filter = 'all';
    persist(); closeModal(); render();
    toast('Solicitud enviada. Ahora apruébala en «Servicios de admin → Aprobar ausencias».');
  }
  function decide(id, ok) {
    var a = state.abs.filter(function (x) { return x.id === id; })[0];
    if (!a || a.status !== 'pend') return;
    a.status = ok ? 'ok' : 'bad';
    if (ok) markDone('3');
    persist(); render();
    var e = EMP[a.emp];
    toast(ok ? 'Ausencia aprobada. ' + (e.me ? 'Ya la ves en tu calendario' : e.short + ' la verá en su calendario') + ' y en el cuadrante.' : 'Ausencia rechazada. ' + (e.me ? 'Verás' : e.short + ' verá') + ' el aviso en «Mis ausencias».');
  }

  /* ---------------- Exportar ---------------- */
  function stamp() { return fdate(TODAY) + ' a las ' + hms(state.sim).slice(0, 5) + ' (hora de la demo)'; }
  function fileBase() { var r = repRange(); return 'registro-jornada-DEMO-' + r.from + '-a-' + r.to + (state.rep.emp === 'all' ? '' : '-' + EMP[state.rep.emp].short.toLowerCase()); }

  function exportCsv() {
    var data = repData(), r = data.range;
    var q = function (s) { s = String(s == null ? '' : s); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    var lines = [
      '# INFORME DE DEMOSTRACIÓN — DATOS INVENTADOS, SIN VALIDEZ COMO REGISTRO DE JORNADA',
      '# Empresa;' + COMPANY.name + ';' + COMPANY.nif,
      '# Periodo;' + fdate(r.from) + ' - ' + fdate(r.to) + ';Generado el ' + stamp(),
      ['Persona', 'NIF', 'Puesto', 'Fecha', 'Entradas', 'Salidas', 'Pausas (min)', 'Horas trabajadas', 'Minutos trabajados', 'Observaciones'].join(';')
    ];
    data.emps.forEach(function (x) {
      x.rows.forEach(function (row) {
        lines.push([x.emp.name, x.emp.nif, x.emp.role, fdate(row.date),
          row.abs ? '' : row.ins.join(' / '), row.abs ? '' : row.outs.join(' / '),
          row.abs ? '' : row.pause, row.abs ? '' : durShort(row.worked), row.abs ? '' : Math.round(row.worked),
          row.abs || (row.live ? 'Jornada en curso' : '')].map(q).join(';'));
      });
    });
    var blob = new Blob(['\ufeff' + lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
    PDF.download(blob, fileBase() + '.csv');
    markDone('4');
    toast('CSV descargado: ' + fileBase() + '.csv');
  }

  function exportPdf() {
    var data = repData(), r = data.range;
    var g = new PDF.Doc({ meta: { title: 'Registro de jornada de demostración', subject: 'Informe de demostración con datos inventados' } });
    var W = g.W, H = g.H, L = 40, R = W - 40, ACC = '#0891b2', INK = '#111827', MUT = '#6b7280', LINE = '#e5e7eb', WARN = '#dc2626';
    var y;
    function pageHead(first) {
      g.text('DOCUMENTO DE DEMOSTRACIÓN · DATOS INVENTADOS · SIN VALIDEZ COMO REGISTRO DE JORNADA', 0, 12, { size: 7, bold: true, color: WARN, align: 'center', width: W, spacing: 0.4 });
      g.rect(0, 26, W, 6, { fill: ACC });
      if (first) {
        g.text('Registro de jornada', L, 50, { size: 20, bold: true, color: INK });
        g.text('Informe de demostración · ' + r.label, L, 76, { size: 10, color: MUT });
        g.text(COMPANY.name, L, 50, { size: 11, bold: true, color: INK, align: 'right', width: R - L });
        g.text('NIF ' + COMPANY.nif, L, 65, { size: 8.5, color: MUT, align: 'right', width: R - L });
        g.text('Centro: ' + COMPANY.center, L, 77, { size: 8.5, color: MUT, align: 'right', width: R - L });
        g.rect(L, 98, R - L, 30, { fill: '#f8fafc', r: 5 });
        g.text('Periodo: ' + fdate(r.from) + ' – ' + fdate(r.to), L + 12, 104, { size: 9, bold: true, color: INK });
        g.text('Generado el ' + stamp(), L + 12, 116, { size: 8, color: MUT });
        g.text(data.emps.length === 1 ? '1 persona' : data.emps.length + ' personas', L, 110, { size: 9, color: MUT, align: 'right', width: R - L - 12 });
        y = 146;
      } else {
        g.text('Registro de jornada · ' + fdate(r.from) + ' – ' + fdate(r.to) + ' (continuación)', L, 44, { size: 9, bold: true, color: MUT });
        y = 66;
      }
    }
    var COLS = [[L + 8, 96, 'Fecha'], [L + 104, 110, 'Entradas'], [L + 214, 110, 'Salidas'], [L + 324, 56, 'Pausas'], [L + 380, 70, 'Horas'], [L + 450, R - L - 458, 'Notas']];
    function tableHead() {
      g.rect(L, y, R - L, 18, { fill: ACC, r: 3 });
      COLS.forEach(function (c, i) { g.text(c[2].toUpperCase(), c[0], y + 5.5, { size: 7.5, bold: true, color: '#ffffff', align: i === 3 || i === 4 ? 'right' : 'left', width: c[1] - 8 }); });
      y += 22;
    }
    function ensure(h, withHead) { if (y + h > H - 60) { g.addPage(); pageHead(false); if (withHead) tableHead(); } }
    pageHead(true);
    data.emps.forEach(function (x) {
      ensure(80, false);
      g.rect(L, y, R - L, 34, { fill: '#f1f5f9', r: 5 });
      g.rect(L, y, 3, 34, { fill: ACC });
      g.text(x.emp.name, L + 12, y + 6, { size: 11, bold: true, color: INK });
      g.text(x.emp.role + ' · NIF ' + x.emp.nif + ' (ficticio)', L + 12, y + 20, { size: 8, color: MUT });
      g.text(durShort(x.total), L, y + 6, { size: 12, bold: true, color: INK, align: 'right', width: R - L - 12 });
      g.text('previstas ' + durShort(x.planned), L, y + 21, { size: 7.5, color: MUT, align: 'right', width: R - L - 12 });
      y += 42;
      tableHead();
      if (!x.rows.length) { g.text('Sin días con turno en este periodo.', L + 8, y, { size: 8.5, color: MUT }); y += 18; }
      x.rows.forEach(function (row, i) {
        var lines = row.abs ? 1 : Math.max(row.ins.length, 1);
        var h = 8 + lines * 10;
        ensure(h + 4, true);
        if (i % 2) g.rect(L, y - 3, R - L, h, { fill: '#f8fafc' });
        g.text(fshort(row.date), COLS[0][0], y, { size: 8.5, color: INK });
        if (row.abs) {
          g.text(row.abs, COLS[1][0], y, { size: 8.5, color: '#6d28d9', bold: true });
        } else {
          row.ins.forEach(function (t, k) { g.text(t, COLS[1][0], y + k * 10, { size: 8.5, color: INK }); });
          row.outs.forEach(function (t, k) { g.text(t, COLS[2][0], y + k * 10, { size: 8.5, color: INK }); });
          g.text(row.pause ? row.pause + ' min' : '—', COLS[3][0], y, { size: 8.5, color: INK, align: 'right', width: COLS[3][1] - 8 });
          g.text(durShort(row.worked), COLS[4][0], y, { size: 8.5, bold: true, color: INK, align: 'right', width: COLS[4][1] - 8 });
          if (row.live) g.text('Jornada en curso', COLS[5][0], y, { size: 8, color: MUT });
        }
        y += h;
        g.line(L, y - 3, R, y - 3, { color: LINE, width: 0.5 });
      });
      y += 14;
    });
    ensure(60, false);
    y += 4;
    y += g.paragraph('El registro diario de jornada se conserva durante cuatro años y está a disposición de las personas trabajadoras, de sus representantes y de la Inspección de Trabajo (art. 34.9 del Estatuto de los Trabajadores). Este documento es una DEMOSTRACIÓN generada en el navegador con datos inventados.', L, y, R - L, { size: 8, color: MUT, lineHeight: 11 });
    /* Marca de agua y pie en todas las páginas */
    var n = g.pages.length;
    g.pages.forEach(function (ops, i) {
      g.ops = ops;
      g.text('INFORME DE DEMOSTRACIÓN — DATOS INVENTADOS', 60, H * 0.7, { size: 22, bold: true, color: WARN, opacity: 0.13, angle: 35 });
      g.line(L, H - 34, R, H - 34, { color: LINE, width: 0.5 });
      g.text(COMPANY.name + ' · Demo de TrustInTime · trustcore.es', L, H - 26, { size: 7.5, color: MUT });
      g.text('Página ' + (i + 1) + ' de ' + n, L, H - 26, { size: 7.5, color: MUT, align: 'right', width: R - L });
    });
    PDF.download(g.toBlob(), fileBase() + '.pdf');
    markDone('4');
    toast('PDF descargado: ' + fileBase() + '.pdf');
  }

  /* ---------------- Modal, menú, aviso, toast ---------------- */
  var lastFocus = null;
  function openModal(html) {
    var m = root.querySelector('[data-modal]');
    lastFocus = document.activeElement;
    m.innerHTML = html; m.hidden = false;
    document.documentElement.classList.add('dm-modal-open');
    var f = m.querySelector('select, input, button, a'); if (f) f.focus();
  }
  function closeModal() {
    var m = root.querySelector('[data-modal]'); if (!m || m.hidden) return;
    m.hidden = true; m.innerHTML = '';
    document.documentElement.classList.remove('dm-modal-open');
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }
  var NOTICE = {
    usuarios: ['Esto es una versión demo', 'Para dar de alta a tu equipo, pide acceso a TrustInTime.'],
    permisos: ['Esto es una versión demo', 'Los permisos por persona y por centro se configuran en la app completa. Pide acceso a TrustInTime.']
  };
  function notice(kind) {
    var n = NOTICE[kind] || NOTICE.usuarios;
    openModal('<div class="tit-modal__panel" role="dialog" aria-modal="true" aria-labelledby="tit-n-t"><h3 id="tit-n-t">' + n[0] + '</h3><p>' + n[1] + '</p><p>En la demo trabajas con un equipo inventado y nada sale de tu navegador.</p>' +
      '<div class="tit-actions" style="justify-content:flex-end"><button type="button" class="tit-btn tit-btn--ghost" data-close>Seguir probando</button><a class="tit-btn tit-btn--ghost" href="/productos/trustintime">Ver TrustInTime</a><a class="tit-btn tit-btn--blue" href="/contacto">Pedir acceso</a></div></div>');
  }
  function openMenu(key, btn) {
    var menu = root.querySelector('[data-menu]');
    if (!menu.hidden && menu.getAttribute('data-for') === key) { closeMenu(); return; }
    menu.innerHTML = MENUS[key].items.map(function (it) {
      return '<button type="button" class="tit-mi' + (it.go === state.route ? ' is-active' : '') + '" role="menuitem" ' + (it.go ? 'data-go="' + it.go + '"' : it.notice ? 'data-notice="' + it.notice + '"' : 'data-na="' + esc(it.na) + '"') + '>' + esc(it.label) + '<small>' + esc(it.sub) + '</small></button>';
    }).join('');
    var bar = root.querySelector('.tit-bar').getBoundingClientRect(), b = btn.getBoundingClientRect();
    menu.style.left = Math.max(8, b.left - bar.left) + 'px';
    menu.style.top = (b.bottom - bar.top + 6) + 'px';
    menu.setAttribute('data-for', key);
    menu.hidden = false;
    root.querySelectorAll('[data-menu-btn]').forEach(function (x) { x.setAttribute('aria-expanded', String(x === btn)); });
    var first = menu.querySelector('.tit-mi'); if (first) first.focus();
  }
  function closeMenu() {
    var menu = root.querySelector('[data-menu]'); if (!menu || menu.hidden) return;
    menu.hidden = true;
    root.querySelectorAll('[data-menu-btn]').forEach(function (x) { x.setAttribute('aria-expanded', 'false'); });
  }
  var toastTimer = null;
  function toast(text) {
    var host = root.querySelector('[data-toast-host]'); if (!host) return;
    host.innerHTML = '<div class="tit-toast" role="status">' + esc(text) + '</div>';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { host.innerHTML = ''; }, 3600);
  }

  /* ---------------- Pasos de la página ---------------- */
  function markDone(step) { if (state.done[step]) return; state.done[step] = true; persist(); syncSteps(); }
  function syncSteps() {
    document.querySelectorAll('[data-demo-step]').forEach(function (li) { li.classList.toggle('is-done', !!state.done[li.getAttribute('data-demo-step')]); });
  }
  document.querySelectorAll('[data-demo-go]').forEach(function (b) {
    b.addEventListener('click', function () {
      go(b.getAttribute('data-demo-go'));
      var mon = root.closest('.dm-monitor') || root;
      var top = mon.getBoundingClientRect().top + window.pageYOffset - 90;
      window.scrollTo({ top: top, behavior: 'smooth' });
    });
  });

  /* ---------------- Eventos ---------------- */
  root.addEventListener('click', function (ev) {
    var t = ev.target.closest('button, a');
    if (!t || !root.contains(t)) { if (!ev.target.closest('[data-menu]')) closeMenu(); return; }
    if (t.hasAttribute('data-menu-btn')) { openMenu(t.getAttribute('data-menu-btn'), t); return; }
    if (!t.closest('[data-menu]')) closeMenu();
    if (t.hasAttribute('data-go')) { go(t.getAttribute('data-go')); return; }
    if (t.hasAttribute('data-na')) { closeMenu(); state.naSection = t.getAttribute('data-na'); state.route = 'na'; persist(); render(); return; }
    if (t.hasAttribute('data-notice')) { closeMenu(); notice(t.getAttribute('data-notice')); return; }
    if (t.hasAttribute('data-close')) { closeModal(); return; }
    if (t.hasAttribute('data-theme-toggle')) { state.theme = state.theme === 'dark' ? 'light' : 'dark'; persist(); shell(); return; }
    if (t.hasAttribute('data-punch')) { punch(t.getAttribute('data-punch')); return; }
    if (t.hasAttribute('data-speed')) { state.speed = +t.getAttribute('data-speed'); persist(); render(); return; }
    if (t.hasAttribute('data-skip')) { state.sim = Math.min(86399, state.sim + 3600); persist(); live(); toast('Reloj adelantado una hora: ' + hms(state.sim).slice(0, 5)); return; }
    if (t.hasAttribute('data-reset-day')) { state.sim = START_SEC; state.punches = []; persist(); lastActions = ''; render(); toast('Día reiniciado a las 08:52. Tus fichajes de hoy se han borrado.'); return; }
    if (t.hasAttribute('data-week')) { state.weekOff = Math.max(-3, Math.min(3, state.weekOff + +t.getAttribute('data-week'))); persist(); render(); return; }
    if (t.hasAttribute('data-cal')) { var p = state.calMonth.split('-'), d = new Date(+p[0], +p[1] - 1 + +t.getAttribute('data-cal'), 1); state.calMonth = d.getFullYear() + '-' + pad(d.getMonth() + 1); persist(); render(); return; }
    if (t.hasAttribute('data-filter')) { state.filter = t.getAttribute('data-filter'); persist(); render(); return; }
    if (t.hasAttribute('data-new-abs')) { openNewAbsence(); return; }
    if (t.hasAttribute('data-cancel')) { var a = state.abs.filter(function (x) { return x.id === t.getAttribute('data-cancel'); })[0]; if (a && a.status === 'pend') { a.status = 'cancel'; persist(); render(); toast('Solicitud cancelada.'); } return; }
    if (t.hasAttribute('data-approve')) { decide(t.getAttribute('data-approve'), true); return; }
    if (t.hasAttribute('data-reject')) { decide(t.getAttribute('data-reject'), false); return; }
    if (t.hasAttribute('data-export')) { if (t.getAttribute('data-export') === 'pdf') exportPdf(); else exportCsv(); return; }
  });
  root.addEventListener('submit', function (ev) { if (ev.target.matches('[data-abs-form]')) { ev.preventDefault(); submitAbsence(); } });
  root.addEventListener('input', function (ev) { if (ev.target.closest('[data-abs-form]')) updateAbsCount(); });
  root.addEventListener('change', function (ev) {
    var el = ev.target;
    if (el.closest('[data-abs-form]')) { updateAbsCount(); return; }
    if (el.hasAttribute('data-rep')) { state.rep[el.getAttribute('data-rep')] = el.value; persist(); render(); }
  });
  root.addEventListener('mousedown', function (ev) { if (ev.target.matches('[data-modal]')) closeModal(); });
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape') return;
    var m = root.querySelector('[data-modal]');
    if (m && !m.hidden) { closeModal(); return; }
    closeMenu();
  });
  document.addEventListener('click', function (ev) { if (!root.contains(ev.target)) closeMenu(); });

  shell();
})();
