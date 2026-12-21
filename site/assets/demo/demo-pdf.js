/* ==========================================================================
   TrustCore · demos · generador de PDF mínimo, 100 % en el navegador.
   Sin librerías ni CDN: escribe el PDF a mano con las fuentes estándar
   Helvetica y Helvetica-Bold (WinAnsiEncoding). Las anchuras de los glifos
   salen de los AFM de Adobe para poder alinear a la derecha y partir líneas.
   Coordenadas en puntos, origen arriba a la izquierda (como pdfkit).
   Expone window.TCDemoPDF.
   ========================================================================== */
(function () {
  'use strict';

  var CHARS = '0123456789 !"#$%&\'()*+,-./:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~áéíóúÁÉÍÓÚñÑüÜ¿¡ºª€·—–×«»°çàèò';
  var WR = [556,556,556,556,556,556,556,556,556,556,278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,556,556,278,556,556,667,667,278,778,722,556,722,556,722,611,333,365,370,556,278,1000,556,584,556,556,400,500,556,556,556];
  var WB = [556,556,556,556,556,556,556,556,556,556,278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,556,556,278,611,611,722,667,278,778,722,611,722,611,722,611,333,365,370,556,278,1000,556,584,556,556,400,556,556,556,611];
  var MAP_R = {}, MAP_B = {};
  for (var i = 0; i < CHARS.length; i++) { MAP_R[CHARS[i]] = WR[i]; MAP_B[CHARS[i]] = WB[i]; }

  /* Unicode → byte WinAnsi. Latin-1 (A0–FF) coincide; el resto, tabla. */
  var WIN = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '•': 0x95, '–': 0x96, '—': 0x97, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94 };
  function toWinAnsi(str) {
    var out = '';
    for (var k = 0; k < str.length; k++) {
      var ch = str[k], c = str.charCodeAt(k);
      if (c === 0x2009 || c === 0x202F || c === 0x00A0) { out += ' '; continue; }
      if (c < 0x80) out += ch;
      else if (WIN[ch]) out += String.fromCharCode(WIN[ch]);
      else if (c >= 0xA0 && c <= 0xFF) out += ch;
      else out += '?';
    }
    return out.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  }
  function num(n) { return (Math.round(n * 100) / 100).toString(); }
  function rgb(hex) {
    var h = (hex || '#000000').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]
      .map(function (v) { return (Math.round(v * 1000) / 1000).toString(); }).join(' ');
  }

  function Doc(opts) {
    opts = opts || {};
    this.W = opts.width || 595.28;
    this.H = opts.height || 841.89;
    this.pages = [];
    this.gstates = {};
    this.meta = opts.meta || {};
    this.addPage();
  }
  Doc.prototype.addPage = function () { this.ops = []; this.pages.push(this.ops); return this; };
  Doc.prototype.y = function (y) { return this.H - y; };

  Doc.prototype.widthOf = function (str, size, bold) {
    var m = bold ? MAP_B : MAP_R, w = 0;
    for (var k = 0; k < str.length; k++) { var v = m[str[k]]; w += v == null ? 556 : v; }
    return w * size / 1000;
  };
  /* Parte un texto en líneas que caben en `width`. */
  Doc.prototype.wrap = function (str, width, size, bold) {
    var self = this, lines = [];
    String(str).split('\n').forEach(function (para) {
      var words = para.split(/\s+/), line = '';
      words.forEach(function (w) {
        var test = line ? line + ' ' + w : w;
        if (self.widthOf(test, size, bold) <= width || !line) line = test;
        else { lines.push(line); line = w; }
      });
      lines.push(line);
    });
    return lines;
  };

  Doc.prototype.gs = function (alpha) {
    var key = 'GS' + Math.round(alpha * 100);
    this.gstates[key] = alpha;
    return key;
  };

  /* Rectángulo (con radio opcional). o: { fill, stroke, lineWidth, r, dash, opacity } */
  Doc.prototype.rect = function (x, y, w, h, o) {
    o = o || {};
    var ops = this.ops, r = Math.min(o.r || 0, w / 2, h / 2);
    ops.push('q');
    if (o.opacity != null) ops.push('/' + this.gs(o.opacity) + ' gs');
    if (o.fill) ops.push(rgb(o.fill) + ' rg');
    if (o.stroke) ops.push(rgb(o.stroke) + ' RG ' + num(o.lineWidth || 0.75) + ' w');
    if (o.dash) ops.push('[' + o.dash.join(' ') + '] 0 d');
    var X = x, Y = this.y(y + h);
    if (!r) ops.push(num(X) + ' ' + num(Y) + ' ' + num(w) + ' ' + num(h) + ' re');
    else {
      var k = r * 0.5523;
      ops.push(
        num(X + r) + ' ' + num(Y) + ' m',
        num(X + w - r) + ' ' + num(Y) + ' l',
        num(X + w - r + k) + ' ' + num(Y) + ' ' + num(X + w) + ' ' + num(Y + r - k) + ' ' + num(X + w) + ' ' + num(Y + r) + ' c',
        num(X + w) + ' ' + num(Y + h - r) + ' l',
        num(X + w) + ' ' + num(Y + h - r + k) + ' ' + num(X + w - r + k) + ' ' + num(Y + h) + ' ' + num(X + w - r) + ' ' + num(Y + h) + ' c',
        num(X + r) + ' ' + num(Y + h) + ' l',
        num(X + r - k) + ' ' + num(Y + h) + ' ' + num(X) + ' ' + num(Y + h - r + k) + ' ' + num(X) + ' ' + num(Y + h - r) + ' c',
        num(X) + ' ' + num(Y + r) + ' l',
        num(X) + ' ' + num(Y + r - k) + ' ' + num(X + r - k) + ' ' + num(Y) + ' ' + num(X + r) + ' ' + num(Y) + ' c',
        'h'
      );
    }
    ops.push(o.fill && o.stroke ? 'B' : o.fill ? 'f' : 'S');
    ops.push('Q');
    return this;
  };

  Doc.prototype.line = function (x1, y1, x2, y2, o) {
    o = o || {};
    this.ops.push('q', rgb(o.color || '#e5e7eb') + ' RG', num(o.width || 0.75) + ' w');
    if (o.dash) this.ops.push('[' + o.dash.join(' ') + '] 0 d');
    this.ops.push(num(x1) + ' ' + num(this.y(y1)) + ' m ' + num(x2) + ' ' + num(this.y(y2)) + ' l S', 'Q');
    return this;
  };

  /* Texto. y es la parte de arriba de la línea (como pdfkit).
     o: { size, bold, color, align, width, spacing, opacity, angle } */
  Doc.prototype.text = function (str, x, y, o) {
    o = o || {};
    str = String(str == null ? '' : str);
    var size = o.size || 10, bold = !!o.bold, sp = o.spacing || 0;
    var w = this.widthOf(str, size, bold) + sp * str.length;
    var tx = x;
    if (o.width && o.align === 'right') tx = x + o.width - w;
    else if (o.width && o.align === 'center') tx = x + (o.width - w) / 2;
    var base = y + size * 0.78;
    var ops = this.ops;
    ops.push('q');
    if (o.opacity != null) ops.push('/' + this.gs(o.opacity) + ' gs');
    ops.push('BT', '/' + (bold ? 'F2' : 'F1') + ' ' + num(size) + ' Tf', rgb(o.color || '#111827') + ' rg');
    if (sp) ops.push(num(sp) + ' Tc');
    if (o.angle) {
      var a = o.angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      ops.push([c, s, -s, c, tx, this.y(base)].map(function (v) { return (Math.round(v * 1000) / 1000).toString(); }).join(' ') + ' Tm');
    } else {
      ops.push(num(tx) + ' ' + num(this.y(base)) + ' Td');
    }
    ops.push('(' + toWinAnsi(str) + ') Tj', 'ET', 'Q');
    return w;
  };

  /* Párrafo con salto de línea automático. Devuelve la altura usada. */
  Doc.prototype.paragraph = function (str, x, y, width, o) {
    o = o || {};
    var size = o.size || 10, lh = o.lineHeight || size * 1.3, self = this;
    var lines = this.wrap(str, width, size, o.bold);
    lines.forEach(function (ln, idx) { self.text(ln, x, y + idx * lh, { size: size, bold: o.bold, color: o.color, align: o.align, width: width }); });
    return lines.length * lh;
  };

  /* Construye el fichero. */
  Doc.prototype.toBytes = function () {
    var self = this, objs = [];
    var add = function (s) { objs.push(s); return objs.length; };
    var catalogId = add(null), pagesId = add(null);
    var f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    var f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    var gsParts = Object.keys(this.gstates).map(function (k) {
      return '/' + k + ' << /Type /ExtGState /ca ' + self.gstates[k] + ' /CA ' + self.gstates[k] + ' >>';
    }).join(' ');
    var res = '<< /Font << /F1 ' + f1 + ' 0 R /F2 ' + f2 + ' 0 R >>' + (gsParts ? ' /ExtGState << ' + gsParts + ' >>' : '') + ' >>';
    var kids = [];
    this.pages.forEach(function (ops) {
      var stream = ops.join('\n');
      var cId = add('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
      var pId = add('<< /Type /Page /Parent ' + pagesId + ' 0 R /MediaBox [0 0 ' + num(self.W) + ' ' + num(self.H) + '] /Resources ' + res + ' /Contents ' + cId + ' 0 R >>');
      kids.push(pId + ' 0 R');
    });
    objs[pagesId - 1] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + kids.length + ' >>';
    objs[catalogId - 1] = '<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>';
    var m = this.meta;
    var info = add('<< /Producer (TrustCore demo) /Title (' + toWinAnsi(m.title || 'Documento de demostración') + ') /Subject (' + toWinAnsi(m.subject || 'Documento de demostración sin validez') + ') >>');

    var out = '%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n', offsets = [];
    objs.forEach(function (o, idx) { offsets.push(out.length); out += (idx + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    var xref = out.length;
    out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
    offsets.forEach(function (off) { out += ('0000000000' + off).slice(-10) + ' 00000 n \n'; });
    out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + catalogId + ' 0 R /Info ' + info + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    var bytes = new Uint8Array(out.length);
    for (var b = 0; b < out.length; b++) bytes[b] = out.charCodeAt(b) & 0xFF;
    return bytes;
  };
  Doc.prototype.toBlob = function () { return new Blob([this.toBytes()], { type: 'application/pdf' }); };

  /* Descarga un Blob con un nombre de fichero, sin servidor. */
  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
  }

  /* Superficie SVG con la MISMA API que Doc (rect, line, text, paragraph,
     widthOf, wrap, addPage): la vista previa en pantalla y el PDF salen del
     mismo código de dibujo, así que lo que ves es lo que descargas. */
  function escXml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function SvgDoc(opts) {
    opts = opts || {};
    this.W = opts.width || 595.28;
    this.H = opts.height || 841.89;
    this.pages = [];
    this.addPage();
  }
  SvgDoc.prototype.addPage = function () { this.ops = []; this.pages.push(this.ops); return this; };
  SvgDoc.prototype.widthOf = Doc.prototype.widthOf;
  SvgDoc.prototype.wrap = Doc.prototype.wrap;
  SvgDoc.prototype.paragraph = Doc.prototype.paragraph;
  SvgDoc.prototype.rect = function (x, y, w, h, o) {
    o = o || {};
    var r = Math.min(o.r || 0, w / 2, h / 2);
    this.ops.push('<rect x="' + num(x) + '" y="' + num(y) + '" width="' + num(w) + '" height="' + num(h) + '"' +
      (r ? ' rx="' + num(r) + '"' : '') +
      ' fill="' + (o.fill || 'none') + '"' +
      (o.stroke ? ' stroke="' + o.stroke + '" stroke-width="' + num(o.lineWidth || 0.75) + '"' : '') +
      (o.dash ? ' stroke-dasharray="' + o.dash.join(' ') + '"' : '') +
      (o.opacity != null ? ' opacity="' + o.opacity + '"' : '') + '/>');
    return this;
  };
  SvgDoc.prototype.line = function (x1, y1, x2, y2, o) {
    o = o || {};
    this.ops.push('<line x1="' + num(x1) + '" y1="' + num(y1) + '" x2="' + num(x2) + '" y2="' + num(y2) + '" stroke="' + (o.color || '#e5e7eb') + '" stroke-width="' + num(o.width || 0.75) + '"' +
      (o.dash ? ' stroke-dasharray="' + o.dash.join(' ') + '"' : '') + '/>');
    return this;
  };
  SvgDoc.prototype.text = function (str, x, y, o) {
    o = o || {};
    str = String(str == null ? '' : str);
    var size = o.size || 10, bold = !!o.bold, sp = o.spacing || 0;
    var w = this.widthOf(str, size, bold) + sp * str.length;
    var tx = x;
    if (o.width && o.align === 'right') tx = x + o.width - w;
    else if (o.width && o.align === 'center') tx = x + (o.width - w) / 2;
    var base = y + size * 0.78;
    var tr = o.angle ? ' transform="rotate(' + (-o.angle) + ' ' + num(tx) + ' ' + num(base) + ')"' : '';
    this.ops.push('<text x="' + num(tx) + '" y="' + num(base) + '" font-size="' + num(size) + '"' + (bold ? ' font-weight="700"' : '') +
      ' fill="' + (o.color || '#111827') + '"' + (sp ? ' letter-spacing="' + num(sp) + '"' : '') +
      (o.opacity != null ? ' fill-opacity="' + o.opacity + '"' : '') + tr + ' xml:space="preserve">' + escXml(str) + '</text>');
    return w;
  };
  SvgDoc.prototype.toSvg = function (pageIndex, label) {
    var ops = this.pages[pageIndex || 0] || [];
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + num(this.W) + ' ' + num(this.H) + '" role="img" aria-label="' + escXml(label || 'Documento') + '"' +
      ' font-family="Helvetica, Arial, \'Liberation Sans\', sans-serif" text-rendering="geometricPrecision">' +
      '<rect width="100%" height="100%" fill="#ffffff"/>' + ops.join('') + '</svg>';
  };

  window.TCDemoPDF = { Doc: Doc, SvgDoc: SvgDoc, download: download };
})();
