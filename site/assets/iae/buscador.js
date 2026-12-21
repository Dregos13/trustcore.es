/* Buscador de epígrafes del IAE y códigos CNAE-2009.
 * Todo ocurre en el navegador: carga dos JSON estáticos del propio sitio
 * (/data/iae.json y /data/cnae2009.json) y filtra en memoria. Sin APIs ni terceros.
 */
(function () {
  'use strict';
  var d = document;
  var root = d.querySelector('[data-iae]');
  if (!root) return;

  var input = root.querySelector('[data-iae-q]');
  var chips = root.querySelectorAll('[data-iae-f]');
  var list = root.querySelector('[data-iae-list]');
  var status = root.querySelector('[data-iae-status]');
  var more = root.querySelector('[data-iae-more]');
  var sugg = root.querySelector('[data-iae-sugg]');
  var form = root.querySelector('form');

  var PAGE = 40;
  var STOP = { de: 1, del: 1, la: 1, el: 1, los: 1, las: 1, y: 1, e: 1, en: 1, a: 1, al: 1, por: 1, para: 1, con: 1, o: 1, u: 1, un: 1, una: 1 };
  var SEC = { 1: 'Sección 1 · Empresariales', 2: 'Sección 2 · Profesionales', 3: 'Sección 3 · Artísticas' };
  var TYPE = { D: 'División', A: 'Agrupación', G: 'Grupo', E: 'Epígrafe' };
  var CTYPE = { S: 'Sección', D: 'División', G: 'Grupo', C: 'Clase' };

  var IAE = [], CNAE = [], names = {}, cnaeBy = {}, iaeByCnae = {};
  var filter = 'all', shown = PAGE, last = [], ready = false;

  function norm(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[«»"'().,;:¿?¡!/\-–—]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  // Raíz sencilla: «peluquero» encuentra «peluquería», «abogado» encuentra «abogados».
  function stem(w) {
    if (w.length > 5) w = w.replace(/(es|s)$/, '');
    if (w.length > 5) w = w.replace(/[aoe]$/, '');
    return w;
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  function prepare(iae, cnae) {
    iae.rows.forEach(function (r) {
      if (r.t === 'D') names[r.s + 'D' + r.c] = r.d;
      if (r.t === 'A') names[r.s + 'A' + r.c] = r.d;
      if (r.t === 'G') names[r.s + 'G' + r.c] = r.d;
    });
    cnae.rows.forEach(function (r) { cnaeBy[r.c] = r; });
    iae.rows.forEach(function (r, i) {
      (r.k || []).forEach(function (k) { (iaeByCnae[k] = iaeByCnae[k] || []).push(r); });
      IAE.push({ r: r, kind: 'iae', i: i, code: r.c, flat: r.c.replace('.', ''), d: ' ' + norm(r.d) + ' ', n: r.n ? ' ' + norm(r.n) + ' ' : '' });
    });
    cnae.rows.forEach(function (r, i) {
      CNAE.push({ r: r, kind: 'cnae', i: i, code: r.c, flat: r.c, d: ' ' + norm(r.t) + ' ', n: '' });
    });
  }

  function search(q) {
    var nq = norm(q);
    if (!nq) return [];
    var pool = filter === 'cnae' ? CNAE : filter === 'all' ? IAE.concat(CNAE) : IAE.filter(function (x) { return String(x.r.s) === filter; });
    var out = [];
    var codeQ = /^[0-9]+(\.[0-9]*)?$/.test(nq.replace(/ /g, '')) ? q.replace(/[^0-9.]/g, '') : '';
    if (codeQ) {
      var flatQ = codeQ.replace('.', '');
      pool.forEach(function (x) {
        var sc = 0;
        if (x.code === codeQ) sc = 100;
        else if (x.code.indexOf(codeQ) === 0) sc = 80 - x.code.length;
        else if (x.flat.indexOf(flatQ) === 0 && flatQ.length >= 3) sc = 60 - x.code.length;
        else if (x.kind === 'iae' && x.r.k && x.r.k.some(function (k) { return k.indexOf(flatQ) === 0; }) && flatQ.length >= 2) sc = 40;
        if (sc) out.push({ x: x, sc: sc });
      });
    } else {
      var toks = nq.split(' ').filter(function (w) { return w && !STOP[w]; }).map(stem);
      if (!toks.length) return [];
      pool.forEach(function (x) {
        var sc = 0;
        for (var j = 0; j < toks.length; j++) {
          var t = toks[j];
          if (x.d.indexOf(' ' + t) >= 0) sc += 10;
          else if (x.d.indexOf(t) >= 0) sc += 6;
          else if (x.n && x.n.indexOf(t) >= 0) sc += 2;
          else return;
        }
        if (x.kind === 'iae' && (x.r.t === 'E' || x.r.t === 'G')) sc += 1;
        if (x.kind === 'cnae') sc -= x.r.l === 'C' ? 1 : 2;
        if (x.r.x) sc -= 5;
        out.push({ x: x, sc: sc });
      });
    }
    out.sort(function (a, b) {
      if (b.sc !== a.sc) return b.sc - a.sc;
      if (a.x.kind !== b.x.kind) return a.x.kind === 'iae' ? -1 : 1;
      if (a.x.kind === 'iae' && a.x.r.s !== b.x.r.s) return a.x.r.s - b.x.r.s;
      return a.x.i - b.x.i;
    });
    return out.map(function (o) { return o.x; });
  }

  function copyBtn(text, label) {
    return '<button class="p-iae-copy" type="button" data-copy="' + esc(text) + '" aria-label="Copiar ' + esc(label) + '">' +
      '<svg class="tc-ico" aria-hidden="true"><use href="#i-copy"/></svg><span>Copiar</span></button>';
  }

  function cnaeChip(k) {
    var c = cnaeBy[k];
    return '<li><button class="p-iae-cnae" type="button" data-goto="' + esc(k) + '" title="' + esc(c ? c.t : '') + '"><b>' + esc(k) + '</b> ' + esc(c ? c.t : '') + '</button></li>';
  }

  function renderIae(x) {
    var r = x.r, path = [];
    path.push(SEC[r.s]);
    if (r.v != null && r.t !== 'D') path.push('División ' + r.v + (names[r.s + 'D' + r.v] ? ' ' + names[r.s + 'D' + r.v] : ''));
    if (r.a && r.t !== 'A') path.push('Agrupación ' + r.a + (names[r.s + 'A' + r.a] ? ' ' + names[r.s + 'A' + r.a] : ''));
    if (r.g && r.t === 'E') path.push('Grupo ' + r.g + (names[r.s + 'G' + r.g] ? ' ' + names[r.s + 'G' + r.g] : ''));
    var label = TYPE[r.t] + ' ' + r.c;
    var h = '<li class="p-iae-item' + (r.x ? ' is-gone' : '') + '">' +
      '<div class="p-iae-item__head"><span class="p-iae-code">' + esc(r.c) + '</span>' +
      '<span class="p-iae-kind">' + TYPE[r.t] + ' · Sección ' + r.s + '</span>' + copyBtn(r.c + ' ' + r.d, label) + '</div>' +
      '<p class="p-iae-desc">' + esc(r.d) + (r.x ? ' <em>(suprimido)</em>' : '') + '</p>' +
      '<p class="p-iae-path">' + esc(path.join(' › ')) + '</p>';
    if (r.k) h += '<div class="p-iae-rel"><p>CNAE-2009 <span class="p-iae-tag">orientativa</span></p><ul>' + r.k.map(cnaeChip).join('') + '</ul></div>';
    if (r.n) h += '<details class="p-iae-note"><summary>Nota oficial de la tarifa</summary><p>' + esc(r.n) + '</p></details>';
    return h + '</li>';
  }

  function renderCnae(x) {
    var r = x.r, path = [];
    var sec = CNAE.filter(function (y) { return y.r.l === 'S' && y.r.c === r.s; })[0];
    if (r.l !== 'S' && sec) path.push('Sección ' + sec.r.c + ' ' + sec.r.t);
    if (r.c.length >= 3 && cnaeBy[r.c.slice(0, 2)]) path.push('División ' + r.c.slice(0, 2) + ' ' + cnaeBy[r.c.slice(0, 2)].t);
    if (r.c.length === 4 && cnaeBy[r.c.slice(0, 3)]) path.push('Grupo ' + r.c.slice(0, 3) + ' ' + cnaeBy[r.c.slice(0, 3)].t);
    var rel = iaeByCnae[r.c] || [];
    var h = '<li class="p-iae-item p-iae-item--cnae">' +
      '<div class="p-iae-item__head"><span class="p-iae-code">' + esc(r.c) + '</span>' +
      '<span class="p-iae-kind">CNAE-2009 · ' + CTYPE[r.l] + '</span>' + copyBtn(r.c + ' ' + r.t, 'CNAE ' + r.c) + '</div>' +
      '<p class="p-iae-desc">' + esc(r.t) + '</p>' +
      (path.length ? '<p class="p-iae-path">' + esc(path.join(' › ')) + '</p>' : '');
    if (rel.length) {
      h += '<div class="p-iae-rel"><p>Epígrafes IAE relacionados <span class="p-iae-tag">orientativa</span></p><ul>' +
        rel.map(function (i) { return '<li><button class="p-iae-cnae" type="button" data-goto="' + esc(i.c) + '" data-goto-s="' + i.s + '"><b>' + esc(i.c) + '</b> ' + esc(i.d) + ' <small>(Secc. ' + i.s + ')</small></button></li>'; }).join('') + '</ul></div>';
    }
    return h + '</li>';
  }

  function paint() {
    var q = input.value;
    if (!ready) return;
    if (!q.trim()) {
      list.innerHTML = '';
      more.hidden = true;
      sugg.hidden = false;
      status.textContent = 'Escribe una actividad o un código para empezar.';
      return;
    }
    sugg.hidden = true;
    var slice = last.slice(0, shown);
    list.innerHTML = slice.map(function (x) { return x.kind === 'iae' ? renderIae(x) : renderCnae(x); }).join('');
    more.hidden = last.length <= shown;
    if (!last.length) {
      status.textContent = 'Sin resultados para «' + q.trim() + '». Prueba con otra palabra (por ejemplo, la actividad en singular) o cambia el filtro.';
    } else {
      status.textContent = last.length + (last.length === 1 ? ' resultado' : ' resultados') + (last.length > shown ? ' · mostrando ' + shown : '');
    }
  }

  var timer;
  function run(keepPage) {
    if (!keepPage) shown = PAGE;
    last = search(input.value);
    paint();
    try {
      var u = new URL(location.href);
      if (input.value.trim()) u.searchParams.set('q', input.value.trim()); else u.searchParams.delete('q');
      if (filter !== 'all') u.searchParams.set('f', filter); else u.searchParams.delete('f');
      history.replaceState(null, '', u.pathname + u.search + u.hash);
    } catch (e) { /* sin historial: no pasa nada */ }
  }

  function setFilter(f) {
    filter = f;
    [].forEach.call(chips, function (c) { c.setAttribute('aria-pressed', String(c.getAttribute('data-iae-f') === f)); });
  }

  input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 90); });
  if (form) form.addEventListener('submit', function (e) { e.preventDefault(); run(); });
  [].forEach.call(chips, function (c) {
    c.addEventListener('click', function () { setFilter(c.getAttribute('data-iae-f')); run(); });
  });
  more.addEventListener('click', function () { shown += PAGE * 2; paint(); });

  root.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('button') : null;
    if (!t) return;
    if (t.hasAttribute('data-copy')) {
      var txt = t.getAttribute('data-copy');
      var ok = function () { t.classList.add('is-done'); t.querySelector('span').textContent = 'Copiado'; setTimeout(function () { t.classList.remove('is-done'); t.querySelector('span').textContent = 'Copiar'; }, 1600); if (window.TC && TC.toast) TC.toast('Copiado: ' + txt.slice(0, 60)); };
      var fallback = function () {
        var ta = d.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        d.body.appendChild(ta); ta.select(); try { d.execCommand('copy'); ok(); } catch (err) { /* nada */ } d.body.removeChild(ta);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, fallback); else fallback();
    } else if (t.hasAttribute('data-goto')) {
      input.value = t.getAttribute('data-goto');
      setFilter(t.hasAttribute('data-goto-s') ? t.getAttribute('data-goto-s') : 'cnae');
      run();
      root.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (t.hasAttribute('data-iae-try')) {
      input.value = t.getAttribute('data-iae-try');
      run();
      input.focus();
    }
  });

  // Estado inicial desde la URL (?q=...&f=...)
  try {
    var p = new URLSearchParams(location.search);
    if (p.get('q')) input.value = p.get('q');
    var f = p.get('f');
    if (f && /^(all|1|2|3|cnae)$/.test(f)) setFilter(f);
  } catch (e) { /* nada */ }

  status.textContent = 'Cargando el listado oficial…';
  Promise.all([
    fetch('/data/iae.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
    fetch('/data/cnae2009.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
  ]).then(function (res) {
    prepare(res[0], res[1]);
    ready = true;
    root.classList.add('is-ready');
    run(true);
  }).catch(function () {
    status.textContent = 'No se pudo cargar el listado. Recarga la página o consulta las tarifas en el BOE.';
  });
})();
