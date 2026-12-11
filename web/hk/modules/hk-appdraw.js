// hk-appdraw.js -- PAGES DRAWN BY THE TABLET APP (phase 41, docs/phase41/PLAN.md). Mantel for Android
// (jazzphone/mantel-android, nativehome/) draws the page this one laid out, and moves it under the finger itself: every
// card is one layer the app drew once, so a swipe only moves layers (the Kitchen's tablet: frames 36 -> 11 ms at the
// median, at the same CPU). Everything is still decided here, by the web app: what each card shows, every touch, when
// a swipe begins. The app only draws what it is handed, as boxes, lines of text and pictures:
//
//   THE DRAWING   the page shown and the pages either side of it (hkPageSwipe.pages), as laid out, walked through every
//                 shadow root into blocks (a card each: hkAppDraw's own rule, `block` below) and the bar fixed over them;
//                 a block something changed in is sent again alone, a text that changed and moved nothing alone
//                 (retext), a landing reads only the cards that are new (memo). Nothing here knows any card.
//   AT REST       the app shows its drawing when nothing on the page moves or covers it (state: rest); otherwise the
//                 page is shown, as without the app.
//   A FINGER      every touch is the page's: the app shows the page as a finger comes down. A swipe this page would
//                 begin, and the app can draw as it would (hkPageSwipe.plain), is handed over (claim), the app moves
//                 the pages from there by hk-drag.js's own numbers (PHYSICS), and says where it landed (jump).
//
// WHAT A CARD MUST BE FOR THE APP TO DRAW IT: what this walk reads (docs/development/Slow-tablets.md, "Pages drawn by
// the app"): boxes (fill, gradient, corners, borders, shadows), text, SVG, <img>, <canvas>, CSS backgrounds, glass
// (backdrop-filter, as the sky under it), and the ::before/::after boxes placed absolutely. Something else (a mask,
// a rotation, a pseudo-element in the flow) is drawn without it -- the tablet shows the difference as a finger comes
// down; tools/headless/appdraw_check.py reads every card of the house's screens and says what it could not.
//
// To the app: hkShell.pagePainter().post(json) -- {type:'draw', op, ...}: hello, model, block, state, claim, off.
// From the app: hkAppDraw.app(op, arg) -- start, stop, landed, up, stats.
// @ts-check
(function () {
  'use strict';
  if (window.hkAppDraw) return;
  var VERSION = 2;   // (2: 'landed', the page there and painted)
  var DPR = window.devicePixelRatio || 1;
  function vw() { return window.innerWidth; }
  function vh() { return window.innerHeight; }
  function painter() {
    var SH = window.hkShell;
    try { return SH && typeof SH.pagePainter === 'function' ? SH.pagePainter() || null : null; } catch (e) { return null; }
  }
  function post(m) {
    var P = painter();
    if (P) { try { P.post(JSON.stringify(Object.assign({ type: 'draw' }, m))); } catch (e) { /* the app gone */ } }
  }
  // THIS TABLET'S OWN SETTING (Wall Tablets -> Pages Drawn by the App, hk_core tablet_rules.py app_pages): the decision
  function wanted() {
    var HS = window.hkSettings, t = null;
    try { t = HS && typeof HS.tablet === 'function' ? HS.tablet() : null; } catch (e) { t = null; }
    return !!(t && !t.legacy && t.app_pages === true);
  }
  function PS() { return window.hkPageSwipe || null; }

  // ------------------------------------------------------------ CSS values
  function kids(n) { return [].concat(n.shadowRoot ? [].slice.call(n.shadowRoot.children) : [], [].slice.call(n.children)); }
  // 'rgb(1, 2, 3)', 'rgba(1,2,3,.5)', 'color(srgb .1 .2 .3 / .5)' (what color-mix comes out as) -> [r,g,b,a]
  function color(c) {
    c = c || '';
    var m = /rgba?\(([^)]+)\)/.exec(c);
    if (m) {
      var p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    }
    m = /color\(srgb ([^)]+)\)/.exec(c);
    if (m) {
      var q = m[1].split(/[ /]+/).filter(Boolean).map(Number);
      return [q[0] * 255, q[1] * 255, q[2] * 255, q.length > 3 ? q[3] : 1];
    }
    return null;
  }
  function hex(c, alpha) {
    var a = Math.max(0, Math.min(1, c[3] * alpha));
    return '#' + [c[0], c[1], c[2], Math.round(a * 255)].map(function (v) {
      var h = Math.max(0, Math.min(255, Math.round(v))).toString(16);
      return h.length < 2 ? '0' + h : h;
    }).join('');
  }
  function px(v) { return parseFloat(v) || 0; }
  function round(v) { return Math.round(v * 10) / 10; }
  function shadows(s, alpha) {            // 'rgba(..) 0px 2px 3px 0px, ...' -> [{x,y,b,s,c}]
    if (!s || s === 'none') return null;
    var out = [];
    s.split(/,(?![^(]*\))/).forEach(function (part) {
      if (/inset/.test(part)) return;
      var col = color(part);
      var nums = part.replace(/(rgba?|color)\([^)]*\)/, '').trim().split(/\s+/).map(px);
      if (!col || col[3] * alpha < 0.01) return;
      out.push({ x: nums[0] || 0, y: nums[1] || 0, b: nums[2] || 0, s: nums[3] || 0, c: hex(col, alpha) });
    });
    return out.length ? out : null;
  }
  function radii(s, r) {
    var one = function (v) {
      var p = String(v).split(' ')[0];
      return /%$/.test(p) ? Math.min(r.width, r.height) * parseFloat(p) / 100 : px(p);
    };
    var rr = [one(s.borderTopLeftRadius), one(s.borderTopRightRadius), one(s.borderBottomRightRadius), one(s.borderBottomLeftRadius)];
    var cap = Math.min(r.width, r.height) / 2;
    return rr.map(function (v) { return round(Math.min(v, cap)); });
  }
  // CSS's linear and radial gradients (not repeating), as stops a native shader takes
  function gradient(bi, alpha) {
    var m = /^(linear|radial)-gradient\((.*)\)$/.exec((bi || '').trim());
    if (!m) return null;
    var args = m[2].split(/,(?![^(]*\))/).map(function (x) { return x.trim(); });
    var g = { t: m[1] === 'linear' ? 'l' : 'r', a: 180, s: [] };
    if (g.t === 'l' && !color(args[0])) {
      var a0 = args.shift(), named = { 'to top': 0, 'to right': 90, 'to bottom': 180, 'to left': 270 };
      g.a = a0 in named ? named[a0] : /deg/.test(a0) ? parseFloat(a0) : /turn/.test(a0) ? parseFloat(a0) * 360 : 180;
    } else if (g.t === 'r' && !color(args[0])) args.shift();
    args.forEach(function (st) {
      var c = color(st);
      if (!c) return;
      var pos = /\)\s*([\d.]+)%/.exec(st);
      g.s.push([hex(c, alpha), pos ? parseFloat(pos[1]) / 100 : null]);
    });
    if (g.s.length < 2) return null;
    g.s.forEach(function (x, i) { if (x[1] == null) x[1] = i === 0 ? 0 : i === g.s.length - 1 ? 1 : null; });
    for (var i = 1; i < g.s.length - 1; i++) {
      if (g.s[i][1] != null) continue;
      var j = i; while (g.s[j][1] == null) j++;
      var a = g.s[i - 1][1], b = g.s[j][1];
      for (var k = i; k < j; k++) g.s[k][1] = a + (b - a) * (k - i + 1) / (j - i + 1);
    }
    return g;
  }
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

  // ------------------------------------------------------------ pictures
  // rasterized at the screen's ratio, kept by key for the page's life: a picture the app has is never sent again
  /** @type {Object<string, string|null>} */
  var pics = {};
  var sent = new Set(), pending = [];
  /** @param {string} k @param {function(): (string|null|undefined|Promise<string|null|undefined>)} make */
  function want(k, make) {
    if (k in pics || pending.some(function (p) { return p.k === k; })) return;
    pending.push({ k: k, p: Promise.resolve().then(make).then(function (v) { pics[k] = v || null; }, function () { pics[k] = null; }) });
  }
  function canvasOf(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * DPR)); c.height = Math.max(1, Math.round(h * DPR));
    return c;
  }
  // (a photo -- a camera's picture, album art, the sky -- as JPEG: a PNG of one is many times the bytes and the time)
  function encode(c, photo) {
    var type = photo ? 'image/jpeg' : 'image/png';
    return c.toDataURL(type, 0.85).slice(('data:' + type + ';base64,').length);
  }
  function load(url, cors) {
    return new Promise(function (ok, no) {
      var img = new Image(); img.onload = function () { ok(img); }; img.onerror = no;
      if (cors) img.crossOrigin = 'anonymous';
      img.src = url;
    });
  }
  // a picture at (x, y, w, h) -- `src` an element already drawn (an <img>, a <canvas>, a <video>) or an address
  function picture(src, r, alpha, key, photo, filter) {
    var k = (photo ? 'j' : 'p') + hash(key + '|' + Math.round(r.width) + 'x' + Math.round(r.height) + '|' + (filter || ''));
    var draw = function (img) {
      var c = canvasOf(r.width, r.height), g = c.getContext('2d');
      if (filter && filter !== 'none') g.filter = filter;
      g.drawImage(img, 0, 0, c.width, c.height);
      return encode(c, photo);
    };
    want(k, function () {
      return (typeof src === 'string' ? load(src) : Promise.resolve(src)).then(function (img) {
        try { return draw(img); } catch (e) {
          // (ANOTHER SITE'S PICTURE the page shows but may not read -- the radar's street map, from
          // tile.openstreetmap.org: it locks the canvas, and the app had an empty map. Loaded again asking that site,
          // which most map servers allow; one that doesn't is left out, as before)
          var u = img && (img.currentSrc || img.src);
          if (!u || typeof u !== 'string' || /^(data|blob):/.test(u)) throw e;
          return load(u, true).then(draw);
        }
      });
    });
    return { k: 'pic', x: round(r.left), y: round(r.top), w: round(r.width), h: round(r.height), p: k, a: round(alpha) };
  }
  // an SVG with its computed paint inlined (what its CSS gives it, which an <img> of it would not see)
  var PAINT = ['fill', 'stroke', 'stroke-width', 'opacity', 'fill-opacity', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin',
    'stroke-dasharray', 'stroke-dashoffset', 'display', 'visibility', 'transform', 'transform-origin', 'transform-box', 'stop-color', 'stop-opacity'];
  function svgPicture(svg, r, alpha, filter) {
    var clone = svg.cloneNode(true);
    var src = [svg].concat([].slice.call(svg.querySelectorAll('*'))), dst = [clone].concat([].slice.call(clone.querySelectorAll('*')));
    src.forEach(function (e, i) {
      var s = getComputedStyle(e);
      dst[i].setAttribute('style', PAINT.map(function (k) { return k + ':' + s.getPropertyValue(k); }).join(';') + ';color:' + s.color);
    });
    clone.setAttribute('width', r.width); clone.setAttribute('height', r.height);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    var text = new XMLSerializer().serializeToString(clone);
    return picture('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text), r, alpha, text, false, filter);
  }

  // THE SKY (#hk-sky): its layers -- a picture or a canvas, a tint over it, a blend -- flattened into one picture
  // (still behind the pages; the app puts it under them). And GLASS (a backdrop-filter): that sky with the filter.
  var sky = { key: null, el: null, canvas: null, frost: {} };
  function skyFlatten() {
    var el = document.getElementById('hk-sky');
    sky.el = el; sky.canvas = null; sky.frost = {};
    if (!el) return null;
    var W = vw(), H = vh(), c = canvasOf(W, H), g = c.getContext('2d');
    g.scale(DPR, DPR);
    g.fillStyle = getComputedStyle(el).backgroundColor; g.fillRect(0, 0, W, H);
    [].slice.call(el.querySelectorAll('*')).forEach(function (e) {
      var s = getComputedStyle(e);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return;
      var r = e.getBoundingClientRect();
      if (r.width < 1) return;
      g.save();
      g.globalAlpha = Number(s.opacity);
      if (s.mixBlendMode && s.mixBlendMode !== 'normal') g.globalCompositeOperation = /** @type {GlobalCompositeOperation} */ (s.mixBlendMode);
      try {
        if (e.tagName === 'CANVAS' || (e.tagName === 'IMG' && e.complete && e.naturalWidth)) fitDraw(g, e, r, s.objectFit);
        else {
          var bg = color(s.backgroundColor);
          if (bg && bg[3] > 0) { g.fillStyle = s.backgroundColor; g.fillRect(r.left, r.top, r.width, r.height); }
          var url = /url\("?([^")]+)"?\)/.exec(s.backgroundImage || '');
          if (url) bgDraws.push({ url: url[1], r: r, s: s });
        }
      } catch (x) { /* a picture it may not read */ }
      g.restore();
    });
    sky.canvas = c;
    var k = 'sky' + hash(String(Date.now()));
    // (its CSS background photos drawn in first: skyPhotos)
    want(k, function () { return skyPhotos().then(function () { return encode(c, true); }); });
    sky.ready = pending[pending.length - 1].p;
    return k;
  }
  // an <img> or <canvas> in its box as the page draws it: object-fit cover or contain, else stretched to it
  function fitDraw(g, e, r, fit) {
    var iw = e.naturalWidth || e.width, ih = e.naturalHeight || e.height;
    if (!iw || !ih || (fit !== 'cover' && fit !== 'contain')) { g.drawImage(e, r.left, r.top, r.width, r.height); return; }
    var k = (fit === 'cover' ? Math.max : Math.min)(r.width / iw, r.height / ih), w = iw * k, h = ih * k;
    g.save(); g.beginPath(); g.rect(r.left, r.top, r.width, r.height); g.clip();
    g.drawImage(e, r.left + (r.width - w) / 2, r.top + (r.height - h) / 2, w, h);
    g.restore();
  }
  var bgDraws = [];
  // a sky's background photo (a CSS background of one of its layers): drawn in before the flattening is sent
  function skyPhotos() {
    var list = bgDraws; bgDraws = [];
    if (!list.length) return Promise.resolve(false);
    return Promise.all(list.map(function (d) { return load(d.url).then(function (img) { return { img: img, d: d }; }, function () { return null; }); }))
      .then(function (got) {
        var g = sky.canvas && sky.canvas.getContext('2d');
        if (!g) return false;
        g.setTransform(DPR, 0, 0, DPR, 0, 0);
        got.forEach(function (x) {
          if (!x) return;
          var r = x.d.r, cover = Math.max(r.width / x.img.naturalWidth, r.height / x.img.naturalHeight);
          var w = x.img.naturalWidth * cover, h = x.img.naturalHeight * cover;
          g.save(); g.globalAlpha = Number(x.d.s.opacity) || 1;
          g.beginPath(); g.rect(r.left, r.top, r.width, r.height); g.clip();
          g.drawImage(x.img, r.left + (r.width - w) / 2, r.top + (r.height - h) / 2, w, h);
          g.restore();
        });
        return true;
      });
  }
  // glass: the sky under it, through its filter -- one picture of the whole window a filter, each glass layer its slice
  // (it rides with its page as Android's own glass does: hk-glass.js RIDES)
  function frost(filter, r, clip) {
    var k = sky.frost[filter];
    if (!k && sky.canvas) {
      k = sky.frost[filter] = 'f' + hash((sky.key || '') + filter);
      var src = sky.canvas;
      want(k, function () { return (sky.ready || Promise.resolve()).then(function () {
        var W = vw(), H = vh(), c = canvasOf(W, H), g = c.getContext('2d');
        var b = /blur\(([\d.]+)px\)/.exec(filter), m = b ? Math.ceil(parseFloat(b[1]) * 3) : 0;
        g.filter = filter;
        // (past the edges by three blurs: a blur near the window's edge would fade to nothing, which glass doesn't)
        g.drawImage(src, -m * DPR, -m * DPR, c.width + 2 * m * DPR, c.height + 2 * m * DPR);
        return encode(c, true);
      }); });
    }
    if (!k) return null;
    var it = { k: 'pic', x: round(ctx.left), y: 0, w: vw(), h: vh(), p: k, a: 1 };
    it.clip = cut(clip, { x: round(r.left), y: round(r.top), w: round(r.width), h: round(r.height), r: r.rr || 0 });
    return it;
  }
  function cut(clip, c2) {
    if (!clip) return c2;
    var x0 = Math.max(clip.x, c2.x), y0 = Math.max(clip.y, c2.y);
    var x1 = Math.min(clip.x + clip.w, c2.x + c2.w), y1 = Math.min(clip.y + clip.h, c2.y + c2.h);
    return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0), r: (c2.w * c2.h < clip.w * clip.h) ? c2.r : clip.r };
  }

  // ------------------------------------------------------------ text
  // each line of a text node, where the browser put it; in SF Pro the app draws it itself (the house's own copy, the
  // app's from Mantel's /hk/fonts), in any other font it is a picture drawn here
  var range = document.createRange();
  function family(s) { return String(s.fontFamily || '').split(',')[0].replace(/["']/g, '').trim(); }
  var OWN = { 'SF Pro': 1, 'SF Pro Text': 1, 'SF Pro Display': 1, '-apple-system': 1, 'system-ui': 1, 'BlinkMacSystemFont': 1 };
  // WHERE A LINE'S BASELINE IS: below its top by the font's ascent as Chrome lays it out -- rounded in the page's own
  // layout pixels, so not the app's to work out (the app put it in the middle of the box from its own unrounded
  // metrics, and a card's text came a pixel above or below the page's, 2026-12-11). Measured once a font (a probe on
  // the body, in no page); [baseline below the top, the line's height], unscaled
  var probe = null, probeRange = document.createRange(), baseOf = {};
  function fontBase(s) {
    var key = [s.fontStyle, s.fontWeight, s.fontSize, s.fontFamily, s.fontStretch, s.fontVariationSettings].join('|');
    if (baseOf[key]) return baseOf[key];
    if (!document.body) return null;
    if (!probe) {
      probe = document.createElement('div');
      probe.setAttribute('aria-hidden', 'true');
      probe.style.cssText = 'position:absolute;left:-10000px;top:0;width:4000px;height:600px;overflow:hidden;visibility:hidden;' +
        'contain:strict;pointer-events:none;line-height:normal;white-space:nowrap';
      probe.appendChild(document.createElement('span')).textContent = 'Hg';
      probe.appendChild(document.createElement('i')).style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    }
    if (!probe.isConnected) document.body.appendChild(probe);
    var sp = probe.firstChild;
    ['fontStyle', 'fontWeight', 'fontSize', 'fontFamily', 'fontStretch', 'fontVariationSettings'].forEach(function (k) { sp.style[k] = s[k]; });
    probeRange.selectNodeContents(sp.firstChild);
    var q = probeRange.getClientRects()[0], b = probe.lastChild.getBoundingClientRect();
    if (!q || !(q.height > 0)) return null;
    var got = [b.top - q.top, q.height];
    // (kept once the font is in: before, the fallback's)
    var F = document.fonts;
    try { if (!F || F.check(s.fontStyle + ' ' + s.fontWeight + ' ' + s.fontSize + ' ' + s.fontFamily)) baseOf[key] = got; } catch (e) { /* none */ }
    return got;
  }
  function textLines(node, s, alpha, out, clip) {
    var raw = node.data;
    if (!raw.trim()) return;
    var col = color(s.color);
    if (!col || col[3] * alpha < 0.02) return;
    range.selectNodeContents(node);
    var whole = range.getClientRects();
    if (!whole.length) return;
    var lines = [];
    if (whole.length === 1) lines.push({ top: whole[0].top, left: whole[0].left, right: whole[0].right, bottom: whole[0].bottom, from: 0, to: raw.length });
    else {                       // (wrapped: where each line breaks, a character at a time)
      var cur = null;
      for (var i = 0; i < raw.length; i++) {
        range.setStart(node, i); range.setEnd(node, i + 1);
        var rs = range.getClientRects();
        if (!rs.length) continue;
        var q = rs[0];
        if (!cur || Math.abs(q.top - cur.top) > q.height / 2) {
          cur = { top: q.top, left: q.left, right: q.right, bottom: q.bottom, from: i, to: i + 1 };
          lines.push(cur);
        } else { cur.right = Math.max(cur.right, q.right); cur.bottom = Math.max(cur.bottom, q.bottom); cur.to = i + 1; }
      }
    }
    var el = node.parentElement;
    var ell = s.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1;
    var er = ell ? el.getBoundingClientRect() : null;
    // (a transform that scales the text -- the clock's face -- scales its size too)
    var sc = el.offsetHeight > 0 ? (el.getBoundingClientRect().height / el.offsetHeight) : 1;
    var ls = (s.letterSpacing === 'normal' ? 0 : px(s.letterSpacing)) * sc;
    var tnum = /tabular-nums/.test(s.fontVariantNumeric), tt = s.textTransform, sh = shadows(s.textShadow, alpha);
    var own = OWN[family(s)] === 1, fb = own ? fontBase(s) : null;
    lines.forEach(function (ln) {
      var t = raw.slice(ln.from, ln.to).replace(/\s+/g, ' ');
      if (!t.trim()) return;
      if (tt === 'uppercase') t = t.toUpperCase(); else if (tt === 'lowercase') t = t.toLowerCase();
      if (!own) { out.push(textPicture(t, s, sc, ln, alpha, clip)); return; }
      var item = { k: 'text', x: round(ln.left), y: round(ln.top), w: round(ln.right - ln.left), h: round(ln.bottom - ln.top), t: t,
                   size: round(px(s.fontSize) * sc), wt: Number(s.fontWeight) || 400, c: hex(col, alpha) };
      if (ls) item.ls = round(ls);
      // (scaled, its own size too: Chrome takes the font's optical size from that, not from the size it shows at -- a
      // card at 0.95 has its 22 px date in the 22 cut, the clock's 15 px AM scaled up in the 17; the app's, from the
      // size shown, drew the date wider than its box and lost its last letter)
      if (Math.abs(sc - 1) > 0.005) item.os = round(px(s.fontSize));
      if (tnum) item.tnum = 1;
      if (ell) item.ew = round(er.right - ln.left - px(s.paddingRight));
      if (s.fontStyle === 'italic') item.it = 1;
      if (sh) item.sh = sh[0];
      if (clip) item.clip = clip;
      // (its baseline, where the page has it: scaled as the line is)
      if (fb) item.by = Math.round((ln.top + fb[0] * (ln.bottom - ln.top) / fb[1]) * 100) / 100;
      out.push(item);
    });
  }
  function textPicture(t, s, sc, ln, alpha, clip) {
    var r = { left: ln.left, top: ln.top, width: Math.max(1, ln.right - ln.left), height: Math.max(1, ln.bottom - ln.top) };
    var font = s.fontStyle + ' ' + s.fontWeight + ' ' + (px(s.fontSize) * sc) + 'px ' + s.fontFamily;
    var k = 't' + hash(t + '|' + font + '|' + s.color + '|' + s.letterSpacing + '|' + Math.round(r.width) + 'x' + Math.round(r.height));
    want(k, function () {
      var c = canvasOf(r.width, r.height), g = c.getContext('2d');
      g.scale(DPR, DPR);
      g.font = font; g.fillStyle = s.color; g.textBaseline = 'middle';
      try { g.letterSpacing = s.letterSpacing === 'normal' ? '0px' : s.letterSpacing; } catch (e) { /* older engines */ }
      g.fillText(t, 0, r.height / 2);
      return encode(c, false);
    });
    var it = { k: 'pic', x: round(r.left), y: round(r.top), w: round(r.width), h: round(r.height), p: k, a: round(alpha) };
    if (clip) it.clip = clip;
    return it;
  }

  // ------------------------------------------------------------ ::before and ::after
  // a pseudo-element placed absolutely (a highlight, a dot, a plate behind a glyph): its box from its containing block
  // and its own insets. One in the flow can't be measured from here and is counted (stats().unread). Only in a shadow
  // root whose styles have any (rootHasPseudo): asking every element costs a style each.
  var pseudoRoots = new WeakMap();
  function rootHasPseudo(root) {
    if (!root) return false;
    if (pseudoRoots.has(root)) return pseudoRoots.get(root);
    var text = '';
    try {
      [].slice.call(root.querySelectorAll('style')).forEach(function (st) { text += st.textContent; });
      (root.adoptedStyleSheets || []).forEach(function (sh) { [].slice.call(sh.cssRules).forEach(function (r) { text += r.cssText; }); });
    } catch (e) { text = ':before'; }
    var has = /:(before|after)\b/.test(text);
    pseudoRoots.set(root, has);
    return has;
  }
  var unread = 0;
  function pseudoBox(el, which, r, a, out, clip) {
    var s = getComputedStyle(el, which);
    if (!s || s.content === 'none' || s.content === 'normal' || s.display === 'none') return;
    var alpha = a * (Number(s.opacity) || 0);
    if (alpha < 0.01 || s.visibility === 'hidden') return;
    if (s.position !== 'absolute' && s.position !== 'fixed') { if (looks(s)) unread++; return; }
    var cb;
    if (s.position === 'fixed') cb = { left: 0, top: 0, width: vw(), height: vh() };
    else {
      var es = getComputedStyle(el);
      if (es.position === 'static') { if (looks(s)) unread++; return; }
      cb = { left: r.left + px(es.borderLeftWidth), top: r.top + px(es.borderTopWidth),
             width: r.width - px(es.borderLeftWidth) - px(es.borderRightWidth), height: r.height - px(es.borderTopWidth) - px(es.borderBottomWidth) };
    }
    var w = px(s.width), h = px(s.height);
    if (s.boxSizing !== 'border-box') {
      w += px(s.paddingLeft) + px(s.paddingRight) + px(s.borderLeftWidth) + px(s.borderRightWidth);
      h += px(s.paddingTop) + px(s.paddingBottom) + px(s.borderTopWidth) + px(s.borderBottomWidth);
    }
    var x = s.left !== 'auto' ? cb.left + px(s.left) : s.right !== 'auto' ? cb.left + cb.width - px(s.right) - w : cb.left;
    var y = s.top !== 'auto' ? cb.top + px(s.top) : s.bottom !== 'auto' ? cb.top + cb.height - px(s.bottom) - h : cb.top;
    var box = { left: x, top: y, width: w, height: h };
    // (its transform: a scale about its origin and a move -- the bar's highlight while it slides)
    if (s.transform && s.transform !== 'none') {
      var m = /matrix\(([^)]+)\)/.exec(s.transform);
      if (m) {
        var v = m[1].split(',').map(Number), o = s.transformOrigin.split(' ').map(px);
        box = { left: x + o[0] * (1 - v[0]) + v[4], top: y + o[1] * (1 - v[3]) + v[5], width: w * v[0], height: h * v[3] };
      }
    }
    var before = out.length;
    boxItem(s, box, alpha, out, clip);
    if (out.length > before) out[out.length - 1].ps = which === '::before' ? 'b' : 'a';
    return out.length > before ? out[out.length - 1] : null;
  }
  function looks(s) {
    var bg = color(s.backgroundColor);
    return !!((bg && bg[3] > 0) || (s.backgroundImage && s.backgroundImage !== 'none') || (s.boxShadow && s.boxShadow !== 'none'));
  }

  // ------------------------------------------------------------ the walk
  var SKIP = { STYLE: 1, SCRIPT: 1, TEMPLATE: 1, LINK: 1, META: 1, SLOT: 1 };
  var ctx = null;                          // the page being walked: {blocks, cur, roots, rest, left}
  var ids = new WeakMap(), nextId = 0;
  function idOf(el) { if (!ids.has(el)) ids.set(el, 'b' + (++nextId)); return ids.get(el); }
  var txtOf = new WeakMap();               // an element -> the text items its own text made {id, a, clip, items, rect}
  // A BLOCK READ BEFORE AND NOT CHANGED SINCE (nothing in it changed, the same size, place on its page, alpha): its
  // drawing kept, not read again -- a landing reads only what is new
  var memo = new WeakMap(), changed = new Set(), reused = 0;
  // (a block kept only with its pictures: one let go while its page was in no drawing -- here and, a while on, in the
  // app -- was never sent again, and the Pages screen's tiles came back without their glyphs; 2026-12-11)
  function picsKept(b) { return b.items.every(function (it) { return !it.p || !!pics[it.p]; }); }
  function newBlock(el, alpha, clip) {
    var b = { el: el, id: idOf(el), alpha: alpha, clip: clip, items: [], dx: ctx.left };
    ctx.blocks.push(b);
    return b;
  }
  // A BLOCK: a card of its own (a custom element with a shadow root) smaller than half the window, not in another
  function isBlock(el, r) { return !ctx.cur && !!el.shadowRoot && r.width * r.height < vw() * vh() / 2 && r.width >= 1; }
  function boxItem(s, r, a, out, clip) {
    var bg = color(s.backgroundColor), sh = shadows(s.boxShadow, a);
    var bw = [px(s.borderTopWidth), px(s.borderRightWidth), px(s.borderBottomWidth), px(s.borderLeftWidth)];
    var bc = [s.borderTopColor, s.borderRightColor, s.borderBottomColor, s.borderLeftColor].map(color);
    var sides = ['Top', 'Right', 'Bottom', 'Left'];
    var hasBorder = bw.some(function (w, i) { return w > 0 && s['border' + sides[i] + 'Style'] !== 'none' && bc[i] && bc[i][3] > 0; });
    var grad = /gradient/.test(s.backgroundImage) ? gradient(s.backgroundImage, a) : null;
    if (!((bg && bg[3] > 0) || sh || hasBorder || grad)) return;
    var box = { k: 'box', x: round(r.left), y: round(r.top), w: round(r.width), h: round(r.height) };
    var rr = radii(s, r);
    if (rr.some(function (v) { return v; })) box.r = rr;
    if (bg && bg[3] > 0) box.fill = hex(bg, a);
    if (grad) box.grad = grad;
    if (sh) box.sh = sh;
    if (hasBorder) { box.bw = bw; box.bc = bc.map(function (c) { return c ? hex(c, a) : '#00000000'; }); }
    if (clip) box.clip = clip;
    out.push(box);
  }
  // a CSS background picture: at its size and place in the box (cover, contain, px, %), cut to the box
  function bgPicture(s, r, a, clip) {
    var url = /url\("?([^")]+)"?\)/.exec(s.backgroundImage || '');
    if (!url) return null;
    var photo = !/\.svg|svg\+xml/.test(url[1]);
    var size = s.backgroundSize, pos = s.backgroundPosition.split(' ');
    var w = r.width, h = r.height;
    var m = /^([\d.]+)px ([\d.]+)px$/.exec(size);
    if (m) { w = +m[1]; h = +m[2]; }
    else if (size !== 'cover' && size !== 'contain' && size !== '100% 100%' && size !== 'auto') { w = r.width; h = r.height; }
    var x = r.left, y = r.top;
    if (s.backgroundAttachment === 'fixed') { x = 0; y = 0; w = m ? w : vw(); h = m ? h : vh(); }
    var at = function (p, room) { return /%$/.test(p) ? (room * parseFloat(p) / 100) : px(p); };
    x += at(pos[0] || '0', r.width - w); y += at(pos[1] || '0', r.height - h);
    var it = picture(url[1], { left: x, top: y, width: w, height: h }, a, url[1], photo);
    var rr = radii(s, r);
    it.clip = cut(clip, { x: round(r.left), y: round(r.top), w: round(r.width), h: round(r.height), r: Math.max.apply(null, rr) });
    return it;
  }
  function walk(el, alpha, clip) {
    if (SKIP[el.tagName]) return;
    var s = getComputedStyle(el);
    if (s.display === 'none') return;
    var a = alpha * (Number(s.opacity) || 0);
    if (a < 0.01) return;
    var r = el.getBoundingClientRect();
    // (far above or below the window: not drawn; a scroll reads the page again)
    if (r.bottom < -vh() / 2 || r.top > vh() * 1.5) return;
    var opened = null;
    if (isBlock(el, r)) {
      var m = memo.get(el), id = idOf(el);
      if (m && !changed.has(id) && m.alpha === alpha && picsKept(m.b) && Math.abs(m.box[0] - (r.left - ctx.left)) < 0.5 && Math.abs(m.box[1] - r.top) < 0.5 &&
          Math.abs(m.box[2] - r.width) < 0.5 && Math.abs(m.box[3] - r.height) < 0.5) {
        m.b.pre = true; m.b.dx = ctx.left; ctx.blocks.push(m.b); [].push.apply(ctx.roots, m.roots); reused++;
        return;
      }
      opened = ctx.cur = newBlock(el, alpha, clip);
      opened.box = [r.left - ctx.left, r.top, r.width, r.height]; opened.rootsFrom = ctx.roots.length;
    }
    if (el.shadowRoot) ctx.roots.push([el.shadowRoot, ctx.cur]);
    var out = ctx.cur ? ctx.cur.items : ctx.rest.items;
    try {
      var visible = s.visibility !== 'hidden', tag = el.tagName.toLowerCase(), filter = s.filter !== 'none' ? s.filter : '';
      // (any size the browser paints: a card's 1 px divider is 0.95 px in a card at 0.95, and was left out)
      var shown = visible && r.width > 0.1 && r.height > 0.1;
      if (tag === 'svg') { if (shown) out.push(withClip(svgPicture(el, r, a, filter), clip)); return; }
      if (shown) {
        if (s.backdropFilter && s.backdropFilter !== 'none') {
          var rr0 = radii(s, r);
          var f = frost(s.backdropFilter, { left: r.left, top: r.top, width: r.width, height: r.height, rr: Math.max.apply(null, rr0) }, clip);
          if (f) out.push(f);
        }
        boxItem(s, r, a, out, clip);
        if (tag === 'img' && el.complete && el.naturalWidth) {
          var u = el.currentSrc || el.src;
          out.push(withClip(picture(el, r, a, u, !/\.svg|svg\+xml/.test(u), filter), clip));
        } else if (tag === 'img') {
          loadWatch(el);
        } else if (tag === 'canvas') {
          // (a canvas drawn by script changes with no change to the page: its picture is read each time its block is)
          out.push(withClip(picture(el, r, a, 'canvas' + idOf(el) + ':' + (++nextId), true, filter), clip));
        } else if (tag === 'video' && el.readyState >= 2) {
          out.push(withClip(picture(el, r, a, 'video' + idOf(el) + ':' + (++nextId), true, filter), clip));
        }
        if (s.backgroundImage && /url\(/.test(s.backgroundImage)) { var bp = bgPicture(s, r, a, clip); if (bp) out.push(bp); }
      }
      // a box that clips what is in it: its rounded rect, for everything inside
      // (whatever its size: a screen reader's text is in a 1 px box, 0.95 px in a card at 0.95, and was drawn whole --
      // the washer card's "1 of 2"; and a CSS clip, the other half of that idiom. Nothing left to show: nothing inside read)
      var c2 = clip;
      if (s.overflow !== 'visible' || s.overflowX !== 'visible') {
        c2 = cut(c2, { x: round(r.left), y: round(r.top), w: round(r.width), h: round(r.height), r: Math.max.apply(null, radii(s, r)) });
      }
      var rc = s.clip && s.clip !== 'auto' && /^(absolute|fixed)$/.test(s.position) && /rect\(([^)]*)\)/.exec(s.clip);
      if (rc) {
        var q = rc[1].split(/[ ,]+/).map(function (v) { return v === 'auto' ? NaN : px(v); });
        var ct = isNaN(q[0]) ? 0 : q[0], cr = isNaN(q[1]) ? r.width : q[1], cb = isNaN(q[2]) ? r.height : q[2], cl = isNaN(q[3]) ? 0 : q[3];
        c2 = cut(c2, { x: round(r.left + cl), y: round(r.top + ct), w: round(Math.max(0, cr - cl)), h: round(Math.max(0, cb - ct)), r: 0 });
      }
      if (c2 && (c2.w <= 0 || c2.h <= 0)) return;
      var root = el.getRootNode && el.getRootNode();
      var pseudo = visible && root && root.host && rootHasPseudo(root);
      if (pseudo) pseudoBox(el, '::before', r, a, out, c2);
      var nodes = [].concat(el.shadowRoot ? [].slice.call(el.shadowRoot.childNodes) : [], [].slice.call(el.childNodes));
      var rec = null;          // (the text this element holds itself, in a block: what a text-only change measures again)
      nodes.forEach(function (n) {
        if (n.nodeType === 3) {
          if (!visible) return;
          var into = ctx.cur ? ctx.cur.items : ctx.rest.items, from = into.length;
          textLines(n, s, a, into, c2);
          if (ctx.cur) {
            if (!rec) rec = { id: ctx.cur.id, a: a, clip: c2 && Object.assign({}, c2, { x: c2.x - ctx.left }), items: [], rect: [r.left - ctx.left, r.top, r.width, r.height] };
            for (var i = from; i < into.length; i++) rec.items.push(into[i]);
          }
        } else if (n.nodeType === 1) walk(n, a, c2);
      });
      if (pseudo) pseudoBox(el, '::after', r, a, ctx.cur ? ctx.cur.items : ctx.rest.items, c2);
      if (rec) txtOf.set(el, rec); else txtOf.delete(el);
    } finally {
      if (opened) {
        ctx.cur = null; changed.delete(opened.id);
        memo.set(el, { b: opened, alpha: alpha, box: opened.box, roots: ctx.roots.slice(opened.rootsFrom) });
      }
    }
  }
  function withClip(item, clip) { if (clip && !item.clip) item.clip = clip; return item; }

  // a block's bounds: what its items cover, shadows and all
  function bounds(items) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    items.forEach(function (it) {
      var a = it.x, b = it.y, c = it.x + Math.max(it.w, it.ew || 0), d = it.y + it.h;
      if (it.clip) { a = Math.max(a, it.clip.x); b = Math.max(b, it.clip.y); c = Math.min(c, it.clip.x + it.clip.w); d = Math.min(d, it.clip.y + it.clip.h); }
      [].concat(it.sh || []).forEach(function (s) {
        var e = s.b + (s.s || 0) + 2;
        a = Math.min(a, it.x + s.x - e); b = Math.min(b, it.y + s.y - e); c = Math.max(c, it.x + it.w + s.x + e); d = Math.max(d, it.y + it.h + s.y + e);
      });
      if (c <= a || d <= b) return;
      x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d);
    });
    if (x0 === Infinity) return { x: 0, y: 0, w: 0, h: 0 };
    return { x: Math.floor(x0), y: Math.floor(y0), w: Math.ceil(x1 - Math.floor(x0)), h: Math.ceil(y1 - Math.floor(y0)) };
  }
  function shift(items, dx) {
    if (!dx) return items;
    items.forEach(function (it) { it.x = round(it.x - dx); if (it.clip) it.clip = Object.assign({}, it.clip, { x: round(it.clip.x - dx) }); });
    return items;
  }
  function blockOut(b, dx) {
    if (b.pre) b.pre = false; else shift(b.items, dx);   // (a kept block's items are in its page's coordinates already)
    return Object.assign({ id: b.id }, bounds(b.items), { items: b.items });
  }

  // ------------------------------------------------------------ the screen: pages, pane, bar
  function deepAll(root, test, acc) { kids(root).forEach(function (c) { if (test(c)) acc.push(c); deepAll(c, test, acc); }); return acc; }
  function host() { return document.getElementById('view') || document.querySelector('hk-view-container'); }
  function tabBar() { return document.getElementById('hk-tabbar'); }
  var gen = 0, live = false, model = null;
  var where = new Map();       // block id -> {rel, b (the walk's record), dx}
  var rootOf = new Map();      // shadow root -> block id
  var blockOf = new WeakMap(); // a block's element -> its id
  var lastSent = new Map();    // block id -> what was sent last
  var observer = null;
  // `left`: where the page's element is now (a page beside waits parked further out than its place, hk-pageswipe.js
  // park); `at`: its place, where the Side Pane beside it is -- each read from where it is, sent from its page's corner
  function walkPage(el, left, extra, at) {
    ctx = { blocks: [], cur: null, roots: [], rest: null, left: left };
    ctx.rest = { el: el, id: idOf(el), alpha: 1, clip: null, items: [], rest: true };
    walk(el, 1, null);
    (extra || []).forEach(function (x) {
      var n0 = ctx.rest.items.length;
      ctx.left = at;
      walk(x, 1, null);
      ctx.left = left;
      shift(ctx.rest.items.slice(n0), at - left);
    });
    return ctx;
  }
  // (the X a page's element is moved to: the page beside, parked)
  function placed(el, at) {
    var m = /translateX\((-?[\d.]+)px\)/.exec(el.style.transform || '');
    return m ? +m[1] : at;
  }
  function physics() {
    var P = PS(), D = window.hkDrag, n = (P && P._ && P._.NUMBERS) || {};
    return Object.assign({ EDGE: n.EDGE, START: n.START, RATIO: n.RATIO, TURN: n.TURN, FLICK: n.FLICK, FLICK_MIN: n.FLICK_MIN, GIVE: n.GIVE },
      (D && D.PHYSICS) || {});
  }
  function extract() {
    var t0 = performance.now();
    pending = []; reused = 0;
    where.clear(); rootOf.clear(); blockOf = new WeakMap(); lastSent.clear();
    var P = PS(), st = P && P.pages ? P.pages() : null, W = vw(), roots = [];
    var views = [];
    if (st) {
      views.push({ rel: 0, el: st.el, at: 0, dx: 0, span: 0, path: location.pathname });
      // (off is signed: d * span)
      [-1, 1].forEach(function (d) { var N = st.nb[d]; if (N && N.real && N.el.isConnected) views.push({ rel: d, el: N.el, at: N.off, dx: placed(N.el, N.off), span: N.span, path: N.path }); });
    }
    // the Side Pane: with the page it is beside (where its middle is); a pane waiting off the screen, beside the page
    // that brings it (hk-sidepane.js beside). Only the screen's own (mode dash): the screensaver's copy, in its fade as
    // it lifts, came in this drawing too, and stayed in the app's under the page's band when the saver let it go
    var panes = deepAll(document.body, function (e) { return e.tagName === 'HK-SIDE-PANE' && e.getAttribute('mode') === 'dash'; }, []);
    var pages = views.map(function (v) {
      var r = v.el.getBoundingClientRect(), left = r.left;
      var mine = panes.filter(function (p) {
        var pr = p.getBoundingClientRect(), mid = pr.left + pr.width / 2;
        return pr.width > 0 && getComputedStyle(p).display !== 'none' && mid >= v.at && mid < v.at + W;
      });
      var dx = v.dx, c = walkPage(v.el, dx, mine, v.at);
      var blocks = [c.rest].concat(c.blocks);
      blocks.forEach(function (b) { where.set(b.id, { rel: v.rel, b: b, dx: b.rest ? dx : b.dx }); if (!b.rest) blockOf.set(b.el, b.id); });
      c.roots.forEach(function (x) { rootOf.set(x[0], x[1] ? x[1].id : ''); roots.push(x[0]); });
      var page = { rel: v.rel, at: Math.round(v.at), span: Math.round(v.span || 0), path: v.path, left: round(left),
                   blocks: blocks.map(function (b) { var o = blockOut(b, b.rest ? dx : b.dx); lastSent.set(b.id, JSON.stringify(o)); return o; })
                     .filter(function (b) { return b.items.length; }) };
      if (v.rel) { page.ok = P.plain(v.rel) || ''; page.bar = barShift(v.path); }
      var g = groundKey(v.path);
      if (g) page.bg = g;
      return page;
    });
    pages.sort(function (p, q) { return p.rel - q.rel; });
    var fixed = [], hl = null, bar = tabBar();
    if (bar && getComputedStyle(bar).display !== 'none') {
      var c = walkPage(bar, 0);
      var blocks = [c.rest].concat(c.blocks);
      blocks.forEach(function (b) { where.set(b.id, { rel: 'fixed', b: b, dx: 0 }); if (!b.rest) blockOf.set(b.el, b.id); });
      c.roots.forEach(function (x) { rootOf.set(x[0], x[1] ? x[1].id : c.rest.id); roots.push(x[0]); });
      fixed = blocks.map(function (b) { return blockOut(b, 0); }).filter(function (b) { return b.items.length; });
      hl = highlight(fixed, pages);
    }
    var here = pages.filter(function (p) { return p.rel === 0; })[0];
    model = { v: VERSION, gen: ++gen, w: W, h: vh(), dpr: DPR, path: location.pathname, pages: pages, fixed: fixed, hl: hl,
              bg: bgColor(), sky: here && here.bg || skyNow(), physics: physics(), ms: 0 };
    watch(host(), roots);
    return Promise.all(pending.map(function (p) { return p.p; })).then(function () {
      sweep();
      model.pics = newPics();
      model.ms = Math.round(performance.now() - t0);
      return model;
    });
  }
  function bgColor() {
    var el = document.getElementById('hk-sky') || document.body;
    return hex(color(getComputedStyle(el).backgroundColor) || [0, 0, 0, 1], 1);
  }
  // the sky under the pages: the app's own (phase 29, playing: nothing of the page's to show), or the page's flattened
  function skyNow() {
    var H = window.hkSkyHandover, st = null;
    try { st = H && H.status ? H.status() : null; } catch (e) { st = null; }
    if (st && st.playing) return 'app';
    if (!sky.key) sky.key = skyFlatten();
    return sky.key;
  }
  // FLAT'S GROUND, EACH PAGE'S OWN (hk-sky.js groundPicture): a page whose ground differs from the one beside it -- each
  // page's accent tinting the same photo -- is faded into it by the app as the swipe goes (the page's own swipe: swipeCover).
  // Kept by how it looks, so the pages that look alike share one picture. Null where the ground isn't Flat's own.
  function groundKey(path) {
    var K = window.hkSky;
    if (!K || !K.drawsGround || !K.drawsGround(path)) return null;
    var looks = K.looksKey(path);
    if (!looks) return null;
    var W = vw(), H = vh(), k = 'g' + hash(looks + '|' + W + 'x' + H + '|' + DPR);
    want(k, function () {
      return K.groundPicture(path, W * DPR, H * DPR).then(function (c) { return c ? encode(c, true) : null; });
    });
    return k;
  }
  // the bar's move toward `path`: the Side Pane coming or going shifts it (hk-sidepane.js swipeOf)
  function barShift(path) {
    var SP = window.hkSidePane, s = null;
    try { s = SP && SP.swipeOf ? SP.swipeOf(path) : null; } catch (e) { s = null; }
    return s ? round(s.shift || 0) : 0;
  }
  // THE BAR'S HIGHLIGHT, where it goes on a swipe toward each page: its box, and the box of that page's tab (the bar's
  // own follow: between them as the finger goes, hk-tabbar.js between). Null where the bar doesn't slide it.
  function highlight(fixed, pages) {
    var T = window.hkTabBar, here = null;
    try { here = T && T.tabRect ? T.tabRect(null) : null; } catch (e) { here = null; }
    if (!here) return null;
    var item = null, block = null;
    fixed.forEach(function (b) {
      b.items.forEach(function (it, i) {
        if (item || it.ps !== 'b' || it.k !== 'box') return;
        if (it.x <= here[0] + 1 && it.x + it.w >= here[0] + here[2] - 1 && Math.abs((it.y + it.h / 2) - (here[1] + here[3] / 2)) < here[3] / 2) {
          item = i; block = b.id;
        }
      });
    });
    if (item === null) return null;
    var it = fixed.filter(function (b) { return b.id === block; })[0].items[/** @type {number} */ (item)];
    var inset = [it.x - here[0], it.y - here[1], it.w - here[2], it.h - here[3]];
    var to = {};
    pages.forEach(function (p) {
      if (!p.rel) return;
      var r = null;
      try { r = T.tabRect(p.path); } catch (e) { r = null; }
      if (r) to[p.rel] = [round(r[0] + inset[0]), round(r[1] + inset[1]), round(r[2] + inset[2]), round(r[3] + inset[3])];
    });
    return { block: block, item: item, from: [it.x, it.y, it.w, it.h], to: to };
  }
  // the pictures no block draws any more (a camera's last picture) are let go, here and in the app
  function sweep() {
    var keep = new Set([sky.key]);
    Object.keys(sky.frost).forEach(function (f) { keep.add(sky.frost[f]); });
    where.forEach(function (w) { w.b.items.forEach(function (it) { if (it.p) keep.add(it.p); }); });
    if (model) model.pages.forEach(function (p) { if (p.bg) keep.add(p.bg); });
    Object.keys(pics).forEach(function (k) { if (!keep.has(k)) { delete pics[k]; sent.delete(k); } });
  }
  function newPics() {
    var out = {};
    Object.keys(pics).forEach(function (k) { if (pics[k] && !sent.has(k)) { out[k] = pics[k]; sent.add(k); } });
    return out;
  }

  // ------------------------------------------------------------ one block again
  var per = {};   // block id -> [reads, ms, sent, name] (for measuring)
  function reblock(id) {
    var t0 = performance.now(), pr = per[id] || (per[id] = [0, 0, 0, '']);
    var w = where.get(id);
    if (w && !pr[3]) pr[3] = w.b.el.tagName || '';
    if (!w || w.b.rest || !w.b.el.isConnected) return Promise.resolve(false);
    pending = [];
    var b = w.b, fresh = { el: b.el, id: b.id, alpha: b.alpha, clip: b.clip, items: [] };
    ctx = { blocks: [], cur: fresh, roots: [], rest: null, left: w.dx };
    walk(b.el, b.alpha, b.clip);
    ctx.cur = null;
    changed.delete(id);
    var r0 = b.el.getBoundingClientRect(), m0 = memo.get(b.el);
    var rootsAll = new Set((m0 ? m0.roots.map(function (x) { return x[0]; }) : []).concat(ctx.roots.map(function (x) { return x[0]; })));
    memo.set(b.el, { b: fresh, alpha: b.alpha, box: [r0.left - w.dx, r0.top, r0.width, r0.height], roots: Array.from(rootsAll).map(function (rt) { return [rt, fresh]; }) });
    var roots = ctx.roots;
    return Promise.all(pending.map(function (p) { return p.p; })).then(function () {
      // (into its page's coordinates, as a whole drawing's blockOut and a text's retext put them: a block of the page beside
      // was sent a page's width off)
      shift(fresh.items, w.dx);
      w.b = fresh;
      sweep();
      roots.forEach(function (x) { if (!rootOf.has(x[0])) { rootOf.set(x[0], id); if (observer) observer.observe(x[0], OPTS); } });
      sendBlock(id, w, pr);
      pr[0]++; pr[1] += performance.now() - t0;
      return true;
    });
  }
  // ONLY AN ELEMENT'S TEXT CHANGED (a timer's countdown, a clock): that text measured again, the rest of its block kept --
  // when the element is where it was and the same size (anything that moved its neighbors: the whole block instead)
  var texts = 0;
  function retext(el) {
    var rec = txtOf.get(el), w = rec && where.get(rec.id);
    if (!w || w.b.rest || !el.isConnected || !rec.items.length) return null;
    var r = el.getBoundingClientRect(), o = rec.rect;
    if (Math.abs(r.top - o[1]) > 0.5 || Math.abs(r.width - o[2]) > 0.5 || Math.abs(r.height - o[3]) > 0.5) return null;
    if (Math.abs(r.left - w.dx - o[0]) > 0.5) return null;
    var items = w.b.items, at = items.indexOf(rec.items[0]);
    if (at < 0 || rec.items.some(function (it) { return items.indexOf(it) < 0; })) return null;
    var s = getComputedStyle(el), fresh = [];
    var clip = rec.clip && Object.assign({}, rec.clip, { x: rec.clip.x + w.dx });
    if (s.visibility !== 'hidden') [].slice.call(el.childNodes).forEach(function (n) { if (n.nodeType === 3) textLines(n, s, rec.a, fresh, clip); });
    if (fresh.some(function (it) { return it.k === 'pic'; })) return null;     // (a font of the page's own: its picture made again)
    shift(fresh, w.dx);
    var old = new Set(rec.items), kept = items.filter(function (it) { return !old.has(it); });
    kept.splice(at - items.slice(0, at).filter(function (it) { return old.has(it); }).length, 0, ...fresh);
    w.b.items = kept; rec.items = fresh; texts++;
    if (!fresh.length) txtOf.delete(el);
    return w;
  }
  // (a block the app's drawing hasn't got -- empty when it was drawn, a clock's face mounted after the screensaver lifted
  // -- has nowhere to go in the app: a whole drawing instead, else it stayed missing till the next one, a minute on)
  var inModel = new Set();
  // A PICTURE STILL LOADING when its block was read (a camera's, as the page comes back) is no change to the page when it
  // has: its block is read again then -- the app's drawing kept a black box where the camera was
  var loading = new WeakSet();
  function loadWatch(img) {
    if (loading.has(img)) return;
    loading.add(img);
    img.addEventListener('load', loaded, { once: true });
  }
  function blockUp(n) {
    while (n && n !== document) {
      if (n.nodeType === 1 && blockOf.has(n)) return blockOf.get(n);
      n = n.parentNode || n.host;
    }
    return null;
  }
  function loaded(e) {
    loading.delete(e.target);
    if (!live) return;
    var id = blockUp(e.target);
    because('loaded');
    if (id) dirty.add(id); else whole = true;
    soon();
  }
  // A CANVAS PAINTED BY SCRIPT is no change to the page either: its painter says so (hkAppDraw.painted), and its block
  // is read again -- a camera's frame, and the frame put back after Chrome dropped a hidden page's canvases (the app's
  // drawing kept the black it read while the screensaver was up). One not in a block (the screensaver's) is no drawing's
  // SOMETHING A CARD MOVES BY SCRIPT, with no animation the browser knows of (the radar playing its history: a new
  // picture each second): the page is shown while it moves, and its block is read once when it stops. Held weakly
  var movers = [];
  function moverEls() {
    movers = movers.filter(function (w) { var e = w.deref(); return !!(e && e.isConnected); });
    return movers.map(function (w) { return w.deref(); });
  }
  function setMoving(el, on) {
    if (!el || typeof WeakRef !== 'function') return;
    var had = moverEls().indexOf(el) >= 0;
    if (on && !had) movers.push(new WeakRef(el));
    if (!on) movers = movers.filter(function (w) { return w.deref() !== el; });
    if (!live || had === !!on) return;
    if (!on) { var id = blockUp(el); because('stopped moving'); if (id) dirty.add(id); else whole = true; soon(); }
    stateSoon(0);
  }
  function painted(el) {
    if (!live) return;
    var id = blockUp(el);
    if (!id) return;
    because('painted');
    dirty.add(id);
    soon();
  }
  // A BLOCK EMPTY WHEN DRAWN, read again a moment on and once more later: what fills it may come where nothing watches
  // (a clock's face in a card's shadow root made after the walk, as the screensaver lifts), and the app's drawing went
  // without the clock till the next whole one. Filled, it comes in a whole drawing (sendBlock); still empty, nothing
  var emptyT = 0, EMPTY_AGAIN = [700, 2500];
  function emptyAgain() {
    clearTimeout(emptyT);
    var k = 0;
    var go = function () {
      emptyT = 0;
      if (!live || whole) return;
      var ids = [];
      where.forEach(function (w, id) { if (w.rel === 0 && !w.b.rest && !inModel.has(id)) ids.push(id); });
      if (!ids.length) return;
      because('empty again');
      ids.forEach(function (id) { dirty.add(id); });
      soon();
      if (++k < EMPTY_AGAIN.length) emptyT = setTimeout(go, EMPTY_AGAIN[k]);
    };
    emptyT = setTimeout(go, EMPTY_AGAIN[0]);
  }
  function sendBlock(id, w, pr) {
    if (!inModel.has(id)) { if (w.b.items.length) { whole = true; because('new block'); soon(0); } return; }
    var out = Object.assign({ id: id }, bounds(w.b.items), { items: w.b.items }), key = JSON.stringify(out);
    if (lastSent.get(id) === key) return;
    lastSent.set(id, key);
    if (pr) pr[2]++;
    post({ op: 'block', gen: gen, rel: w.rel, block: out, pics: newPics() });
  }

  // ------------------------------------------------------------ what changes
  var OPTS = { subtree: true, childList: true, characterData: true, attributes: true };
  var dirty = new Set(), textDirty = new Set(), whole = false, timer = 0, busy = false, why = {}, waited = false;
  function because(k) { why[k] = (why[k] || 0) + 1; }
  // THE BLOCKS INSIDE AN ELEMENT whose class changed (or whose fade ended): what it gives them by inheritance
  // (a color, a custom property) changes nothing in them the walk would notice -- each tab's icon is a block, and the
  // whole drawing kept each icon as it was drawn, the page before's lit (the Kitchen's tablet, 2026-12-11)
  function blocksIn(el, out) {
    where.forEach(function (w, id) {
      for (var n = w.b.el; n && n !== document; n = n.parentNode || n.host) { if (n === el) { out.add(id); return; } }
    });
    return out;
  }
  function watch(H, roots) {
    if (observer) observer.disconnect();
    observer = new MutationObserver(function (list) {
      var styled = new Set();
      // (a class: a style attribute is where a swipe moves the view, every frame -- every block read again at each landing)
      list.forEach(function (m) { if (m.type === 'attributes' && m.attributeName === 'class' && m.target.nodeType === 1) styled.add(m.target); });
      if (styled.size) {
        var inside = new Set();
        styled.forEach(function (el) { blocksIn(el, inside); });
        inside.forEach(function (id) { changed.add(id); dirty.add(id); });
      }
      list.forEach(function (m) {
        // the block it is in: up through elements and shadow hosts; none (a page's own, the view host): the whole screen
        /** @type {any} */
        var n = m.target, id = null;
        while (n && n !== document) {
          if (n.nodeType === 1 && blockOf.has(n)) { id = blockOf.get(n); break; }
          n = n.parentNode || n.host;
        }
        // (only text: a text node's own change, or text nodes put in for others in an element that held text)
        var te = m.type === 'characterData' ? m.target.parentElement
          : m.type === 'childList' && m.target.nodeType === 1 && [].slice.call(m.addedNodes).concat([].slice.call(m.removedNodes)).every(function (x) { return x.nodeType === 3; }) ? m.target : null;
        if (id) changed.add(id);
        if (id && te && txtOf.has(te)) textDirty.add(te);
        else if (id) dirty.add(id);
        else { whole = true; because(m.type + ' ' + (m.attributeName || '') + ' ' + (m.target.nodeType === 1 ? /** @type {Element} */ (m.target).tagName : '#')); }
      });
      soon();
    });
    if (H) observer.observe(H, { childList: true, attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
    var bar = tabBar();
    if (bar) observer.observe(bar, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
    roots.forEach(function (root) { observer.observe(root, OPTS); });
  }
  var FLUSH_MS = 120;
  // UNDER THE SCREENSAVER, NOTHING DRAWN: the app can't show the page then, and what changes under it (a background that
  // follows the saver's photos: a whole drawing every few seconds, ~270 ms each on the Kitchen's tablet) is drawn once,
  // when it lifts (`held`: restWhy says 'drawing' till that drawing is out, so the app never shows the one before)
  var held = false;
  function covered() { var P = PS(), b = ''; try { b = P && P.blocked ? P.blocked() : ''; } catch (e) { b = ''; } return b === 'saver'; }
  function uncovered() { if (held && !timer && live && !covered()) soon(0); }
  function soon(ms) { if (!timer && live) timer = setTimeout(flush, ms == null ? FLUSH_MS : ms); }
  var flushMs = 0, flushes = 0;
  // A CARD STILL MOVING (a switch sliding, a fade): read once it has stopped -- its drawing mid-way would stay
  function settling(ids) {
    var anims = [];
    ids.forEach(function (id) {
      var w = where.get(id), el = w && w.b.el;
      if (!el || !el.getAnimations) return;
      try { el.getAnimations({ subtree: true }).forEach(function (an) { if (finite(an) && endsSoon(an)) anims.push(an.finished); }); } catch (e) { /* none */ }
    });
    if (!anims.length) return null;
    return Promise.race([Promise.all(anims).catch(function () { /* canceled */ }), new Promise(function (r) { setTimeout(r, 1500); })]);
  }
  // (only one about to end: a timer's progress runs the whole countdown, and waiting for it, the card was never read
  // again while a timer ran -- its drawing in the app stood still, and the wait came round each second, ~16 ms of the
  // Kitchen tablet's page each time. A long one is read where it is)
  var SETTLE_MS = 1200;
  function endsSoon(an) {
    var t = an.effect && an.effect.getComputedTiming ? an.effect.getComputedTiming() : null;
    var left = t ? Number(t.endTime) - Number(t.localTime || 0) : Infinity;
    return isFinite(left) && left <= SETTLE_MS;
  }
  function finite(an) {
    var t = an.effect && an.effect.getComputedTiming ? an.effect.getComputedTiming() : null;
    return an.playState === 'running' && !!t && t.iterations !== Infinity;
  }
  function flush() {
    timer = 0;
    if (!live) return;
    if (busy) { soon(); return; }
    if (covered()) { held = true; return; }
    // (a drawing of another page than the one shown is made whole, whatever else changed)
    if (model && model.path !== location.pathname && !whole) { whole = true; because('path'); }
    var t0 = performance.now();
    busy = true; flushes++;
    var done = function () { busy = false; held = false; flushMs += performance.now() - t0; stateSoon(); };
    if (whole) {
      whole = false; dirty.clear(); textDirty.clear();
      send().then(done, done);
      return;
    }
    // (a block a card moves by script is read when it stops: setMoving)
    // (Array.from: [].slice.call of a Set is always empty -- no block was ever read again alone, only in whole drawings,
    // and the app's drawing kept a card's loading state till the next one, 2026-12-11)
    var still = moverEls().map(blockUp).filter(Boolean);
    var ids = Array.from(dirty).filter(function (id) { return still.indexOf(id) < 0; });
    // (waited for once: a card whose animations come again as fast as they end was never read)
    var wait = waited ? null : settling(ids);
    if (wait) { busy = false; waited = true; wait.then(function () { soon(0); }); return; }
    waited = false;
    dirty.clear();
    var tes = Array.from(textDirty); textDirty.clear();
    var patched = new Map();
    tes.forEach(function (te) {
      var rec = txtOf.get(te), id = rec && rec.id;
      if (!id || ids.indexOf(id) >= 0 || still.indexOf(id) >= 0) return;
      var w = retext(te);
      if (w) patched.set(id, w); else ids.push(id);
    });
    patched.forEach(function (w, id) { if (ids.indexOf(id) < 0) { changed.delete(id); sendBlock(id, w, per[id] || (per[id] = [0, 0, 0, 'text'])); } });
    var chain = Promise.resolve(true);
    ids.forEach(function (id) {
      chain = chain.then(function (ok) {
        if (!ok) return false;
        return reblock(id).then(function (got) { if (!got) because('reblock ' + id); return got; });
      });
    });
    chain.then(function (ok) { return ok ? null : send(); }).then(done, done);
  }
  var landing = false;
  function send() {
    if (live) skyWatch();
    return extract().then(function (m) {
      // (one begun before the screensaver came, read once it was up: kept till it lifts, as a flush under it is)
      if (covered()) { held = true; whole = true; because('covered'); return; }
      post({ op: 'model', model: m }); lastState = '';
      inModel = new Set();
      if (m) {
        m.pages.forEach(function (p) { p.blocks.forEach(function (b) { inModel.add(b.id); }); });
        (m.fixed || []).forEach(function (b) { inModel.add(b.id); });
        emptyAgain();
      }
      if (m && m.path === location.pathname) landing = false;
      if (live && !drawn(m)) pageLater(); else pageTries = 0;
      if (live && m) afterSettle();
      return m;
    });
  }
  // WHAT WAS STILL MOVING WHEN THE WHOLE DRAWING WAS READ (the bar's tab colors fading .2 s to the page landed on) is
  // read again when it ends: nothing on the page changes then, and the app kept the fade's first frame -- Home's icon
  // still lit, Weather's gray, on the Kitchen's tablet (2026-12-11). Only those blocks: waiting for them before the
  // drawing would hold the app's next swipe (claim) as long
  // EVERY ANIMATION ON THE PAGE: the document's own (document.getAnimations() leaves out those inside shadow roots -- every
  // card's, the bar's tabs) and each shadow root's the walk met
  function allAnims(inCards) {
    var list = [];
    try { list = document.getAnimations ? document.getAnimations() : []; } catch (e) { list = []; }
    rootOf.forEach(function (id, root) {
      if (!root.host || !root.host.isConnected || !root.getAnimations) return;
      try { root.getAnimations().forEach(function (an) { if (inCards) inCards.add(an); list.push(an); }); } catch (e) { /* none */ }
    });
    return list;
  }
  function afterSettle() {
    var list = allAnims();
    var ids = new Set(), any = false, ends = [];
    list.forEach(function (an) {
      if (!finite(an) || !endsSoon(an)) return;
      var el = an.effect && an.effect.target;
      if (!el || !el.isConnected) return;
      var r = el.getBoundingClientRect();
      if (r.width < 1 || r.right < 0 || r.left > vw() || r.bottom < 0 || r.top > vh()) return;
      var id = blockUp(el);
      if (id && !where.has(id)) return;
      ends.push(an.finished);
      if (id) ids.add(id); else any = true;
      blocksIn(el, ids);
    });
    if (!ends.length) return;
    Promise.race([Promise.all(ends).catch(function () { /* canceled */ }), new Promise(function (r) { setTimeout(r, 1500); })]).then(function () {
      if (!live) return;
      because('settled');
      ids.forEach(function (id) { changed.add(id); dirty.add(id); });
      if (any) whole = true;
      soon(0);
    });
  }
  // A DRAWING WITHOUT ITS PAGE (made as the page loaded, before its swipe knew its pages) is made again a moment on, and
  // again, slower each time: nothing on the page need change for its view to come (the emulator's Weather, after a
  // reload, said 'drawing' for good and the app showed the page)
  var pageT = 0, pageTries = 0, PAGE_AGAIN = [300, 700, 1500, 3000, 6000];
  function pageLater() {
    if (pageT) return;
    pageT = setTimeout(function () {
      pageT = 0;
      if (!live || drawn(model)) return;
      whole = true; because('no page yet'); soon(0);
    }, PAGE_AGAIN[Math.min(pageTries++, PAGE_AGAIN.length - 1)]);
  }

  // ------------------------------------------------------------ may the app show its drawing now?
  // AT REST, ITS DRAWING (rest): nothing covers the page, nothing on it moves, no glass blurs live, the page is one a
  // swipe goes through. Otherwise the page is shown, and the app still takes the swipes the page hands it.
  // A DRAWING OF THIS PAGE, with the page in it: one made as the page loaded, before its view was there, has no page --
  // shown, the app's screen was the background alone till the next drawing
  function drawn(m) {
    return !!m && m.path === location.pathname && (m.pages || []).some(function (p) { return p.rel === 0; });
  }
  function restWhy() {
    var P = PS();
    if (!P) return 'no page swipe';
    var b = P.blocked && P.blocked();
    if (b) return b;
    // (a notification's banner is on the document's body, in no drawing: the app drew over it, and the Kitchen's tablet
    // showed no reminder, 2026-12-11. The page is shown while one is up, coming or going)
    var NT = window.hkNotify;
    try { if (NT && NT.up && NT.up()) return 'notice'; } catch (e) { /* none */ }
    if (!drawn(model) || held) return 'drawing';
    // (a page still scrolling -- a fling goes on after the finger -- is drawn again when it stops: onScroll)
    if (performance.now() - scrolledAt < SCROLL_QUIET) return 'scrolling';
    var G = window.hkGlass, gs = null;
    try { gs = G && G.stats ? G.stats() : null; } catch (e) { gs = null; }
    if (gs && gs.live) return 'live glass';
    var K = window.hkSky, ck = null;
    try { ck = K && K.clock ? K.clock() : null; } catch (e) { ck = null; }
    if (ck && ck.running && model.sky !== 'app') return 'sky';
    return moving();
  }
  // something on the page, the bar or the sky that moves on its own (an animation that never ends, a video): '' if none
  // (a card's own endless loop -- the weather glyph's twinkle, on the Kitchen's Home and Weather -- is drawn still in the
  // app's drawing: counted, the page was never at rest and every swipe began and ended with a change from the page to the
  // app's drawing and back. A card's fade, which ends, is waited for; what must be seen moving says so: hkAppDraw.moving)
  function moving() {
    var inCards = new Set(), list = allAnims(inCards);
    for (var i = 0; i < list.length; i++) {
      var an = list[i], t = an.effect && an.effect.getComputedTiming ? an.effect.getComputedTiming() : null;
      if (an.playState !== 'running' || !t) continue;
      if (t.iterations === Infinity && inCards.has(an)) continue;
      var el = an.effect.target;
      if (!el || !el.isConnected) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 1 || r.right < 0 || r.left > vw() || r.bottom < 0 || r.top > vh()) continue;
      if (t.iterations === Infinity) return 'moving: ' + (el.tagName || '').toLowerCase();
      return 'settling';
    }
    var ms = moverEls();
    for (var m = 0; m < ms.length; m++) {
      var mr = ms[m].getBoundingClientRect();
      if (mr.width > 1 && mr.right > 0 && mr.left < vw() && mr.bottom > 0 && mr.top < vh()) return 'moving: ' + (ms[m].tagName || '').toLowerCase();
    }
    var vids = deepAll(document.body, function (e) { return e.tagName === 'VIDEO'; }, []);
    for (var j = 0; j < vids.length; j++) {
      var v = vids[j], vr = v.getBoundingClientRect();
      if (!v.paused && vr.width > 1 && vr.right > 0 && vr.left < vw() && vr.bottom > 0 && vr.top < vh()) return 'video';
    }
    return '';
  }
  var lastState = '', stateT = 0;
  // NOT AT REST FOR WHAT SENDS NO WORD WHEN IT ENDS (an animation, a sky's clock, live glass): asked again, less often each
  // time -- 1, 2, 4, then every 8 s -- and as soon as anything else asks (stateSoon starts it over)
  var again = 1000;
  function stateSoon(ms) { clearTimeout(stateT); again = 1000; stateT = setTimeout(stateNow, ms == null ? 60 : ms); }
  function stateNow() {
    if (!live) return;
    uncovered();
    var w = restWhy();
    if (w === 'settling' || w === 'drawing' || w === 'scrolling') { clearTimeout(stateT); stateT = setTimeout(stateNow, 400); }
    else if (w) { clearTimeout(stateT); stateT = setTimeout(stateNow, again); again = Math.min(8000, again * 2); }
    var P = PS(), swipe = {};
    [-1, 1].forEach(function (d) { swipe[d] = P && P.plain ? P.plain(d) : 'no page swipe'; });
    var s = { op: 'state', gen: gen, path: location.pathname, rest: !w, why: w, swipe: swipe };
    var key = JSON.stringify(s);
    if (key === lastState) return;
    lastState = key;
    post(s);
  }

  // ------------------------------------------------------------ starting, stopping
  function relook() { if (!live) return; memo = new WeakMap(); sky.key = null; whole = true; because('look'); soon(); }
  function sceneChanged() { if (!live) return; whole = true; because('scene'); soon(); }
  // THE SKY WATCHED: the one there now -- made after the drawing started, or made anew (a look changed), it is another
  // element, found at the next whole drawing (its coming is a change to the view host's children: a whole drawing)
  var skyEl = null;
  function skyWatch() {
    var el = document.getElementById('hk-sky');
    if (el === skyEl) return;
    if (skyObs) skyObs.disconnect();
    skyEl = el;
    if (!el) return;
    skyObs = skyObs || new MutationObserver(onSky);
    skyObs.observe(el, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['src', 'style', 'class'] });
  }
  var skyObs = null, scrollT = 0, scrolledAt = -1e9, SCROLL_QUIET = 300;
  function onScroll() {
    if (!live) return;
    var first = performance.now() - scrolledAt >= SCROLL_QUIET;
    scrolledAt = performance.now();
    if (first) stateSoon(0);
    clearTimeout(scrollT); scrollT = setTimeout(function () { whole = true; because('scroll'); soon(0); }, 150);
  }
  // (a write that ends where it began -- the Flat sky's fade set one way and back, every few seconds -- is no change)
  function onSky(list) {
    if (!live) return;
    var first = new Map(), real = false;
    (list || []).forEach(function (m) {
      if (m.type !== 'attributes') { real = true; return; }
      var t = m.target, k = m.attributeName, per = first.get(t) || {};
      if (!(k in per)) per[k] = m.oldValue;
      first.set(t, per);
    });
    first.forEach(function (per, t) { for (var k in per) if (per[k] !== t.getAttribute(k)) real = true; });
    if (!real) return;
    sky.key = null; whole = true; because('sky'); soon(400);
  }
  function cover() { uncovered(); stateSoon(); }
  /** @type {Array<[string, function(): void]>} */
  var LISTEN = [['hk-look', relook], ['resize', relook], ['hk-swipe-landed', sceneChanged], ['hk-saver', cover], ['hk-black', cover], ['hk-asleep', cover],
                ['hk-popup-change', function () { stateSoon(); }], ['hashchange', function () { stateSoon(); }],
                ['hk-note-shown', function () { stateSoon(0); }], ['hk-note-gone', function () { stateSoon(0); }],
                ['popstate', sceneChanged]];
  // (a navigation the page's swipe does not land -- from a page off its order back to Home, a tab tap's -- changes
  // nothing the drawing watches: the app kept the page before's drawing, Weather's, for good)
  var navOff = null;
  function start() {
    if (live) return 'started';
    live = true;
    sent.clear(); sky.key = null; memo = new WeakMap(); changed.clear(); lastState = '';
    LISTEN.forEach(function (x) { window.addEventListener(x[0], x[1]); });
    var S = window.hkShell;
    navOff = S && S.onNavigate ? S.onNavigate(sceneChanged) : null;
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    skyWatch();
    send().then(function () { stateNow(); });
    return 'started';
  }
  function stop() {
    if (!live) return 'stopped';
    live = false;
    LISTEN.forEach(function (x) { window.removeEventListener(x[0], x[1]); });
    if (navOff) { navOff(); navOff = null; }
    window.removeEventListener('scroll', onScroll, { capture: true });
    if (skyObs) { skyObs.disconnect(); skyObs = null; }
    skyEl = null;
    clearTimeout(emptyT); emptyT = 0;
    clearTimeout(pageT); pageT = 0; pageTries = 0;
    if (observer) observer.disconnect();
    observer = null;
    clearTimeout(timer); clearTimeout(stateT); clearTimeout(scrollT); timer = 0;
    where.clear(); rootOf.clear(); lastSent.clear(); model = null; held = false; landing = false;
    return 'stopped';
  }
  // the tablet's setting changed (Wall Tablets): the app is told to draw no more, or that it may
  function setting() {
    var on = wanted();
    if (!on && live) { stop(); post({ op: 'off' }); }
    else if (on && !live) hello();
  }
  function hello() {
    post({ op: 'hello', v: VERSION, font: '/hk/fonts/SF-Pro.ttf', path: location.pathname });
  }

  window.hkAppDraw = {
    version: '1.0.0',
    VERSION: VERSION,
    // the app has the page (hk-pageswipe.js: nothing made ready for a swipe the app will draw)
    drawing: function () { return live && !!model; },
    // A CANVAS A CARD HAS JUST PAINTED (a camera's frame): its block is read again. Every canvas painter on a page calls it
    painted: painted,
    // A CARD MOVING BY SCRIPT (on) and stopped (off): hkAppDraw.moving(el, true|false). See setMoving
    moving: setMoving,
    // A SWIPE THE PAGE WOULD BEGIN (hk-pageswipe.js toApp): the app takes the finger from here. False: the page's own.
    claim: function (pointerId, dir) {
      // (not till the drawing of the page the app landed on is out: before it, the page beside is the page before's --
      // a run of flicks on the emulator went one page, then handed the next finger over toward the page it had left)
      if (!live || !model || model.path !== location.pathname || landing) return false;
      // (nor while the drawing is known to be out of date as a whole: one to come, or something outside every block
      // moving by script -- the Side Pane sliding away -- that the drawing has where it was)
      if (whole || moverEls().some(function (e) { return !blockUp(e); })) return false;
      var page = model.pages.filter(function (p) { return p.rel === dir; })[0];
      if (!page || page.ok) return false;
      // (a ground of its own not yet pictured: the page fades it itself)
      if (page.bg && !(sent.has(page.bg) || pics[page.bg])) return false;
      post({ op: 'claim', gen: gen, dir: dir, id: pointerId });
      return true;
    },
    // FROM THE APP: start (it can draw: the drawing, now), stop, landed (dir: the page goes there -- `path`, the page the
    // app drew there), up (a finger lifted)
    app: function (op, arg, path) {
      if (op === 'start') { if (!wanted()) { post({ op: 'off' }); return 'off'; } return start(); }
      if (op === 'stop') return stop();
      if (op === 'up') { stateSoon(400); return 'ok'; }
      if (op === 'landed') {
        var P = PS(), d = arg === 1 ? 1 : -1, want = typeof path === 'string' && path ? path : null;
        // (A RUN OF FLICKS: the app lands again before this page has drawn itself anew -- the page beside it then is
        // another than the app's, or not ready yet)
        var nb = P && P.pages ? P.pages() : null, there = nb && nb.nb[d] ? nb.nb[d].path : null;
        var no = want && there !== want ? 'not that page' : P && P.jump ? P.jump(d) : 'no page swipe';
        if (no) {
          // (the page couldn't land as a swipe would: it goes there as a tab tap would)
          var page = model && model.pages.filter(function (p) { return p.rel === d; })[0];
          var to = want || (page && page.path);
          try { if (to && window.hkShell) window.hkShell.navigate(to); } catch (e) { /* stays */ }
        }
        landing = true;
        whole = true; because('landed'); soon();
        // (LANDED, AND ON THE SCREEN: two frames on, the page there is painted -- the app shows it till the drawing of it is
        // out, ~1.2 s on the Kitchen's tablet. Its drawing of the page beside, held till then, was wrong as often as not:
        // the Pages screen laid out for beside, a card filling in; and a run of flicks handed to the page before it had
        // gone there showed the page it had left, 2026-12-11)
        var g0 = gen;
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          if (live) post({ op: 'landed', gen: g0, path: location.pathname });
        }); });
        return no || 'ok';
      }
      if (op === 'stats') return JSON.stringify(window.hkAppDraw.stats());
      return 'unknown ' + op;
    },
    stats: function () {
      return { live: live, gen: gen, path: model && model.path, pages: model ? model.pages.length : 0, blocks: where.size, why: why, per: per,
               flushMs: Math.round(flushMs), flushes: flushes, held: held, landing: landing, texts: texts, reused: reused, unread: unread, lastMs: model && model.ms,
               state: lastState ? JSON.parse(lastState) : null };
    },
    _: { color: color, hex: hex, shadows: shadows, radii: radii, gradient: gradient, bounds: bounds, extract: extract, restWhy: restWhy,
         reblock: reblock, settling: settling, drawn: drawn, emptyAgain: emptyAgain, afterSettle: afterSettle,
         rest: function (id) { var w = where.get(id); return !!(w && w.b.rest); },
         again: function () { whole = true; because('again'); soon(0); }, inModel: function () { return inModel; },
         blockEl: function (id) { var w = where.get(id); return w ? w.b.el : null; },
         forget: function (k) { delete pics[k]; sent.delete(k); } }
  };
  var HS = window.hkSettings;
  if (HS && HS.onChange) HS.onChange(setting);
  if (wanted()) hello();
})();
