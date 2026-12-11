// hk-sky-mount.js - the flat sky, the covers and the self-mount.
//
// PART OF THE LIVE SKY (hk-sky.js). Not a card and not run on its own: it registers one
// function, which hk-sky.js calls with the shared kit K once every part has loaded (the
// order is its PARTS list). What this file uses from the shell or from an earlier file it takes
// from K at the top; what the shell or a later file uses of it, it hands back at the bottom.
(function () {
  'use strict';
  (window.hkSkyParts = window.hkSkyParts || {})['hk-sky-mount'] = function (K) {
    var applyHidden = K.applyHidden, clientNow = K.clientNow, container = K.container, currentView = K.currentView,
        deepFind = K.deepFind, lovelaceCfg = K.lovelaceCfg, offPanel = K.offPanel, resolve = K.resolve,
        selfRender = K.selfRender, SH = K.SH, ST = K.ST, stateTick = K.stateTick, swiping = K.swiping,
        viewContainerEl = K.viewContainerEl, watch = K.watch;

    // FLAT: one solid color or one still photo under a fixed fade -- no sky
    // layers, canvas, grain, sampling, seasonal scene or blur. `opts.flat` is
    // the page's (resolve: hk-settings.js flatBackground).
    // A few bounded bitmaps per mounted wallpaper (the last FLAT_KEPT, below); no work on repeated state pushes.
    // The request is replaced on navigation/settings changes, so a late image
    // load can only paint the latest request. Canvas shares the image's cover fit.
    // THE LAST FEW PICTURES, KEPT (2026-12-01, the Kitchen tablet): a page with its own landscape beside Home's made every
    // swipe between them draw, read back and recolor the whole picture again -- ~150 ms of each swipe on the tablet, at the
    // landing. Each treated picture is kept on its own canvas, by what it was drawn from; going back shows it again.
    var FLAT_KEPT = 3;
    function renderFlatImage(layer, pic, look, color) {
      var key = (pic.getAttribute('src') || '') + '|' + [look.mode, look.strength, look.depth, look.brightness, color].join('|');
      if (layer._hkImageRequest && layer._hkImageRequest.key === key) return;
      var kept = layer._hkImageKept || (layer._hkImageKept = []), entry = null;
      for (var i = 0; i < kept.length; i++) if (kept[i].key === key) entry = kept.splice(i, 1)[0];
      if (layer._hkImageCanvas) layer._hkImageCanvas.style.display = 'none';
      pic.style.display = 'none';
      if (entry && entry.painted) {
        kept.push(entry);
        layer._hkImageCanvas = entry.canvas;
        layer._hkImageRequest = { key: key, look: look, color: color, entry: entry, painted: true };
        pic.onload = null;
        entry.canvas.style.display = 'block';
        return;
      }
      if (!entry) {
        if (kept.length >= FLAT_KEPT) entry = kept.shift();
        else {
          var canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true');
          canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:none';
          layer.insertBefore(canvas, layer._hkFlatScrim);
          entry = { canvas: canvas };
        }
      }
      entry.key = key; entry.painted = false;
      kept.push(entry);
      layer._hkImageCanvas = entry.canvas;
      layer._hkImageRequest = { key: key, look: look, color: color, entry: entry };
      var draw = function () {
        var request = layer._hkImageRequest;
        if (!request || request.painted || !pic.getAttribute('src') || !layer.isConnected) return;
        try {
          if (window.hkFlatImage.paint(request.entry.canvas, pic, request.look, request.color)) {
            request.entry.canvas.style.display = 'block';
            request.entry.painted = true;
            request.painted = true;
            layer._hkImagePaints = (layer._hkImagePaints || 0) + 1;
            if (layer._hkGroundAgain) layer._hkGroundAgain();
          }
        } catch (e) { console.warn('[hk-flat-image] Photo could not be processed', e); }
      };
      pic.onload = draw;
      if (pic.complete && pic.naturalWidth) draw();
    }

    // THE GROUND'S BRIGHTNESS (2026-11-29, the owner: Hide Box in Flat Light left dark words on a dark landscape -- "all the cards
    // should work and be visible with and without the box"): 'light' or 'dark' for what a block without its box stands on, told
    // to the Home Grids by `hk-ground` (hkSky.ground) when it changes, never written on <html> (a landing writes nothing there).
    // A color is measured; a photo sampled once it is drawn, 8 x 8, under the Fade over it; the Live Sky or a Wallpaper under
    // Flat is dark; outside Flat, none (the glass looks' words are drawn for the sky)
    // ...and, for the words drawn straight on the ground (the Pages screen's labels and date, the section headings), the ground's
    // ink as --hk-ground-ink / -2 / --hk-ground-glow on the views' host -- inherited, never on <html>, written only as it changes
    var GROUND_INK = { light: ['#252528', '#626267', 'none'], dark: ['rgba(255,255,255,0.94)', 'rgba(255,255,255,0.68)', '0 1px 2px rgba(0,0,0,0.35)'] };
    function setGround(v) {
      var host = ST.mounted && ST.mounted.parentNode && ST.mounted.parentNode.style ? ST.mounted.parentNode : null;
      if (ST.ground === v && ST.groundHost === host) return;
      var was = ST.groundHost;
      if (was && was !== host) ['--hk-ground-ink', '--hk-ground-ink-2', '--hk-ground-glow'].forEach(function (k) { was.style.removeProperty(k); });
      ST.groundHost = host;
      if (host) {
        var ink = GROUND_INK[v];
        ['--hk-ground-ink', '--hk-ground-ink-2', '--hk-ground-glow'].forEach(function (k, i) { if (ink) host.style.setProperty(k, ink[i]); else host.style.removeProperty(k); });
      }
      if (ST.ground === v) return;
      ST.ground = v;
      try { window.dispatchEvent(new CustomEvent('hk-ground', { detail: v })); } catch (e) { /* no event */ }
    }
    function luma(r, g, b) { var f = function (c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); }
    function cssRgba(s) {
      var m = /^#([0-9a-f]{6})$/i.exec(String(s || '').trim());
      if (m) { var n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255, 1]; }
      m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?/i.exec(String(s || ''));
      return m ? [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]] : null;
    }
    // a picture's mean color, 8 x 8 (null when it can't be read)
    function meanOf(src) {
      try {
        var c = document.createElement('canvas'); c.width = 8; c.height = 8;
        var x = c.getContext('2d'); x.drawImage(src, 0, 0, 8, 8);
        var d = x.getImageData(0, 0, 8, 8).data, r = 0, g = 0, b = 0;
        for (var i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
        return [r / 64, g / 64, b / 64];
      } catch (e) { return null; }
    }
    // THE PICTURE'S COLOR, KEPT BY WHAT IT WAS DRAWN FROM (2026-12-05, the Kitchen tablet at rest: the sky's look every 3 s
    // drew the picture small and read it back each time -- a read from the GPU, 82 ms of every two minutes -- for the same
    // picture). A treated picture by its canvas's request (what it was drawn from, and how); a photo by its address.
    var MEANS = typeof WeakMap === 'function' ? new WeakMap() : null;
    function meanKept(src, key) {
      var m = key && MEANS ? MEANS.get(src) : null;
      if (m && m.key === key) return m.mean;
      var mean = meanOf(src);
      if (key && MEANS && mean) MEANS.set(src, { key: key, mean: mean });
      return mean;
    }
    // the ground under Flat's blocks: its color, or its picture under the Fade (and the theme's ground till the picture is in)
    function groundOf(layer, ground, scrimCss) {
      var pic = layer.firstChild, cv = layer._hkImageCanvas, src = cv && cv.style.display === 'block' ? cv : pic && pic.style.display === 'block' && pic.complete && pic.naturalWidth ? pic : null;
      var rq = layer._hkImageRequest, key = !src ? null : src === cv ? (rq && rq.painted ? rq.key : null) : (pic.currentSrc || pic.src || '') + '|' + pic.naturalWidth;
      var base = (src && meanKept(src, key)) || cssRgba(ground) || [128, 128, 128], f = cssRgba(scrimCss);
      if (src && f && f[3]) base = [0, 1, 2].map(function (i) { return base[i] * (1 - f[3]) + f[i] * f[3]; });
      // (white words on dark: below ~0.18 relative luminance dark words lose more contrast than white ones gain)
      setGround(luma(base[0], base[1], base[2]) > 0.18 ? 'light' : 'dark');
    }
    // what Flat's ground shows for a page's want: its choice, its color, its picture and the tint over it (renderFlat draws
    // it; skyLooks() tells two pages' apart by it)
    function flatShows(client, opts, policy) {
      var en = opts.enable && client && client.states[opts.enable];
      var bg = (en && en.state === 'off') ? { color: 'auto' } : (opts.flat || { color: 'auto' });
      var C = window.hkCards, page = opts.page || 'home';
      var ground = C && C.flatColorHex ? C.flatColorHex(bg.color || 'auto', policy.theme, page, policy.automatic)
                 : policy.theme === 'light' ? '#EEECE6' : '#17181A';
      // (a seed's ground in place of Automatic's -- a photo still waiting, or
      // gone, falls back to it too, its choice kept)
      if ((bg.color || 'auto') === 'auto' && opts.seed) ground = opts.seed;
      if (bg.photo) ground = opts.seed || (C && C.flatGround ? C.flatGround('home', policy.theme) : ground);
      var accent = opts.accent || (C && C.flatAccentHex ? C.flatAccentHex() : null);
      var tint = bg.tint === 'accent' ? accent : /^#[0-9a-f]{6}$/i.test(bg.tint || '') ? bg.tint : null;
      var il = bg.imageLook;
      return { bg: bg, ground: ground, src: bg.photo || '', accent: accent, tint: tint,
               lookColor: il && il.mode !== 'legacy' ? (il.color === 'accent' ? accent || '#64798e' : il.color) : null };
    }
    // WHAT A PAGE'S BACKGROUND LOOKS LIKE, as far as tells two apart (hkSky.sameSky: the tablet app draws only a swipe
    // between two the same, hk-appdraw.js): resolve()'s want, less what draws nothing different -- the page's name, but for
    // the Weather page's sky, which keys off it, and Flat's, whose ground is drawn from it (flatShows); the falling leaves
    // where no seasonal effect shows
    function skyLooks(path) {
      var want = resolve(path);
      if (!want || typeof want !== 'object') return want;
      var P = window.hkSettings, policy = P && P.rendering ? P.rendering() : { flat: false };
      var effects = P && P.seasonalEffects && P.seasonalEffects();
      var out = Object.assign({}, want);
      if (!effects) delete out.fallingLeaves;
      if (policy.flat && !want.underFlat) {
        var f = flatShows(clientNow(), want, policy);
        return { flat: f.bg, ground: f.src ? null : f.ground, src: f.src, tint: f.src ? f.tint : null, lookColor: f.src ? f.lookColor : null,
                 leaves: out.fallingLeaves, enable: want.enable || null };
      }
      if (out.page !== 'weather') delete out.page;
      return out;
    }
    // FLAT'S GROUND ON ANY PAGE, AS A PICTURE (hkSky.groundPicture; hk-appdraw.js: the tablet app fades one page's into the
    // next as a swipe goes, as swipeCover does here): drawn as renderFlat draws it -- its color, the photo (or its treated
    // picture, one the sky keeps where it has it), the tint and the fade over it. A promise of a canvas w x h, or of null
    // where a page's ground isn't Flat's own (the Live Sky or a Wallpaper under Flat, a glass look)
    function drawsGround(path) {
      var want = resolve(path), P = window.hkSettings, policy = P && P.rendering ? P.rendering() : { flat: false };
      return !!(want && typeof want === 'object' && policy.flat && !want.underFlat);
    }
    var groundPhoto = null;
    function photoFor(src) {
      var pic = ST.mounted && ST.mounted._hkFlat && ST.mounted.firstChild;
      if (pic && pic.getAttribute && pic.getAttribute('src') === src && pic.complete && pic.naturalWidth) return Promise.resolve(pic);
      if (groundPhoto && groundPhoto.src === src) return groundPhoto.p;
      var img = new Image();
      groundPhoto = { src: src, p: new Promise(function (ok) { img.onload = function () { ok(img); }; img.onerror = function () { ok(null); }; img.src = src; }) };
      return groundPhoto.p;
    }
    function coverDraw(g, src, w, h) {
      var iw = src.naturalWidth || src.width, ih = src.naturalHeight || src.height;
      if (!iw || !ih) return;
      var k = Math.max(w / iw, h / ih), dw = iw * k, dh = ih * k;
      g.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
    }
    function groundPicture(path, w, h) {
      if (!drawsGround(path)) return Promise.resolve(null);
      var P = window.hkSettings, policy = P.rendering(), want = resolve(path), C = window.hkCards;
      var f = flatShows(clientNow(), want, policy), bg = f.bg, il = bg.imageLook, FI = window.hkFlatImage;
      var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
      var g = c.getContext('2d');
      g.fillStyle = f.ground; g.fillRect(0, 0, c.width, c.height);
      if (!f.src) return Promise.resolve(c);
      return photoFor(f.src).then(function (img) {
        if (!img) return c;
        var looked = il && il.mode !== 'legacy' && FI;
        if (looked) {
          var key = f.src + '|' + [il.mode, il.strength, il.depth, il.brightness, f.lookColor].join('|');
          var kept = (ST.mounted && ST.mounted._hkImageKept || []).filter(function (e) { return e.key === key && e.painted; })[0], src = kept && kept.canvas;
          if (!src) { src = document.createElement('canvas'); if (!FI.paint(src, img, il, f.lookColor)) src = img; }
          coverDraw(g, src, c.width, c.height);
        } else {
          coverDraw(g, img, c.width, c.height);
          var k = Math.max(0, Math.min(100, bg.tintAmount == null ? 60 : +bg.tintAmount || 0)) / 100;
          var lb = Math.max(-1, Math.min(1, ((bg.tintLight == null ? 50 : +bg.tintLight) - 50) / 50));
          if (f.tint && k) {
            g.save(); g.globalCompositeOperation = 'color'; g.globalAlpha = k; g.fillStyle = f.tint; g.fillRect(0, 0, c.width, c.height); g.restore();
          }
          if (f.tint && lb) {
            g.fillStyle = lb > 0 ? 'rgba(255,255,255,' + (lb * 0.6).toFixed(3) + ')' : 'rgba(0,0,0,' + (-lb * 0.6).toFixed(3) + ')';
            g.fillRect(0, 0, c.width, c.height);
          }
        }
        var fade = looked ? FI.fade(il.fade, policy.theme) : C && C.flatFade ? C.flatFade(bg.fade, policy.theme) : 'transparent';
        if (fade && fade !== 'transparent') { g.fillStyle = fade; g.fillRect(0, 0, c.width, c.height); }
        return c;
      });
    }
    function renderFlat(client, card, opts, policy) {
      var shows = flatShows(client, opts, policy), bg = shows.bg;
      if (!ST.mounted || !ST.mounted.isConnected) {
        var host = container(card); if (!host) return;
        // position:fixed, like the SHEET: the element covers the VIEWPORT.
        // (An absolute element in the scrollable view container sized to the
        // whole content -- 6 000+ px on a tablet -- and the landscape covered
        // under it scaled up with it: the "large blown up version" with no
        // fade. z-index -1 is the wallpaper's place, under the views; contain
        // clips its children to the viewport; overflow:hidden for the same.)
        ST.mounted = document.createElement('div'); ST.mounted.id = 'hk-sky'; ST.mounted._hkFlat = true;
        ST.mounted.style.cssText = 'position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;contain:strict;isolation:isolate';
        var img = document.createElement('img'); img.alt = '';
        img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:none';
        // a photo that can't be had: the theme's ground at once, not a blank
        img.onerror = function () {
          img.style.display = 'none'; img.removeAttribute('src');
          var layer = img.parentNode;
          if (layer) { layer._hkFlatScrim._hkFade = 'transparent'; layer._hkFlatScrim.style.background = 'transparent'; if (layer._hkImageCanvas) layer._hkImageCanvas.style.display = 'none'; }
        };
        var scrim = document.createElement('div');
        scrim.style.cssText = 'position:absolute;inset:0;pointer-events:none';
        ST.mounted._hkFlatScrim = scrim;
        // THE TINT (2026-10-17, the user: "convert the picture to grayscale and
        // then apply the tint"): a layer in the tint's color blended as
        // `color` -- the photo keeps its light and dark and takes the tint's
        // hue and saturation, a duotone; its opacity the Tint Strength. Then
        // the Tint Brightness: white or black over it. Still layers, drawn
        // once: no filter, nothing that runs.
        var tintL = document.createElement('div'), lightL = document.createElement('div');
        tintL.style.cssText = 'position:absolute;inset:0;pointer-events:none;mix-blend-mode:color;display:none';
        lightL.style.cssText = 'position:absolute;inset:0;pointer-events:none;display:none';
        ST.mounted.appendChild(img); ST.mounted.appendChild(tintL); ST.mounted.appendChild(lightL); ST.mounted.appendChild(scrim);
        var vb = SH.viewBackground(host);
        if (vb && vb.nextSibling) host.insertBefore(ST.mounted, vb.nextSibling); else host.insertBefore(ST.mounted, host.firstChild);
        watch();
      }
      ST.mountedPath = location.pathname;
      var C = window.hkCards, ground = shows.ground;
      ST.mounted.style.background = ground;
      var pic = ST.mounted.firstChild, src = bg.photo || '';
      if (ST.mounted._hkPhoto !== src) {
        ST.mounted._hkPhoto = src;
        if (src) { pic.style.display = 'block'; pic.src = src; }
        else { pic.removeAttribute('src'); pic.style.display = 'none'; }
      }
      // THE FADE: the theme's own ground washed over the photo (Sky /
      // Background -> Fade, 0-100): Light's limestone, Dark's near-black. A
      // fixed flat layer -- no sampled color, no brightness filter.
      // (written once, at the end, and only when it changes: this runs every few seconds, and a fade set to one value
      // and back to the other was a change to the page each time -- a whole drawing for Mantel for Android, hk-appdraw.js)
      var scrim = ST.mounted._hkFlatScrim;
      var fade = src && pic.getAttribute('src') ? (C && C.flatFade ? C.flatFade(bg.fade, policy.theme) : 'transparent') : 'transparent';
      // THE TINT over the photo (the page's accent, or the user's own: Sky /
      // Background -> Tint), its strength and brightness
      var accent = shows.accent, tint = shows.tint;
      var tl = ST.mounted.children[1], ll = ST.mounted.children[2];
      if (tl && ll) {
        var on = !!(tint && src && pic.getAttribute('src'));
        var k = Math.max(0, Math.min(100, bg.tintAmount == null ? 60 : +bg.tintAmount || 0)) / 100;
        var lb = Math.max(-1, Math.min(1, ((bg.tintLight == null ? 50 : +bg.tintLight) - 50) / 50));
        tl.style.display = on && k ? 'block' : 'none';
        if (on) { tl.style.background = tint; tl.style.opacity = String(k); }
        ll.style.display = on && lb ? 'block' : 'none';
        if (on && lb) ll.style.background = lb > 0 ? 'rgba(255,255,255,' + (lb * 0.6).toFixed(3) + ')' : 'rgba(0,0,0,' + (-lb * 0.6).toFixed(3) + ')';
      }
      var imageLook = bg.imageLook;
      if (imageLook && imageLook.mode !== 'legacy' && src && pic.getAttribute('src')) {
        tl.style.display = 'none'; ll.style.display = 'none';
        fade = window.hkFlatImage ? window.hkFlatImage.fade(imageLook.fade, policy.theme) : 'transparent';
        if (window.hkFlatImage) renderFlatImage(ST.mounted, pic, imageLook, imageLook.color === 'accent' ? accent || '#64798e' : imageLook.color);
      } else {
        ST.mounted._hkImageRequest = null; pic.onload = null;
        if (ST.mounted._hkImageCanvas) ST.mounted._hkImageCanvas.style.display = 'none';
        if (src && pic.getAttribute('src')) pic.style.display = 'block';
      }
      if (scrim._hkFade !== fade) { scrim._hkFade = fade; scrim.style.background = fade; }
      var layer0 = ST.mounted, scrimCss = scrim.style.background, again = function () { if (ST.mounted === layer0) groundOf(layer0, ground, scrimCss); };
      groundOf(layer0, ground, scrimCss);
      layer0._hkGroundAgain = again;
      if (src && pic.getAttribute('src') && !(pic.complete && pic.naturalWidth)) pic.addEventListener('load', again, { once: true });
      if (opts.sleep) ST.sleepEntity = opts.sleep;
      var sl = ST.sleepEntity && client.states[ST.sleepEntity]; if (sl) ST.asleep = sl.state === 'on';
      // never hidden while the tab is: a still picture costs nothing there, and
      // an inline hide stayed until the next tick -- the view's navy, then the
      // photo, each time the tab came back (2026-10-16)
      applyHidden();
    }
    // a still copy of the sky over it: its canvases' pictures drawn in, its motion stopped where it was
    function skyCover(el) {
      var c = el.cloneNode(true), i;
      c.classList.add('hk-snap');
      c.setAttribute('aria-hidden', 'true');
      c.style.pointerEvents = 'none';
      el.parentNode.insertBefore(c, el.nextSibling);
      var a = el.querySelectorAll('canvas'), b = c.querySelectorAll('canvas');
      for (i = 0; i < a.length && i < b.length; i++) {
        // (a canvas not shown -- one of Flat's kept pictures, renderFlatImage -- is not copied: it would show nothing)
        if (a[i].style.display === 'none') { b[i].remove(); continue; }
        try { b[i].width = a[i].width; b[i].height = a[i].height; b[i].getContext('2d').drawImage(a[i], 0, 0); } catch (e) { /* a picture it may not read */ }
      }
      if (c.getAnimations && el.getAnimations) {
        var oa = el.getAnimations({ subtree: true }), ca = c.getAnimations({ subtree: true });
        ca.forEach(function (x, k) {
          try { if (oa[k] && oa[k].currentTime != null) x.currentTime = oa[k].currentTime; x.pause(); } catch (e) { /* gone */ }
        });
      }
      return c;
    }
    // (the copy, or null; false for the same background: nothing to fade -- hk-pageswipe.js skyFade fades it, as the
    // finger moves and on its way in, and swipeBack paints this page's own again under it when it goes back)
    function swipeCover(path) {
      if (!ST.mounted || !ST.mounted.isConnected || !ST.mounted.parentNode || offPanel()) return null;
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
      var want = resolve(path), client = clientNow(), host = viewContainerEl();
      if (!want || !client || !host) return null;
      try { if (JSON.stringify(want) === JSON.stringify(resolve(swiping()))) return false; } catch (e) { /* fade */ }
      var cover = skyCover(ST.mounted);
      ST.SWIPE = { path: path, seg: String(path).split(/[?#]/)[0].split('/')[2] || '', until: Date.now() + 6000 };
      ST.snapNext = true;
      window.hkSky.render(client, host, want);
      return cover;
    }

    // Three navigation signals, all proven on wall tablets: location-changed
    // is what HA's own navigate()
    // fires, popstate catches the hardware back button and Fully's navigation,
    // and the poll catches anything that changes the URL without either.
    //
    // The poll doubles as the state tick. It is deliberately NOT a websocket
    // subscription: the sky's inputs are sun, weather, moon and two booleans,
    // and re-reading five states every few seconds is cheaper than managing a
    // subscription's lifecycle across view changes. It also catches a
    // screensaver flip within a tick, where watching sun.sun alone would leave
    // the sky running until the next elevation change.
    // REPAINT WHEN THE NEW VIEW IS ON SCREEN, NOT WHEN THE URL CHANGES.
    //
    // location-changed fires the instant a navigation starts, well before HA has
    // built the incoming view. Repainting there puts the NEW page's background
    // behind the OLD page's content for a beat -- tap Climate and its palette
    // arrives while the previous page is still up. Reading the config is faster
    // than building the view, so the module has to wait for the view on
    // purpose.
    //
    // SO THE VIEW TELLS US. A generated screen's view is `custom:hk-grid-view`, which is
    // our own element, and it announces `hk-view-ready` on window the moment it
    // is attached with its cards in it -- a first build and a return to a cached
    // view alike (cards/hk-layout.js). That is exactly "the new page is up", so
    // the repaint lands in the same frame as the view, however long the build
    // took. No polling, no ceiling, nothing to race.
    //
    // POLLING every 60ms for hui-view to be replaced, with a ~2s ceiling after
    // which it repaints anyway, is wrong at both ends on a slow tablet: a first
    // build past the ceiling gets its palette early, behind the previous page,
    // and every probe walks the whole shadow DOM.
    //
    // The poll is KEPT for a view of any other type, which cannot announce
    // itself, so a stock masonry view added to a sky dashboard degrades to
    // polling rather than never repainting.
    function viewEl() { return SH.tags.view ? deepFind(SH.tags.view.toUpperCase()) : null; }

    // (and a Home Grid screen's Home, hk-home-grid-view, the same way)
    var ANNOUNCING = { 'custom:hk-grid-view': 1, 'custom:hk-home-grid-view': 1 };
    function onNav() {
      if (ST.navWait) { clearInterval(ST.navWait); ST.navWait = null; }
      if (offPanel()) { selfRender(); return; }      // tears a stale sky down; no poll
      var v = currentView(lovelaceCfg());
      if (v && ANNOUNCING[v.type]) {           // hk-view-ready will come
        // A hash change (a pop-up) is not a page change and announces nothing.
        if (location.pathname !== ST.mountedPath) ST.navPending = Date.now();
        return;
      }
      var before = viewEl();
      var tries = 0;
      ST.navWait = setInterval(function () {
        var now = viewEl();
        // a different element, with content in it, is the new page being up
        var swapped = now && now !== before && now.children.length > 0;
        if (swapped || ++tries > 33) {           // ~2s ceiling, then repaint anyway
          clearInterval(ST.navWait); ST.navWait = null;
          selfRender();
        }
      }, 60);
    }
    function onViewReady() {
      if (ST.navWait) { clearInterval(ST.navWait); ST.navWait = null; }
      if (ST.readyFrame) return;
      ST.readyFrame = requestAnimationFrame(function () {
        ST.readyFrame = 0;
        ST.navPending = 0;
        selfRender();
      });
    }
    function firstMount() {
      if (ST.firstWait) return;
      var tries = 0;
      ST.firstWait = setInterval(function () {
        selfRender();
        // `mounted` is the honest test. A view that does not want a sky never
        // sets it, so the ceiling is what stops the ramp there -- 60ms x 100 is
        // 6s of two cheap DOM lookups, against a cold start that reaches the
        // view in under 200ms.
        if (ST.mounted || ++tries > 100) {
          clearInterval(ST.firstWait);
          ST.firstWait = null;
        }
      }, 60);
    }
    function selfDrive() {
      if (ST.selfPoll) return;
      ST.selfPoll = setInterval(stateTick, 3000);
      SH.onNavigate(onNav);
      window.addEventListener('popstate', onNav);
      window.addEventListener('hk-view-ready', onViewReady);
      // A settings change: a dashboard's Live sky may have been switched.
      if (window.hkSettings && window.hkSettings.onChange) {
        window.hkSettings.onChange(function () { selfRender(); });
      }
      selfRender();
      if (!ST.mounted) firstMount();
    }

    // what the shell and the later parts use of this one
    K.renderFlat = renderFlat; K.renderFlatImage = renderFlatImage; K.selfDrive = selfDrive; K.setGround = setGround; K.swipeCover = swipeCover;
    K.skyLooks = skyLooks; K.groundPicture = groundPicture; K.drawsGround = drawsGround;
  };
})();
