/* ==========================================================================
   TrustCore · motor "Flujo" · cromo del sitio
   Navegación (ocultar/mostrar, megamenú, hoja móvil, enlace activo),
   transición entre páginas, diálogos, toasts, agenda (calendario incrustado
   bajo demanda) y carga diferida del asistente TrusTy (ElevenLabs).
   ========================================================================== */
import { root, motion, fine, $, $$, esc, ico, store, track, onScroll } from './core.js';

/* ---------- Diálogos ---------- */
export function openDialog(d) {
  if (!d || d.open) return;
  d.__opener = document.activeElement;
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  requestAnimationFrame(() => { d.classList.add('is-open'); });
}
export function closeDialog(d) {
  if (!d || !d.open) return;
  d.classList.remove('is-open');
  setTimeout(() => {
    if (d.close) d.close(); else d.removeAttribute('open');
    d.dispatchEvent(new CustomEvent('tc:dialog-closed'));
    if (d.__opener && d.__opener.focus && document.contains(d.__opener)) d.__opener.focus();
  }, motion ? 280 : 0);
}
/* makeDialog({ id, cls, label, html }) → <dialog> ya en el documento */
export function makeDialog(o) {
  const d = document.createElement('dialog');
  d.className = 'tc-dialog' + (o.cls ? ' ' + o.cls : '');
  if (o.id) d.id = o.id;
  if (o.labelledby) d.setAttribute('aria-labelledby', o.labelledby);
  else if (o.label) d.setAttribute('aria-label', o.label);
  d.innerHTML = '<div class="tc-dialog__panel tone-light">' +
    '<button class="tc-dialog__close" type="button" data-dialog-close aria-label="Cerrar">' + ico('close') + '</button>' +
    o.html + '</div>';
  document.body.appendChild(d);
  wireDialog(d);
  return d;
}
function wireDialog(d) {
  if (d.__wired) return;
  d.__wired = true;
  d.addEventListener('cancel', (e) => { e.preventDefault(); closeDialog(d); });
  d.addEventListener('click', (e) => { if (e.target === d) closeDialog(d); });
}
function initDialogs() {
  $$('dialog.tc-dialog').forEach(wireDialog);
  document.addEventListener('click', (e) => {
    const opener = e.target.closest('[data-dialog-open]');
    if (opener) {
      const d = document.getElementById(opener.getAttribute('data-dialog-open'));
      if (d) { e.preventDefault(); wireDialog(d); openDialog(d); }
      return;
    }
    const closer = e.target.closest('[data-dialog-close]');
    if (closer) closeDialog(closer.closest('dialog'));
  });
}

/* ---------- Toasts ---------- */
let toastBox = null;
export function toast(text, opts) {
  opts = opts || {};
  if (!toastBox) {
    toastBox = document.createElement('div');
    toastBox.className = 'tc-toasts';
    toastBox.setAttribute('role', 'status');
    toastBox.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastBox);
  }
  const t = document.createElement('div');
  t.className = 'tc-toast' + (opts.tone ? ' tc-toast--' + opts.tone : '');
  t.innerHTML = ico(opts.icon || (opts.tone === 'err' ? 'alert' : 'check')) + '<span>' + esc(text) + '</span>';
  toastBox.appendChild(t);
  requestAnimationFrame(() => { requestAnimationFrame(() => { t.classList.add('is-in'); }); });
  setTimeout(() => {
    t.classList.remove('is-in');
    setTimeout(() => { t.remove(); }, motion ? 400 : 0);
  }, opts.ms || 4200);
}

