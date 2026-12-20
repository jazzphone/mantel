// @ts-check
// An Apple HomeView's page, laid out at a set width and kept clear of Safari's buttons (2026-11-23).
//
// THE APPLE HOMEVIEW: Apple's 7-inch square home display, whose Safari is the only way a web page gets on it.
// Its Safari says it is an iPhone ("iPhone; CPU iPhone OS 18_6 ... Version/27.2 Mobile") on a 544 x 544 screen. No
// iPhone is square, so a square screen with an iPhone's user agent is a HomeView. Left alone, Mantel lays it out as a
// phone at a phone's size (under 640 px: hk-base-menu.js menuNarrow): a Square Home Grid fits itself to the window and
// comes out about three quarters of that size, so every sheet it opens, drawn at full size, looked half again too big
// beside it (the owner, the Kitchen's HomeView: "the pop up for the Home is really large ... hard to look at").
//
// So the page is laid out LAYOUT px across and Safari scales it to the screen, as it does any page that asks (the meta
// viewport, which a phone's Safari honors -- not a computer's: tesla-viewport.js zooms instead), so the grid, its
// sheets and their text all come out at one scale. It was first an upright iPad's width (720, then 648); since
// 2026-11-25 it is a large iPhone's, scaled up. And Safari's buttons float over the page's top edge (back, the address, the time), so the page keeps
// TOP px clear there, through --hk-safe-top (hk-base.js SAFE: the sheets, the tab bar, the menu) and --hk-view-top
// (home.html's view container, and the Home Grid's height: hk-layout-home-grid.js). Nothing changes anywhere else:
// both are unset off a HomeView.
//
// A classic script in <head> (no inline script: the page's CSP is script-src 'self'), run before anything is laid out,
// so the first layout is already the wide one. html[hk-homeview] marks the page for anything else that needs to know.
//
// THE DISPLAY'S CORNERS (the owner's photo, 2026-11-23: "the bottom corner radius isn't right"): the screen's bottom
// corners are rounded CORNER pt, the page's own bottom corners. A Square Home Grid on it sits on the bottom edge and
// rounds its bottom corner blocks to follow them (hk-layout-grid.js cellRadius, hk-layout-home-grid.js _measure); its
// top corners are under Safari's bar, not the display's, so they keep a block's own radius. window.hkHomeView says so.
//
// THE APP'S CAR SCREEN (mantel-ios CarScreen.swift, 2026-11-23): the iOS app may draw this page on a CarPlay window --
// a HomeView shows the paired iPhone's CarPlay apps -- and says the window's size first (window.mantelCarScreen; the
// web view's own screen is the phone's). A square one is a HomeView, laid out the same, with no Safari to keep clear of.
(function () {
  // (2026-11-25, the owner: "too small": 720 showed everything at 0.76, 648 at 0.84 -- still "not big enough ... it needs
  // to be treated like a large iPhone". So 440, an iPhone Pro Max's width: the phone's layout (hk-responsive.css under
  // 640 px), scaled up 1.24, every page's words and buttons half again the size they were at 648)
  var LAYOUT = 440;   // the page's width in CSS px (544 px of screen: 1.24 of it)
  var TOP = 15;       // clear of Safari's floating buttons, in the page's px (~18.5 of the screen's 544)
  var CORNER = 70;    // the display's corner radius in pt of its 544 (measured off the owner's photo)
  var s = window.screen, ua = navigator.userAgent || '', car = window.mantelCarScreen;
  var width = car ? car.width : s && s.width, height = car ? car.height : s && s.height;
  if (car) {
    if (!(width > 0 && Math.abs(width - height) <= width * 0.02)) return;
    TOP = 0;
  } else if (!(s && /\biPhone\b/.test(ua) && width > 0 && width === height)) return;
  var root = document.documentElement;
  root.setAttribute('hk-homeview', '');
  // (the corner in the page's px; car: the app's car screen, not Safari -- Live TV keeps its own player there)
  window.hkHomeView = { layout: LAYOUT, top: TOP, corner: CORNER * LAYOUT / width, car: !!car };
  root.style.setProperty('--hk-safe-top', 'max(env(safe-area-inset-top, 0px), ' + TOP + 'px)');
  root.style.setProperty('--hk-view-top', 'var(--hk-safe-top)');
  var m = document.querySelector('meta[name="viewport"]');
  if (m) m.setAttribute('content', 'width=' + LAYOUT + ', user-scalable=no, viewport-fit=cover');
  // LOCKED SIDEWAYS (the owner, 2026-11-26, with a video: the page "allows for movement left to right which makes its not
  // really feel locked into to place or 'native'"): Safari's own sideways rubber band and pinch, on a page no wider than the
  // screen. The page scrolls up and down only; a control that drags sideways (a level, a volume) still has its moves, which
  // touch-action leaves to script, and a row that scrolls sideways on its own keeps its scroll. Set once, before the first
  // layout (nothing is written on the root at a landing).
  //
  // NO BOUNCE OF THE WHOLE PAGE (the owner, 2026-12-20: scrolled "before the page fully loads ... it does move the whole
  // frame"): every HomeView page and the Apps page scroll in a frame of their own (hk-hv.js, the Launcher's), so a drag
  // before one is drawn, or on a part outside it, rubber-banded the document. Up and down too, then; a frame keeps its own.
  var lock = function (/** @type {HTMLElement} */ el) {
    el.style.setProperty('overflow-x', 'clip');
    el.style.setProperty('overscroll-behavior-x', 'none');
    if (!car) el.style.setProperty('overscroll-behavior-y', 'none');
    el.style.setProperty('touch-action', 'pan-y');
  };
  // THE TOP ROOM, ONCE (2026-11-26, the owner: "sometimes when I scroll down on a page, it bounces back up"): Safari may move
  // its safe area as its bar folds to a pill and back; read through env() live, the room under the bar changed with it and
  // every page jumped by the difference mid-scroll. It is measured once, as the page starts, and kept.
  var freeze = function () {
    var p = document.createElement('div');
    p.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;top:0;left:0;padding-top:var(--hk-safe-top)';
    document.body.appendChild(p);
    var px = parseFloat(getComputedStyle(p).paddingTop);
    p.remove();
    if (px >= 0) root.style.setProperty('--hk-safe-top', px + 'px');
  };
  var onBody = function () { if (!document.body) return; lock(document.body); if (!car) freeze(); };
  lock(root);
  if (document.body) onBody();
  else document.addEventListener('DOMContentLoaded', onBody, { once: true });
  if (car) return;

  // SAFARI'S BARS IN THE SKY'S COLOR (2026-11-24, the owner: "the address bar in safari isn't color matching"). Safari 26
  // no longer reads theme-color: it tints its bars from the page's background color, or from a fixed element along the
  // top edge -- here the sky (hk-sky.js #hk-sky), whose own color is its palette's middle and the page's a near black, so
  // the bar was a dark block over a light sky. On a HomeView all three are the sky's top stop (--sk0, a wallpaper's too),
  // set again only when it moves (hk-sky-paint: the sun's colors, a page's own sky).
  /** @type {HTMLElement | null} */
  var sky = null;
  var was = '';
  /** @param {Document | ShadowRoot} r @param {number} d */
  function find(r, d) {
    if (sky || d > 40) return;
    var all = r.querySelectorAll('*');
    for (var i = 0; i < all.length && !sky; i++) {
      var el = /** @type {HTMLElement} */ (all[i]);
      if (el.id === 'hk-sky') sky = el;
      else if (el.shadowRoot) find(el.shadowRoot, d + 1);
    }
  }
  /** @type {Record<string, number[] | null>} */
  var tops = {};
  /** The mean color of a photo's top edge as the sky shows it (background-size cover, centered, on this window), once
   *  per photo; null when it can't be read (another origin's picture taints the canvas).
   *  @param {string} url @param {(c: number[] | null) => void} done */
  function photoTop(url, done) {
    if (url in tops) { done(tops[url]); return; }
    var img = new Image();
    img.onload = function () {
      var c = null;
      try {
        var W = window.innerWidth, H = window.innerHeight, k = Math.max(W / img.naturalWidth, H / img.naturalHeight);
        var sh = H / k, sy = Math.max(0, (img.naturalHeight - sh) / 2), sw = W / k, sx = Math.max(0, (img.naturalWidth - sw) / 2);
        var cv = document.createElement('canvas');
        cv.width = 16; cv.height = 2;
        var g = cv.getContext('2d');
        if (g) {
          g.drawImage(img, sx, sy, sw, sh * 0.06, 0, 0, 16, 2);       // the top 6 % of what shows
          var px = g.getImageData(0, 0, 16, 2).data, sum = [0, 0, 0];
          for (var i = 0; i < px.length; i += 4) { sum[0] += px[i]; sum[1] += px[i + 1]; sum[2] += px[i + 2]; }
          c = sum.map(function (v) { return v / (px.length / 4); });
        }
      } catch (e) { c = null; }
      tops[url] = c;
      done(c);
    };
    img.onerror = function () { tops[url] = null; done(null); };
    img.src = url;
  }
  /** @param {string} s */
  function rgbOf(s) {
    var m = /rgba?\(([^)]+)\)/.exec(s);
    return m ? m[1].split(',').slice(0, 3).map(function (v) { return parseFloat(v); }) : null;
  }
  function tint() {
    if (!sky || !sky.isConnected) { sky = null; find(document, 0); }
    if (!sky) return;
    var cs = getComputedStyle(sky), sk0 = cs.getPropertyValue('--sk0').trim(), o = parseFloat(cs.getPropertyValue('--artO')) || 0;
    // a photo or album art over the palette: its top edge, at its share over the palette's top stop
    var art = o > 0 ? sky.querySelector('.art') : null;
    var u = art ? /url\(["']?([^"')]+)/.exec(getComputedStyle(art).backgroundImage) : null;
    if (u && art) {
      // (a photo is drawn darker for the words over it: its filter's brightness, hk-sky.js --phF)
      var dim = /brightness\(([\d.]+)\)/.exec(getComputedStyle(art).filter), k = dim ? parseFloat(dim[1]) : 1;
      photoTop(u[1], function (top) {
        var base = rgbOf(sk0);
        if (!top || !base) { paint(sk0); return; }
        var t = /** @type {number[]} */ (top), b = /** @type {number[]} */ (base);
        paint('rgb(' + t.map(function (v, i) { return Math.round(Math.min(255, v * k) * o + b[i] * (1 - o)); }).join(', ') + ')');
      });
      return;
    }
    paint(sk0);
  }
  /** @param {string} c */
  function paint(c) {
    if (!sky || !c || c === was) return;
    was = c;
    sky.style.backgroundColor = c;
    root.style.backgroundColor = c;
    if (document.body) document.body.style.backgroundColor = c;
    var tc = document.querySelector('meta[name="theme-color"]');
    if (tc) tc.setAttribute('content', c);           // (an older Safari still reads it)
  }
  window.addEventListener('hk-sky-paint', tint);
  window.addEventListener('popstate', function () { setTimeout(tint, 300); });
  window.addEventListener('load', function () { setTimeout(tint, 500); });
})();
