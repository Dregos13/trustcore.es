/* ==========================================================================
   Demo de TrustInFacts · /demo-trustinfacts
   Réplica navegable del renderer de la app de escritorio (TrustBill), todo en
   el navegador: sin fetch, sin formularios que envíen nada, sin almacenamiento
   persistente. El estado de la demo vive en sessionStorage y solo contiene
   datos inventados. El PDF se dibuja con window.TCDemoPDF (demo-pdf.js).

   Fiscalidad tomada de TrustBill:
   · Tipos de IVA e IPSI del selector: apps/desktop/src/renderer/utils/taxOptions.ts
   · Tipos de IPSI por territorio: prisma/seeds/accounting/taxCatalog.ts
     (Ceuta, Ordenanza del IPSI, BOCCE 6.391 de 15/03/2024, art. 33;
      Melilla, Ordenanza del IPSI, BOME 5.857 de 04/05/2021, Anexo 1)
   · Categoría «Producción de bienes muebles» al 4 %: prisma/seed.ts
   · No mezclar IVA e IPSI, ni servicios y artículos en IPSI:
     packages/shared/src/taxKind.ts
   ========================================================================== */
(function () {
  'use strict';

  var root = document.querySelector('[data-tif]');
  if (!root) return;
  var PDF = window.TCDemoPDF;

  /* ---------------- Datos inventados ---------------- */
  var COMPANY = {
    name: 'Tu Empresa Demo, S.L.',
    nif: 'DEMO-B-00000000',
    address: 'Calle del Ejemplo, 1',
    city: '00000 Ciudad Demo',
    phone: '600 000 000',
    email: 'facturas@empresa-demo.example',
    iban: 'ES00 0000 0000 0000 0000 0000',
    bank: 'Banco Ficticio'
  };

  var TERR = {
    CE: { label: 'Ceuta', regime: 'IPSI', regimeLabel: 'IPSI Ceuta' },
    ML: { label: 'Melilla', regime: 'IPSI', regimeLabel: 'IPSI Melilla' },
    PEN: { label: 'Península', regime: 'IVA', regimeLabel: 'IVA' }
  };

  var CLIENTS = [
    { id: 'c1', name: 'Ana Martín Ruiz', kind: 'Autónoma', nif: 'DEMO-0000001-A', address: 'Calle de Prueba, 12, 2.º B', pc: '51001', city: 'Ceuta', terr: 'CE', email: 'ana.martin@cliente-demo.example', phone: '600 000 101', activity: 'Peluquería' },
    { id: 'c2', name: 'Brisa del Estrecho, S.L.', kind: 'Sociedad limitada', nif: 'DEMO-B-0000002', address: 'Avenida Inventada, 7, local 3', pc: '51002', city: 'Ceuta', terr: 'CE', email: 'administracion@brisa-demo.example', phone: '600 000 102', activity: 'Hostelería' },
    { id: 'c3', name: 'Construcciones Ejemplo Melilla, S.L.', kind: 'Sociedad limitada', nif: 'DEMO-B-0000003', address: 'Calle Ficticia, 45', pc: '52001', city: 'Melilla', terr: 'ML', email: 'obras@construcciones-demo.example', phone: '600 000 103', activity: 'Construcción' },
    { id: 'c4', name: 'Javier Ortega Sanz', kind: 'Autónomo', nif: 'DEMO-0000004-J', address: 'Paseo de Muestra, 3', pc: '52004', city: 'Melilla', terr: 'ML', email: 'javier.ortega@cliente-demo.example', phone: '600 000 104', activity: 'Fontanería' },
    { id: 'c5', name: 'Distribuciones Demo Levante, S.L.', kind: 'Sociedad limitada', nif: 'DEMO-B-0000005', address: 'Polígono Simulado, nave 9', pc: '46000', city: 'Valencia', terr: 'PEN', email: 'compras@levante-demo.example', phone: '600 000 105', activity: 'Distribución' },
    { id: 'c6', name: 'Lucía Romero Gil', kind: 'Autónoma', nif: 'DEMO-0000006-L', address: 'Plaza Imaginaria, 8, 1.º', pc: '28000', city: 'Madrid', terr: 'PEN', email: 'lucia.romero@cliente-demo.example', phone: '600 000 106', activity: 'Diseño gráfico' }
  ];

  /* iva: tipo de IVA. ipsi: tipo de IPSI por territorio, con su fuente. */
  var ITEMS = [
    { id: 'p1', type: 'producto', ref: 'ART-001', name: 'Caja de fruta de temporada (10 kg)', unit: 'ud', price: 1850, iva: 4, ivaNote: 'IVA superreducido (art. 91.Dos LIVA)', ipsi: { CE: 4, ML: 4 }, ipsiNote: 'Categoría IPSI «Producción de bienes muebles», tipo por defecto 4 %' },
    { id: 'p2', type: 'producto', ref: 'ART-002', name: 'Pack de agua mineral 6 × 1,5 L', unit: 'ud', price: 320, iva: 10, ivaNote: 'IVA reducido (art. 91.Uno LIVA)', ipsi: { CE: 4, ML: 4 }, ipsiNote: 'Categoría IPSI «Producción de bienes muebles», tipo por defecto 4 %' },
    { id: 'p3', type: 'producto', ref: 'ART-003', name: 'Silla de oficina ergonómica', unit: 'ud', price: 14900, iva: 21, ivaNote: 'IVA general (art. 90 LIVA)', ipsi: { CE: 4, ML: 4 }, ipsiNote: 'Categoría IPSI «Producción de bienes muebles», tipo por defecto 4 %' },
    { id: 's1', type: 'servicio', ref: 'SRV-001', name: 'Mantenimiento informático mensual', unit: 'mes', price: 6000, iva: 21, ivaNote: 'IVA general (art. 90 LIVA)', ipsi: { CE: 4, ML: 4 }, ipsiNote: 'Servicios, tipo general: Ceuta art. 33.Dos · Melilla Anexo 1, apdo. Cuarto' },
    { id: 's2', type: 'servicio', ref: 'SRV-002', name: 'Campaña de publicidad en redes sociales', unit: 'ud', price: 35000, iva: 21, ivaNote: 'IVA general (art. 90 LIVA)', ipsi: { CE: 0.5, ML: 0.5 }, ipsiNote: 'Publicidad: 0,5 % en Ceuta (art. 33.Dos) y en Melilla (Anexo 1, apdo. Cuarto)' },
    { id: 's3', type: 'servicio', ref: 'SRV-003', name: 'Menú del día para empresa (por comensal)', unit: 'comensal', price: 1400, iva: 10, ivaNote: 'IVA reducido, hostelería (art. 91.Uno LIVA)', ipsi: { CE: 2, ML: 1 }, ipsiNote: 'Restaurante de un tenedor: 2 % en Ceuta (art. 33.Dos), 1 % en Melilla (Anexo 1, apdo. Cuarto)' }
  ];

  /* Selectores de tipo de la app (taxOptions.ts). El 2 % de Ceuta entra como
     «IPSI personalizado», que es como lo da de alta la empresa en Ajustes. */
  var IVA_OPTIONS = [21, 10, 4, 0];
  var IPSI_OPTIONS = [10.5, 10, 8, 4, 2, 1, 0.5, 0];
  var SPLIT_MSG = 'En régimen IPSI, los servicios y los artículos deben ir en facturas separadas. Genera una factura para el servicio y otra para los artículos.';

  /* Menú: secciones y entradas reales de App.tsx (toolbarSections). */
  var SECTIONS = [
    { id: 'catalogo', label: 'Catálogo', icon: 'grid', items: [
      { label: 'Clientes', icon: 'users', go: 'clientes' },
      { label: 'Proveedores', icon: 'truck' },
      { label: 'Productos', icon: 'box', go: 'productos' },
      { label: 'Servicios', icon: 'spark', go: 'servicios' },
      { label: 'Inventario', icon: 'box' }] },
    { id: 'ventas', label: 'Ventas', icon: 'receipt', items: [
      { label: 'Presupuestos', icon: 'document' },
      { label: 'Ventas', icon: 'receipt' },
      { label: 'Facturas emitidas', icon: 'document', go: 'facturas' },
      { label: 'Nueva factura', icon: 'receipt', go: 'nueva', sub: 'Elige cliente, conceptos y emite' },
      { label: 'Facturas simplificadas', icon: 'receipt' }] },
    { id: 'gastos', label: 'Gastos', icon: 'wallet', items: [
      { label: 'Compras', icon: 'truck', sub: 'Facturas de tus proveedores' },
      { label: 'Albaranes', icon: 'box', sub: 'Recepción de mercancía' },
      { label: 'Otros gastos', icon: 'wallet', sub: 'Gastos sin factura de proveedor' },
      { label: 'Escanear gasto', icon: 'spark', sub: 'Registrar ticket o factura recibida' },
      { label: 'Alquileres', icon: 'building', sub: 'Mod. 115, 180, 347' },
      { label: 'Nóminas', icon: 'users', sub: 'Mod. 111, 130, 190' },
      { label: 'IPSI recibidos', icon: 'shield', sub: 'Mod. 001' }] },
    { id: 'analisis', label: 'Análisis', icon: 'chart', items: [
      { label: 'Panel general', icon: 'chart' },
      { label: 'Rendimiento', icon: 'chart' },
      { label: 'Previsión ingresos', icon: 'chart' },
      { label: 'Previsión gastos', icon: 'chart' },
      { label: 'Análisis de ingresos', icon: 'chart' },
      { label: 'Análisis geográfico', icon: 'chart' },
      { label: 'Mi situación fiscal', icon: 'shield' },
      { label: 'Calendario fiscal', icon: 'calendar' }] },
    { id: 'fiscal', label: 'Fiscal', icon: 'shield', mega: true, items: [
      { label: 'Modelo 001 (IPSI Ceuta)', icon: 'document' },
      { label: 'Modelo 420 (IPSI Melilla)', icon: 'document' },
      { label: 'Modelo 111 (Retenciones)', icon: 'document' },
      { label: 'Modelo 115 (Alquileres)', icon: 'document' },
      { label: 'Modelo 130 (IRPF fraccionado)', icon: 'document' },
      { label: 'Modelo 303 (IVA)', icon: 'document' },
      { label: 'Modelo 347 (Operaciones terceros)', icon: 'document' },
      { label: 'Modelo 390 (Resumen IVA)', icon: 'document' },
      { label: 'Centro Control VERI*FACTU', icon: 'shield' },
      { label: 'Cola VERI*FACTU', icon: 'shield' },
      { label: 'Cadena de integridad', icon: 'shield', sub: 'Auditoría de hashes encadenados' }] },
    { id: 'contabilidad', label: 'Contabilidad', icon: 'document', mega: true, items: [
      { label: 'Resumen y balance', icon: 'chart', sub: 'Sumas y saldos' },
      { label: 'Asientos', icon: 'document' },
      { label: 'Libro Diario', icon: 'document' },
      { label: 'Mayor', icon: 'document' },
      { label: 'Plan de cuentas', icon: 'document' },
      { label: 'Extractos bancarios', icon: 'wallet', sub: 'Norma 43, camt.053 y open banking' },
      { label: 'Conciliación bancaria', icon: 'wallet' },
      { label: 'Inmovilizado', icon: 'building' },
      { label: 'Cierre de ejercicio', icon: 'calendar' },
      { label: 'Cuentas anuales', icon: 'document' }] },
    { id: 'ajustes', label: 'Ajustes', icon: 'settings', items: [
      { label: 'Mi perfil', icon: 'user', sub: 'Tus datos, contraseña y accesos' },
      { label: 'Apariencia', icon: 'spark', sub: 'Tema y colores' },
      { label: 'Empresa', icon: 'building' },
      { label: 'Equipo', icon: 'users', sub: 'Usuarios, permisos y accesos' },
      { label: 'Importador', icon: 'document', sub: 'Importar desde CSV / Excel' },
      { label: 'Exportar para asesoría', icon: 'document', sub: 'Excel para tu gestor fiscal' }] }
  ];
  var ROUTE_SECTION = { clientes: 'catalogo', productos: 'catalogo', servicios: 'catalogo', facturas: 'ventas', nueva: 'ventas', factura: 'ventas' };

  /* ---------------- Utilidades ---------------- */
  var ICONS = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    chart: '<path d="M4 19h16"/><rect x="6" y="10" width="3" height="7" rx="1"/><rect x="11" y="6" width="3" height="11" rx="1"/><rect x="16" y="12" width="3" height="5" rx="1"/>',
    settings: '<path d="M4 6h16"/><circle cx="9" cy="6" r="2"/><path d="M4 12h16"/><circle cx="15" cy="12" r="2"/><path d="M4 18h16"/><circle cx="7" cy="18" r="2"/>',
    document: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M9 12h6"/><path d="M9 16h6"/>',
    receipt: '<path d="M7 3h10v18l-2-1-2 1-2-1-2 1-2-1-2 1z"/><path d="M9 9h6"/><path d="M9 13h6"/>',
    users: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M3 20c0-3 3-5 5-5"/><path d="M21 20c0-3-3-5-5-5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 4-6 8-6s8 2 8 6"/>',
    box: '<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/>',
    truck: '<path d="M3 7h11v8H3z"/><path d="M14 10h4l3 3v2h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
    shield: '<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6l7-3z"/>',
    building: '<rect x="4" y="3" width="8" height="18" rx="1"/><rect x="12" y="7" width="8" height="14" rx="1"/><path d="M7 7h2M7 11h2M7 15h2M15 11h2M15 15h2"/>',
    spark: '<path d="M12 3l2.4 5.1L20 10l-5.6 1.9L12 17l-2.4-5.1L4 10l5.6-1.9z"/>',
    wallet: '<rect x="2" y="6" width="20" height="13" rx="2"/><path d="M2 10h20"/><circle cx="17" cy="14" r="1.5"/>',
    calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18"/><path d="M8 2v4M16 2v4"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    caret: '<path d="M6 9l6 6 6-6"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>'
  };
  function ico(name, cls) { return '<svg class="' + (cls || 'tif-ico') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (ICONS[name] || ICONS.grid) + '</svg>'; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function money(c) {
    var neg = c < 0; c = Math.abs(Math.round(c));
    var e = Math.floor(c / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (neg ? '−' : '') + e + ',' + ('0' + (c % 100)).slice(-2) + ' €';
  }
  function rate(r) { return String(r).replace('.', ',') + ' %'; }
  function qtyFmt(q) { return String(Math.round(q * 100) / 100).replace('.', ','); }
  function today() { var d = new Date(); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
  function addDays(n) { var d = new Date(); d.setDate(d.getDate() + n); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }

  /* ---------------- Estado (sessionStorage, solo datos de demo) ---------------- */
  var KEY = 'tc-demo-trustinfacts';
  var state = { route: 'inicio', sel: null, theme: 'dark', invoices: [], seq: 0, done: {}, draft: null };
  try { var saved = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (saved && typeof saved === 'object') { for (var k in saved) if (k in state) state[k] = saved[k]; } } catch (e) { /* sin estado previo */ }
  function persist() { try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* modo privado: la demo sigue funcionando en memoria */ } }

  /* ---------------- Cálculo fiscal ---------------- */
  function regimeFor(draft) {
    var client = byId(CLIENTS, draft.clientId);
    var detected = client ? TERR[client.terr].regime : null;
    var regime = draft.regime || detected;
    var terr = client && client.terr !== 'PEN' ? client.terr : 'CE';
    return { regime: regime, detected: detected, terr: terr, client: client };
  }
  function autoRate(item, reg) {
    if (!item || !reg.regime) return 0;
    return reg.regime === 'IVA' ? item.iva : item.ipsi[reg.terr];
  }
  function computeTotals(lines) {
    var groups = {}, base = 0;
    lines.forEach(function (l) {
      var b = Math.round(l.qty * l.price);
      base += b;
      var key = String(l.rate);
      groups[key] = groups[key] || { rate: l.rate, base: 0 };
      groups[key].base += b;
    });
    var breakdown = Object.keys(groups).map(function (k) { var g = groups[k]; g.tax = Math.round(g.base * g.rate / 100); return g; })
      .sort(function (a, b) { return b.rate - a.rate; });
    var tax = breakdown.reduce(function (s, g) { return s + g.tax; }, 0);
    return { base: base, tax: tax, total: base + tax, breakdown: breakdown };
  }

  /* ---------------- Marco de la app ---------------- */
  var content, menuEl, modalEl;
  function shell() {
    root.innerHTML =
      '<div class="tif' + (state.theme === 'light' ? ' tif--light' : '') + '" data-tif-app>' +
        '<p class="tif-banner" role="note"><b>VERSIÓN DEMO</b> — datos inventados. Las facturas no tienen validez fiscal y no se envían a la AEAT.</p>' +
        '<header class="tif-bar">' +
          '<span class="tif-lights" aria-hidden="true"><i></i><i></i><i></i></span>' +
          '<button class="tif-brand" type="button" data-go="inicio" aria-label="TrustInFacts, inicio de la demo">' +
            '<img src="/assets/trustinfacts-logo.png" alt="" width="32" height="32">' +
            '<span class="tif-brand__text"><strong>TrustInFacts</strong><span>Panel de gestión</span></span>' +
          '</button>' +
          '<span class="tif-company">Empresa <b>' + esc(COMPANY.name) + '</b></span>' +
          '<nav class="tif-toolbar" aria-label="Secciones de la app">' +
            SECTIONS.map(function (s) {
              return '<button class="tif-trigger" type="button" data-section="' + s.id + '" aria-haspopup="true" aria-expanded="false">' +
                ico(s.icon) + '<span>' + esc(s.label) + '</span>' + ico('caret', 'tif-caret') + '</button>';
            }).join('') +
          '</nav>' +
          '<div class="tif-bar__end">' +
            '<button class="tif-btn tif-btn--ghost tif-btn--icon tif-btn--xs" type="button" data-theme-toggle aria-label="Cambiar entre tema oscuro y claro" title="Cambiar tema">' + ico(state.theme === 'light' ? 'moon' : 'sun') + '</button>' +
            '<button class="tif-btn tif-btn--ghost tif-btn--xs tif-logout" type="button" data-notice="sesion">Cerrar sesión</button>' +
          '</div>' +
        '</header>' +
        '<div class="tif-menu tif-scroll" role="menu" hidden data-menu></div>' +
        '<main class="tif-content tif-scroll" data-content tabindex="-1" aria-live="polite"></main>' +
        '<div class="tif-modal" hidden data-modal role="dialog" aria-modal="true" aria-labelledby="tif-modal-t"></div>' +
      '</div>';
    content = root.querySelector('[data-content]');
    menuEl = root.querySelector('[data-menu]');
    modalEl = root.querySelector('[data-modal]');
  }

  function setActiveTrigger() {
    var base = state.route.split(':')[0];
    var sec = ROUTE_SECTION[base] || (base === 'na' ? state.naSection : null);
    root.querySelectorAll('[data-section]').forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-section') === sec); });
  }

  /* ---------------- Menús desplegables ---------------- */
  var openSection = null;
  function closeMenu() {
    if (!openSection) return;
    menuEl.hidden = true;
    var t = root.querySelector('[data-section="' + openSection + '"]');
    if (t) { t.classList.remove('is-open'); t.setAttribute('aria-expanded', 'false'); }
    openSection = null;
  }
  function openMenu(id, trigger) {
    if (openSection === id) { closeMenu(); return; }
    closeMenu();
    var s = SECTIONS.filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    var cur = currentItemLabel();
    menuEl.className = 'tif-menu tif-scroll' + (s.mega ? ' tif-menu--mega' : '');
    menuEl.innerHTML = '<p class="tif-menu__title">' + esc(s.label) + '</p><div class="tif-menu__items">' +
      s.items.map(function (it) {
        return '<button class="tif-mi' + (cur === it.label ? ' is-active' : '') + '" type="button" role="menuitem" ' +
          (it.go ? 'data-go="' + it.go + '"' : 'data-na="' + esc(it.label) + '" data-na-section="' + s.id + '"') + '>' +
          ico(it.icon) + '<span class="tif-mi__label">' + esc(it.label) + (it.sub ? '<span class="tif-mi__sub">' + esc(it.sub) + '</span>' : '') + '</span>' +
          (it.go ? '<span class="tif-mi__tag">En la demo</span>' : '') + '</button>';
      }).join('') + '</div>';
    menuEl.hidden = false;
    var app = root.querySelector('[data-tif-app]').getBoundingClientRect();
    var r = trigger.getBoundingClientRect();
    var left = Math.max(8, Math.min(r.left - app.left, app.width - menuEl.offsetWidth - 8));
    menuEl.style.left = left + 'px';
    menuEl.style.top = (r.bottom - app.top + 6) + 'px';
    trigger.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    openSection = id;
    var first = menuEl.querySelector('.tif-mi');
    if (first) first.focus({ preventScroll: true });
  }
  function currentItemLabel() {
    var base = state.route.split(':')[0];
    return { clientes: 'Clientes', productos: 'Productos', servicios: 'Servicios', facturas: 'Facturas emitidas', nueva: 'Nueva factura', factura: 'Facturas emitidas' }[base] || (base === 'na' ? state.route.slice(3) : '');
  }

  /* ---------------- Aviso «versión demo» ---------------- */
  var NOTICE = {
    cliente: 'Para crear tus clientes, pide acceso a TrustInFacts.',
    'cliente-editar': 'Para editar tus clientes, pide acceso a TrustInFacts.',
    'cliente-borrar': 'Para gestionar tus clientes, pide acceso a TrustInFacts.',
    producto: 'Para crear tus productos y servicios, pide acceso a TrustInFacts.',
    'producto-editar': 'Para editar tus productos y servicios, pide acceso a TrustInFacts.',
    sesion: 'En la demo no hay cuentas ni contraseñas. Para usar TrustInFacts con tu empresa, pide acceso.'
  };
  var lastFocus = null;
  function notice(kind) {
    closeMenu();
    lastFocus = document.activeElement;
    modalEl.innerHTML = '<div class="tif-modal__panel">' +
      '<h3 id="tif-modal-t">' + ico('info') + 'Esto es una versión demo</h3>' +
      '<p>' + esc(NOTICE[kind] || NOTICE.cliente) + '</p>' +
      '<p>En la demo trabajas con clientes, productos y servicios inventados, y nada sale de tu navegador.</p>' +
      '<div class="tif-modal__actions">' +
        '<button class="tif-btn tif-btn--ghost" type="button" data-modal-close>Seguir probando</button>' +
        '<a class="tif-btn tif-btn--ghost" href="/productos/trustinfacts">Ver TrustInFacts</a>' +
        '<a class="tif-btn" href="/contacto">Pedir acceso</a>' +
      '</div></div>';
    modalEl.hidden = false;
    document.documentElement.classList.add('dm-modal-open');
    var btn = modalEl.querySelector('[data-modal-close]');
    if (btn) btn.focus();
  }
  function closeModal() {
    modalEl.hidden = true; modalEl.innerHTML = '';
    document.documentElement.classList.remove('dm-modal-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  function toast(text) {
    var app = root.querySelector('[data-tif-app]');
    var t = document.createElement('div');
    t.className = 'tif-toast'; t.setAttribute('role', 'status'); t.textContent = text;
    app.appendChild(t);
    setTimeout(function () { t.remove(); }, 3200);
  }

  /* ---------------- Progreso del recorrido (fuera del monitor) ---------------- */
  function markDone(step) {
    if (!state.done[step]) { state.done[step] = true; persist(); }
    document.querySelectorAll('[data-demo-step]').forEach(function (li) {
      li.classList.toggle('is-done', !!state.done[li.getAttribute('data-demo-step')]);
    });
  }

  /* ---------------- Vistas ---------------- */
  function head(title, sub, actions) {
    return '<div class="tif-head"><div><h2>' + esc(title) + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' +
      (actions ? '<div class="tif-actions">' + actions + '</div>' : '') + '</div>';
  }
  function regimePill(terr) {
    var t = TERR[terr];
    return '<span class="tif-pill ' + (t.regime === 'IVA' ? 'tif-pill--iva' : 'tif-pill--ipsi') + '">' + esc(t.regimeLabel) + '</span>';
  }

  function viewInicio() {
    var tot = state.invoices.reduce(function (s, inv) { return s + inv.totals.total; }, 0);
    return '<section class="tif-page">' +
      head('Hola, esto es TrustInFacts', 'Una empresa de prueba con clientes en Ceuta, Melilla y la península. Emite una factura y mira cómo la app elige IVA o IPSI por ti.',
        '<button class="tif-btn" type="button" data-go="nueva">' + ico('plus') + 'Nueva factura</button>') +
      '<div class="tif-kpis">' +
        '<div class="tif-kpi"><span>Clientes</span><strong>' + CLIENTS.length + '</strong><small>2 en Ceuta, 2 en Melilla, 2 en la península</small></div>' +
        '<div class="tif-kpi"><span>Catálogo</span><strong>' + ITEMS.length + '</strong><small>3 productos y 3 servicios</small></div>' +
        '<div class="tif-kpi"><span>Facturas de demo</span><strong>' + state.invoices.length + '</strong><small>Emitidas en esta visita</small></div>' +
        '<div class="tif-kpi"><span>Facturado (demo)</span><strong>' + money(tot) + '</strong><small>Sin validez fiscal</small></div>' +
      '</div>' +
      '<div class="tif-steps">' +
        step(1, 'Mira tus clientes', 'Cada ficha guarda su territorio: de ahí sale si la factura lleva IVA o IPSI.', 'Abrir Clientes', 'clientes') +
        step(2, 'Revisa el catálogo', 'Productos y servicios con su IVA y su IPSI de Ceuta y Melilla.', 'Abrir Servicios', 'servicios') +
        step(3, 'Emite una factura', 'Elige cliente y conceptos. Base, cuota y total se calculan solos.', 'Nueva factura', 'nueva') +
        step(4, 'Descarga el PDF', 'La factura sale con la plantilla «Tarjeta» de la app, marcada como demo.', 'Ver facturas', 'facturas') +
      '</div></section>';
  }
  function step(n, title, text, cta, go) {
    return '<button class="tif-step" type="button" data-go="' + go + '"><span class="tif-step__n">' + n + '</span><strong>' + esc(title) + '</strong><p>' + esc(text) + '</p><em>' + esc(cta) + ' →</em></button>';
  }

  function viewClientes() {
    var q = (state.q || '').toLowerCase();
    var list = CLIENTS.filter(function (c) { return !q || (c.name + ' ' + c.nif + ' ' + c.city).toLowerCase().indexOf(q) !== -1; });
    var sel = state.sel ? byId(CLIENTS, state.sel) : null;
    var cols = '--cols: minmax(200px, 2fr) 150px minmax(110px, 1fr) 120px 130px';
    return '<section class="tif-page">' +
      head('Clientes', 'Fichas de tus clientes con sus datos fiscales. El territorio decide el impuesto de la factura.',
        '<button class="tif-btn" type="button" data-notice="cliente">' + ico('plus') + 'Nuevo cliente</button>') +
      '<div class="tif-body"><div class="tif-main tif-card tif-card--flush">' +
        '<div class="tif-tools"><label class="tif-search">' + ico('search') + '<input type="search" placeholder="Busca por nombre, NIF o localidad" value="' + esc(state.q || '') + '" data-search aria-label="Buscar clientes"></label>' +
        '<span class="tif-count"><b>' + list.length + '</b> clientes</span></div>' +
        '<div class="tif-table" role="table" aria-label="Clientes">' +
          '<div class="tif-row tif-row--head" role="row" style="' + cols + '"><span>Nombre</span><span class="tif-hide-sm">NIF</span><span class="tif-hide-sm">Localidad</span><span>Régimen</span><span class="tif-hide-sm">Tipo</span></div>' +
          (list.length ? list.map(function (c) {
            return '<button class="tif-row' + (sel && sel.id === c.id ? ' is-selected' : '') + '" type="button" role="row" style="' + cols + '" data-pick="' + c.id + '">' +
              '<span><span class="tif-strong">' + esc(c.name) + '</span><span class="tif-sub">' + esc(c.activity) + '</span></span>' +
              '<span class="tif-hide-sm tif-muted">' + esc(c.nif) + '</span>' +
              '<span class="tif-hide-sm">' + esc(c.city) + '</span>' +
              '<span>' + regimePill(c.terr) + '</span>' +
              '<span class="tif-hide-sm tif-muted">' + esc(c.kind) + '</span></button>';
          }).join('') : '<p class="tif-empty">No hay clientes con esa búsqueda.</p>') +
        '</div></div>' +
        (sel ? drawerCliente(sel) : '') +
      '</div></section>';
  }
  function drawerCliente(c) {
    var t = TERR[c.terr];
    return '<aside class="tif-drawer" aria-label="Ficha del cliente">' +
      '<div class="tif-drawer__head"><strong>' + esc(c.name) + '</strong><button class="tif-drawer__close" type="button" data-close-drawer aria-label="Cerrar ficha">' + ico('close') + '</button></div>' +
      '<div class="tif-drawer__body">' +
        '<div class="tif-status">' + regimePill(c.terr) + '<span class="tif-pill">' + esc(c.kind) + '</span></div>' +
        '<dl class="tif-dl">' +
          '<div><dt>NIF (ficticio)</dt><dd>' + esc(c.nif) + '</dd></div>' +
          '<div><dt>Dirección</dt><dd>' + esc(c.address) + '<br>' + esc(c.pc + ' ' + c.city) + '</dd></div>' +
          '<div><dt>Correo</dt><dd>' + esc(c.email) + '</dd></div>' +
          '<div><dt>Teléfono</dt><dd>' + esc(c.phone) + '</dd></div>' +
        '</dl>' +
        '<p class="tif-callout">' + (t.regime === 'IVA'
          ? 'Cliente en la <b>península</b>: sus facturas llevan <b>IVA</b> (21, 10 o 4 %).'
          : 'Cliente en <b>' + esc(t.label) + '</b>: sus facturas llevan <b>IPSI de ' + esc(t.label) + '</b>, con el tipo de cada concepto.') + '</p>' +
        '<button class="tif-btn" type="button" data-new-for="' + c.id + '">' + ico('receipt') + 'Nueva factura para este cliente</button>' +
        '<div class="tif-drawer__actions">' +
          '<button class="tif-btn tif-btn--ghost tif-btn--xs" type="button" data-notice="cliente-editar">' + ico('edit') + 'Editar</button>' +
          '<button class="tif-btn tif-btn--danger tif-btn--xs" type="button" data-notice="cliente-borrar">' + ico('trash') + 'Eliminar</button>' +
        '</div>' +
      '</div></aside>';
  }

  function viewCatalogo(type) {
    var isServ = type === 'servicio';
    var list = ITEMS.filter(function (i) { return i.type === type; });
    var sel = state.sel ? byId(list, state.sel) : null;
    var cols = '--cols: minmax(220px, 2fr) 90px 110px 80px 100px 110px';
    return '<section class="tif-page">' +
      head(isServ ? 'Servicios' : 'Productos', isServ
        ? 'Lo que facturas por horas, meses o encargos. Cada servicio lleva su IVA y su IPSI de Ceuta y Melilla.'
        : 'Artículos que vendes. Cada producto lleva su IVA y su IPSI.',
        '<button class="tif-btn" type="button" data-notice="producto">' + ico('plus') + (isServ ? 'Nuevo servicio' : 'Nuevo producto') + '</button>') +
      '<div class="tif-body"><div class="tif-main tif-card tif-card--flush">' +
        '<div class="tif-tools"><span class="tif-card__sub">Precios sin impuestos. Toca una fila para ver de dónde sale cada tipo.</span><span class="tif-count"><b>' + list.length + '</b> ' + (isServ ? 'servicios' : 'productos') + '</span></div>' +
        '<div class="tif-table" role="table" aria-label="' + (isServ ? 'Servicios' : 'Productos') + '">' +
          '<div class="tif-row tif-row--head" role="row" style="' + cols + '"><span>Nombre</span><span class="tif-hide-sm">Ref.</span><span class="tif-num">Precio</span><span class="tif-num tif-hide-sm">IVA</span><span class="tif-num tif-hide-sm">IPSI Ceuta</span><span class="tif-num tif-hide-sm">IPSI Melilla</span></div>' +
          list.map(function (it) {
            return '<button class="tif-row' + (sel && sel.id === it.id ? ' is-selected' : '') + '" type="button" role="row" style="' + cols + '" data-pick="' + it.id + '">' +
              '<span><span class="tif-strong">' + esc(it.name) + '</span><span class="tif-sub">por ' + esc(it.unit) + '</span></span>' +
              '<span class="tif-hide-sm tif-muted">' + esc(it.ref) + '</span>' +
              '<span class="tif-num tif-strong">' + money(it.price) + '</span>' +
              '<span class="tif-num tif-hide-sm">' + rate(it.iva) + '</span>' +
              '<span class="tif-num tif-hide-sm">' + rate(it.ipsi.CE) + '</span>' +
              '<span class="tif-num tif-hide-sm">' + rate(it.ipsi.ML) + '</span></button>';
          }).join('') +
        '</div></div>' +
        (sel ? drawerItem(sel) : '') +
      '</div></section>';
  }
  function drawerItem(it) {
    return '<aside class="tif-drawer" aria-label="Ficha del concepto">' +
      '<div class="tif-drawer__head"><strong>' + esc(it.name) + '</strong><button class="tif-drawer__close" type="button" data-close-drawer aria-label="Cerrar ficha">' + ico('close') + '</button></div>' +
      '<div class="tif-drawer__body">' +
        '<dl class="tif-dl">' +
          '<div><dt>Precio sin impuestos</dt><dd>' + money(it.price) + ' por ' + esc(it.unit) + '</dd></div>' +
          '<div><dt>IVA · península</dt><dd>' + rate(it.iva) + ' · ' + esc(it.ivaNote) + '</dd></div>' +
          '<div><dt>IPSI · Ceuta / Melilla</dt><dd>' + rate(it.ipsi.CE) + ' / ' + rate(it.ipsi.ML) + ' · ' + esc(it.ipsiNote) + '</dd></div>' +
        '</dl>' +
        '<p class="tif-callout">Al facturar, la app aplica el tipo que toca según el cliente. Puedes cambiarlo en la línea si tu operación lleva otro.</p>' +
        '<div class="tif-drawer__actions">' +
          '<button class="tif-btn tif-btn--ghost tif-btn--xs" type="button" data-notice="producto-editar">' + ico('edit') + 'Editar</button>' +
          '<button class="tif-btn tif-btn--danger tif-btn--xs" type="button" data-notice="producto-editar">' + ico('trash') + 'Eliminar</button>' +
        '</div>' +
      '</div></aside>';
  }

  function viewFacturas() {
    var cols = '--cols: 150px minmax(200px, 2fr) 110px 110px 130px';
    var list = state.invoices.slice().reverse();
    return '<section class="tif-page">' +
      head('Facturas emitidas', 'Las facturas que emites en esta demo. Desaparecen al cerrar la pestaña.',
        '<button class="tif-btn" type="button" data-go="nueva">' + ico('plus') + 'Nueva factura</button>') +
      (list.length ? '<div class="tif-card tif-card--flush"><div class="tif-table" role="table" aria-label="Facturas emitidas">' +
        '<div class="tif-row tif-row--head" role="row" style="' + cols + '"><span>Número</span><span>Cliente</span><span class="tif-hide-sm">Fecha</span><span class="tif-hide-sm">Régimen</span><span class="tif-num">Total</span></div>' +
        list.map(function (inv) {
          return '<button class="tif-row" type="button" role="row" style="' + cols + '" data-go="factura:' + inv.id + '">' +
            '<span class="tif-strong">' + esc(inv.number) + '</span>' +
            '<span>' + esc(inv.client.name) + '<span class="tif-sub">' + esc(inv.client.city) + '</span></span>' +
            '<span class="tif-hide-sm tif-muted">' + esc(inv.date) + '</span>' +
            '<span class="tif-hide-sm"><span class="tif-pill ' + (inv.regime === 'IVA' ? 'tif-pill--iva' : 'tif-pill--ipsi') + '">' + esc(inv.regimeLabel) + '</span></span>' +
            '<span class="tif-num tif-strong">' + money(inv.totals.total) + '</span></button>';
        }).join('') + '</div></div>'
      : '<div class="tif-empty"><span class="tif-empty__ico">' + ico('receipt') + '</span><h3>Aún no has emitido ninguna factura</h3><p>Crea la primera: elige un cliente, añade conceptos y pulsa «Emitir».</p><div class="tif-actions"><button class="tif-btn" type="button" data-go="nueva">' + ico('plus') + 'Nueva factura</button></div></div>') +
      '</section>';
  }

  /* ---- Editor ---- */
  function newDraft(clientId) {
    return { clientId: clientId || '', regime: '', lines: [{ itemId: '', qty: 1, rate: null }] };
  }
  function draftLines(d, reg) {
    return d.lines.map(function (l) {
      var it = byId(ITEMS, l.itemId);
      return { item: it, qty: Number(l.qty) || 0, price: it ? it.price : 0, rate: l.rate == null ? autoRate(it, reg) : l.rate, auto: l.rate == null };
    });
  }
  function viewNueva() {
    if (!state.draft) state.draft = newDraft();
    var d = state.draft, reg = regimeFor(d);
    var lines = draftLines(d, reg);
    var valid = lines.filter(function (l) { return l.item && l.qty > 0; });
    var totals = computeTotals(valid.map(function (l) { return { qty: l.qty, price: l.price, rate: l.rate }; }));
    var rates = reg.regime === 'IPSI' ? IPSI_OPTIONS : reg.regime === 'IVA' ? IVA_OPTIONS : IVA_OPTIONS.concat([8, 2, 1, 0.5]);
    var types = {}; valid.forEach(function (l) { types[l.item.type] = true; });
    var mixed = reg.regime === 'IPSI' && types.producto && types.servicio;
    var problems = [];
    if (!reg.client) problems.push('Elige un cliente.');
    if (!valid.length) problems.push('Añade al menos un concepto con cantidad.');
    if (mixed) problems.push(SPLIT_MSG);
    var taxLabel = reg.regime || 'Impuesto';

    var clientOpts = '<option value="">Busca o elige un cliente</option>' + CLIENTS.map(function (c) {
      return '<option value="' + c.id + '"' + (d.clientId === c.id ? ' selected' : '') + '>' + esc(c.name + ' · ' + c.city) + '</option>';
    }).join('');
    var regimeHint = reg.client
      ? (d.regime ? 'Elegido a mano.' : 'Régimen detectado: <b>' + esc(TERR[reg.client.terr].regimeLabel) + '</b> (domicilio del cliente en ' + esc(reg.client.city) + ').')
      : 'Se detecta al elegir el cliente.';

    var lineRows = d.lines.map(function (l, idx) {
      var cl = lines[idx];
      var opts = '<option value="">Elige producto o servicio</option>' +
        '<optgroup label="Servicios">' + ITEMS.filter(function (i) { return i.type === 'servicio'; }).map(function (i) { return '<option value="' + i.id + '"' + (l.itemId === i.id ? ' selected' : '') + '>' + esc(i.name) + '</option>'; }).join('') + '</optgroup>' +
        '<optgroup label="Productos">' + ITEMS.filter(function (i) { return i.type === 'producto'; }).map(function (i) { return '<option value="' + i.id + '"' + (l.itemId === i.id ? ' selected' : '') + '>' + esc(i.name) + '</option>'; }).join('') + '</optgroup>';
      var rateOpts = rates.map(function (r) { return '<option value="' + r + '"' + (cl.rate === r ? ' selected' : '') + '>' + rate(r) + (r === 0 ? ' exento' : '') + '</option>'; }).join('');
      if (rates.indexOf(cl.rate) === -1) rateOpts = '<option value="' + cl.rate + '" selected>' + rate(cl.rate) + '</option>' + rateOpts;
      var lineTotal = cl.item ? Math.round(cl.qty * cl.price) : 0;
      return '<div class="tif-line" data-line="' + idx + '">' +
        '<label><span class="tif-line__label">Concepto</span><select class="tif-select" data-f="item" aria-label="Concepto de la línea ' + (idx + 1) + '">' + opts + '</select></label>' +
        '<label><span class="tif-line__label">Cantidad</span><input class="tif-input" type="number" inputmode="decimal" min="0" max="9999" step="1" value="' + esc(l.qty) + '" data-f="qty" aria-label="Cantidad de la línea ' + (idx + 1) + '"></label>' +
        '<label><span class="tif-line__label">Precio</span><input class="tif-input" type="text" readonly value="' + (cl.item ? money(cl.price) : '—') + '" aria-label="Precio unitario sin impuestos" tabindex="-1"></label>' +
        '<label><span class="tif-line__label">' + esc(taxLabel) + '</span><select class="tif-select" data-f="rate" aria-label="Tipo de ' + esc(taxLabel) + ' de la línea ' + (idx + 1) + '"' + (cl.item ? '' : ' disabled') + '>' + rateOpts + '</select></label>' +
        '<span class="tif-line__total"><span class="tif-line__label">Base</span>' + money(lineTotal) + '</span>' +
        '<button class="tif-btn tif-btn--ghost tif-btn--icon tif-btn--xs" type="button" data-del-line="' + idx + '" aria-label="Quitar la línea ' + (idx + 1) + '"' + (d.lines.length === 1 ? ' disabled' : '') + '>' + ico('trash') + '</button>' +
      '</div>';
    }).join('');

    var taxRows = totals.breakdown.length
      ? totals.breakdown.map(function (g) {
          return '<div class="tif-totals__row"><span>' + esc(taxLabel) + ' ' + rate(g.rate) + (totals.breakdown.length > 1 ? ' s/ ' + money(g.base) : '') + '</span><b>' + money(g.tax) + '</b></div>';
        }).join('')
      : '<div class="tif-totals__row"><span>' + esc(taxLabel) + '</span><b>' + money(0) + '</b></div>';

    return '<section class="tif-page">' +
      head('Nueva factura', 'Elige cliente y conceptos. El impuesto se aplica solo según el territorio del cliente.', '<button class="tif-btn tif-btn--ghost" type="button" data-go="facturas">Cancelar</button>') +
      '<div class="tif-editor">' +
        '<div class="tif-card" data-editor>' +
          '<div class="tif-grid">' +
            '<label class="tif-field"><span>Cliente</span><select class="tif-select" data-f="client">' + clientOpts + '</select></label>' +
            '<label class="tif-field"><span>Régimen fiscal</span><select class="tif-select" data-f="regime">' +
              '<option value=""' + (!d.regime ? ' selected' : '') + '>Sin definir (automático)</option>' +
              '<option value="IVA"' + (d.regime === 'IVA' ? ' selected' : '') + '>IVA (Península y Baleares)</option>' +
              '<option value="IPSI"' + (d.regime === 'IPSI' ? ' selected' : '') + '>IPSI (Ceuta y Melilla)</option>' +
            '</select><span class="tif-hint">' + regimeHint + '</span></label>' +
            '<label class="tif-field"><span>Serie y número</span><input class="tif-input" type="text" readonly value="DEMO-' + new Date().getFullYear() + '-' + ('000' + (state.seq + 1)).slice(-4) + ' (al emitir)"></label>' +
            '<label class="tif-field"><span>Fecha de emisión</span><input class="tif-input" type="text" readonly value="' + today() + '"></label>' +
          '</div>' +
          '<h3 style="margin-top:20px">Conceptos</h3>' +
          '<div class="tif-lines">' +
            '<div class="tif-line tif-line--head" aria-hidden="true"><span>Concepto</span><span>Cantidad</span><span>Precio</span><span>' + esc(taxLabel) + '</span><span style="text-align:right">Base</span><span></span></div>' +
            lineRows +
          '</div>' +
          '<div class="tif-actions" style="margin-top:12px"><button class="tif-btn tif-btn--ghost tif-btn--xs" type="button" data-add-line' + (d.lines.length >= 8 ? ' disabled' : '') + '>' + ico('plus') + 'Añadir línea</button></div>' +
        '</div>' +
        '<aside class="tif-card tif-totals" aria-label="Totales">' +
          '<h3>Resumen</h3>' +
          '<div class="tif-regime">' + (reg.regime ? '<span class="tif-pill ' + (reg.regime === 'IVA' ? 'tif-pill--iva' : 'tif-pill--ipsi') + '">' + esc(reg.regime === 'IVA' ? 'IVA' : 'IPSI ' + TERR[reg.terr].label) + '</span>' : '<span class="tif-pill">Sin régimen</span>') + '</div>' +
          '<div class="tif-totals__row"><span>Base imponible</span><b>' + money(totals.base) + '</b></div>' +
          taxRows +
          '<div class="tif-totals__sep"></div>' +
          '<div class="tif-totals__grand"><span>Total</span><strong>' + money(totals.total) + '</strong></div>' +
          (problems.length ? '<p class="tif-callout ' + (mixed ? 'tif-callout--err' : 'tif-callout--warn') + '" role="status">' + problems.map(esc).join('<br>') + '</p>' : '') +
          '<button class="tif-btn" type="button" data-emit' + (problems.length ? ' disabled' : '') + '>' + ico('check') + 'Emitir</button>' +
          '<p class="tif-hint">Al emitir, la factura recibe su número de la serie DEMO y queda lista para descargar en PDF.</p>' +
        '</aside>' +
      '</div></section>';
  }

  function emit() {
    var d = state.draft, reg = regimeFor(d);
    var lines = draftLines(d, reg).filter(function (l) { return l.item && l.qty > 0; });
    if (!reg.client || !lines.length) return;
    var types = {}; lines.forEach(function (l) { types[l.item.type] = true; });
    if (reg.regime === 'IPSI' && types.producto && types.servicio) return;
    state.seq += 1;
    var year = new Date().getFullYear();
    var c = reg.client;
    var inv = {
      id: 'f' + state.seq,
      number: 'DEMO-' + year + '-' + ('000' + state.seq).slice(-4),
      date: today(), due: addDays(30),
      regime: reg.regime,
      terr: reg.regime === 'IPSI' ? reg.terr : 'PEN',
      regimeLabel: reg.regime === 'IVA' ? 'IVA' : 'IPSI ' + TERR[reg.terr].label,
      client: { name: c.name, nif: c.nif, address: c.address, pc: c.pc, city: c.city, email: c.email },
      lines: lines.map(function (l) { return { desc: l.item.name, unit: l.item.unit, qty: l.qty, price: l.price, rate: l.rate, type: l.item.type }; })
    };
    inv.totals = computeTotals(inv.lines);
    state.invoices.push(inv);
    state.draft = null;
    markDone('3');
    go('factura:' + inv.id);
    toast('Factura ' + inv.number + ' emitida');
  }

  /* ---- Detalle con vista previa ---- */
  function viewFactura(id) {
    var inv = byId(state.invoices, id);
    if (!inv) return viewFacturas();
    var svg = new PDF.SvgDoc();
    drawInvoice(svg, inv);
    return '<section class="tif-page">' +
      head('Factura ' + inv.number, esc(inv.client.name) + ' · ' + esc(inv.date), '<button class="tif-btn tif-btn--ghost" type="button" data-go="facturas">Volver a facturas</button>') +
      '<div class="tif-detail">' +
        '<div class="tif-paper">' + svg.toSvg(0, 'Vista previa de la factura ' + inv.number + ', documento de demostración sin validez fiscal') + '</div>' +
        '<aside class="tif-side">' +
          '<div class="tif-card"><div class="tif-status"><span class="tif-pill tif-pill--ok">Emitida</span><span class="tif-pill ' + (inv.regime === 'IVA' ? 'tif-pill--iva' : 'tif-pill--ipsi') + '">' + esc(inv.regimeLabel) + '</span></div>' +
            '<div class="tif-totals" style="margin-top:14px">' +
              '<div class="tif-totals__row"><span>Base imponible</span><b>' + money(inv.totals.base) + '</b></div>' +
              inv.totals.breakdown.map(function (g) { return '<div class="tif-totals__row"><span>' + esc(inv.regime) + ' ' + rate(g.rate) + '</span><b>' + money(g.tax) + '</b></div>'; }).join('') +
              '<div class="tif-totals__grand"><span>Total</span><strong>' + money(inv.totals.total) + '</strong></div>' +
            '</div></div>' +
          '<button class="tif-btn" type="button" data-pdf="' + inv.id + '">' + ico('download') + 'Descargar factura (PDF)</button>' +
          '<button class="tif-btn tif-btn--ghost" type="button" data-go="nueva">' + ico('plus') + 'Nueva factura</button>' +
          '<p class="tif-callout">Plantilla «Tarjeta», la que usa la app por defecto. En la app real la factura lleva además el QR de VERI*FACTU y se registra en la AEAT; aquí es una <b>factura de demostración sin validez fiscal</b>.</p>' +
          '<a class="tif-btn tif-btn--ghost" href="/contacto">Quiero TrustInFacts</a>' +
        '</aside>' +
      '</div></section>';
  }

  function viewNoIncluido(label) {
    return '<section class="tif-page"><div class="tif-empty">' +
      '<span class="tif-empty__ico">' + ico('info') + '</span>' +
      '<h3>' + esc(label) + '</h3>' +
      '<p><b>No incluido en la demo.</b> Esta sección está en la app completa. En la demo puedes probar clientes, productos, servicios y la emisión de facturas con su PDF.</p>' +
      '<div class="tif-actions"><button class="tif-btn" type="button" data-go="nueva">' + ico('receipt') + 'Probar una factura</button><a class="tif-btn tif-btn--ghost" href="/contacto">Pedir una demo guiada</a></div>' +
      '</div></section>';
  }

  /* ---------------- Dibujo de la factura (plantilla «Tarjeta») ----------------
     Medidas y colores de apps/desktop/src/main/pdf.ts: barra de 6 pt en y=26,
     tarjeta de documento con barra de acento, cajas «Facturar a» y «Pago»,
     cabecera de tabla rellena, filas alternas y banda de total. */
  var INK = '#111827', INK_MUTED = '#6b7280', LINE_SOFT = '#e5e7eb', BOX_FILL = '#f8fafc', ZEBRA = '#f8fafc';
  var ACCENT = '#22c55e', ACCENT_INK = '#1a7f45', WARN = '#dc2626';
  function drawLabel(g, text, x, y, o) {
    o = o || {};
    g.text(text.toUpperCase(), x, y, { size: 7.5, bold: true, color: o.color || INK_MUTED, spacing: 0.6, width: o.width, align: o.align });
  }
  function drawInvoice(g, inv) {
    var W = g.W, H = g.H, L = 40, R = 555, CW = R - L;
    var taxLabel = inv.regime;

    // Aviso superior y barra de color
    g.text('DOCUMENTO DE DEMOSTRACIÓN · SIN VALIDEZ FISCAL · NO SE HA ENVIADO A LA AEAT', L, 11, { size: 7, bold: true, color: WARN, spacing: 0.4, width: CW, align: 'center' });
    g.rect(0, 26, W, 6, { fill: ACCENT });

    // Empresa emisora
    var y = 52;
    g.text(COMPANY.name, L, y, { size: 13, bold: true, color: INK });
    [ 'NIF ' + COMPANY.nif + ' (ficticio)', COMPANY.address, COMPANY.city, 'Tel. ' + COMPANY.phone, COMPANY.email ].forEach(function (ln, i) {
      g.text(ln, L, y + 20 + i * 13, { size: 9, color: i === 0 ? INK : INK_MUTED });
    });

    // QR de demostración (nunca un QR real de la AEAT)
    var QS = 88, qx = R - QS, qy = 52;
    g.rect(qx, qy, QS, QS, { fill: '#ffffff', stroke: '#9ca3af', lineWidth: 0.75, dash: [3, 2], r: 4 });
    // Patrón decorativo gris: no codifica nada y no se puede escanear.
    var qc = 6, seed = 7, ox = qx + 8, oy = qy + 8;
    for (var cy = 0; cy < 12; cy++) for (var cx = 0; cx < 12; cx++) {
      seed = (seed * 9301 + 49297) % 233280;
      var inCorner = (cx < 3 && cy < 3) || (cx > 8 && cy < 3) || (cx < 3 && cy > 8);
      if (!inCorner && seed / 233280 > 0.55) g.rect(ox + cx * qc, oy + cy * qc, qc, qc, { fill: '#d1d5db' });
    }
    [[0, 0], [9, 0], [0, 9]].forEach(function (p) {
      g.rect(ox + p[0] * qc, oy + p[1] * qc, qc * 3, qc * 3, { stroke: '#d1d5db', lineWidth: 2 });
      g.rect(ox + p[0] * qc + qc, oy + p[1] * qc + qc, qc, qc, { fill: '#d1d5db' });
    });
    g.rect(qx + 14, qy + 34, QS - 28, 20, { fill: '#ffffff', stroke: WARN, lineWidth: 1, r: 3 });
    g.text('QR DE DEMO', qx + 14, qy + 40, { size: 8, bold: true, color: WARN, width: QS - 28, align: 'center' });
    g.text('Ejemplo · no verificable', qx - 6, qy + QS + 5, { size: 6.5, color: INK_MUTED, width: QS + 6, align: 'right' });
    g.text('Sin QR de VERI*FACTU', qx - 6, qy + QS + 14, { size: 6.5, color: INK_MUTED, width: QS + 6, align: 'right' });

    // Tarjeta del documento
    var cw = 156, cxp = qx - 12 - cw, ct = 46, pad = 12;
    var rows = [['Número', inv.number], ['Fecha de emisión', inv.date], ['Vencimiento', inv.due]];
    var ch = pad * 2 + 24 + rows.length * 26;
    g.rect(cxp, ct, cw, ch, { fill: BOX_FILL, stroke: LINE_SOFT, r: 6 });
    g.rect(cxp, ct, 4, ch, { fill: ACCENT });
    g.text('FACTURA', cxp + pad, ct + pad, { size: 15, bold: true, color: ACCENT, spacing: 0.4 });
    rows.forEach(function (r, i) {
      var ry = ct + pad + 24 + i * 26;
      drawLabel(g, r[0], cxp + pad, ry);
      g.text(r[1], cxp + pad, ry + 10, { size: 10, bold: true, color: INK });
    });

    var divider = Math.max(ct + ch, qy + QS + 24) + 10;
    g.line(L, divider, R, divider, { color: LINE_SOFT, width: 1 });

    // Cajas «Facturar a» y «Pago»
    var bt = divider + 18, bw = 300;
    var cLines = ['NIF ' + inv.client.nif + ' (ficticio)', inv.client.address, inv.client.pc + ' ' + inv.client.city, inv.client.email];
    var bh = pad * 2 + 12 + 14 + cLines.length * 13;
    g.rect(L, bt, bw, bh, { fill: BOX_FILL, r: 6 });
    g.rect(L, bt + 6, 3, bh - 12, { fill: ACCENT });
    drawLabel(g, 'Facturar a', L + pad + 4, bt + pad);
    g.text(inv.client.name, L + pad + 4, bt + pad + 12, { size: 11, bold: true, color: INK });
    cLines.forEach(function (ln, i) { g.text(ln, L + pad + 4, bt + pad + 28 + i * 13, { size: 9.5, color: INK_MUTED }); });

    var px = 356, pw = R - px;
    g.rect(px, bt, pw, bh, { fill: BOX_FILL, r: 6 });
    g.rect(px, bt + 6, 3, bh - 12, { fill: ACCENT });
    drawLabel(g, 'Pago', px + pad + 4, bt + pad);
    g.text('Transferencia bancaria', px + pad + 4, bt + pad + 12, { size: 11, bold: true, color: INK });
    ['IBAN ' + COMPANY.iban, COMPANY.bank + ' (ficticio)', 'Vence el ' + inv.due].forEach(function (ln, i) {
      g.text(ln, px + pad + 4, bt + pad + 28 + i * 13, { size: 9, color: INK_MUTED });
    });

    // Tabla de conceptos
    var ty = bt + bh + 26, CP = 6;
    var cols = { description: [L, 260], quantity: [300, 55], price: [355, 70], tax: [425, 50], total: [475, R - 475] };
    function cell(key, text, yy, align, o) {
      var c = cols[key]; o = o || {};
      g.text(text, c[0] + CP, yy, { size: o.size || 9, bold: o.bold, color: o.color || INK, width: c[1] - CP * 2, align: align });
    }
    drawLabel(g, 'Conceptos', L, ty);
    ty += 14;
    g.rect(L, ty, CW, 18, { fill: ACCENT, r: 3 });
    ['description', 'quantity', 'price', 'tax', 'total'].forEach(function (k) {
      var t = { description: 'DESCRIPCIÓN', quantity: 'CANT.', price: 'PRECIO', tax: taxLabel.toUpperCase(), total: 'TOTAL' }[k];
      cell(k, t, ty + 5, k === 'description' ? 'left' : 'right', { size: 8, bold: true, color: '#ffffff' });
    });
    ty += 18;
    inv.lines.forEach(function (l, i) {
      var dl = g.wrap(l.desc, 260 - CP * 2, 9);
      var rh = Math.max(20, dl.length * 11.5 + 9);
      if (i % 2 === 1) g.rect(L, ty, CW, rh, { fill: ZEBRA });
      var base = Math.round(l.qty * l.price), tax = Math.round(base * l.rate / 100);
      var tyy = ty + 5;
      dl.forEach(function (ln, k) { g.text(ln, L + CP, tyy + k * 11.5, { size: 9, color: INK }); });
      cell('quantity', qtyFmt(l.qty) + ' ' + l.unit, tyy, 'right');
      cell('price', money(l.price), tyy, 'right');
      cell('tax', rate(l.rate), tyy, 'right');
      cell('total', money(base + tax), tyy, 'right', { bold: true });
      ty += rh;
    });
    g.line(L, ty, R, ty, { color: LINE_SOFT });

    // Totales
    var tb = ty + 14, bx = 330, bw2 = R - bx, rowH = 17;
    var tRows = [['Base imponible', money(inv.totals.base)]].concat(
      inv.totals.breakdown.length > 1
        ? inv.totals.breakdown.map(function (b) { return [taxLabel + ' ' + rate(b.rate) + ' s/ ' + money(b.base), money(b.tax)]; })
        : [[taxLabel + ' ' + rate(inv.totals.breakdown[0].rate), money(inv.totals.tax)]]
    );
    var boxH = pad + tRows.length * rowH + 6 + 30;
    g.rect(bx, tb, bw2, boxH, { stroke: LINE_SOFT, r: 6 });
    var ry = tb + pad;
    tRows.forEach(function (r) {
      g.text(r[0], bx + pad, ry, { size: 9.5, color: INK_MUTED });
      g.text(r[1], bx + pad, ry, { size: 9.5, color: INK, width: bw2 - pad * 2, align: 'right' });
      ry += rowH;
    });
    ry += 6;
    g.rect(bx, ry - 2, bw2, 32 + 2, { fill: ACCENT, r: 6 });
    g.rect(bx, ry - 2, bw2, 8, { fill: ACCENT });
    g.text('TOTAL', bx + pad, ry + 9, { size: 10, bold: true, color: '#ffffff' });
    g.text(money(inv.totals.total), bx + pad, ry + 7, { size: 14, bold: true, color: '#ffffff', width: bw2 - pad * 2, align: 'right' });

    // Mención del impuesto (columna izquierda, junto a los totales)
    var note = inv.regime === 'IPSI'
      ? 'Operación sujeta al Impuesto sobre la Producción, los Servicios y la Importación (IPSI) de ' + TERR[inv.terr].label + '.'
      : 'Operación sujeta al Impuesto sobre el Valor Añadido (IVA).';
    drawLabel(g, 'Observaciones', L, tb + 2, { color: ACCENT_INK });
    g.paragraph(note + ' Factura generada en la demo pública de TrustInFacts con datos inventados: no tiene validez fiscal ni se ha registrado en VERI*FACTU.', L, tb + 16, 270, { size: 8.5, color: INK_MUTED, lineHeight: 12 });

    // Marca de agua diagonal (encima del contenido, translúcida)
    var wm = 'FACTURA DE DEMOSTRACIÓN — SIN VALIDEZ FISCAL';
    var ws = 22, ww = g.widthOf(wm, ws, true), ang = 32, a = ang * Math.PI / 180;
    var wx = W / 2 - Math.cos(a) * ww / 2, wy = H / 2 + Math.sin(a) * ww / 2 - ws * 0.4;
    g.text(wm, wx, wy, { size: ws, bold: true, color: WARN, opacity: 0.16, angle: ang });

    // Pie
    var fy = H - 34;
    g.line(L, fy, R, fy, { color: LINE_SOFT, width: 0.5 });
    g.text(COMPANY.name + ' · NIF ' + COMPANY.nif + ' (ficticio)', L, fy + 6, { size: 7.5, color: INK_MUTED });
    g.text('Página 1 de 1', L, fy + 6, { size: 7.5, color: INK_MUTED, width: CW, align: 'right' });
    g.text('Demo de TrustInFacts · trustcore.es', L, fy + 6, { size: 7.5, color: INK_MUTED, width: CW, align: 'center' });
  }

  function downloadPdf(id) {
    var inv = byId(state.invoices, id);
    if (!inv || !PDF) return;
    var doc = new PDF.Doc({ meta: { title: 'Factura de demostración ' + inv.number, subject: 'Factura de demostración sin validez fiscal' } });
    drawInvoice(doc, inv);
    PDF.download(doc.toBlob(), 'factura-' + inv.number + '-demo.pdf');
    markDone('4');
    toast('PDF descargado: factura-' + inv.number + '-demo.pdf');
  }

  /* ---------------- Navegación ---------------- */
  function render() {
    var base = state.route.split(':')[0], arg = state.route.slice(base.length + 1);
    var html;
    if (base === 'clientes') html = viewClientes();
    else if (base === 'productos') html = viewCatalogo('producto');
    else if (base === 'servicios') html = viewCatalogo('servicio');
    else if (base === 'facturas') html = viewFacturas();
    else if (base === 'nueva') html = viewNueva();
    else if (base === 'factura') html = viewFactura(arg);
    else if (base === 'na') html = viewNoIncluido(arg);
    else html = viewInicio();
    content.innerHTML = html;
    setActiveTrigger();
    persist();
  }
  function go(route, opts) {
    closeMenu();
    if (route !== state.route) { state.sel = null; state.q = ''; }
    state.route = route;
    if (route === 'nueva' && !(opts && opts.keepDraft) && !state.draft) state.draft = newDraft();
    render();
    content.scrollTop = 0;
    if (window.matchMedia('(max-width: 760px)').matches) {
      var top = root.getBoundingClientRect().top;
      if (top < 0 || top > window.innerHeight * 0.6) root.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (!(opts && opts.silent)) content.focus({ preventScroll: true });
  }

  /* ---------------- Eventos ---------------- */
  root.addEventListener('click', function (e) {
    var t = e.target;
    var el;
    if ((el = t.closest('[data-modal-close]'))) { closeModal(); return; }
    if (t === modalEl) { closeModal(); return; }
    if ((el = t.closest('[data-section]'))) { openMenu(el.getAttribute('data-section'), el); return; }
    if ((el = t.closest('[data-na]'))) { state.naSection = el.getAttribute('data-na-section'); go('na:' + el.getAttribute('data-na')); return; }
    if ((el = t.closest('[data-go]'))) { go(el.getAttribute('data-go')); return; }
    if ((el = t.closest('[data-notice]'))) { notice(el.getAttribute('data-notice')); return; }
    if ((el = t.closest('[data-theme-toggle]'))) {
      state.theme = state.theme === 'light' ? 'dark' : 'light';
      var app = root.querySelector('[data-tif-app]');
      app.classList.toggle('tif--light', state.theme === 'light');
      el.innerHTML = ico(state.theme === 'light' ? 'moon' : 'sun');
      persist();
      return;
    }
    if ((el = t.closest('[data-pick]'))) {
      var id = el.getAttribute('data-pick');
      state.sel = state.sel === id ? null : id;
      if (state.route === 'clientes') markDone('1');
      if (state.route === 'productos' || state.route === 'servicios') markDone('2');
      render();
      var drawer = content.querySelector('.tif-drawer');
      if (drawer && window.matchMedia('(max-width: 980px)').matches) drawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    if ((el = t.closest('[data-close-drawer]'))) { state.sel = null; render(); return; }
    if ((el = t.closest('[data-new-for]'))) { state.draft = newDraft(el.getAttribute('data-new-for')); go('nueva', { keepDraft: true }); return; }
    if ((el = t.closest('[data-add-line]'))) { if (state.draft.lines.length < 8) { state.draft.lines.push({ itemId: '', qty: 1, rate: null }); render(); } return; }
    if ((el = t.closest('[data-del-line]'))) { state.draft.lines.splice(+el.getAttribute('data-del-line'), 1); render(); return; }
    if ((el = t.closest('[data-emit]'))) { emit(); return; }
    if ((el = t.closest('[data-pdf]'))) { downloadPdf(el.getAttribute('data-pdf')); return; }
    if (openSection && !t.closest('[data-menu]')) closeMenu();
  });
  document.addEventListener('click', function (e) { if (openSection && !root.contains(e.target)) closeMenu(); });
  root.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (!modalEl.hidden) { closeModal(); e.preventDefault(); }
      else if (openSection) { var t = root.querySelector('[data-section="' + openSection + '"]'); closeMenu(); if (t) t.focus(); e.preventDefault(); }
    }
    if (openSection && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      var items = Array.prototype.slice.call(menuEl.querySelectorAll('.tif-mi'));
      var i = items.indexOf(document.activeElement);
      var n = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
      if (items[n]) items[n].focus(); e.preventDefault();
    }
  });
  root.addEventListener('input', function (e) {
    var t = e.target;
    if (t.matches('[data-search]')) {
      state.q = t.value; var pos = t.selectionStart;
      render();
      var s = content.querySelector('[data-search]'); if (s) { s.focus(); try { s.setSelectionRange(pos, pos); } catch (err) { /* search input */ } }
    }
  });
  root.addEventListener('change', function (e) {
    var t = e.target, f = t.getAttribute('data-f');
    if (!f || !state.draft) return;
    var d = state.draft;
    if (f === 'client') { d.clientId = t.value; d.lines.forEach(function (l) { l.rate = null; }); }
    else if (f === 'regime') { d.regime = t.value; d.lines.forEach(function (l) { l.rate = null; }); }
    else {
      var idx = +t.closest('[data-line]').getAttribute('data-line'), line = d.lines[idx];
      if (f === 'item') { line.itemId = t.value; line.rate = null; }
      if (f === 'qty') { var q = parseFloat(String(t.value).replace(',', '.')); line.qty = isFinite(q) && q >= 0 ? Math.min(q, 9999) : 0; }
      if (f === 'rate') { line.rate = parseFloat(t.value); }
    }
    var focusSel = f === 'qty' ? '[data-line="' + t.closest('[data-line]').getAttribute('data-line') + '"] [data-f="qty"]' : null;
    render();
    if (focusSel) { var q2 = content.querySelector(focusSel); if (q2) q2.focus({ preventScroll: true }); }
  });

  /* Pasos de la página → navegan dentro de la app */
  document.querySelectorAll('[data-demo-go]').forEach(function (b) {
    b.addEventListener('click', function () {
      go(b.getAttribute('data-demo-go'));
      root.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });

  shell();
  render();
  markDone('_');
})();