/* ---------- Agenda: calendario real de Google Appointments, incrustado al abrir ---------- */
const CALENDAR_URL = 'https://calendar.google.com/calendar/u/0/appointments/schedules/AcZssZ3Ow7HzstHH5pm8DcEiS39JHxT7YvijSbM2Hj_nvTOuebcpR1fXVL8Yrecyp4xJ4i8SfZogboFA';
let agenda = null;
export function openCalendar(e, source) {
  if (e && e.preventDefault) e.preventDefault();
  /* Evento de conversión dedicado para Google Ads. Se dispara en el clic,
     independientemente de si el iframe termina cargando. */
  track('tc_demo_click', { source: source || 'programmatic' });
  if (!agenda) {
    agenda = makeDialog({
      id: 'tc-agenda', cls: 'tc-dialog--agenda', labelledby: 'tc-agenda-t',
      html:
        '<header class="tc-agenda__head"><p class="tc-mono tc-mono--hi">Videollamada · eliges tú el hueco</p>' +
        '<h2 class="tc-dialog__title" id="tc-agenda-t">Agendar demo</h2></header>' +
        '<div class="tc-agenda__frame" data-agenda-frame></div>' +
        '<footer class="tc-agenda__foot">' +
          '<a href="tel:+34666609299" data-track="agenda_tel">' + ico('phone') + ' 666 60 92 99</a>' +
          '<a href="mailto:info@trustcore.es" data-track="agenda_mail">' + ico('mail') + ' info@trustcore.es</a>' +
          '<a href="' + CALENDAR_URL + '" target="_blank" rel="noopener" data-track="agenda_newtab">' + ico('external') + ' Abrir en una pestaña</a>' +
          '<span class="tc-mono">Respuesta en menos de 1 h en horario laboral</span>' +
        '</footer>'
    });
    /* al cerrar se descarga el calendario: la próxima vez empieza limpio */
    agenda.addEventListener('tc:dialog-closed', () => { $('[data-agenda-frame]', agenda).innerHTML = ''; });
  }
  const frame = $('[data-agenda-frame]', agenda);
  frame.classList.remove('is-loaded');
  frame.innerHTML = '<p class="tc-agenda__loading">Cargando el calendario</p>' +
    '<iframe src="' + CALENDAR_URL + '?gv=true" title="Calendario para agendar una demo con TrustCore"></iframe>';
  frame.querySelector('iframe').addEventListener('load', () => { frame.classList.add('is-loaded'); });
  openDialog(agenda);
  track('demo_modal_open');
}
function initCalendar() {
  document.addEventListener('click', (e) => {
    const opener = e.target.closest('[data-calendar-open]');
    if (opener) openCalendar(e, opener.dataset.track || 'programmatic');
  });
}

/* ---------- Seguimiento de CTAs (delegado: sirve para contenido añadido después) ---------- */
function initTracking() {
  const sent = track('tc_page_ready');
  if (!sent) {
    window.addEventListener('tc:consent:analytics-granted', function retry() {
      window.removeEventListener('tc:consent:analytics-granted', retry);
      track('tc_page_ready');
    });
  }
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-track]');
    if (!el) return;
    track('cta_click', {
      cta_label: el.dataset.track,
      cta_href: el.getAttribute('href') || '',
      cta_text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 120)
    });
  });
}

