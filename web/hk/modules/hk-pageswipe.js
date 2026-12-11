// hk-pageswipe.js -- SWIPE BETWEEN PAGES (docs/phase11/HOMEVIEW-LOOK.md,
// Phase 0; DESIGN.md Motion, "A page swipe", 2026-10-30; rebuilt 2026-11-04
// from measurements, docs/development/Motion.md).
//
// A sideways swipe anywhere on a page takes you to the next or the previous
// page. The page follows the finger, the next one comes in beside it, and the
// tab bar's highlight slides along with it (hk-tabbar.js follow / land), so
// it is always under the page you are about to land on. The sky or the ground
// stays still behind: only the views move, by transform.
// The background of the page it heads for (Calendar's, Live TV's) fades in as
// it comes in, with the finger (skyFade); a tap on a tab still cuts to it. A
// press on the empty screen under a page shorter than it is the page's too.
//
// THE ORDER: the tab bar's tabs, left to right as it shows them, then More's
// pages in More's order (2026-11-06, the owner; decision 8 had stopped at the
// last tab); on a room's page, no page swipe. With no tab bar, the side
// menu's order: Home, the top of the menu, then its Categories
// (hkTabBar.pages()). A screen's Swipe Right on Home (swipe_left,
// hkSettings.swipeLeft) puts one of its pages before Home. Others put pages
// in it with hkPageSwipe.extend(fn): fn(items, ctx) gives the list back,
// changed (the Pages screen goes right after Home).
//
// WHEN: the screen's Swipe Between Pages (hkSettings.swipePages(): its own
// swipe_pages, else All Screens' menu.swipe_pages) -- Automatic is on where a
// tab bar shows, or where the screen has its Pages screen (`pages_screen`);
// On, everywhere; Off. Never in Edit mode (HK's or Home Assistant's), with a
// detail sheet, a pop-up that covers the page (an address #hash; not the
// docked bar, hkPopup.docked), the menu or the bar's More open,
// or while the screensaver or the black screen shows; never off the page
// itself (HK Settings, the editor's preview, the bar, a sheet).
//
// WHAT KEEPS ITS OWN SWIPE: hkDrag.sideways (hk-drag.js), the one list --
// a block that swipes its pages, sliders, the thermostat's ring, a field,
// anything data-hk-control, a row that scrolls sideways. A Home Grid with
// views turns them first and hands a swipe past its last view over
// (hk-swipe-past, hk-layout.js); a swipe back from the next page lands on
// its last view (swipeEnter). A swipe that starts within EDGE px of either
// side is left alone: the left is the side menu's edge swipe, and in Safari
// either edge is the browser's back and forward.
//
// THE NUMBERS are the grid's views': it starts past START px sideways at
// RATIO times the vertical (hkDrag.classify), from there, so the page doesn't
// jump by what the finger went first; it lands past TURN of the width, or on a
// flick over FLICK px/ms that way (the last 100 ms of its moves, none if it
// rested before it lifted: hkDrag.speed; a flick back goes back, however far it
// had gone); past the first and the last page it gives GIVE of the travel.
// Reduce Motion (or Flat's motion off): nothing follows the finger, the two
// pages cross-fade (`fade`, .2 s) and the highlight jumps.
//
// LET GO, IT GOES ON AT THE FINGER'S SPEED: a critically damped spring from
// where the page is, at the speed it was going (spring(): stiffer for a flick
// that would otherwise overshoot; no bounce), run by the browser's compositor
// as a transition, so a busy page doesn't stop it. A finger that comes down on
// a page still settling catches it where it is (catchIt): nothing queued can
// overwrite what the finger does next, because only one of G (a finger), A (a
// settle) and L (a page being built) is ever moving the page.
//
// THE NEIGHBORS ARE THE REAL PAGES, READY BEFORE THE FINGER COMES (2026-11-04,
// the owner: "fail to display content"; measured, every swipe to a page not yet
// visited, and every swipe on a tablet the slow-tablet ladder had flagged, showed
// a title on the sky): at a quiet moment after landing (plan()) the host makes
// the page on either side (hkViewHost warm / hold) and it waits in the slot,
// fixed beside the page, a width away, inert, off stage. Nothing is mounted or
// measured under the finger: at most two more pages in the document, whose
// cards the host keeps nearly current (feedHeld); landing moves nothing, the
// page it left is already its neighbor. Only for a page not ready yet (the
// first moment after a load, a host with no view host) does ghost() stand in:
// its title, on the page's ground, replaced in place when the real one is.
// Beside the page a neighbor wears `hk-swipe-peek` (its pop-ups wait for it to
// land, hk-popup.js), and `hk-swipe-landed` says when it has.
//
// FOLLOWED BY POINTER EVENTS. Once horizontal movement wins, the stable view
// owns the pointer, including touch, until release. Capture is explicitly given
// back before settling or navigating. A detached-target listener remains for hosts
// without pointer capture. The
// page says touch-action pan-y while the swipe is on here, so a sideways drag
// comes here and an up-and-down one stays the browser's scroll.
(function () {
  'use strict';
  if (window.hkPageSwipe) return;

  var EDGE = 24, START = 10, RATIO = 1.4, TURN = 0.2, FLICK = 0.5, FLICK_MIN = 30, GIVE = 1 / 3;
  var EAT_MS = 350, LAND_WAIT = 5000, SLOW_FPS = 45, REST = 60;
  // the page after the one a swipe landed on is put in the slot this long after, at the first quiet moment (arrive)
  var READY_MS = 300, READY_SPARE = 900;
  // a settle ended by its timer, if the browser says nothing, this long after
  var SETTLE_SPARE = 250;
  // a finger that comes down on a page more than ADVANCE of the way home: the landing is done with, it holds the new page
  var ADVANCE = 0.5;
  // px a finger goes sideways before what may move gets its layer
  var HEAT = 3;
  var STANDARD = 'cubic-bezier(.32,.72,0,1)', STANDARD_MS = 340, FADE_MS = 200;
  // THE WINDOW'S SIZE as the cards keep it (hkCards.winSize): on Android's WebView window.innerWidth and innerHeight lay
  // the page out first when anything has changed, and a landing read them between its writes -- the neighbors placed and
  // parked, about 100 ms of each landing on the Kitchen's tablet (2026-11-14)
  function IW() { var C = window.hkCards; return C && C.winSize ? C.winSize().w : window.innerWidth || 0; }
  function IH() { var C = window.hkCards; return C && C.winSize ? C.winSize().h : window.innerHeight || 0; }
  // px past the window's edge (and a tenth of its width more) a page waiting beside this one sits at rest (park)
  var PARK_GAP = 48;
  // the props a swipe sets on a view, given back as they were
  var PROPS = ['transform', 'transition', 'transform-origin', 'position', 'left', 'top', 'width', 'height', 'max-height',
               'overflow', 'will-change', 'pointer-events', 'opacity'];

  // ------------------------------------------------------------ the rules
  // (pure: the tests hold them, test_pageswipe.js)

  // Swipe Between Pages here: 'auto' -- where a tab bar shows or the Pages
  // screen is on; 'on'; 'off'
  function enabled(mode, ctx) {
    ctx = ctx || {};
    if (mode === 'off') return false;
    if (mode === 'on') return true;
    return !!(ctx.bar || ctx.pagesScreen);
  }
  // THE ORDER, extended: each fn(items, ctx) may give a new list
  var EXTEND = [];
  function order(ctx) {
    var items = ((ctx && ctx.items) || []).filter(Boolean);
    EXTEND.forEach(function (fn) {
      try { var out = fn(items.slice(), ctx || {}); if (Array.isArray(out)) items = out.filter(Boolean); }
      catch (e) { try { console.error('[hk-pageswipe] an order extension threw', e); } catch (x) { /* no console */ } }
    });
    return items;
  }
  function extend(fn) {
    if (typeof fn !== 'function') return function () {};
    EXTEND.push(fn);
    return function () { var i = EXTEND.indexOf(fn); if (i >= 0) EXTEND.splice(i, 1); };
  }
  // where `path` is in the list, and the pages either side (null at an end;
  // at -1: not in it, no page swipe)
  function neighbors(items, path, isHere) {
    var at = -1;
    (items || []).forEach(function (it, i) { if (at < 0 && it && isHere(it, path)) at = i; });
    return { at: at, prev: at > 0 ? items[at - 1] : null, next: at >= 0 && at < items.length - 1 ? items[at + 1] : null };
  }
  // within EDGE of either side of the page (its side safe areas are not the page's: the iPhone Duo's strip)
  function atEdge(x, width, left, right) {
    return x < (left || 0) + EDGE || x > width - (right || 0) - EDGE;
  }
  // how far the page goes for the finger's dx: all of it towards a page, GIVE of it past the ends
  function travel(dx, toward) { return toward ? dx : dx * GIVE; }
  // does it land, how fast did it go, and where does it go from there: the one set of rules (hk-drag.js)
  function D() { return window.hkDrag; }
  function lands(dx, width, v) { return D().lands(dx, width, v, { turn: TURN, flick: FLICK, min: FLICK_MIN }); }
  function speed(pts, up) { return D().speed(pts, up); }
  // the view's address on its dashboard: '/dashboard-hall/lights' -> 'lights'
  function viewSeg(path) { return String(path || '').split(/[?#]/)[0].split('/')[2] || ''; }

  // ------------------------------------------------------------ the page
  function C() { return window.hkCards || null; }
  function SH() { return window.hkShell || null; }
  function menu() { var c = C(); return c && c.menu ? c.menu : null; }
  function board() { var M = menu(); try { return (M && M.board && M.board()) || {}; } catch (e) { return {}; } }
  function barShown() { var M = menu(); try { return !!(M && M.tabBar && M.tabBar()); } catch (e) { return false; } }
  function mode() {
    var S = window.hkSettings;
    try { return S && S.swipePages ? S.swipePages() : 'auto'; } catch (e) { return 'auto'; }
  }
  // THE PAGES SCREEN (Phase J, built beside this): read as it comes -- its
  // own reader when there is one, else the screen's `pages_screen`; absent, off
  function pagesScreen() {
    var S = window.hkSettings;
    if (S && typeof S.pagesScreen === 'function') { try { return !!S.pagesScreen(); } catch (e) { return false; } }
    var v = board().pages_screen;
    return v === true || v === 'on';
  }
  function on() { return enabled(mode(), { bar: barShown(), pagesScreen: pagesScreen() }); }
  function isHere(it, path) {
    var H = window.hkMenu && window.hkMenu._;
    return H && H.isHere ? H.isHere(it, path) : it.path === path;
  }
  function list() {
    var T = window.hkTabBar, p = { bar: false, items: [] };
    try { if (T && T.pages) p = T.pages() || p; } catch (e) { /* not drawn yet */ }
    var S = window.hkSettings, left = null;
    try { left = S && S.swipeLeft ? S.swipeLeft() : null; } catch (e) { left = null; }
    // (a page of the screen out of its menu -- Now Playing, 2026-11-07 -- comes as itself)
    var M = menu(), extra = null;
    try {
      var cfg = left && M && M.config ? M.config() : null, hit = cfg && (cfg.views || []).filter(function (v) { return v && v.path === left; })[0];
      if (hit && M.dash) extra = { path: '/' + M.dash() + '/' + left, paths: [left], kind: 'page', title: hit.title || left, icon: hit.icon };
    } catch (e) { extra = null; }
    var vs = [];
    try { vs = (M && M.config && M.config() && M.config().views) || []; } catch (e) { vs = []; }
    return noHome(leftOfHome(order({ items: p.items || [], bar: !!p.bar, board: board(), path: location.pathname,
                                     pagesScreen: pagesScreen() }), left, extra), vs);
  }
  // A LAUNCHER SCREEN has no Home to swipe to: its Pages screen is its Home (Home Style: Launcher, hk-view-host.js
  // land(); 2026-11-25, the owner: "there is still a Main Dashboard screen")
  function noHome(items, vs) {
    vs = Array.isArray(vs) ? vs : [];
    if (!Array.isArray(items) || !vs.some(function (v, i) { return i > 0 && v && v.opens; })) return items;
    var home = vs[0] && vs[0].path ? String(vs[0].path) : '';
    return items.filter(function (it) { var g = viewSeg(it && it.path); return !(g === '' || g === '0' || (home && g === home)); });
  }
  // SWIPE RIGHT ON HOME (2026-11-06): the screen's chosen page, moved from where it is to before Home (the list's first);
  // a page of the screen out of the menu (`extra`: Now Playing) put there; else (a room, a page gone) nothing changes
  function leftOfHome(items, seg, extra) {
    if (!seg || !Array.isArray(items) || items.length < (extra ? 1 : 2)) return items;
    var at = -1;
    items.forEach(function (it, i) { if (at < 0 && i > 0 && it && viewSeg(it.path) === seg) at = i; });
    if (at < 0) return extra && viewSeg(extra.path) === seg ? [extra].concat(items) : items;
    var out = items.slice(), it = out.splice(at, 1)[0];
    out.unshift(it);
    return out;
  }
  function viewSlot() {
    var S = SH(), M = menu();
    if (!S || !S.viewSlot) return null;
    try { return S.viewSlot(M && M.panel ? M.panel() : null) || null; } catch (e) { return null; }
  }
  function currentView() {
    var S = SH(), slot = viewSlot();
    if (!slot || !S.view) return null;
    try { return S.view(slot) || null; } catch (e) { return null; }
  }
  function reduced() {
    try { if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true; } catch (e) { /* none */ }
    var HS = window.hkSettings, r = null;
    try { r = HS && HS.rendering ? HS.rendering() : null; } catch (e) { r = null; }
    return !!(r && r.motion === false);
  }
  // WHAT HOLDS IT OFF, now (a reason, or '')
  function blocked() {
    if (!on()) return 'off';
    var S = SH();
    try { if (S && S.onDashboard && S.onDashboard() === false) return 'away'; } catch (e) { /* a test page */ }
    var de = document.documentElement;
    if (de && de.hasAttribute && de.hasAttribute('data-hk-editing')) return 'edit';
    if (window.hkEdit && window.hkEdit.active && window.hkEdit.active()) return 'edit';
    if (window.hkEditMenu && window.hkEditMenu.on && window.hkEditMenu.on()) return 'edit';
    var M = menu(), p = null;
    try { p = M && M.panel ? M.panel() : null; } catch (e) { p = null; }
    if (p && p.lovelace && p.lovelace.editMode) return 'edit';
    // (a pop-up that covers the page; the docked bar -- Now Playing, the timers -- covers nothing, and the page swipes
    // on under it: 2026-11-02, the owner, the bar up on the Calendar and every swipe refused, turning its months)
    var PU = window.hkPopup;
    if (location.hash && location.hash.length > 1 && !(PU && typeof PU.docked === 'function' && PU.docked(location.hash))) return 'popup';
    var D = window.hkDetail, ds = null;
    try { ds = D && D._ && D._.state ? D._.state() : null; } catch (e) { ds = null; }
    if (ds && ds.el && !ds.closing) return 'sheet';
    if (window.hkMenu && window.hkMenu.isOpen && window.hkMenu.isOpen()) return 'menu';
    var T = window.hkTabBar, ts = null;
    try { ts = T && T._ && T._.state ? T._.state() : null; } catch (e) { ts = null; }
    if (ts && ts.sheet) return 'more';
    var sv = window.hkSaver;
    if (window.__hkAsleep) return 'saver';
    try { if (sv && ((sv.running && sv.running()) || (sv.black && sv.black()))) return 'saver'; } catch (e) { /* none */ }
    return '';
  }
  // THE SLOW-TABLET LADDER HAS FLAGGED THIS TABLET: its last frame rate,
  // for the screen and the look it shows now, under SLOW_FPS. (It once got a
  // title on the sky for every page, which is what a slow tablet's owner saw of
  // every swipe, 2026-11-04. It gets the real pages, as every tablet does: a
  // rest sample says nothing of what a swipe can draw. Kept for the checks and
  // for what a flagged tablet may want to leave out next.)
  function slow() {
    var F = window.hkFps, s = null;
    try { s = F && F.latest ? F.latest() : null; } catch (e) { s = null; }
    if (!s || typeof s.fps !== 'number' || !(s.fps < SLOW_FPS)) return false;
    var seg = String(location.pathname).split('/')[1] || '';
    if (s.screen && s.screen !== seg) return false;
    var HS = window.hkSettings, sig = null;
    try { sig = HS && HS.ladderSignature ? HS.ladderSignature() : null; } catch (e) { sig = null; }
    return !s.sig || !sig || s.sig === sig;
  }
  function safe() {
    var c = C();
    try { return c && c.safeArea ? c.safeArea() : { left: 0, right: 0 }; } catch (e) { return { left: 0, right: 0 }; }
  }

  // ------------------------------------------------------------ styles
  // (a page the glass has made `relative` to hold its layers -- hk-glass.js recFor, `_hkGlassPos` the page's own
  // before it -- is saved as its own: put back as it was, the glass's long gone by then, it stayed on the page for
  // good, 2026-11-21; restore gives it back only while the glass still holds the page)
  function save(el) {
    var o = {};
    PROPS.forEach(function (p) { o[p] = [el.style.getPropertyValue(p), el.style.getPropertyPriority ? el.style.getPropertyPriority(p) : '']; });
    if (typeof el._hkGlassPos === 'string' && o.position[0] === 'relative') o.position = [el._hkGlassPos, ''];
    return o;
  }
  function restore(el, o) {
    if (!el || !o) return;
    PROPS.forEach(function (p) {
      var v = p === 'position' && !o[p][0] && typeof el._hkGlassPos === 'string' ? 'relative' : o[p][0];
      if (v) el.style.setProperty(p, v, o[p][1]); else el.style.removeProperty(p);
    });
    glassAlong(el, null);
  }
  function setX(el, x, base) {
    el.style.setProperty('transform', 'translateX(' + (+x).toFixed(1) + 'px)' + (base && base !== 'none' ? ' ' + base : ''));
    glassAlong(el, x, base);
  }
  // THE GLASS GOES WITH THE PAGE (hkGlass.along; 2026-11-08): where the page is drawn, from the corner of its box, on
  // the transition it moves by -- so Pre-rendered glass keeps its picture still under a moving page, rather than every
  // layer on both pages blurring live for the whole swipe. Nothing is read: the box is the press's (measure, place). A
  // page scaled aside (a full rail: `base`) can't keep a still picture under it, and blurs live as it did.
  function glassAlong(el, x, base) {
    var Gl = window.hkGlass;
    if (!Gl || !Gl.along) return;
    var st = ST, at = null;
    if (x !== null && x !== undefined && !(base && base !== 'none') && st && st.rect) {
      var here = st.items && st.items[st.at];
      if (el === st.view) at = { left: st.rect.left, top: st.vtop || 0, path: here ? here.path : null };
      else {
        var all = Object.keys(st.nb).map(function (k) { return st.nb[k]; }).concat(st.spare || []);
        all.forEach(function (N) { if (N && N.el === el && N.real) at = { left: N.left || 0, top: st.top, path: N.item ? N.item.path : null }; });
      }
    }
    if (at) { at.x = +x || 0; at.tr = el.style.getPropertyValue('transition') || ''; }
    try { Gl.along(el, at); } catch (e) { /* the glass is its own */ }
  }
  // where it is drawn right now, mid-transition too
  function drawnX(el, fallback) {
    try {
      var t = getComputedStyle(el).transform;
      if (!t || t === 'none') return fallback;
      var m = /matrix\(([^)]+)\)/.exec(t);
      return m ? parseFloat(m[1].split(',')[4]) || 0 : fallback;
    } catch (e) { return fallback; }
  }
  // A PAGE BESIDE THE ONE SHOWN TAKES NO INPUT: `inert`, and no touch (pointer-events: none, place) -- BUT NOT ON AN
  // ANDROID WALL TABLET (2026-11-14, the Kitchen's; `untouched`). Both are every element's by inheritance, and both
  // change as a page lands: taking the touch block off the page landed on and putting it on the page left cost the
  // landing a whole layout of its own (30 ms of its ~100; 2 ms without), and `inert` another 12 ms of style. Found
  // by holding each still on the tablet in turn, the root's own changes held still first -- they had every element
  // styled again whatever else was tried, which is why three earlier tries showed nothing. There a page beside the
  // one shown waits off the screen (park), where no finger reaches it; while a swipe moves it, the finger is the
  // swipe's; and it is hidden from a screen reader by aria-hidden. What `inert` adds is the keyboard's Tab, which
  // a wall tablet has none of. Everywhere else, as before.
  function untouched() { return android() && keeps(); }
  function offAttrs(el) { if (!untouched()) el.setAttribute('inert', ''); el.setAttribute('aria-hidden', 'true'); }
  function onAttrs(el) { el.removeAttribute('inert'); el.removeAttribute('aria-hidden'); }
  function later(fn) {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(fn); else fn();
  }
  // THE PAGE SAYS touch-action pan-y while the swipe is on here: a sideways
  // drag comes to us as pointer events, an up-and-down one is the browser's
  // (a row that scrolls sideways is a scroller of its own, and keeps its pan)
  // (and its slot: the empty screen under a page shorter than it, below)
  var armed = null, armedSlot = null, TOUCH = 'pan-y pinch-zoom';
  function untouch(el) { if (el && el.style.getPropertyValue('touch-action') === TOUCH) el.style.removeProperty('touch-action'); }
  function arm() {
    var v = on() ? pageNow() : null, slot = v ? viewSlot() : null;
    if (armed && armed !== v) { untouch(armed); armed = null; }
    if (armedSlot && armedSlot !== slot) { untouch(armedSlot); armedSlot = null; }
    if (v && !armed) { v.style.setProperty('touch-action', TOUCH); armed = v; }
    if (slot && !armedSlot && !slot.style.getPropertyValue('touch-action')) { slot.style.setProperty('touch-action', TOUCH); armedSlot = slot; }
  }

  // ------------------------------------------------------------ the stage
  // ST: the page at rest or moving (`view`), where it is drawn (`x`), its box (`rect`, `top`), what it wore (`saved`) and
  // what waits beside it (`nb`: 1 on the right, -1 on the left: { item, dir, real, el, saved, off, ground }). Only one of
  // G (a finger), A (a settle) and L (building the page it lands on) moves it at a time.
  var ST = null, G = null, A = null, L = null, eatUntil = 0;
  // why the last press was not the page's (the check reads it: hk-pageswipe state())
  var why = '';

  function host() { return window.hkViewHost && window.hkViewHost.live ? window.hkViewHost.live() : null; }
  function pageNow() {
    if (ST && ST.view.isConnected) return ST.view;
    return currentView();
  }
  function stageFor(view) {
    if (ST && ST.view === view) return ST;
    if (ST) retire(ST);
    ST = { view: view, nb: {}, x: 0, rect: null, top: 0, base: '', origin: '', saved: null, spare: [], here: null };
    watchSize(view);
    return ST;
  }
  // THE PAGE'S BOX CHANGING AT REST (the Side Pane going as the Pages screen comes up, the window): what waits beside it
  // is laid out at its new place now, not under the next finger. Measured once on a tap to the Pages screen, before the
  // pane had gone, the Calendar waited at Home's narrower width, and drew itself again for its own only after it had
  // landed: a jump half a second in (2026-11-05, the owner's video)
  var sizeRo = null;
  function watchSize(view) {
    if (typeof ResizeObserver !== 'function') return;
    if (!sizeRo) sizeRo = new ResizeObserver(function () { if (ST && ST.rect && !G && !A && !L) measure(ST); });
    sizeRo.disconnect();
    if (view) sizeRo.observe(view);
  }
  // its box as laid out (a full rail scales the page aside: hk-tabbar.js aside): read at a press, when nothing is waiting
  // to be laid out, so the first frame of a swipe measures nothing
  function measure(st) {
    var view = st.view, base = view.style.getPropertyValue('transform') || '';
    st.base = base;
    try { st.origin = view.style.getPropertyValue('transform-origin') || ''; } catch (x) { st.origin = ''; }
    if (base) view.style.setProperty('transform', 'none');
    var r = view.getBoundingClientRect();
    if (base) view.style.setProperty('transform', base);
    st.vtop = r.top;
    view.__hkBox = { l: r.left, t: r.top, w: r.width, h: r.height };
    var se = document.scrollingElement || document.documentElement, body = document.body;
    var scrolled = Math.max(window.scrollY || 0, se ? se.scrollTop : 0, body ? body.scrollTop : 0);
    var left = r.left, width = r.width || IW() || 1;
    var top = Math.max(0, Math.min(IH() / 2, r.top + scrolled));
    var same = st.rect && st.rect.left === left && st.rect.width === width && st.top === top && st.placedBase === base;
    st.placedBase = base;
    st.rect = { left: left, width: width };
    st.top = top;
    if (!same) Object.keys(st.nb).forEach(function (k) { if (st.nb[k]) place(st, st.nb[k]); });
    return st;
  }

  // ------------------------------------------------------------ the neighbor
  // a page the host hasn't got ready: its title, on the page's own ground
  function ghost(item) {
    var c = C(), g = document.createElement('div'), h = document.createElement('div');
    g.className = 'hk-swipe-ghost';
    g.setAttribute('aria-hidden', 'true');
    g.style.cssText = 'box-sizing:border-box;' + (c && c.FONT_ROOT ? c.FONT_ROOT + ';' : '') +
      'color:' + (c && c.v ? c.v('ink') : 'rgba(255,255,255,.94)') + ';' +
      'padding:calc(var(--hk-safe-top, env(safe-area-inset-top, 0px)) + 18px) 27px 0';
    h.style.cssText = (c && c.typeCss ? c.typeCss('page-title') : 'font-size:34px;font-weight:700') +
      ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
    h.textContent = item && item.title ? item.title : '';
    g.appendChild(h);
    return g;
  }
  // laid out at the room it will have (the Side Pane coming or going: hkSidePane.room), its edge against this one's,
  // fixed to the screen a width away
  function place(st, N) {
    var r = st.rect, s = N.el.style, P = window.hkSidePane, room = P && P.room ? P.room(N.item.path) : null;
    var left = r.left, width = r.width;
    if (room) { width += room.grow; if (room.side === 'left') left -= room.grow; }
    // THE PAGE AND ITS SIDE PANE ARE ONE THING (2026-11-14, the owner: "the side pane going in and out the way it does
    // on page switches is pretty jarring. Can the side pane just move with the whole page content..like it's part of
    // the page?"). A page with the pane beside it and a page without are the same width with the pane counted in
    // (the one without is laid out `grow` wider): so a swipe between them goes that far (`span`), both pages and the
    // pane together -- not the page's own width, with the next page coming out from under a pane that faded.
    N.span = r.width + Math.max(0, room ? room.grow : 0);
    N.off = N.dir * N.span;
    // (a page that brings the pane: the pane waits beside this one as its page does, drawn before the finger comes)
    if (N.real && P && P.beside && keeps()) {
      // (a band brings no room across: it is asked whether the page brings it)
      if ((room && room.grow < 0) || (!room && P.comes && P.comes(N.item.path))) { P.beside(N.item.path, { dir: N.dir, span: N.span }); N.pane = true; }
      else if (N.pane) { P.beside(null); N.pane = false; }
    }
    N.left = left;
    N.width = width;
    // (the box it will have when it is the page: fills)
    N.el.__hkBox = { l: left, t: st.top, w: width, h: IH() - st.top };
    s.setProperty('position', 'fixed');
    s.setProperty('left', left + 'px');
    s.setProperty('top', st.top + 'px');
    s.setProperty('width', width + 'px');
    s.setProperty(N.real ? 'max-height' : 'height', Math.max(0, IH() - st.top) + 'px');
    // CLIPPED, NOT A SCROLLER (2026-11-29, the owner: "The tabs on the energy page jumps down on the page swipe and so does the
    // alarm keypad"): `hidden` made this box the scroll container of what sticks in the page, and a sticky box stops short of
    // its scroller's padding -- the view's 94 px kept for the tab bar -- so Energy's range bar and Security's keypad (footDock)
    // waited 94 px high and dropped as the page landed. `clip` cuts the same edge and scrolls nothing: they stick to the window
    // here as they do once it is the page (measured on the Kitchen tablet). Where `clip` is unknown, `hidden` stays.
    s.setProperty('overflow', 'hidden');
    s.setProperty('overflow', 'clip');
    if (!untouched()) s.setProperty('pointer-events', 'none');
    s.setProperty('transition', 'none');
    // ITS OWN LAYER WHILE IT WAITS, not from the finger's first move (2026-11-14, the Kitchen's tablet: a page moved
    // 300-400 ms after the finger did). Given a layer only then (heat), the page beside this one was drawn for the
    // first time under the finger -- every tile of it, the frame waiting -- and its layer taken away again as it
    // landed. Fixed and moved aside it is its own box already, so a layer changes nothing it shows; the browser draws
    // it while nothing else wants the time, and a swipe finds it drawn.
    if (keeps()) s.setProperty('will-change', 'transform');
    if (st.origin) s.setProperty('transform-origin', st.origin);
    if (G && G.stage === st) setX(N.el, N.off + xOfNeighbor(st, N), st.base);
    else rest(st, N);
  }
  function xOfNeighbor(st, N) { return N.dir === (st.x < 0 ? 1 : -1) ? st.x : 0; }
  // how far a swipe to that side goes: the page's width, the Side Pane's with it where the pane goes with the page
  function span(st, dir) { var N = st.nb[dir]; return (N && N.span) || st.rect.width; }
  function sideOf(x) { return x < 0 ? 1 : -1; }
  // AT REST, PAST THE WINDOW'S EDGE (2026-11-05, the owner: the Pages screen showed through Home's Side Pane, and the
  // Calendar sat over the right of the Pages screen): a page's width away from a page narrower than the window (the Side
  // Pane beside it) is still on the screen. While nothing moves, what waits beside the page waits out of sight; a
  // finger's first move brings it to the page's edge (follow), as a settle takes it back there (run)
  function park(N) {
    var W = IW(), gap = PARK_GAP + W / 10, l = (N.left || 0) + (N.off || 0);
    return N.dir > 0 ? Math.max(0, W + gap - l) : Math.min(0, -gap - (l + (N.width || 0)));
  }
  function rest(st, N) { setX(N.el, (N.off || 0) + park(N), st.base); }
  // a page let go two away from the one shown, kept where it waits (plan); not in a car's browser, short of memory (keeps)
  function stowable(st, items, at, o) {
    var i = -1, H = host();
    (items || []).forEach(function (it, k) { if (i < 0 && it && o.item && it.path === o.item.path) i = k; });
    return i >= 0 && Math.abs(i - at) === 2 && keeps() && !!(H && H.hold) && o.el.parentNode === st.view.parentNode;
  }
  function stow(st, o) {
    if (o.stowed) return;
    o.stowed = true;
    unground(o.ground);
    o.ground = null;
    o.el.style.removeProperty('will-change');
    var H = host();
    if (H && H.hold) H.hold(o.el, 'park');
  }
  function unstow(o) {
    o.stowed = false;
    var H = host();
    if (H && H.hold) H.hold(o.el, true);
    // (it missed the house while parked: the newest now, as a page made ready is -- hk-view-host.js peek's `fresh`)
    if (H && H.peek && o.item) { try { H.peek(viewSeg(o.item.path), true); } catch (e) { /* fed by the host's next round */ } }
  }

  // ITS OWN LOOK beside the page (hkSettings.lookAt): the Calendar waiting beside the Pages screen wears Blur where the
  // Pages screen is Bright Glass (Home Only), so it lands looking as it will stay. Every page in the slot wears its
  // own, the page shown none (the root's is its own): again as each lands and as the look changes (hk-look)
  function wearLook(el, path) {
    if (!el || !el.style) return;
    var S = window.hkSettings, l = null;
    try { l = path && S && S.lookAt ? S.lookAt(path) : null; } catch (e) { l = null; }
    var had = el.__hkLook || [], keys = l ? Object.keys(l.vars) : [];
    had.forEach(function (k) { if (keys.indexOf(k) < 0) el.style.removeProperty(k); });
    keys.forEach(function (k) { if (el.style.getPropertyValue(k) !== l.vars[k]) el.style.setProperty(k, l.vars[k]); });
    el.__hkLook = keys;
  }
  function relook(st) {
    if (!st) return;
    var here = st.items && st.items[st.at];
    wearLook(st.view, here ? here.path : null);
    Object.keys(st.nb).forEach(function (k) { var N = st.nb[k]; if (N && N.real) wearLook(N.el, N.item.path); });
  }
  // a real page, made ready (the host's own element) or a stand-in, into the slot
  function adopt(st, dir, item, p) {
    var parent = st.view.parentNode;
    if (!parent) return null;
    // (one let go a moment ago and not yet out -- or parked two pages away: it is still in its place, and still knows what
    // it wore)
    var kept = p ? (st.spare || []).filter(function (o) { return o.el === p.el; })[0] : null;
    if (kept) {
      st.spare.splice(st.spare.indexOf(kept), 1);
      kept.item = item;
      kept.dir = dir;
      st.nb[dir] = kept;
      if (kept.stowed) unstow(kept);
      if (kept.el.swipeEnter) { try { kept.el.swipeEnter(dir); } catch (e) { /* its own */ } }
      place(st, kept);
      if (kept.real) wearLook(kept.el, item.path);
      return kept;
    }
    var N = { item: item, dir: dir, real: !!p, el: p ? p.el : ghost(item), ground: null };
    N.saved = saveEl(N.el);
    N.el.__hkLayer = 0;                 // (beside the page its layer is place()'s)
    // (beside the page, not it: its pop-ups wait for it to land -- hk-popup.js peeking)
    N.el.setAttribute('hk-swipe-peek', '');
    if (N.real) {
      var H = host();
      if (H && H.hold) H.hold(N.el, true);
      offAttrs(N.el);
      if (N.el.swipeEnter) { try { N.el.swipeEnter(dir); } catch (e) { /* its own */ } }
    }
    st.nb[dir] = N;
    place(st, N);
    if (N.real) wearLook(N.el, item.path);
    if (N.el.parentNode !== parent) parent.appendChild(N.el);
    return N;
  }
  function drop(N) {
    if (!N) return;
    if (N.pane) { N.pane = false; var SP = window.hkSidePane; if (SP && SP.beside) SP.beside(null); }
    N.el.removeAttribute('hk-swipe-peek');
    unground(N.ground);
    N.ground = null;
    if (N.real) {
      onAttrs(N.el);
      wearLook(N.el, null);
      restore(N.el, N.saved);
      var H = host();
      if (!(H && H.hold && H.hold(N.el, false)) && N.el.parentNode) N.el.parentNode.removeChild(N.el);
    } else if (N.el.parentNode) N.el.parentNode.removeChild(N.el);
  }
  function retire(st) {
    Object.keys(st.nb).forEach(function (k) { drop(st.nb[k]); });
    st.nb = {};
    (st.spare || []).forEach(drop);
    st.spare = [];
  }
  // THE PAGE ON THAT SIDE, for a finger already going that way and nothing ready: the host's own if it holds it (attached
  // now, as there is nothing else to show), else the stand-in, and the real one is asked for
  function needNeighbor(st, dir, item) {
    var H = host(), seg = viewSeg(item.path), p = null;
    if (H && H.peek) { try { p = H.peek(seg); } catch (e) { p = null; } }
    var N = adopt(st, dir, item, p);
    if (N && !N.real) makeReady(st, dir, item);
    return N;
  }

  // ------------------------------------------------------------ made ready ahead
  // AT A QUIET MOMENT (planSoon): the page on either side of this one, built by the host and kept in the slot; one a
  // moment; what no longer belongs here let go. Nothing here runs while a finger is on the page or it is moving.
  var planT = 0, planGen = 0, making = {};
  function planSoon(ms) {
    if (planT) return;
    planT = setTimeout(function () {
      var go = function () { planT = 0; plan(); };
      if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 500 }); else go();
    }, ms === undefined ? 60 : ms);
  }
  function asleep() {
    try { if (document.visibilityState === 'hidden') return true; } catch (e) { /* none */ }
    return !!window.__hkAsleep;
  }
  function plan() {
    listenHost();
    var H = host();
    var wait = blocked();
    if (wait === 'off' || wait === 'away' || wait === 'edit') { if (ST && !G && !A && !L) { unlayer(ST.view); retire(ST); ST = null; } return; }
    if (wait === 'saver' || asleep()) return;        // (hk-asleep, a page coming back: asked again)
    if (G || A || L || wait) { planSoon(wait ? 1000 : 250); return; }
    var view = currentView();
    if (!view || !H || !H.warm) return;
    // (a host whose navigation takes a moment: not there yet)
    if (ST && ST.view !== view && ST.arrived && now() - ST.arrived < 1000) { planSoon(200); return; }
    var st = stageFor(view), items = list(), nb = neighbors(items, location.pathname, isHere);
    st.items = items;
    st.at = nb.at;
    if (nb.at < 0) { unlayer(st.view); retire(st); return; }
    measure(st);
    [[1, nb.next], [-1, nb.prev]].forEach(function (pair) {
      var dir = pair[0], item = pair[1], N = st.nb[dir];
      if (N && (!item || N.item.path !== item.path)) { drop(N); delete st.nb[dir]; N = null; }
      if (N && N.real) groundKnown(N.el, true);
      if (item && N && !N.real) { makeReady(st, dir, item); return; }
      if (!item || N) return;
      // (one let go a moment ago, wanted again: it never left its place)
      var o = (st.spare || []).filter(function (q) { return q.item.path === item.path; })[0];
      if (o) { adopt(st, dir, item, { el: o.el }); return; }
      makeReady(st, dir, item);
    });
    // TWO PAGES AWAY, PARKED (2026-12-04, the Kitchen tablet): a page let go from beside this one stays in the slot where
    // it waited, its cards attached, while it is the page after a neighbor -- the page a swipe there makes ready next.
    // Taken out of the document and put back, every card of it was attached again: 40-55 ms of each swipe from Home to
    // the Pages screen (the Weather page beyond it), and its layout after. Parked it is out of sight and out of the
    // page's business as a neighbor is, without the layer a neighbor rests in, and not fed (hk-view-host.js hold 'park':
    // fed as it is held again). Any other page let go leaves, as do these when the stage goes (retire) -- a tab, Back,
    // the idle return -- or the host lets the page go (KEEP_RECENT).
    st.spare = (st.spare || []).filter(function (o) {
      if (o.real && stowable(st, items, nb.at, o)) { stow(st, o); return true; }
      drop(o);
      return false;
    });
    groundKnown(st.view, true);
    relook(st);
    layer(st.view);
  }
  // THE PAGE AFTER THE ONE A SETTLE IS GOING TO (2026-11-08): asked of the host once the settle is under way (the
  // compositor moves the page, so the main thread is free), so the next flick finds it built: the host keeps it, and
  // the landing's own makeReady takes it from there at once
  function ahead(item) {
    var H = host();
    if (!item || !H || !H.warm || making[item.path]) return;
    later(function () { later(function () {
      try { var w = H.warm(viewSeg(item.path)); if (w && w.catch) w.catch(function () { /* made again when wanted */ }); }
      catch (e) { /* made again when wanted */ }
    }); });
  }
  function makeReady(st, dir, item) {
    var H = host(), key = item.path;
    if (!H || !H.warm || making[key]) return;
    making[key] = 1;
    var gen = planGen;
    H.warm(viewSeg(item.path)).then(function (p) {
      delete making[key];
      // (made for a page since left: the page now may want it, or the one on its way)
      if (p && (gen !== planGen || ST !== st)) { planSoon(); return; }
      if (gen !== planGen || ST !== st || !p || !st.view.isConnected) return;
      var N = st.nb[dir];
      if (N && (N.real || N.item.path !== item.path)) return;
      // a settle running to the stand-in goes on with it: the page it lands on is ready for then. A finger on the page
      // takes the real one as soon as it is made (2026-11-08, the owner: quick flicks "sometimes don't swipe" -- the
      // page beyond was made only at a quiet moment, which a run of flicks never has, so each second flick found a
      // stand-in, landed on it and refused every touch while it was built)
      if (A || L) { planSoon(250); return; }
      if (N) drop(N);
      delete st.nb[dir];
      var R = adopt(st, dir, item, p);
      groundKnown(p.el);
      if (R && G && G.stage === st && G.live) {
        R.el.style.setProperty('will-change', 'transform');
        R.ground = ground(st, R.el, 0);
        setX(R.el, R.off + xOfNeighbor(st, R), st.base);
      }
    }, function (e) {
      delete making[key];
      try { console.error('[hk-pageswipe] a page could not be made ready', e); } catch (x) { /* no console */ }
    });
  }
  // the page's own glass while it moves: nothing to make ready here but the walk (groundOf) for the first frame not to
  // (at a quiet moment, again: its card may not have been drawn the last time)
  function groundKnown(el, again) { if (el && (again || el.__hkGroundOf === undefined)) el.__hkGroundOf = groundOf(el); }

  // ------------------------------------------------------------ a page's ground
  // A PAGE WITH A GROUND OF ITS OWN (the Pages screen's blurred sky, hk-pages-screen.js swipeGround) draws it fixed to
  // the window -- and a page moving by transform takes its fixed things with it: the blur rode along, a plate with an
  // edge (2026-11-01, the owner: "the blur going from the Apps Page back to the HomeView seems to follow"). While a
  // swipe moves the page, its own is hidden (`hk-ground-out` on its card) and a still layer behind the pages wears it, as
  // strong as the page is on the screen.
  function groundOf(el) {
    var q = [el], i = 0;
    while (i < q.length && i < 4000) {
      var n = q[i++];
      if (typeof n.swipeGround === 'function') { el.__hkGroundEl = n; try { return n.swipeGround() || null; } catch (e) { return null; } }
      if (n.shadowRoot) q.push(n.shadowRoot);
      for (var c = n.firstElementChild; c; c = c.nextElementSibling) q.push(c);
    }
    return null;
  }
  function ground(st, el, k) {
    // (no blur in a look without one -- Flat: a ground known before the screen turned Flat, or before its card had drawn,
    // wore the Pages screen's blur through the swipe and dropped it as it landed; 2026-11-15, the owner)
    var HS = window.hkSettings, pol = null;
    try { pol = HS && HS.rendering ? HS.rendering() : null; } catch (e) { pol = null; }
    if (pol && pol.blur === false) return null;
    groundKnown(el);
    var f = el.__hkGroundOf, parent = st.view.parentNode;
    if (!f || !parent) return null;
    var d = document.createElement('div');
    d.className = 'hk-swipe-ground';
    d.setAttribute('aria-hidden', 'true');
    d.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:' + (k || 0) + ';-webkit-backdrop-filter:' + f + ';backdrop-filter:' + f;
    // UNDER EVERY PAGE IN THE SLOT, not just under this one: a page beside it can come first (the Pages screen, kept
    // from before Home was shown), and over it the blur fell on its icons as it landed -- every icon a blur until the
    // landing let go of it (the owner's video, 2026-11-08)
    parent.insertBefore(d, firstPage(st, parent));
    // ITS OWN, OUT -- SAID TO THE CARD, NOT TO THE PAGE (2026-11-14, the Kitchen's tablet). It was a custom property on
    // the page (--hk-ground-hide), which every element of the page inherits: all 218 of the Pages screen's had their
    // style worked out again, 29 ms of the first move's frame -- of any swipe from a page with the Pages screen beside
    // it, either way -- and again as it landed. An attribute on the card is the card's own rule for its ground.
    var c = el.__hkGroundEl || null;
    if (c) c.setAttribute('hk-ground-out', '');
    d._of = c;
    return d;
  }
  function firstPage(st, parent) {
    var pages = [st.view];
    Object.keys(st.nb).forEach(function (k) { if (st.nb[k]) pages.push(st.nb[k].el); });
    (st.spare || []).forEach(function (o) { if (o && o.el) pages.push(o.el); });
    for (var c = parent.firstElementChild; c; c = c.nextElementSibling) if (pages.indexOf(c) >= 0) return c;
    return st.view;
  }
  function shade(d, k, ms) {
    if (!d) return;
    d.style.transition = ms ? 'opacity ' + ms + 'ms ' + STANDARD : 'none';
    d.style.opacity = String(+k.toFixed(3));
  }
  function unground(d) {
    if (!d) return;
    if (d._of) d._of.removeAttribute('hk-ground-out');
    if (d.parentNode) d.parentNode.removeChild(d);
  }

  // ------------------------------------------------------------ the gesture
  // A FINGER STARTING SIDEWAYS: the page and what is beside it each get their own layer, a moment before the swipe begins, so
  // its first frame has only to move them. Not at the press itself: in WebKit that held every tap up by 50-90 ms
  // (measured 2026-11-04). A press that turns out to be something else gives them back.
  function heat(st) {
    if (st.hot) return;
    st.hot = true;
    if (!st.saved) st.saved = saveEl(st.view);
    st.view.style.setProperty('will-change', 'transform');
    Object.keys(st.nb).forEach(function (k) { if (st.nb[k]) st.nb[k].el.style.setProperty('will-change', 'transform'); });
  }
  function cool(st) {
    st.hot = false;
    // (back as it was -- and in the layer it rests in, if it has one: layer)
    if (st.saved) { restore(st.view, st.saved); st.saved = null; layer(st.view); }
    Object.keys(st.nb).forEach(function (k) {
      var N = st.nb[k];
      if (!N) return;
      // (what waits beside the page keeps its layer: place)
      if (!keeps()) N.el.style.removeProperty('will-change');
      unground(N.ground);
      N.ground = null;
    });
    unground(st.here);
    st.here = null;
    st.x = 0;
    var H = host();
    if (H && H.busy) H.busy(false);
  }
  // THE PAGE SHOWN KEEPS A LAYER OF ITS OWN, AT REST TOO (2026-11-14, the owner: "keep each page as its own layer all
  // the time"). Given one only as a finger started sideways and giving it up as it landed, the whole page was drawn
  // again twice a swipe -- into its own layer under the finger's first move (100-240 ms before the page followed, on
  // the Kitchen's tablet), into the document's as it landed. With a layer all the time a swipe draws nothing.
  // What a layer changes: the page becomes the box that anything fixed inside it is placed in, and the page it is
  // stacked in (under the tab bar and the Side Pane). The sheets and panels cards open are on the document's body, so
  // it changes nothing for them -- but for a view of cards that aren't ours it may, and that page keeps no layer at
  // rest (fixedIn); the Music page and the Pages screen keep one only where their box is the window (FIXED_WINDOW,
  // below). A card that puts something fixed inside itself says so
  // (`hkFixedInside`, or its tag in FIXED_INSIDE; tests/test_fixed_inside.py holds every fixed rule to one or the
  // other). Not in Edit mode (plan retires the stage: its drag pictures are fixed), and only on the Android wall
  // tablets, where it was measured and where Pre-rendered glass places its picture by hand: elsewhere a picture
  // fixed to the window would be fixed to the page's layer.
  var FIXED_INSIDE = { 'hk-view-fallback': 1 };
  // ...AND ONE FIXED TO THE WHOLE WINDOW (the Pages screen's blurred ground: inset 0, under its icons): in a layer it is
  // placed in the page's box instead -- the same place where the page's box is the window, which it is on a wall
  // tablet (the Pages screen has no Side Pane beside it). So its page rests in a layer where its box is the window
  // (fills), and nowhere else. Without one, every swipe from the Pages screen drew the page again as it started.
  // The Music page's are of the same kind -- its scrim and its sheets are placed by the window's edges -- on a window
  // wide enough for its wall-tablet layout (the number: the narrowest window it may keep a layer on; its panel open
  // was the same picture to the pixel with and without one on the Kitchen's tablet, 2026-11-14). On a phone its
  // sheets rise over the tab bar, which a page in a layer cannot do.
  var FIXED_WINDOW = { 'hk-pages-screen-card': 0, 'hk-music-card': 900 };
  function fixedIn(el) {
    if (!el) return true;
    if (el.__hkFixedIn !== undefined) return el.__hkFixedIn;
    var q = [el], i = 0, found = 0;
    while (i < q.length && i < 6000 && found !== 1) {
      var n = q[i++];
      if (FIXED_INSIDE[n.localName] || n.hkFixedInside === true) { found = 1; break; }
      if (FIXED_WINDOW[n.localName] !== undefined) { found = 2; el.__hkFixedMinW = Math.max(el.__hkFixedMinW || 0, FIXED_WINDOW[n.localName]); }
      else if (typeof n.swipeGround === 'function') { found = 1; break; }
      if (n.shadowRoot) q.push(n.shadowRoot);
      for (var c = n.firstElementChild; c; c = c.nextElementSibling) q.push(c);
    }
    el.__hkFixedIn = found;
    return found;
  }
  function android() { try { return /Android/.test(navigator.userAgent || ''); } catch (e) { return false; } }
  // (the page's box as last laid out -- measure, place -- is the window: no wider, no taller -- a page taller than the
  // window scrolls the document, and what is fixed in its layer would scroll with it)
  function fills(el) {
    var b = el && el.__hkBox, W = IW(), H = IH();
    return !!b && b.l === 0 && b.t === 0 && Math.abs(b.w - W) < 1 && Math.abs(b.h - H) < 1.5 && W >= (el.__hkFixedMinW || 0);
  }
  function restOk(el) {
    if (!android() || !keeps()) return false;
    var f = fixedIn(el);
    return !f || (f === 2 && fills(el));
  }
  // (the page shown, at rest: its layer kept if it may have one, given back if not)
  function layer(el) {
    if (!el || !el.style) return;
    if (restOk(el)) { el.style.setProperty('will-change', 'transform'); el.__hkLayer = 1; }
    else unlayer(el);
  }
  function unlayer(el) {
    if (!el || !el.__hkLayer) return;
    el.__hkLayer = 0;
    el.style.removeProperty('will-change');
  }
  // NOT IN A CAR'S BROWSER (tesla-viewport.js marks its page): it runs short of GPU memory on what one page draws --
  // frosted boxes and cards missing, 2026-11-12 -- and a page drawn ahead of the finger is memory. There a page gets
  // its layer as the finger starts sideways and gives it back as it lands, as every screen did before.
  function keeps() {
    var de = document.documentElement;
    return !(de && de.hasAttribute && de.hasAttribute('data-hk-zoomed'));
  }
  // (a page's styles as they were before a swipe had it: the layer it rests in is the swipe's to give, not its own)
  function saveEl(el) {
    var o = save(el);
    if (el.__hkLayer) o['will-change'] = ['', ''];
    return o;
  }

  // THE FINGER'S OWN ELEMENT, DRAWN AWAY: a card that draws itself again under a finger (the Calendar, as the Now
  // Playing bar rose and the page made room) takes the touch's target out of the page -- and a finger's events go on
  // to that element, out of the document, never reaching ours: the swipe was lost (2026-11-02, the first swipe on the
  // Calendar, in WebKit). So they are heard on it too, and taken from there once it is gone
  var heldTarget = null, captured = null;
  function releasePointer() {
    var c = captured; captured = null;
    if (c) { try { if (c.el.hasPointerCapture(c.id)) c.el.releasePointerCapture(c.id); } catch (e) { /* host gone */ } }
  }
  function capturePointer(el, id) {
    releasePointer();
    try { el.setPointerCapture(id); captured = { el: el, id: id }; } catch (e) { /* synthetic input / old host */ }
  }

  function onLost(e) {
    if (!G || e.pointerId !== G.id || (e.target && e.target.isConnected !== false)) return;
    if (e.type === 'pointermove') onMove(e); else onUp(e);
  }
  function holdTarget(t) {
    if (heldTarget === t) return;
    if (heldTarget) ['pointermove', 'pointerup', 'pointercancel'].forEach(function (k) { heldTarget.removeEventListener(k, onLost); });
    heldTarget = t && typeof t.addEventListener === 'function' ? t : null;
    if (heldTarget) ['pointermove', 'pointerup', 'pointercancel'].forEach(function (k) { heldTarget.addEventListener(k, onLost); });
  }

  // ------------------------------------------------------------ the tablet app draws it (phase 41)
  // PAGES DRAWN BY THE APP (hk-appdraw.js, docs/phase41/PLAN.md): Mantel for Android draws this page from what it laid
  // out, and a swipe it can draw as this file would, it moves itself -- every layer already drawn, nothing for the page
  // to draw again. Every touch is still the page's, and so is the decision: a swipe is handed over here, where it would
  // begin (begin), after every rule above has had its say -- what keeps its own swipe, the edges, a sheet, a grid's
  // views. The app lands it and says so (jump). WHAT IT CAN DRAW is plain(): a swipe with nothing on its way that only
  // this file draws. A COMPANION ADDED TO A SWIPE HERE (a background, a ground, the pane, the bar) is refused there
  // until the app draws it too (jazzphone/mantel-android nativehome/NhPager.kt).
  function appHas() { var AD = window.hkAppDraw; try { return !!(AD && AD.drawing && AD.drawing()); } catch (e) { return false; } }
  // why the app can't draw a swipe from stage `st` toward `dir` as this file would ('' when it can)
  function plain(dir, st) {
    st = st || ST;
    if (!st || !st.view || !st.view.isConnected) return 'no page';
    if (A || L) return 'moving';
    if (reduced()) return 'calm';
    var N = st.nb[dir];
    if (!N && !(st.items && st.items[st.at + dir])) return 'no page';
    if (!N || !N.real || !N.el || !N.el.isConnected) return 'not ready';
    // (a page's own ground, the Pages screen's blur: a still layer of this file's, faded with the finger)
    var HS = window.hkSettings, pol = null;
    try { pol = HS && HS.rendering ? HS.rendering() : null; } catch (e) { pol = null; }
    if (!(pol && pol.blur === false)) {
      groundKnown(st.view); groundKnown(N.el);
      if (st.view.__hkGroundOf || N.el.__hkGroundOf) return 'ground';
    }
    // (another background there: hk-sky's swipeCover, faded with the finger)
    var K = window.hkSky, same = true;
    try { same = !K || !K.sameSky || K.sameSky(N.item.path) !== false; } catch (e) { same = false; }
    // (...but Flat's own ground the app fades itself, a picture of each page's: hk-sky.js groundPicture)
    if (!same && !(K.drawsGround && K.drawsGround(N.item.path) && K.drawsGround(location.pathname))) return 'background';
    // (the Side Pane fading rather than riding with its page)
    var P = window.hkSidePane, sw = null;
    try { sw = P && P.swipeOf ? P.swipeOf(N.item.path) : null; } catch (e) { sw = null; }
    if (sw && sw.going && sw.fade) return 'pane';
    // (a notification's banner, on the document's body, in no drawing of the app's: it stays as the page swipes)
    var NT = window.hkNotify;
    try { if (NT && NT.up && NT.up()) return 'notice'; } catch (e) { /* none */ }
    return '';
  }
  // the page shown and those beside it, as this file holds them (null when it holds none)
  function pages() {
    var st = ST;
    if (!st || !st.view || !st.view.isConnected) return null;
    var out = { el: st.view, at: st.at, nb: {} };
    [-1, 1].forEach(function (d) {
      var N = st.nb[d];
      if (N && N.el) out.nb[d] = { el: N.el, path: N.item && N.item.path, real: !!N.real, off: N.off || 0, span: span(st, d) };
    });
    return out;
  }
  // THE SWIPE IS THE APP'S, if it can draw it: it is asked (hkAppDraw.claim), and takes the finger from here
  function toApp(dx) {
    var AD = window.hkAppDraw, g = G;
    if (!AD || !AD.claim || !g) return false;
    var dir = dx < 0 ? 1 : -1;
    if (plain(dir, g.stage)) return false;
    var ok = false;
    try { ok = !!AD.claim(g.id, dir); } catch (e) { ok = false; }
    if (!ok) return false;
    why = 'the app';
    // (the finger is the app's, and it cancels it here: but the cancel reaches the page as a touchcancel only, never a
    // pointercancel, so the capture a touch takes on what it touched stayed -- the next finger, the same pointer to the
    // browser, went to that element, on the page a landing had left: "off the page". Let go of it here)
    for (var n = g.target; n; n = n.parentNode || n.host || null) {
      try { if (n.hasPointerCapture && n.hasPointerCapture(g.id)) n.releasePointerCapture(g.id); } catch (e) { /* gone */ }
    }
    letGo();
    return true;
  }
  // THE APP LANDED A SWIPE ON THE PAGE `dir` OF THIS ONE: this page goes there as one of its own swipes lands, at once
  // (nothing to draw on the way: the app drew it). '' when it did, else why not.
  function jump(dir) {
    if ((G && G.live) || A || L) return 'moving';
    var view = pageNow();
    if (!view) return 'no page';
    var st = stageFor(view), items = list(), nb = neighbors(items, location.pathname, isHere);
    if (nb.at < 0) return 'not in the order';
    st.items = items; st.at = nb.at;
    var to = items[nb.at + dir];
    if (!to) return 'no page';
    G = null;
    // (its own style kept before the settle moves it, as a finger's swipe keeps it: heat)
    if (!st.saved) st.saved = saveEl(st.view);
    measure(st);
    settle(to, -dir * span(st, dir), 0);
    return '';
  }

  function onDown(e) {
    if (G && G.live) { if (e.pointerId !== G.id) settle(null, G.stage.x, 0); return; }      // a second finger: let it go
    if (A) {
      why = 'landing';
      if (!A.calm && (e.pointerType !== 'mouse' || e.button === 0) && e.isPrimary !== false) catchIt(e);
      return;
    }
    if (G && G.stage && G.stage.hot) cool(G.stage);
    G = null;
    holdTarget(null); releasePointer();
    why = L ? 'landing' : (e.pointerType === 'mouse' && e.button !== 0) || e.isPrimary === false ? 'button' : blocked();
    if (why) return;
    var view = pageNow();
    if (!view) { why = 'no view'; return; }
    var path = e.composedPath ? e.composedPath() : [];
    // only on the page itself -- or the empty screen under a page shorter than it (2026-11-01, the owner: "I get stuck
    // on the Live TV page ... it isn't letting me swipe": its channels end a third of the way down, and below them is
    // the view's slot, not the page)
    var slot = viewSlot(), under = !!slot && path[0] === slot;
    // ...or the Side Pane beside it (2026-11-08, the owner: swipes that "sometimes don't swipe" -- on Home the pane is a
    // third of the screen, and a flick that began on it did nothing; its own sideways things still keep theirs)
    var pane = null;
    path.forEach(function (n) { if (!pane && n && n.localName === 'hk-side-pane') pane = n; });
    if (path.indexOf(view) < 0 && !under && !pane) { why = 'off the page'; return; }
    var sa = safe();
    if (atEdge(e.clientX, IW(), sa.left, sa.right)) { why = 'edge'; return; }
    var drag = D(), stop = pane && path.indexOf(view) < 0 ? pane : under ? slot : view, row = null;
    // (a row at an end that pans only one way: a swipe the other way is ours -- decided at the first move, onMove)
    if (!drag || !drag.sideways || (drag.sideways(path, stop) && !(row = drag.sidewaysRow ? drag.sidewaysRow(path, stop) : null))) { why = 'its own'; return; }
    var items = list(), nb = neighbors(items, location.pathname, isHere);
    if (nb.at < 0) { why = 'not in the order'; return; }
    var grid = null;
    path.forEach(function (n) {
      if (!grid && n && n.localName === 'hk-home-grid-view' && n._views && n._views() > 1) grid = n;
    });
    var t = e.timeStamp || Date.now(), st = stageFor(view);
    st.items = items;
    st.at = nb.at;
    G = { id: e.pointerId, type: e.pointerType, x0: e.clientX, y0: e.clientY, stage: st, target: path[0] || null,
          grid: grid, row: row, live: false, calm: reduced(), pts: [[t, e.clientX]], dx: 0 };
    if (e.pointerType !== 'mouse') holdTarget(path[0]);
    measure(st);
  }

  function onMove(e) {
    if (!G || e.pointerId !== G.id) return;
    var dx = e.clientX - G.x0, dy = e.clientY - G.y0;
    if (!G.live) {
      // a Home Grid's views go first: it hands a swipe past its end over (hk-swipe-past)
      if (G.grid) return;
      if (!G.calm && !G.stage.hot && !appHas() && Math.abs(dx) >= HEAT && Math.abs(dx) > Math.abs(dy)) heat(G.stage);
      var k = window.hkDrag.classify(dx, dy, { axis: 'x', slop: START, ratio: RATIO });
      if (k === 'press') return;
      if (k === 'scroll') { letGo(); return; }
      // (a row that can still scroll this way: the browser pans it)
      if (G.row && window.hkDrag.rowTakes && window.hkDrag.rowTakes(G.row, dx)) { letGo(); return; }
      begin(e, dx);
      if (!G) return;                      // (handed to the tablet app: toApp)
    }
    // (each move the tablet coalesced into this one: the flick's speed from all of them)
    var all = null;
    try { all = e.getCoalescedEvents ? e.getCoalescedEvents() : null; } catch (x) { all = null; }
    (all && all.length ? all : [e]).forEach(function (m) { G.pts.push([m.timeStamp || e.timeStamp || Date.now(), m.clientX]); });
    if (G.pts.length > 40) G.pts.splice(0, G.pts.length - 40);
    follow(e.clientX);
  }
  function letGo() {
    if (G && G.stage && G.stage.hot) cool(G.stage);
    G = null;
    holdTarget(null); releasePointer();
  }

  // THE PAGE SWIPE BEGINS: the finger is START px away by now, and the page starts from here rather than jumping that
  // far; the card under the finger lets go (as it would for a scroll)
  function begin(e, dx) {
    if (!G.calm && toApp(dx)) return;
    G.live = true;
    var Dm = D();
    if (!G.calm && Dm && Dm.motion) Dm.motion.begin('page');          // its frames counted on this device (hk-drag.js motion)
    G.x0 += Math.max(-START, Math.min(START, dx || 0));
    var st = G.stage, view = st.view;
    if (!G.calm) heat(st);
    var H = host();
    if (H && H.busy) H.busy(true);
    if (!G.calm) {
      view.style.setProperty('transition', 'none');
      st.here = ground(st, view, 1);
      Object.keys(st.nb).forEach(function (k) {
        var N = st.nb[k];
        if (N && !N.ground) N.ground = ground(st, N.el, 0);
      });
    }
    capturePointer(view, e.pointerId);
    // (the cancel sent here is for the card, not for us)
    G.cancelling = true;
    try {
      if (G.target && typeof PointerEvent === 'function') {
        G.target.dispatchEvent(new PointerEvent('pointercancel', { pointerId: e.pointerId, pointerType: e.pointerType,
                                                                    bubbles: true, composed: true }));
      }
    } catch (x) { /* no PointerEvent */ }
    G.cancelling = false;
  }

  // THE FINGER AT clientX: the page there, the page beside it and the Side Pane on it, now; nothing is read. What
  // goes with them -- the highlight, a ground's strength -- once a frame, with where the finger is by then.
  function follow(clientX) {
    var st = G.stage, dx = clientX - G.x0 + (G.from || 0);
    G.dx = dx;
    if (G.calm) return;
    var dir = dx < 0 ? 1 : -1, to = st.items[st.at + dir] || null;
    var x = travel(dx, !!to);
    var far = span(st, dir);
    if (Math.abs(x) > far) x = (x < 0 ? -1 : 1) * (far + (Math.abs(x) - far) * GIVE);
    st.x = x;
    // the page on that side, made ready the first time the finger goes that way, if it isn't yet
    if (to && !st.nb[dir]) {
      var M = needNeighbor(st, dir, to);
      if (M) { M.el.style.setProperty('will-change', 'transform'); M.ground = ground(st, M.el, 0); }
    }
    var N = st.nb[dir], O = st.nb[-dir];
    setX(st.view, x, st.base);
    if (N) setX(N.el, x + N.off, st.base);
    if (O) setX(O.el, O.off, st.base);
    paneWith(st);
    if (!G.frame) {
      var g = G;
      g.frame = true;
      later(function () { g.frame = false; if (G === g) companions(g); });
    }
  }
  function companions(g) {
    var st = g.stage, dir = st.x < 0 ? 1 : -1, to = st.items[st.at + dir] || null, N = st.nb[dir], O = st.nb[-dir];
    var T = window.hkTabBar, f = to ? Math.min(1, Math.abs(st.x) / span(st, dir)) : 0, at = (to || st.items[st.at]).path;
    shade(st.here, 1 - f);
    if (N) shade(N.ground, f);
    if (O) shade(O.ground, 0);
    skyHold(g, to, f);
    if (T && T.follow) {
      try { T.follow(f, at); } catch (e) { /* not drawn */ }
    }
  }
  // THE SIDE PANE WHERE ITS PAGE IS, IN THE SAME TASK (2026-11-22, the owner on the Kitchen's tablet: the pane "jumps a
  // little bit while the page is being swiped ... like it's not really locked on the page", swiping fast). It was moved
  // with the highlight, once a frame -- and a quick flick's lift comes between frames, with the last moves the tablet
  // held for it: the page went there and settled from there, while the frame that would have brought the pane was
  // dropped with the finger, and the pane settled from a frame behind (160 px at the lift on a twin of the Kitchen's
  // screen, closing only as they landed). Where the page is set by a finger, a lift or a catch, the pane is set too.
  // (Its own place, and the bar's with it, where the pane shows on one page and not the other: hk-sidepane.js follow)
  function paneWith(st) {
    var P = window.hkSidePane;
    if (!P || !P.follow) return;
    var dir = st.x < 0 ? 1 : -1, to = st.items[st.at + dir] || null, at = (to || st.items[st.at]).path;
    var f = to ? Math.min(1, Math.abs(st.x) / span(st, dir)) : 0;
    P.follow(f, at, { dir: dir, span: span(st, dir) });
  }

  // THE BACKGROUND WITH THE FINGER (skyFade; 2026-11-05, the owner: swiping to the Calendar, its background
  // switched as it landed -- the fade began only as the finger let go, and a page let go nearly in had little of its
  // settle left to fade in): the page it heads for has its own painted under a still copy of this one, a couple of
  // frames after it starts that way (the paint doesn't hold up the frame that starts the swipe), and the copy is as faint
  // as that page is far in. Turning to the other page: this one's comes back first. Let go: run takes it the rest of the way
  function skyHold(g, to, f) {
    var K = window.hkSky, want = to ? to.path : null;
    if (g.sky && !g.sky.alive()) { g.sky = null; g.skyAsk = null; }
    if (g.sky && g.sky.path !== want) { dropSky(g); g.skyAsk = null; }
    if (g.sky) { g.sky.set(f); return; }
    if (!want || !K || !K.swipeCover || g.skyAsk === want) return;
    g.skyAsk = want;
    later(function () {
      later(function () {
        if (G !== g || g.skyAsk !== want || g.sky) return;
        var st = g.stage, now = st.items[st.at + (st.x < 0 ? 1 : -1)];
        if (!now || now.path !== want) { g.skyAsk = null; return; }
        g.sky = skyFade(want);
        if (g.sky) g.sky.set(Math.min(1, Math.abs(st.x) / span(st, sideOf(st.x))));
      });
    });
  }
  // A BACKGROUND ON ITS WAY (hk-sky.js swipeCover): that page's painted under a still copy of this one, and the copy as
  // faint as set(k) says (0..1, how far that page is in). done(land, ms, ease): it fades out on that curve (landing), or
  // back in, this page's own painted again under it (swipeBack), and goes. A finger catching it: set() holds it where
  // it is. Null where there is nothing to fade (no sky, Reduce Motion); one that does nothing for the same background.
  function skyFade(path) {
    var K = window.hkSky, cover = null;
    try { cover = K && K.swipeCover ? K.swipeCover(path) : null; } catch (e) { cover = null; }
    var live = true, an = null, timer = 0, gen = 0;
    var h = { path: path, alive: function () { return live; }, set: function () {}, done: function () { live = false; } };
    if (cover == null) return null;
    var glass = window.hkGlass, pin = glass && glass.followSkySwipe && glass.followSkySwipe(path, cover !== false);
    if (cover === false) {
      h.done = function (land) { if (!live) return; live = false; if (pin) pin.end(land); };
      return h;
    }
    cover.style.setProperty('will-change', 'opacity');
    var drawn = function () { var o = parseFloat(getComputedStyle(cover).opacity); return isFinite(o) ? o : 1; };
    var stop = function () {
      gen++;
      clearTimeout(timer);
      if (!an) return;
      var o = drawn();
      try { an.cancel(); } catch (e) { /* done */ }
      an = null;
      cover.style.opacity = String(o);
    };
    var end = function (land) {
      live = false;
      if (!land && K.swipeBack) { try { K.swipeBack(); } catch (e) { /* no sky */ } }
      if (cover.parentNode) cover.parentNode.removeChild(cover);
      if (pin) { pin.paint(0, land ? 1 : 0); pin.end(land); }
    };
    h.set = function (k) {
      if (!live) return;
      stop();
      var amount = Math.max(0, Math.min(1, +k || 0));
      cover.style.opacity = String(+(1 - amount).toFixed(3));
      if (pin) pin.paint(0, amount);
    };
    h.done = function (land, ms, ease) {
      if (!live) return;
      stop();
      var from = drawn(), to = land ? 0 : 1, my = gen;
      var once = function () { if (gen === my && live) end(land); };
      if (!ms || Math.abs(from - to) < 0.01) { cover.style.opacity = String(to); end(land); return; }
      var frames = [{ opacity: from }, { opacity: to }];
      try { an = cover.animate(frames, { duration: ms, easing: ease || STANDARD, fill: 'forwards' }); }
      catch (e) { try { ease = STANDARD; an = cover.animate(frames, { duration: ms, easing: ease, fill: 'forwards' }); } catch (x) { end(land); return; } }
      if (pin) pin.paint(1 - from, 1 - to, ms, ease || STANDARD);
      an.onfinish = once;
      timer = setTimeout(once, ms + 500);
    };
    return h;
  }
  function dropSky(g) {
    if (!g || !g.sky) return;
    var s = g.sky;
    g.sky = null;
    try { s.done(false, 0); } catch (e) { /* no sky */ }
  }

  function onUp(e) {
    if (!G || e.pointerId !== G.id || G.cancelling) return;
    if (!G.live) { letGo(); return; }
    // (the lift a sample only where it moved past the last move)
    var t = e.timeStamp || Date.now(), lastPt = G.pts[G.pts.length - 1];
    if (!lastPt || e.clientX !== lastPt[1]) G.pts.push([t, e.clientX]);
    var st = G.stage, dx = e.clientX - G.x0 + (G.from || 0), v = speed(G.pts, t);
    var raw = G.calm ? dx : st.x;
    // A FINGER THAT CAUGHT A SETTLE AND LET GO WITHOUT GOING ANYWHERE, or the browser took it: on to where it was going
    if (G.caught && (e.type !== 'pointerup' || Math.abs(e.clientX - G.x0) < 3)) {
      eatUntil = Date.now() + EAT_MS;
      settle(G.caught.to, st.x, 0);
      return;
    }
    var r = letGoTo(st.items, st.at, raw, span(st, sideOf(raw)), v, G.chain, e.type === 'pointerup');
    settle(r.goes ? r.to : null, raw, r.to ? v : v * GIVE);
  }
  // WHERE A LIFT GOES: the page beside it that way (`to`), and whether it gets there (`goes`); `up` false, the browser
  // took the finger, and it goes nowhere. `chain`, the way a settle it caught was going (catchIt): it has landed there.
  function letGoTo(items, at, raw, width, v, chain, up) {
    var dir = raw < 0 ? 1 : -1, to = items[at + dir] || null;
    var goes = up && !!to && lands(raw, width, v);
    // (a flick that caught a settle, on the way it was going: the page after the one it caught, wherever it was)
    var fd = v < 0 ? 1 : -1, on = chain && fd === chain && Math.abs(v) > FLICK && items[at + fd];
    if (up && on) return { to: on, goes: true };
    // ...and moving on that way, slower than a flick: it stays on the page it caught, never back to the one it left
    // (2026-11-11: caught early, the page it left is still most of the screen, so the finger pushing on was past TURN
    // from the caught page's rest the other way. On a phone a flick's half of a tablet's px/ms, and it went back:
    // swipe_motion_check's "a finger 30 ms into a settle" at 390x844, since 64d6b6a1)
    if (goes && chain && dir !== chain && fd === chain && Math.abs(v) > FLICK / 5) goes = false;
    return { to: to, goes: goes };
  }

  // LET GO: to the page `to`, or back. From where it is, at the speed it was going (v, px/ms).
  function settle(to, x, v) {
    var g = G, st = g ? g.stage : ST, sky = g ? g.sky : null;
    if (g) g.sky = null;
    G = null;
    holdTarget(null); releasePointer();
    if (!st) { if (sky) sky.done(false, 0); return; }
    var H = host();
    if (H && H.busy) H.busy(false);
    eatUntil = Date.now() + EAT_MS;
    x = x || 0;
    var dir = to ? (st.items[st.at + 1] === to ? 1 : -1) : x < 0 ? 1 : -1, N = to ? st.nb[dir] || null : null;
    var T = window.hkTabBar, P = window.hkSidePane;
    try { if (g && g.calm && T && T.land) T.land(to ? to.path : null); } catch (e) { /* not drawn */ }
    // (...and the Side Pane fades with its page there, over the pages' own time: hk-sidepane.js fade)
    if (g && g.calm && P) { if (P.fade) P.fade(to ? to.path : null, FADE_MS); else if (P.land) P.land(to ? to.path : null); }
    if (g && g.calm) {
      if (sky) sky.done(false, 0);
      if (to) crossfade(st, to, dir, N);
      else { backHome(st); }
      return;
    }
    if (to && !N) N = needNeighbor(st, dir, to);
    run(st, to, dir, N, x, v, sky);
  }
  // the transitions of a settle: the page and what is beside it, the same curve; what it wore comes back when it ends.
  // `sky`: the background the finger was bringing in (skyHold), the rest of the way with the page, on its curve
  function run(st, to, dir, N, x, v, sky) {
    var target = to ? -dir * span(st, dir) : 0;
    var c = D().curve(x, target, v), s = c.spring, ms = c.ms;
    var tr = 'transform ' + ms + 'ms ' + c.ease;
    var T = window.hkTabBar, P = window.hkSidePane;
    var moved = [st.view], side = x < 0 ? 1 : -1;
    // (on to a page from the far side of this one -- a flick on from a settle it caught early, chain: this page is still
    // mostly where the last one was -- every page goes by together, the same way, so none passes another)
    var pass = !!to && side !== dir;
    // (where each is now is what it moves from, not the last frame's -- the Side Pane's too: paneWith)
    setX(st.view, x, st.base);
    st.x = x;
    paneWith(st);
    Object.keys(st.nb).forEach(function (k) {
      var M = st.nb[k];
      if (M) { setX(M.el, M.off + (pass || M.dir === side ? x : 0), st.base); moved.push(M.el); }
    });
    if (typeof getComputedStyle === 'function') { try { void getComputedStyle(st.view).transform; } catch (e) { /* a test page */ } }
    // (the highlight and the Side Pane set off after that flush, in the same style update as the page: before it, they
    // started a frame ahead of it, the pane's fade leading the page by a tenth all the way -- WebKit, 2026-11-07)
    try { if (T && T.land) T.land(to ? to.path : null, c); } catch (e) { /* not drawn */ }
    if (P && P.land) P.land(to ? to.path : null, c, { dir: dir, span: span(st, dir) });
    st.x = target;
    moved.forEach(function (el) { el.style.setProperty('transition', tr); });
    setX(st.view, target, st.base);
    shade(st.here, to ? 0 : 1, ms);
    Object.keys(st.nb).forEach(function (k) {
      var M = st.nb[k];
      if (!M) return;
      setX(M.el, M === N ? 0 : M.off + (pass ? target : 0), st.base);
      shade(M.ground, M === N ? 1 : 0, ms);
    });
    var a = A = { st: st, to: to, dir: dir, N: N, spring: s, ms: ms, t0: now(), timer: 0, off: null, sky: null };
    if (to) ahead(st.items[st.at + 2 * dir]);
    if (sky && !sky.alive()) sky = null;
    var there = !!sky && !!to && to.path === sky.path;
    if (sky) {
      a.sky = sky;
      sky.done(there, ms, c.ease);
      st.skyAt = there ? to.path : null;
    }
    var end = function (ev) {
      if (ev && (ev.target !== st.view || ev.propertyName !== 'transform')) return;
      finish(a);
    };
    st.view.addEventListener('transitionend', end);
    a.off = function () { st.view.removeEventListener('transitionend', end); clearTimeout(a.timer); };
    a.timer = setTimeout(function () { finish(a); }, ms + SETTLE_SPARE);
    if (!ms || Math.abs(x - target) < 0.5) { finish(a); return; }
    // (no finger brought it -- a catch, a settle back: the page's background fades to the one it lands on, with it, once
    // the settle is under way, so what the sky paints doesn't hold up its first frame; and back again if it went there)
    if (!there) skyTo(a, st, to);
  }
  function skyTo(a, st, to) {
    var want = to ? to.path : st.skyAt ? location.pathname : null;
    if (!want || want === st.skyAt) return;
    later(function () {
      later(function () {
        if (A !== a) return;
        st.skyAt = to ? to.path : null;
        var f = skyFade(want);
        if (f) f.done(true, Math.min(a.ms, STANDARD_MS), STANDARD);
      });
    });
  }
  function now() { return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }

  // A SETTLE ENDS: once, by whichever of the browser and the timer says so first
  function finish(a) {
    if (A !== a) return;
    A = null;
    a.off();
    var Dm = D();
    if (Dm && Dm.motion) Dm.motion.end();
    var st = a.st;
    if (a.to) { arrive(st, a.to, a.dir, a.N, 0); return; }
    backHome(st);
  }
  function backHome(st) {
    Object.keys(st.nb).forEach(function (k) {
      var N = st.nb[k];
      if (!N) return;
      // (a stand-in was only for this swipe; the real pages go on waiting)
      if (!N.real) { drop(N); delete st.nb[k]; return; }
      N.el.style.setProperty('transition', 'none');
      rest(st, N);
    });
    cool(st);
    st.skyAt = null;
    planSoon();
  }

  // A FINGER ON A PAGE STILL SETTLING: it stops where it is and is the finger's. Well on its way to a page that is ready,
  // it has landed there: the finger holds that page, the one it left beside it (and a swipe on from there is the next).
  function catchIt(e) {
    var a = A, st = a.st, t = now() - a.t0;
    A = null;
    a.off();
    var x = drawnX(st.view, a.spring.at(t)), side = x < 0 ? 1 : -1;
    var parts = [[st.view, x]];
    Object.keys(st.nb).forEach(function (k) {
      var N = st.nb[k];
      if (N) parts.push([N.el, drawnX(N.el, N.off + (N.dir === side ? x : 0))]);
    });
    parts.forEach(function (p) { p[0].style.setProperty('transition', 'none'); setX(p[0], p[1], st.base); });
    st.x = x;
    var to = a.to, sky = a.sky && a.sky.alive() ? a.sky : null;
    // (its background, on its way with the page: where the page is going on, the rest of the way at once; else the
    // finger's again, where it is now)
    // A RUN OF FLICKS COUNTS EVERY FLICK (2026-11-08, the owner: "fast swipes are common here since a user may fast swipe
    // to the page they want", and two quick flicks went one page): a settle on its way to a page that is ready has
    // landed there when a finger catches it, however far it had got -- where the pages are on the screen doesn't change,
    // only which one the finger holds -- and a flick on the way it was going goes on to the page after (onUp, `chain`).
    // (Past ADVANCE only, before: caught under half way, the next flick finished the first one's page.)
    var arriving = !!(to && a.N && a.N.real);
    if (sky && to && (arriving || Math.abs(x) >= span(st, a.dir) * ADVANCE)) { sky.done(true, FADE_MS, STANDARD); sky = null; }
    // (...to a page not ready yet, its stand-in: the finger holds it where it is, as for one ready, and the real page
    // takes the stand-in's place when it is made -- makeReady. It once landed there and refused the finger while the
    // page was built: the owner's flicks that "sometimes don't swipe", 2026-11-08)
    var chain = 0;
    if (arriving) {
      arrive(st, to, a.dir, a.N, x + a.dir * span(st, a.dir));
      st = ST;
      x = st.x;
      to = null;
      chain = a.dir;
      // (however little was left of the way: the finger is moving this page now, and what it wears has to come back)
      heat(st);
    }
    // (the Side Pane stops where its page stopped, as it is caught -- on the page the finger holds now)
    paneWith(st);
    G = { id: e.pointerId, type: e.pointerType, x0: e.clientX, y0: e.clientY, stage: st, target: null, grid: null, live: true,
          calm: false, pts: [[e.timeStamp || Date.now(), e.clientX]], dx: 0, caught: { to: to }, chain: chain,
          from: st.items[st.at + (x < 0 ? 1 : -1)] ? x : x / GIVE, sky: sky || null, skyAsk: sky ? sky.path : null };
    if (sky) sky.set(Math.min(1, Math.abs(x) / span(st, sideOf(x))));
    why = '';
    // (what goes with the page, the next frame, as for any move: here it held the press up 30-60 ms at 4x CPU)
    var g = G;
    g.frame = true;
    later(function () { g.frame = false; if (G === g) companions(g); });
    capturePointer(st.view, e.pointerId);
    var H = host();
    if (H && H.busy) H.busy(true);
  }

  // REDUCE MOTION: the pages cross-fade, the new one coming up as the old one goes (a page not ready: the old one fades
  // to the sky, the new one comes up as it is built)
  function crossfade(st, to, dir, N) {
    var fade = 'opacity ' + FADE_MS + 'ms linear';
    st.saved = st.saved || saveEl(st.view);
    st.view.style.setProperty('transition', fade);
    st.view.style.setProperty('opacity', '0');
    if (N && N.real) {
      setX(N.el, 0, st.base);
      N.el.style.setProperty('opacity', '0');
      if (typeof getComputedStyle === 'function') { try { void getComputedStyle(N.el).opacity; } catch (e) { /* */ } }
      N.el.style.setProperty('transition', fade);
      N.el.style.setProperty('opacity', '1');
    }
    var a = A = { st: st, to: to, dir: dir, N: N, spring: D().spring(0, 0, 0), ms: FADE_MS, t0: now(), timer: 0, calm: true, off: function () { clearTimeout(a.timer); } };
    a.timer = setTimeout(function () {
      if (A !== a) return;
      A = null;
      if (N && N.real) { arrive(st, to, dir, N, 0); return; }
      arrive(st, to, dir, N, 0, true);
    }, FADE_MS);
  }

  // IT HAS LANDED: the page beside it takes its place in the page's flow and the host is told; nothing moves on the screen.
  // The page it left stays in the slot, now the neighbor on the other side (`left`: where the page is still drawn, a
  // finger holding it). A page not ready goes the long way (commit).
  function arrive(st, to, dir, N, left, faded) {
    if (!(N && N.real)) { commit(st, to, dir, N, faded); return; }
    var H = host(), S = SH(), P = window.hkSidePane, old = st.view, other = st.nb[-dir];
    var back = { item: st.items[st.at], dir: -dir, real: true, el: old, saved: st.saved || saveEl(old), ground: null };
    old.__hkLayer = 0;
    unground(st.here);
    unground(N.ground);
    // (kept in the slot until the host has shown it: it stays where it is, and its cards go on)
    if (H && H.hold) { H.hold(old, true); H.hold(N.el, false, true); }
    offAttrs(old);
    old.setAttribute('hk-swipe-peek', '');
    old.style.removeProperty('opacity');
    onAttrs(N.el);
    N.el.removeAttribute('hk-swipe-peek');
    restore(N.el, N.saved);
    // (the page it landed on keeps the layer it came in on, where it may rest in one: layer)
    if (!left) layer(N.el);
    var next = ST = { view: N.el, nb: {}, x: left || 0, rect: st.rect, top: st.top, base: '', origin: '', saved: null,
                      items: st.items, at: st.at + dir, spare: (st.spare || []).concat(other ? [other] : []), here: null, arrived: now() };
    next.nb[-dir] = back;
    // (the page it left out of the flow first, so that this one's box is its own)
    place(next, back);
    arm();
    if (S && S.navigate) S.navigate(to.path);
    // (the room it lands in first: the Side Pane says where it is now, so the page takes its place as it is put back)
    if (P && P.sync) { try { P.sync(); } catch (e) { /* not drawn */ } }
    relook(next);
    // ITS BOX ONCE EVERYTHING ABOVE HAS WRITTEN (2026-11-14): the Side Pane's room and the page's look change the
    // whole page; measured before them, the landing laid the page out once for this and once for the next reader (the
    // tab bar, a page made ready) -- 60 ms each on the Kitchen's tablet. Measured here, it is the one, and the room it
    // reads is the pane's new one
    measure(next);
    watchSize(next.view);
    next.spare.forEach(function (o) { o.el.style.setProperty('transition', 'none'); rest(next, o); });
    if (left) {
      heat(next);
      setX(next.view, left, next.base);
      setX(back.el, back.off + (back.dir === (left < 0 ? 1 : -1) ? left : 0), next.base);
      back.el.style.setProperty('will-change', 'transform');
    } else if (!keeps()) {
      back.el.style.removeProperty('will-change');
    }
    landed(N.el);
    var far = next.items[next.at + dir];
    // (the page after it, made ready once this landing's frame is drawn -- put in the slot in the landing's own task, its
    // styles were worked out there, 12-29 ms of it at 4x CPU on the Kitchen's tablet, 2026-11-14 -- but at once under a
    // finger that caught the page on its way: a run of flicks goes on to it, catchIt)
    var ready = function () { if (ST === next && !next.nb[dir]) makeReady(next, dir, far); };
    if (far && !next.nb[dir]) {
      if (left) ready();
      // (...and not in the frame after the landing's either: putting a page in the slot is every card of it attached,
      // 100-150 ms on the Kitchen's tablet, which a finger coming down on the page it landed on waited out. At a
      // quiet moment a little later; a flick that comes first takes the page as it is -- needNeighbor)
      else setTimeout(function () {
        if (typeof requestIdleCallback === 'function') requestIdleCallback(ready, { timeout: READY_SPARE }); else ready();
      }, READY_MS);
    }
    planSoon(0);
  }
  // (the page it left is not the page now, and the page it landed on is: what waited for that -- hk-popup.js -- looks
  // again, in that order, as when a page left goes out of the document before the next comes in)
  function landed(el) {
    try {
      window.dispatchEvent(new CustomEvent('hk-swipe-left'));
      window.dispatchEvent(new CustomEvent('hk-swipe-landed', { detail: { el: el || null } }));
    } catch (e) { /* none */ }
  }

  // A PAGE NOT READY: the host builds it now, the stand-in on the screen until it is in
  function commit(st, to, dir, N, faded) {
    var H = host(), g = st;
    var land = L = { st: st, to: to, dir: dir, N: N, offs: [] };
    delete g.nb[dir];
    var done = function (el) {
      if (L !== land) return;
      L = null;
      land.offs.forEach(function (off) { try { off(); } catch (e) { /* */ } });
      clearTimeout(land.timer);
      unground(g.here);
      g.here = null;
      // (the room it lands in first: the Side Pane says where it is now, so the page takes its place as it is put back)
      var P = window.hkSidePane;
      if (el && P && P.sync) { try { P.sync(); } catch (e) { /* not drawn */ } }
      if (N) drop(N);
      Object.keys(g.nb).forEach(function (k) { drop(g.nb[k]); });
      g.nb = {};
      restore(g.view, g.saved);
      g.saved = null;
      g.hot = false;
      if (ST === g) ST = null;
      if (el && el !== g.view) {
        if (el.swipeEnter) { try { el.swipeEnter(dir); } catch (e) { /* its own */ } }
        if (faded) fadeIn(el);
      }
      setTimeout(arm, 0);
      landed(el);
      planSoon();
    };
    if (H && H.onView) {
      land.offs.push(H.onView(function (el, view, cfg, info) { done(info && info.path === viewSeg(to.path) ? el : null); }));
    } else {
      // (a host with no view host of ours: its new view says it is in)
      var onReady = function (ev) { var v = ev && ev.detail && ev.detail.view; if (v && v !== g.view) done(v); };
      window.addEventListener('hk-view-ready', onReady);
      land.offs.push(function () { window.removeEventListener('hk-view-ready', onReady); });
    }
    land.timer = setTimeout(function () { done(null); }, LAND_WAIT);
    var S = SH();
    if (S && S.navigate) S.navigate(to.path);
    else done(null);
  }
  function fadeIn(el) {
    el.style.setProperty('opacity', '0');
    void el.offsetWidth;
    el.style.setProperty('transition', 'opacity ' + FADE_MS + 'ms linear');
    el.style.setProperty('opacity', '1');
    setTimeout(function () { el.style.removeProperty('opacity'); el.style.removeProperty('transition'); }, FADE_MS + 50);
  }

  // A VIEW SHOWN BY SOMETHING ELSE (a tab, the back button, a link): the swipe's arrangement is over. A page waiting beside
  // this one that is now the page gets its own place back, the others go at the next quiet moment.
  function onShown(el) {
    if (!ST || ST.view === el) return;
    var st = ST;
    releasePointer(); holdTarget(null);
    if (G && G.stage === st) { dropSky(G); G = null; }
    if (A && A.st === st) { var a = A; A = null; a.off(); }
    Object.keys(st.nb).forEach(function (k) {
      var N = st.nb[k];
      if (!N || N.el !== el) return;
      delete st.nb[k];
      unground(N.ground);
      onAttrs(el);
      el.removeAttribute('hk-swipe-peek');
      wearLook(el, null);
      restore(el, N.saved);
      var H = host();
      if (H && H.hold) H.hold(el, false);
    });
    unground(st.here);
    st.here = null;
    retire(st);
    if (st.saved) restore(st.view, st.saved);
    st.saved = null;
    ST = null;
    planGen++;
    setTimeout(arm, 0);
    landed(el);
    planSoon();
  }
  var heard = null;
  function listenHost() {
    var H = host();
    if (!H || H === heard || !H.onView) return;
    heard = H;
    H.onView(function (el) { onShown(el); });
  }

  // A HOME GRID'S SWIPE PAST ITS END (hk-layout.js): ours from here, when
  // there is a page that way
  function takes(dir, grid) {
    return !!G && !G.live && G.grid === grid && !!G.stage.items[G.stage.at + dir] && !blocked();
  }
  function onPast(e) {
    var d = e.detail || {};
    if (!G || G.live || d.pointerId !== G.id) return;
    G.grid = null;
    if (d.target) G.target = d.target;
    begin({ pointerId: d.pointerId, pointerType: d.pointerType || G.type }, d.dx);
    if (typeof d.x === 'number') follow(d.x);
  }

  // the tap a swipe ends with is no tap on what is under it
  function onClick(e) {
    if (Date.now() < eatUntil) { eatUntil = 0; e.stopPropagation(); e.preventDefault(); }
  }
  // THE WINDOW TURNED OR WENT AWAY: a finger's swipe goes back where it was, and a settle ends now: nothing keeps moving
  // in a window that isn't drawn, or to a size that has gone
  function abandon() {
    if (G && G.live) settle(null, G.stage.x, 0);
    else letGo();
    if (A) { var a = A; finish(a); }
  }
  function onVisibility() {
    abandon();
    if (document.visibilityState !== 'hidden') planSoon();
  }

  function start() {
    var d = document, o = { capture: true, passive: true };
    d.addEventListener('pointerdown', onDown, o);
    d.addEventListener('pointermove', onMove, o);
    d.addEventListener('pointerup', onUp, o);
    d.addEventListener('pointercancel', onUp, o);
    // touch-action is only intersected up to the nearest scrolling container.
    // A card's inner scroller can therefore cancel a horizontal page drag even
    // though the view says pan-y. Keep a won, single-finger gesture until release;
    // before axis lock, controls, vertical input and pinch remain the browser's.
    d.addEventListener('touchmove', function (e) { if (G && G.live && e.touches.length === 1 && e.cancelable) e.preventDefault(); }, { capture: true, passive: false });
    d.addEventListener('click', onClick, true);
    d.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('resize', function () { abandon(); arm(); if (ST) ST.rect = null; planSoon(); });
    window.addEventListener('hk-swipe-past', onPast);
    window.addEventListener('hk-asleep', function () { planSoon(); });
    // (the Sleep Screen's black curtain lifting: plan() stopped for it, and nothing else asked again -- the first swipe
    // after the screen woke built its next page under the finger, 2026-12-10)
    window.addEventListener('hk-black', function () { planSoon(); });
    window.addEventListener('hk-look', function () { relook(ST); });
    // (Edit mode going on: what waits beside the page goes)
    if (typeof MutationObserver === 'function' && d.documentElement) {
      new MutationObserver(function () { planSoon(0); }).observe(d.documentElement, { attributes: true, attributeFilter: ['data-hk-editing'] });
    }
    window.addEventListener('hk-view-ready', function () { listenHost(); arm(); planSoon(); });
    var S = SH();
    if (S && S.onNavigate) S.onNavigate(function () { setTimeout(arm, 0); });
    window.addEventListener('popstate', function () { abandon(); setTimeout(arm, 0); });
    var HS = window.hkSettings;
    if (HS && HS.onChange) HS.onChange(function () { arm(); planSoon(); });
    listenHost();
    arm();
    setTimeout(function () { listenHost(); arm(); planSoon(); }, 1500);
  }

  window.hkPageSwipe = {
    version: '2.1.0',
    // the pages a swipe moves through here, in order (ctx: work it out for
    // that list instead); extend(fn) puts others in it -- fn(items, ctx)
    order: function (ctx) { return ctx ? order(ctx) : list(); },
    extend: extend,
    on: on,
    blocked: blocked,
    // a finger has the page, or it is settling: what can wait, waits (web/home.js narrowing)
    moving: function () { return !!(G && G.live) || !!A; },
    takes: takes,
    arm: arm,
    plan: plan,
    // the tablet app (hk-appdraw.js): what it can draw, the pages it draws, and where it landed
    plain: function (dir) { return plain(dir); },
    pages: pages,
    jump: jump,
    _: { enabled: enabled, order: order, leftOfHome: leftOfHome, noHome: noHome, neighbors: neighbors, atEdge: atEdge, travel: travel, lands: lands, speed: speed,
         viewSeg: viewSeg, ghost: ghost, slow: slow, park: park, keeps: keeps, restOk: restOk, fixedIn: fixedIn, untouched: untouched,
         NUMBERS: { EDGE: EDGE, START: START, RATIO: RATIO, TURN: TURN, FLICK: FLICK, FLICK_MIN: FLICK_MIN, GIVE: GIVE,
                    STANDARD_MS: STANDARD_MS, FADE_MS: FADE_MS, SLOW_FPS: SLOW_FPS, REST: REST },
         letGoTo: letGoTo, ground: ground, unground: unground,
         state: function () { return { G: G, L: L, A: A, ST: ST, why: why }; } }
  };
  if (typeof document !== 'undefined' && document.addEventListener) start();
  // (said once it's here: the menu offers the Pages screen's place in the
  // order then -- hk-menu.js loads before this)
  try { window.dispatchEvent(new CustomEvent('hk-module-ready', { detail: 'hkPageSwipe' })); } catch (e) { /* no listeners */ }
})();