/* ---------- Navegación ---------- */
function initNav() {
  const nav = $('[data-nav]');
  const sheet = $('[data-sheet]');
  const sheetBtn = $('[data-sheet-toggle]');
  const toggles = $$('[data-menu-toggle]');
  const menus = toggles.map((b) => document.getElementById(b.getAttribute('aria-controls')));

  function setMenu(i, open) {
    const m = menus[i], b = toggles[i];
    if (!m) return;
    m.classList.toggle('is-open', open);
    b.setAttribute('aria-expanded', String(open));
  }
  function closeMenus(except) { toggles.forEach((b, i) => { if (i !== except) setMenu(i, false); }); }
  const anyOpen = () => menus.some((m) => m && m.classList.contains('is-open'));

  toggles.forEach((b, i) => {
    const m = menus[i];
    if (!m) return;
    const items = () => $$('a', m);
    let closeT = 0;
    b.addEventListener('click', () => {
      const open = m.classList.contains('is-open');
      /* con ratón, el hover ya lo abrió: el clic solo confirma */
      if (open && fine && b.matches(':hover') && !b.__kbd) return;
      closeMenus(i);
      setMenu(i, !open);
    });
    b.addEventListener('keydown', (e) => {
      b.__kbd = true;
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault(); closeMenus(i); setMenu(i, true);
        const first = items()[0];
        if (first) setTimeout(() => { first.focus(); }, 60);
      }
    });
    b.addEventListener('pointerdown', () => { b.__kbd = false; });
    m.addEventListener('keydown', (e) => {
      const list = items();
      const k = list.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); (list[k + 1] || list[0]).focus(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); (list[k - 1] || list[list.length - 1]).focus(); }
      else if (e.key === 'Home') { e.preventDefault(); list[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); list[list.length - 1].focus(); }
    });
    m.addEventListener('focusout', (e) => {
      if (!m.contains(e.relatedTarget) && e.relatedTarget !== b) setMenu(i, false);
    });
    m.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(i, false); });
    if (fine) {
      /* 220 ms de margen antes de cerrar: mover el ratón en diagonal no cierra el menú */
      const over = () => { clearTimeout(closeT); closeMenus(i); setMenu(i, true); };
      const out = () => { clearTimeout(closeT); closeT = setTimeout(() => { setMenu(i, false); }, 220); };
      [b, m].forEach((el) => { el.addEventListener('pointerenter', over); el.addEventListener('pointerleave', out); });
    }
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-menu-toggle], .tc-menu')) closeMenus(-1);
  });

  /* Hoja móvil */
  function setSheet(open) {
    if (!sheet) return;
    sheet.classList.toggle('is-open', open);
    sheetBtn.setAttribute('aria-expanded', String(open));
    sheetBtn.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    root.classList.toggle('is-sheet-open', open);
    if (open) {
      if (nav) nav.classList.remove('is-hidden');
      sheet.scrollTop = 0;
    }
    $$('main, .tc-foot').forEach((el) => { if (open) el.setAttribute('inert', ''); else el.removeAttribute('inert'); });
  }
  if (sheet && sheetBtn) {
    $$(':scope > *', sheet).forEach((el, i) => { el.style.setProperty('--i', i); });
    sheetBtn.addEventListener('click', () => { setSheet(!sheet.classList.contains('is-open')); });
    sheet.addEventListener('click', (e) => { if (e.target.closest('a, button')) setSheet(false); });
    /* el foco no sale de la hoja + la píldora mientras está abierta */
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab' || !sheet.classList.contains('is-open')) return;
      const f = [sheetBtn].concat($$('a, button', sheet));
      const first = f[0], lastEl = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
      else if (!f.includes(document.activeElement)) { e.preventDefault(); first.focus(); }
    });
    window.matchMedia('(min-width: 1001px)').addEventListener('change', (m) => { if (m.matches) setSheet(false); });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    toggles.forEach((b, i) => { if (menus[i] && menus[i].classList.contains('is-open')) { setMenu(i, false); b.focus(); } });
    if (sheet && sheet.classList.contains('is-open')) { setSheet(false); sheetBtn.focus(); }
  });

  /* La píldora se esconde al bajar y vuelve al subir */
  if (nav) {
    let lastY = window.scrollY, acc = 0;
    onScroll((y) => {
      const d = y - lastY; lastY = y;
      if ((d > 0) !== (acc > 0)) acc = 0;
      acc += d;
      const busy = anyOpen() || (sheet && sheet.classList.contains('is-open')) || nav.contains(document.activeElement);
      if (y < 240 || acc < -24 || busy) nav.classList.remove('is-hidden');
      else if (acc > 60) nav.classList.add('is-hidden');
    });
  }

  /* Enlace activo: aria-current en la píldora, los menús, la hoja y el pie */
  const path = (location.pathname.replace(/\/+$/, '').replace(/\.html$/, '')) || '/';
  $$('.tc-nav a[href], .tc-sheet a[href], .tc-foot a[href]').forEach((a) => {
    const href = (a.getAttribute('href') || '').replace(/\/+$/, '') || '/';
    if (href === '/' || href !== path) return;
    a.setAttribute('aria-current', 'page');
    const menu = a.closest('.tc-menu');
    if (menu) { const b = $('[aria-controls="' + menu.id + '"]'); if (b) b.classList.add('is-current'); }
  });
  /* las páginas de producto marcan "Productos" aunque no estén en el menú */
  if (/^\/productos(\/|$)/.test(path)) { const b = $('[aria-controls="tc-menu-productos"]'); if (b) b.classList.add('is-current'); }
}

/* ---------- Transición entre páginas ----------
   Con soporte: View Transitions entre documentos (el CSS hace el trabajo; aquí
   solo se decide qué elementos compartidos viajan). Sin soporte, o con ?vt=off
   para probarla, un telón curvo cubre la salida y descubre la llegada. */
function initTransitions() {
  const q = new URLSearchParams(location.search).get('vt');
  if (q === 'off') store.set('tc:novt', '1');
  if (q === 'on') store.del('tc:novt');
  const forced = store.get('tc:novt') === '1';
  const nativeVT = 'PageRevealEvent' in window && !forced;

  if (forced) {
    window.addEventListener('pageswap', (e) => { if (e.viewTransition) e.viewTransition.skipTransition(); });
    window.addEventListener('pagereveal', (e) => { if (e.viewTransition) e.viewTransition.skipTransition(); });
  }

  function isVisible(el) {
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight || r.width === 0) return false;
    let o = 1, n = el;
    while (n && n !== document.body) { o *= parseFloat(getComputedStyle(n).opacity); n = n.parentElement; }
    return o > 0.5;
  }
  /* data-vt="nombre": el elemento viaja a la página siguiente si allí hay otro con el mismo nombre.
     Solo se nombra lo que está a la vista en el momento del clic, y un nombre no se repite. */
  function tagShared() {
    const seen = {};
    $$('[data-vt]').forEach((el) => {
      const name = el.getAttribute('data-vt');
      const ok = name && !seen[name] && isVisible(el);
      if (ok) seen[name] = 1;
      el.style.viewTransitionName = ok ? name : 'none';
      if (ok) el.style.viewTransitionClass = el.hasAttribute('data-vt-text') ? 'tc-vt-text' : 'tc-vt';
    });
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.target && a.target !== '_self') return;
    if (a.hasAttribute('download') || a.hasAttribute('data-download') || a.hasAttribute('data-no-transition')) return;
    let url;
    try { url = new URL(a.href, location.href); } catch (err) { return; }
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname) return;              /* ancla de la misma página */
    if (/\.(pdf|zip|dmg|exe|msi|pkg|csv|xml|txt|mp4)$/i.test(url.pathname)) return;
    if (nativeVT) { tagShared(); return; }                       /* el navegador hace el resto */
    if (!motion) return;
    if (!document.body.classList.contains('tc-body')) return;    /* páginas sin migrar: navegación normal */
    e.preventDefault();
    store.set('tc:arrive', '1');
    root.classList.add('is-leaving');
    setTimeout(() => { location.href = url.href; }, 640);
  });
  if (root.classList.contains('is-arriving')) {
    const arrive = () => {
      requestAnimationFrame(() => { requestAnimationFrame(() => {
        root.classList.add('is-arrived');
        setTimeout(() => { root.classList.remove('is-arriving', 'is-arrived'); }, 900);
      }); });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrive); else arrive();
  }
  window.addEventListener('pageshow', (e) => { if (e.persisted) root.classList.remove('is-leaving', 'is-arriving', 'is-arrived'); });
}

/* ---------- TrusTy: agente de voz y chat (ElevenLabs) ----------
   El marcado <elevenlabs-convai> lo pone scripts/footer.mjs en todas las
   páginas publicadas, con la URL del script (versión fijada) en data-src.
   Aquí solo se carga ese script, y tarde: pesa ~480 KB comprimido, así que
   espera al evento load y a un momento libre del hilo principal para no
   competir con el primer pintado ni con la interacción.

   Privacidad: sin `user-id`, el widget calcula una huella del navegador
   (FingerprintJS) y la guarda en localStorage. Le damos en su lugar un id
   aleatorio que solo vive en esta pestaña, y que se guarda en sessionStorage
   únicamente cuando la persona inicia una conversación (para poder retomarla
   al cambiar de página). Nada se guarda antes de pulsar. */
function initAssistant() {
  const el = document.querySelector('elevenlabs-convai[data-src]');
  if (!el || root.hasAttribute('data-no-assistant') || document.body.hasAttribute('data-no-assistant')) return;
  if (window.__tcBotMounted) return;
  window.__tcBotMounted = true;

  const UID_KEY = 'tc_trusty_uid';
  let uid = null;
  try { uid = sessionStorage.getItem(UID_KEY); } catch (e) { /* sin sessionStorage */ }
  if (!uid) uid = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'tc-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  el.setAttribute('user-id', uid);
  /* En móvil, la variante mínima (orbe + llamar + chat): la tarjeta completa
     tapaba demasiado texto. En escritorio manda la configuración del agente. */
  const narrow = window.matchMedia ? window.matchMedia('(max-width: 520px)') : null;
  const fit = () => { if (narrow && narrow.matches) el.setAttribute('variant', 'tiny'); else el.removeAttribute('variant'); };
  fit();
  if (narrow && narrow.addEventListener) narrow.addEventListener('change', fit);
  el.addEventListener('elevenlabs-convai:call', () => {
    try { sessionStorage.setItem(UID_KEY, uid); } catch (e) { /* sin sessionStorage */ }
    track('trusty_call');
  });

  const load = () => {
    if (document.getElementById('tc-trusty-widget')) return;
    const s = document.createElement('script');
    s.id = 'tc-trusty-widget';
    s.src = el.getAttribute('data-src');
    s.async = true;
    s.type = 'text/javascript';
    document.body.appendChild(s);
  };
  const idle = () => {
    if ('requestIdleCallback' in window) requestIdleCallback(load, { timeout: 4000 });
    else setTimeout(load, 1500);
  };
  if (document.readyState === 'complete') idle();
  else window.addEventListener('load', idle, { once: true });
}

export function initChrome() {
  initTracking();
  initDialogs();
  initCalendar();
  initNav();
  initTransitions();
  initAssistant();
}
