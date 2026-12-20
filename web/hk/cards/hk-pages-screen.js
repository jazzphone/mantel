// hk-pages-screen.js -- THE PAGES SCREEN: hk-pages-screen-card
// (docs/phase11/HOMEVIEW-LOOK.md, Phase J; decision 15, 2026-10-30).
//
// The owner, from photos of HomeView's app screen: "a swipe right page that
// looks like the App Screen ... the other pages we have like Music, Lights,
// Rooms, etc. in a full screen page/menu format ... a way to navigate through
// Mantel's pages without a Nav bar." An iPad-style home screen of the
// screen's own pages, right after Home (hk-strategy.js pagesScreen() adds the
// view while the screen's Pages Screen is on; the menu and the tab bar list it
// second, hk-menu.js model):
//
//   * an icon per page in the screen's menu (or the screen's own list): a
//     rounded square (22.4 % corner, as iPadOS) in the page's Accent Color
//     (hkCards.pageAccentHex: its own, else PAGE_ACCENTS'), top to bottom,
//     the page's glyph in white (hk-menu.js glyph: the hk: set where it has
//     the symbol, Material's otherwise -- never new art), the name under it;
//   * live icons: Calendar today's weekday and date, Weather today's
//     temperature; a red badge where something waits (timers running, a
//     notification for the page, Security's alarm armed or a door open);
//   * the rooms in a Rooms folder (four in miniature; a tap opens them as
//     their own icons), or an icon each, or none;
//   * widgets (optional): the Side Pane's sections (Phase A2,
//     hk-sidepane.js) at Less (2 x 1) or More (2 x 2) among the icons --
//     drawn by the pane's own renderer when it is there, nothing when not;
//   * over the screen's own background, blurred, with the time drawn faintly
//     behind; the date and time top left, who is using the screen top right;
//   * more pages than fit: they go on down, the screen scrolling up and down
//     (2026-11-22, the owner: "instead of the Apps page creating multiple
//     pages ... it would just vertically scroll"; it was a second Pages
//     screen beside the first, dots at the foot);
//   * the Home pill at the foot where the screen shows no tab bar (Home Pill:
//     Automatic), or always, or never: a tap or a swipe up goes Home.
//
// The settings (HK Settings -> Pages Screen, All Screens and each screen) are
// read live (hkSettings.pagesScreen()); only Show builds anything.
//
// THE GEOMETRY is the mock-up's, measured at a 1180 x 820 tablet: 120 px
// icons in 176 x 200 slots, six across and three down, 62 px in from each
// side and 130 px down. Upright it is four by five, on a phone four by six;
// everything scales as one (`s`) to the room the screen has. That many rows
// fill the window; more go on below it.
(function () {
  'use strict';

  function whenBase(fn) {
    if (window.hkCards && window.hkCards.register) return fn(window.hkCards);
    window.addEventListener('hk-cards-ready', function () {
      if (window.hkCards && window.hkCards.register) fn(window.hkCards);
      else console.error('[hk-pages-screen] hk-cards-ready fired without hk-base.js');
    }, { once: true });
  }

  // ---------------------------------------------------------------- sizes
  // the mock-up's, at s = 1 (a 1180 x 820 tablet)
  var SLOT_W = 176, SLOT_H = 200, ICON = 120, GLYPH = 64, LABEL = 17, LABEL_GAP = 10;
  // iPadOS's corner: 22.4 % of the icon
  var CORNER = 0.224;
  // the badge: 34 tall, 8 out past the icon's corner
  var BADGE = 34, BADGE_OUT = 8, BADGE_FONT = 20;
  // A WIDGET LINES UP WITH THE ICONS' PLATES (2026-11-22, the owner: "they don't align vertically with the icons...
  // because the widgets don't have text below them"), as HomeView's do: its top the top of the icons in its first row, its
  // bottom the foot of the plates in its last, its sides the outer edges of the plates either side -- and its name under
  // it, on the line of the names in its last row (the owner's photo of a HomeView: "Weather" under the weather widget).
  // Its corner
  var WIDGET_R = 30;
  // the side gutter (62 of a 1180 px screen), never under 16
  var GUTTER = 0.0525, GUTTER_MIN = 16;
  // the screens shown once the layout has held still this long after a draw, and never later than SETTLE_MAX ms after
  // the first (_settle)
  var SETTLE_QUIET = 150, SETTLE_MAX = 700;
  // the header's room: 16 % of the height, 100..150
  var TOP_SHARE = 0.16, TOP_MIN = 100, TOP_MAX = 150;
  // the foot: a margin, or the Home pill's room
  var FOOT = 44, FOOT_PILL = 90;
  // the time behind: 470 px of an 820 tall screen, 16 % white
  var TIME_H = 0.573, TIME_W = 0.398, TIME_ALPHA = 0.16;
  // the background's blur (the mock-up's)
  // (8 px since 2026-10-30, the owner: "the background may also be too
  // blurred" -- 26 px left a wallpaper or the sky a wash of colour)
  var BG_BLUR = 'blur(8px) saturate(1.15)';
  // the Home pill: 200 x 8 (a phone's 134 x 5, as an iPhone's), 22 up
  var PILL_W = 200, PILL_H = 8, PILL_W_PHONE = 134, PILL_H_PHONE = 5, PILL_UP = 22;
  // a swipe up the pill this far goes Home
  var PILL_SWIPE = 24;
  // (the rooms' own colors, by their place in the list: hkCards.roomTint,
  // shared with the tab bar's sheets)
  var PHONE_W = 640;

  // ---------------------------------------------------------------- pure
  // THE GRID for a card W x H: how many icons across and down, the slots,
  // the scale. `o.pill`: the Home pill shows (the foot is taller).
  //   landscape tablet 6 x 3, upright 4 x 5, phone 4 x 6; a short landscape
  //   (a phone held sideways) 6 x 2
  //   `o.homeView`: an Apple HomeView (web/shim/homeview.js), 3 x 2 under a shorter header and foot (2026-11-23, the
  //   owner: "make the Apps page icons bigger on the HomeView" -- 4 x 2 then; 2026-11-25, on its 440 px page: "the Apps
  //   page icons aren't bigger" -- four across were 67 px, 83 of its screen; three are 89, 110 of it, sized by the width). The rest scroll.
  var HV_TOP = 78, HV_FOOT_PILL = 58;
  function grid(W, H, o) {
    o = o || {};
    var phone = W < PHONE_W, cols, rows;
    if (o.homeView) { cols = 3; rows = 2; }
    else if (phone) { cols = 4; rows = 6; }
    else if (H > W) { cols = 4; rows = 5; }
    else if (H < 560) { cols = 6; rows = 2; }
    else { cols = 6; rows = 3; }
    var gut = Math.max(GUTTER_MIN, W * GUTTER);
    var top = o.homeView ? HV_TOP : Math.round(Math.min(TOP_MAX, Math.max(TOP_MIN, H * TOP_SHARE)));
    var foot = o.pill ? (o.homeView ? HV_FOOT_PILL : FOOT_PILL) : FOOT;
    var slotW = Math.max(1, (W - 2 * gut) / cols), slotH = Math.max(1, (H - top - foot) / rows);
    // (a HomeView's by its width alone: under Safari's bar its page is 356 tall, and two rows to fit made them small
    // again -- the rest scroll up, as on the tablets)
    var s = Math.max(0.3, Math.min(1, slotW / SLOT_W, o.homeView ? Infinity : slotH / SLOT_H));
    if (o.homeView) slotH = SLOT_H * s;
    return { cols: cols, rows: rows, phone: phone, gutter: gut, top: top, foot: foot,
             slotW: slotW, slotH: slotH, s: s, icon: ICON * s,
             // a label never under 12 px (an iPhone's), never over 17
             label: Math.max(12, Math.min(LABEL, LABEL * s * 1.2)) };
  }

  // THE ICONS, in order, from the menu's list (hkMenu._.model's answer) and
  // the dashboard's views:
  //   ps.icons 'menu': the menu's top pages and Categories, as it lists them;
  //   a list: those views, in its order (one that is gone is skipped)
  //   ps.rooms: 'folder' one Rooms icon (none without rooms), 'each' an icon
  //   per room, 'none'
  // Each: { key, title, icon, path, kind: 'page' | 'room' | 'folder', page
  // (its page kind, for the accent and the live icons), rooms (a folder's) }
  function icons(m, views, ps, pageOf) {
    m = m || {}; ps = ps || {};
    pageOf = pageOf || function (p) { return p; };
    var out = [];
    function viewKey(it) { var p = it.paths || []; return String(p[1] != null ? p[1] : p[0]); }
    function page(it) {
      var k = viewKey(it);
      return { key: k, title: it.title, icon: it.icon, path: it.path, kind: 'page', page: pageOf(k) };
    }
    if (Array.isArray(ps.icons)) {
      var vs = Array.isArray(views) ? views : [];
      ps.icons.forEach(function (k) {
        for (var i = 1; i < vs.length; i++) {
          var v = vs[i];
          if (!v || v.pages_screen || v.area || String(v.path != null ? v.path : i) !== k) continue;
          if (!(v.menu_title || v.title)) continue;
          var p = m.home && m.home.path ? m.home.path.replace(/\/[^/]*$/, '') : '';
          out.push({ key: k, title: v.menu_title || v.title, icon: v.menu_icon || v.icon || 'mdi:view-dashboard-outline',
                     path: p + '/' + k, kind: 'page', page: pageOf(k) });
          return;
        }
      });
    } else {
      (m.top || []).concat(m.categories || []).forEach(function (it) { if (it && it.kind !== 'pages') out.push(page(it)); });
    }
    var rooms = (m.rooms || []).map(function (r, i) {
      return { key: 'room:' + viewKey(r), title: r.title, icon: r.icon, path: r.path, kind: 'room', tint: window.hkCards.roomTint(i) };
    });
    if (ps.rooms === 'each') out = out.concat(rooms);
    else if (ps.rooms !== 'none' && rooms.length) out.push({ key: 'rooms', title: 'Rooms', kind: 'folder', rooms: rooms });
    return out;
  }

  // WHERE EVERYTHING GOES: `n` icons and the widgets ([{kind, size, place}])
  // in one grid `cols` across, as many rows down as it takes (`rows`, the
  // window's: a widget taller than it has no place). The widgets first: each
  // on its side (place), from the top, More 2 x 2 and Less 2 x 1 (on a screen
  // narrower than two, none). Then the icons, in order, in the cells left,
  // row by row, on down past the window's rows.
  //   -> { icons: [{ i, col, row }], widgets: [{ w (index), col, row, cw, ch }], rows (how many it took, at least one) }
  function place(n, widgets, cols, rows) {
    var used = [], out = { icons: [], widgets: [], rows: 1 };
    function line(r) { while (used.length <= r) used.push(new Array(cols).fill(false)); return used[r]; }
    function free(col, row, cw, ch) {
      if (col < 0 || row < 0 || col + cw > cols) return false;
      for (var r = row; r < row + ch; r++) for (var c = col; c < col + cw; c++) if (line(r)[c]) return false;
      return true;
    }
    function take(col, row, cw, ch) {
      for (var r = row; r < row + ch; r++) for (var c = col; c < col + cw; c++) line(r)[c] = true;
      out.rows = Math.max(out.rows, row + ch);
    }
    (widgets || []).forEach(function (w, wi) {
      var cw = 2, ch = w.size === 'less' ? 1 : 2;
      if (cw > cols || ch > rows) return;
      var col = w.place === 'left' ? 0 : cols - cw;
      for (var row = 0; ; row++) {
        if (free(col, row, cw, ch)) {
          take(col, row, cw, ch);
          out.widgets.push({ w: wi, col: col, row: row, cw: cw, ch: ch });
          return;
        }
      }
    });
    var at = 0;
    for (var i = 0; i < n; i++) {
      for (;;) {
        var row = Math.floor(at / cols), col = at % cols;
        at++;
        if (line(row)[col]) continue;
        take(col, row, 1, 1);
        out.icons.push({ i: i, col: col, row: row });
        break;
      }
    }
    return out;
  }

  // THE HOME PILL: Automatic shows it where the screen has no tab bar
  // (none on a Launcher: this is its Home -- Home Style: Launcher, hk-view-host.js land())
  // a Launcher: the screen's Pages screen is its Home (the strategy marks its view `opens`)
  function launcherOf() {
    var M = window.hkCards && window.hkCards.menu, cfg = M && M.config ? M.config() : null;
    return !!(cfg && (cfg.views || []).some(function (v) { return v && v.pages_screen && v.opens; }));
  }
  function pillOn(pill, tabBar, launcher) {
    if (launcher) return false;
    return pill === 'on' || (pill !== 'off' && !tabBar);
  }

  // AN ICON'S TWO COLORS, top and foot, from its accent (#rrggbb):
  // hkCards.iconGradient, the tab bar's sheets' too
  function gradient(hex) { return window.hkCards.iconGradient(hex); }

  // THE BADGES, by page kind: what waits there.
  //   timers   the quick timers running (sensor.running_quick_timers), else
  //            the timers active
  //   security each door open and garage door up, and one for the alarm armed
  //   any page a notification showing now that opens it (hkNotify)
  // `sec`: the Security settings ({alarm, doors, garage}); `notes`: the
  // notifications showing
  function badges(states, sec, notes) {
    states = states || {}; sec = sec || {};
    var out = {};
    var q = states['sensor.running_quick_timers'], n = q ? parseInt(q.state, 10) : NaN;
    if (!(n >= 0)) n = Object.keys(states).filter(function (id) { return id.indexOf('timer.') === 0 && states[id].state === 'active'; }).length;
    if (n > 0) out.timers = n;
    var open = 0;
    (sec.doors || []).forEach(function (id) { if (states[id] && states[id].state === 'on') open++; });
    (sec.garage || []).forEach(function (id) { if (states[id] && (states[id].state === 'open' || states[id].state === 'opening')) open++; });
    var alarm = sec.alarm && states[sec.alarm];
    if (alarm && /^armed/.test(alarm.state)) open++;
    if (open) out.security = open;
    (notes || []).forEach(function (x) {
      var p = x && (x.page || x.go);
      if (!p) return;
      var k = String(p).replace(/^\.?\/+/, '').split(/[/?#]/)[0];
      if (k) out['path:' + k] = (out['path:' + k] || 0) + 1;
    });
    return out;
  }

  whenBase(function (C) {
    if (window.hkPagesScreen && window.hkPagesScreen.card) return;     // double-load guard
    var HkBase = C.HkBase, esc = C.esc, v = C.v;

    function H() { return window.hkMenu && window.hkMenu._; }
    function glyph(icon) { var h = H(); return h && h.glyph ? h.glyph(icon) : icon; }
    function accentHex(kind) {
      return (C.pageAccentHex && C.pageAccentHex(kind)) || (C.ACCENTS && C.ACCENTS.orange) || '#ff9f0a';
    }
    function tintHex(name) { return (C.ACCENTS && C.ACCENTS[name]) || '#8e8e93'; }
    function red() { return (C.ACCENTS && C.ACCENTS.red) || '#ff453a'; }
    function loc() { return window.hkLocale; }
    function fmt(d, o, time) {
      var L = loc();
      try {
        if (time) return d.toLocaleTimeString(L ? L.tag() : undefined, L ? L.clock(o) : o);
        return d.toLocaleDateString(L ? L.tag() : undefined, L ? L.zoned(o) : o);
      } catch (e) { return ''; }
    }

    // THE PAGE AS A SIDE PANE SECTION DRAWS IT (Phase A2): the pane's own
    // renderer, when hk-sidepane.js is there and has one -- an element, or
    // its markup. Read defensively: nothing at all without it.
    function sectionRenderer() {
      var P = window.hkSidePane;
      var fn = P && (typeof P.section === 'function' ? P.section : typeof P.renderSection === 'function' ? P.renderSection : null);
      return fn ? function (kind, size, ctx) { return fn.call(P, kind, size, ctx); } : null;
    }

    var CSS = [
      ':host{display:block;position:relative;z-index:0;box-sizing:border-box;overflow:hidden;',
      // (less the view's top room where the page keeps one: an Apple HomeView's, under Safari's buttons --
      // web/shim/homeview.js; unset everywhere else. Without it the Home pill hung half off the HomeView's foot)
      '  height:calc(100dvh - var(--hk-bar-room, var(--hk-tabbar-h, 0px)) - var(--hk-view-top, 0px));',
      // (the ground's ink where Flat measured its background -- hk-sky-mount.js setGround -- else the look's)
      '  color:var(--hk-ground-ink, ' + v('ink') + ');-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}',
      // the screen's background, blurred (fixed: the whole window, under the
      // bar too); not in Flat, where there is nothing to blur
      // (a page swipe moving it wears it on a still layer of its own instead: hk-pageswipe.js, swipeGround below)
      '.bg{position:fixed;inset:0;z-index:-1;pointer-events:none;',
      '  -webkit-backdrop-filter:' + BG_BLUR + ';backdrop-filter:' + BG_BLUR + '}',
      // (...which says so on the card -- `hk-ground-out` -- not in a property the whole page inherits)
      ':host([hk-ground-out]) .bg{opacity:0}',
      ':host([data-flat]) .bg{display:none}',
      '.time{position:absolute;left:0;right:0;text-align:center;font-weight:500;line-height:1;letter-spacing:-0.0425em;',
      '  font-variant-numeric:tabular-nums;white-space:nowrap;pointer-events:none;color:currentColor;opacity:' + TIME_ALPHA + '}',
      '.when{position:absolute;font-weight:600;line-height:1.3;text-shadow:0 1px 6px rgba(0,0,0,.3)}',
      '.when b{display:block;font-weight:600;letter-spacing:.5px;text-transform:uppercase}',
      '.who{position:absolute;border-radius:50%;display:grid;place-items:center;overflow:hidden;font-weight:600;',
      '  color:#fff;box-shadow:0 0 0 3px rgba(255,255,255,.7)}',
      '.who img{width:100%;height:100%;object-fit:cover}',
      // the icons, scrolling up and down when there are more than fit (a sideways pan is the page swipe's; cut clean at
      // the window's edges, as every list that scrolls)
      '.screens{position:absolute;inset:0;overflow-x:hidden;overflow-y:auto;scrollbar-width:none;overscroll-behavior-y:contain;',
      '  -webkit-overflow-scrolling:touch}',
      '.screens::-webkit-scrollbar{display:none}',
      // SHOWN ONCE IT HOLDS STILL (2026-10-31, the owner: the icons "kind of jump into place" as it loads): until its
      // size and its glyphs have settled (_settle), the screens are drawn but not shown, then fade in where they stay
      '.screens{transition:opacity ' + C.DUR.fade + ' ease}',
      ':host([data-settling]) .screens{opacity:0;transition:none}',
      '.screen{position:relative;width:100%;min-height:100%}',
      '.app{all:unset;box-sizing:border-box;position:absolute;display:grid;justify-items:center;align-content:start;cursor:pointer}',
      '.app:focus-visible .ic{outline:3px solid rgba(255,255,255,.85);outline-offset:3px}',
      '.ic{position:relative;display:grid;place-items:center;box-shadow:0 6px 18px rgba(0,0,0,.22);color:#fff;',
      '  transition:transform ' + C.DUR.press + ' ease}',
      '.app:active .ic{transform:scale(.94)}',
      '.ic hk-icon{display:flex}',
      '.nm{font-weight:500;line-height:1.15;color:var(--hk-ground-ink, ' + v('ink') + ');text-shadow:0 1px 4px rgba(0,0,0,.35);white-space:nowrap;',
      '  overflow:hidden;text-overflow:ellipsis;max-width:100%;text-align:center}',
      ':host([data-flat]) .nm,:host([data-flat]) .when{text-shadow:var(--hk-ground-glow, none)}',
      // live icons
      '.cal{background:#fff;color:#1c1c1e;align-content:center;gap:0}',
      '.cal i{font-style:normal;font-weight:600;line-height:1;text-align:center}',
      '.cal span{font-weight:400;line-height:1;text-align:center}',
      '.wx{align-content:center;gap:0}',
      '.wx span{font-weight:500;line-height:1;letter-spacing:-0.02em}',
      '.wx{overflow:hidden;isolation:isolate}',
      '.wx hk-grid-weather-sky{position:absolute;inset:0;z-index:-1;border-radius:inherit;overflow:hidden;pointer-events:none}',
      '.wx>hk-icon,.wx>span{position:relative;text-shadow:0 1px 4px rgba(0,0,0,.35)}',
      // the folder: rooms in miniature on frosted glass
      '.fold{background:rgba(255,255,255,.28);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);',
      '  grid-template-columns:repeat(2,auto);align-content:center;justify-content:center}',
      '.fold u{display:grid;place-items:center;color:#fff;text-decoration:none}',
      '.bdg{position:absolute;color:#fff;font-weight:600;text-align:center;box-sizing:border-box;',
      '  box-shadow:0 2px 6px rgba(0,0,0,.25)}',
      // a widget's place
      '.wd{position:absolute;overflow:hidden;box-shadow:0 6px 18px rgba(0,0,0,.22)}',
      '.wd>*{width:100%;height:100%;box-sizing:border-box}',
      // its name, where an icon's would be (.nm's look)
      '.wdn{position:absolute;pointer-events:none}',
      // the Home pill
      // (the button is the pill's reach: 44 tall over the pill, the pill at its foot; its drag is up -- pan-x, so a
      // sideways swipe that starts on it is still the page's: hkDrag.sideways reads none as a control's own)
      '.pill{all:unset;box-sizing:border-box;position:absolute;left:50%;bottom:0;transform:translateX(-50%);display:grid;',
      '  place-items:end center;width:calc(var(--pw) + 40px);cursor:pointer;touch-action:pan-x}',
      '.pill::after{content:"";width:var(--pw);height:var(--ph);border-radius:999px;background:rgba(255,255,255,.85);',
      '  box-shadow:0 1px 4px rgba(0,0,0,.2)}',
      ':host([data-flat]) .pill::after{background:' + v('ink-2') + '}',
      // NO BLUR IN FLAT (2026-11-15, the owner: "for Flat, there should be no blur"): the folder and the open folder keep their
      // washes, unblurred (the background's own .bg is hidden above)
      ':host([data-flat]) .fold,:host([data-flat]) .open{-webkit-backdrop-filter:none;backdrop-filter:none}',
      // the open folder: the rooms as their own icons, over the screen
      '.open{position:absolute;inset:0;z-index:2;display:grid;place-items:center;',
      '  background:rgba(0,0,0,.18);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px)}',
      // (the screen under it fades back, as iPadOS's: a slow tablet or a browser without the blur shows no icons through)
      ':host([data-open]) .screens{opacity:.12;transition:opacity ' + C.DUR.fade + ' ease}',
      '.open h2{margin:0 0 18px;font-size:30px;font-weight:600;text-align:center;text-shadow:0 1px 6px rgba(0,0,0,.3)}',
      '.open .box{position:relative;background:rgba(255,255,255,.22);border-radius:' + C.R.sheet + 'px;overflow:auto;',
      '  box-shadow:0 10px 30px rgba(0,0,0,.2)}',
      '.open .app{position:relative}',
      // (a room's name in the folder may take two lines rather than be cut)
      '.open .nm{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;text-align:center}',
      '.open .grid{display:grid;justify-content:center}',
      '@keyframes hkPsOpen{from{transform:scale(.6);opacity:0}to{transform:none;opacity:1}}',
      '.open .wrap{animation:hkPsOpen ' + C.DUR.standard + ' ' + C.EASE.standard + '}',
      '@media (prefers-reduced-motion:reduce){.open .wrap{animation:none}.ic{transition:none}}'
    ].join('');

    class HkPagesScreenCard extends HkBase {
      static get CSS() { return CSS; }
      getCardSize() { return 12; }
      // THE BLURRED SKY a page swipe wears behind the page while it moves (hk-pageswipe.js ground); none in Flat -- asked of
      // the screen's look itself, not of data-flat: a Pages screen made ready beside a page before it has drawn hasn't
      // said it yet, and a swipe to it wore the blur, then landed unblurred (2026-11-15, the owner)
      swipeGround() {
        var HS = window.hkSettings, flat = this.hasAttribute('data-flat');
        try { flat = flat || !!(HS && HS.rendering && HS.rendering().flat); } catch (e) { /* as drawn */ }
        return flat ? null : BG_BLUR;
      }

      connectedCallback() {
        super.connectedCallback();
        // on the page's own edges: no margin of the grid's (hk-grid-view's
        // #root>* gives every card one; a card's inline style wins)
        this.style.margin = '0';
        var self = this;
        if (!this._ro && typeof ResizeObserver !== 'undefined') {
          // (a new size draws on the next frame, never inside the observer's
          // own delivery: the draw lays the page out again)
          this._ro = new ResizeObserver(function (es) {
            var e = es && es[es.length - 1], b = e && e.borderBoxSize && e.borderBoxSize[0];
            if (e) self._roSize = b ? { W: Math.round(b.inlineSize), H: Math.round(b.blockSize) } : { W: Math.round(e.contentRect.width), H: Math.round(e.contentRect.height) };
            self._sizeSoon();
          });
        }
        if (this._ro) this._ro.observe(this);
        this._tick();
      }
      // ITS SIZE LOOKED AT ON THE NEXT FRAME, drawn again if it is not what it was drawn at: after a resize, and after
      // every draw -- one read mid-change (a box the screen never showed) has no resize to put it right (hk-menu.js)
      _sizeSoon() {
        var self = this;
        if (this._roRaf || typeof requestAnimationFrame !== 'function') return;
        this._roRaf = requestAnimationFrame(function () {
          self._roRaf = 0;
          var z = self._size();
          if (!z || (self._built && self._sizeWas && z.W === self._sizeWas.W && z.H === self._sizeWas.H)) return;
          self.redraw();
        });
      }
      disconnectedCallback() {
        super.disconnectedCallback();
        if (this._ro) this._ro.disconnect();
        if (this._clockT) { clearTimeout(this._clockT); this._clockT = null; }
        if (this._settleT) { clearTimeout(this._settleT); this._settleT = null; this._settleFrom = 0; this.removeAttribute('data-settling'); }
        this._folder = false;
      }
      // THE CLOCK: drawn again on the minute (a push may not come)
      _tick() {
        var self = this;
        if (this._clockT) clearTimeout(this._clockT);
        var now = new Date();
        this._clockT = setTimeout(function () { self._clockT = null; if (self.isConnected) { self.redraw(); self._tick(); } },
                                  (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 50);
      }

      // what the screen shows, read once per draw
      _read() {
        var client = this.client || {}, states = client.states || {}, HS = window.hkSettings, M = C.menu;
        var b = M && M.board ? M.board() : {};
        // (this screen's own as stored -- hkSettings reads it: menu.board() keeps only the menu's keys)
        var ps = HS && HS.pagesScreen ? HS.pagesScreen() : { icons: 'menu', rooms: 'folder', widgets: [], pill: 'auto', clock: 'off' };
        var cfg = M && M.config ? M.config() : null, h = H();
        var m = h && h.model && cfg ? h.model(cfg, client.areas, {
          dash: M.dash ? M.dash() : '', order: b.menu_rooms === 'order' ? 'order' : 'az', roomOrder: b.room_order,
          user: client.user && client.user.id, categories: b.categories, top: b.menu_top, chips: b.chips,
          chipsRow: b.chips_row, pageOrder: h.pagePaths ? h.pagePaths(b.pages, b.custom_pages) : [], ha: false }) : {};
        var PO = C.PAGE_OF_PATH || {};
        var list = icons(m, cfg && cfg.views, ps, function (k) { return PO[k] || k; });
        var sec = { alarm: (HS && HS.get('security.alarm')) || Object.keys(states).filter(function (id) { return id.indexOf('alarm_control_panel.') === 0; })[0],
                    doors: HS ? HS.get('security.doors', []) : [], garage: HS ? HS.get('security.garage', []) : [] };
        var notes = [];
        try { notes = window.hkNotify && window.hkNotify.shown ? window.hkNotify.shown() : []; } catch (e) { notes = []; }
        var wx = HS && HS.weatherId ? HS.weatherId(states) : null, ws = wx && states[wx];
        var t = HS && HS.nowTemp ? HS.nowTemp(states, wx) : ws && ws.attributes ? Number(ws.attributes.temperature) : NaN;
        if (t == null) t = NaN;
        var person = null, uid = client.user && client.user.id;
        if (uid) {
          Object.keys(states).forEach(function (id) {
            if (!person && id.indexOf('person.') === 0 && states[id].attributes && states[id].attributes.user_id === uid) person = states[id];
          });
        }
        var flat = !!(HS && HS.rendering && HS.rendering().flat);
        var render = sectionRenderer();
        return { ps: ps, m: m, list: list, badges: badges(states, sec, notes), temp: isFinite(t) ? Math.round(t) + '°' : '', wx: wx || null,
                 who: { name: (client.user && client.user.name) || (person && person.attributes.friendly_name) || '',
                        pic: person && person.attributes.entity_picture || '' },
                 tabBar: !!(M && M.tabBar && M.tabBar()), flat: flat,
                 widgets: render ? (ps.widgets || []) : [], render: render };
      }
      // its own box -- null until it has one: drawn first at the window's size
      // (the tab bar's and the Side Pane's room in it), it then drew again at
      // its own, every icon jumping (the owner, 2026-10-30: "just have the
      // page load in at the right size... so it doesn't jump at all"); the
      // ResizeObserver draws it once it is laid out
      // ITS SIZE AS ITS OBSERVER LAST SAID (2026-12-05, the Kitchen tablet at rest: measured at every draw, the screen waiting
      // beside Home laid out the page each minute and each time the house was looked over -- 45 ms of two minutes, and a page
      // skipped while it waits, hk-pageswipe.js hk-rest, laid out whole to answer); the box itself only before it has said
      _size() {
        var k = this._roSize;
        if (k && k.W > 0 && k.H > 0) return k;
        var r = this.getBoundingClientRect ? this.getBoundingClientRect() : null;
        if (!(r && r.width > 0 && r.height > 0)) return typeof ResizeObserver === 'undefined' ? { W: window.innerWidth || 1180, H: window.innerHeight || 820 } : null;
        return { W: Math.round(r.width), H: Math.round(r.height) };
      }
      // NOT ON EVERY PUSH: a draw when what shows changes (the minute, the
      // size, the settings, the icons, a badge, the temperature). Widgets
      // follow the house themselves, so a push only hands them the client.
      _sigOf() { return null; }
      _render() {
        var sz = this._size();
        if (!sz) return;                         // (not laid out yet: drawn when it is, at its size)
        var d = this._read(), now = new Date();
        this._sizeWas = sz;
        var key = JSON.stringify([sz, now.getHours(), now.getMinutes(), now.getDate(), d.ps, d.list, d.badges, d.temp, d.who,
                                  d.tabBar, d.flat, !!d.render, this._folder, window.hkSettings && window.hkSettings.version,
                                  !!(window.hkGlyphs && window.hkGlyphs.icons)]);
        if (key === this._key && this._built) { this._feed(); return; }
        this._key = key;
        this.toggleAttribute('data-flat', d.flat);
        this.toggleAttribute('data-open', !!this._folder);
        var keep = this._root.querySelector('.screens'), at = keep ? keep.scrollTop : 0;
        this._root.innerHTML = this._html(d, sz, now);
        var first = !this._built;
        this._built = true;
        if (first) this._settleFrom = Date.now();
        if (this._settleFrom) this._settle();
        if (!this._firstSize) this._firstSize = sz;   // (what it was first drawn at: the check holds it to its size now)
        this._d = d;
        var sc = this._root.querySelector('.screens');
        if (sc && at) sc.scrollTop = at;
        this._mountWidgets(d);
        this._wire(d);
        this._skies();
        this._sizeSoon();
      }
      // HELD UNTIL STILL: each draw while settling waits SETTLE_QUIET again -- a size that changes as the tab bar's or
      // the Side Pane's room arrives, the glyphs coming in -- and never longer than SETTLE_MAX from the first draw
      _settle() {
        var self = this;
        this.setAttribute('data-settling', '');
        clearTimeout(this._settleT);
        var left = SETTLE_MAX - (Date.now() - this._settleFrom);
        this._settleT = setTimeout(function () {
          self._settleT = null;
          self._settleFrom = 0;
          self.removeAttribute('data-settling');
        }, Math.max(0, Math.min(SETTLE_QUIET, left)));
      }
      // the Weather icon's sky: the house handed to it (and its code asked for
      // once: hk-weather.js defines it)
      _skies() {
        var c = this.client, els = this._root.querySelectorAll('hk-grid-weather-sky'), self = this;
        if (!els.length || !c) return;
        if (!customElements.get('hk-grid-weather-sky')) {
          if (!this._skyAsked && window.hkNeed) { this._skyAsked = true; Promise.resolve(window.hkNeed('hk-weather-band-card')).then(function () { self._skies(); }, function () {}); }
          return;
        }
        Array.prototype.forEach.call(els, function (el) { el.client = c; });
      }
      _feed() {
        var c = this.client, A = window.hkHostClient;
        this._skies();
        (this._widgetEls || []).forEach(function (el) {
          if (el && typeof el.setConfig === 'function' && A && A.bridge && c) A.bridge(el, c);
        });
      }

      _html(d, sz, now) {
        var W = sz.W, Ht = sz.H, pill = pillOn(d.ps.pill, d.tabBar, launcherOf());
        var g = grid(W, Ht, { pill: pill, homeView: !!window.hkHomeView }), s = g.s;
        g.now = now;                             // the calendar icon's day: the time this is drawn for
        var sc = place(d.list.length, d.widgets, g.cols, g.rows);
        var out = '<div class="bg"></div>';
        // the time, faint, behind it all -- the Background Clock, Off unless
        // chosen (2026-10-30)
        if (d.ps.clock === 'on') {
          var hm = fmt(now, { hour: 'numeric', minute: '2-digit' }, true).replace(/\s?[AP]\.?M\.?$/i, '');
          // (a phone's under its date line, which takes the top there)
          out += '<div class="time" aria-hidden="true" style="top:' + (g.phone ? 64 : Math.round(40 * s)) + 'px;font-size:' +
                 Math.round(Math.min(Ht * TIME_H, W * TIME_W)) + 'px">' + esc(hm) + '</div>';
        }
        // THE ICONS, all in one screen that scrolls up and down when they are more than fit -- the date and who's here at
        // its top, going up with them; the foot's room (the pill's) left under the last row. Its sideways pan is always the
        // page swipe's (the owner's Pixel Tablet, 2026-11-01: the browser took one for a strip of screens and canceled it)
        // (no pinch on a HomeView, 2026-12-20: Safari zooms there whatever the page says, and a zoomed page drags sideways)
        var self = this, tall = g.top + sc.rows * g.slotH + g.foot, hvz = window.hkHomeView && !window.hkHomeView.car ? '' : ' pinch-zoom';
        out += '<div class="screens" style="touch-action:pan-y' + hvz + '"><div class="screen" data-s="0" style="height:' + tall.toFixed(1) + 'px">';
        // the date and time, top left; who's here, top right
        var fs = g.phone ? 15 : 20, top = g.phone ? 18 : 40;
        out += '<div class="when" style="left:' + Math.round(g.gutter) + 'px;top:calc(env(safe-area-inset-top, 0px) + ' + top +
               'px);font-size:' + fs + 'px"><b>' + esc(fmt(now, { weekday: 'long', month: 'short', day: 'numeric' })) + '</b>' +
               esc(fmt(now, { hour: 'numeric', minute: '2-digit' }, true)) + '</div>';
        if (d.who.name || d.who.pic) {
          var av = g.phone ? 40 : 56;
          out += '<div class="who" title="' + esc(d.who.name) + '" style="right:' + Math.round(g.gutter) + 'px;top:calc(env(safe-area-inset-top, 0px) + ' +
                 (top - 6) + 'px);width:' + av + 'px;height:' + av + 'px;font-size:' + Math.round(av * 0.43) + 'px;background:' +
                 tintHex('orange') + '">' + (d.who.pic ? window.hkCards.artImg(d.who.pic, { ph: 'av', ini: d.who.name.trim().charAt(0).toUpperCase(), color: tintHex('orange') }) :
                   esc(d.who.name.trim().charAt(0).toUpperCase())) + '</div>';
        }
        var iconDown = Math.max(0, (g.slotH - SLOT_H * s) / 2);
        sc.widgets.forEach(function (w) {
          // (an icon's plate: centered in its slot across, iconDown below its row's top -- _app's place, below)
          var x = g.gutter + w.col * g.slotW + (g.slotW - g.icon) / 2, y = g.top + w.row * g.slotH + iconDown;
          out += '<div class="wd" data-w="' + w.w + '" data-kind="' + esc(d.widgets[w.w].kind) + '" style="left:' + x.toFixed(1) + 'px;top:' + y.toFixed(1) +
                 'px;width:' + ((w.cw - 1) * g.slotW + g.icon).toFixed(1) + 'px;height:' + ((w.ch - 1) * g.slotH + g.icon).toFixed(1) +
                 'px;border-radius:' + (WIDGET_R * s).toFixed(1) + 'px"></div>';
          var P = window.hkSidePane, nm = (P && P.KINDS && P.KINDS[d.widgets[w.w].kind] || [])[0] || '';
          if (nm) {
            out += '<div class="nm wdn" data-wn="' + w.w + '" aria-hidden="true" style="left:' + x.toFixed(1) + 'px;top:' +
                   (y + (w.ch - 1) * g.slotH + g.icon + LABEL_GAP * s).toFixed(1) + 'px;width:' + ((w.cw - 1) * g.slotW + g.icon).toFixed(1) +
                   'px;font-size:' + g.label.toFixed(1) + 'px">' + esc(nm) + '</div>';
          }
        });
        sc.icons.forEach(function (c) {
          var it = d.list[c.i];
          var x = g.gutter + c.col * g.slotW, y = g.top + c.row * g.slotH + iconDown;
          out += self._app(it, d, g, 'left:' + x.toFixed(1) + 'px;top:' + y.toFixed(1) + 'px;width:' + g.slotW.toFixed(1) + 'px');
        });
        out += '</div></div>';
        if (pill) {
          var pw = g.phone ? PILL_W_PHONE : PILL_W, ph = g.phone ? PILL_H_PHONE : PILL_H;
          out += '<button class="pill" type="button" aria-label="Home" style="--pw:' + pw + 'px;--ph:' + ph + 'px;height:calc(env(safe-area-inset-bottom, 0px) + ' +
                 (PILL_UP + ph + 36) + 'px);padding-bottom:calc(env(safe-area-inset-bottom, 0px) + ' + PILL_UP + 'px)"></button>';
        }
        if (this._folder) out += this._openHtml(d, g);
        return out;
      }

      // ONE ICON: its plate, its glyph or live face, its badge, its name
      _app(it, d, g, style) {
        var s = g.s, sz = g.icon, r = (sz * CORNER).toFixed(1), plate, inner = '';
        var box = 'width:' + sz.toFixed(1) + 'px;height:' + sz.toFixed(1) + 'px;border-radius:' + r + 'px;';
        var gl = function (icon, px) {
          return '<hk-icon icon="' + esc(glyph(icon)) + '" style="--mdc-icon-size:' + px.toFixed(1) + 'px;width:' + px.toFixed(1) +
                 'px;height:' + px.toFixed(1) + 'px"></hk-icon>';
        };
        var cls = 'ic';
        if (it.kind === 'folder') {
          var mini = 34 * s, gap = 10 * s;
          cls += ' fold';
          plate = box + 'gap:' + gap.toFixed(1) + 'px';
          inner = it.rooms.slice(0, 4).map(function (rm) {
            return '<u style="width:' + mini.toFixed(1) + 'px;height:' + mini.toFixed(1) + 'px;border-radius:' + (8 * s).toFixed(1) +
                   'px;background:' + tintHex(rm.tint) + '">' + gl(rm.icon, 20 * s) + '</u>';
          }).join('');
        } else if (it.page === 'calendar') {
          cls += ' cal';
          var now = g.now || new Date();
          plate = box;
          inner = '<i style="font-size:' + (22 * s).toFixed(1) + 'px;color:' + red() + '">' + esc(fmt(now, { weekday: 'short' })) + '</i>' +
                  '<span style="font-size:' + (66 * s).toFixed(1) + 'px;letter-spacing:' + (-2 * s).toFixed(1) + 'px">' + esc(fmt(now, { day: 'numeric' })) + '</span>';
        } else {
          var hex = it.kind === 'room' ? tintHex(it.tint) : accentHex(it.page), gr = gradient(hex);
          plate = box + 'background:linear-gradient(180deg,' + gr[0] + ',' + gr[1] + ')';
          if (it.page === 'weather' && d.temp) {
            cls += ' wx';
            // THE SKY OF NOW behind it (2026-10-30, the owner: "weather should
            // always show the weather forecast as its background (live sky)...
            // unless flat"): the Live Sky's own scene for the weather, one
            // still frame (hk-grid-weather-sky still); Flat keeps the plain icon
            inner = (!d.flat && d.wx ? '<hk-grid-weather-sky still entity="' + esc(d.wx) + '" aria-hidden="true"></hk-grid-weather-sky>' : '') +
                    gl(it.icon, 34 * s) + '<span style="font-size:' + (44 * s).toFixed(1) + 'px">' + esc(d.temp) + '</span>';
          } else inner = gl(it.icon, GLYPH * s);
        }
        var n = d.badges[it.page] || d.badges['path:' + it.key] || 0;
        if (it.page && it.page !== it.key && d.badges['path:' + it.key]) n = (d.badges[it.page] || 0) + d.badges['path:' + it.key];
        var bh = BADGE * s, badge = n ? '<b class="bdg" style="right:' + (-BADGE_OUT * s).toFixed(1) + 'px;top:' + (-BADGE_OUT * s).toFixed(1) +
          'px;min-width:' + bh.toFixed(1) + 'px;height:' + bh.toFixed(1) + 'px;border-radius:' + (bh / 2).toFixed(1) + 'px;padding:0 ' + (8 * s).toFixed(1) +
          'px;font-size:' + (BADGE_FONT * s).toFixed(1) + 'px;line-height:' + bh.toFixed(1) + 'px;background:' + red() + '">' + (n > 99 ? '99+' : n) + '</b>' : '';
        var label = it.title + (n ? ', ' + n + ' waiting' : '') + (it.kind === 'folder' ? ', folder' : '');
        return '<button class="app" type="button" ' + (it.kind === 'folder' ? 'data-folder' : 'data-go="' + esc(it.path) + '"') +
               ' aria-label="' + esc(label) + '" style="' + style + ';row-gap:' + (LABEL_GAP * s).toFixed(1) + 'px">' +
               '<div class="' + cls + '" style="' + plate + '">' + inner + badge + '</div>' +
               '<div class="nm" style="font-size:' + g.label.toFixed(1) + 'px">' + esc(it.title) + '</div></button>';
      }

      // THE OPEN FOLDER: the rooms as their own icons, four across (a
      // phone's three), the folder's name over them; a tap outside closes it.
      // Its own slots, not the screen's (the owner, 2026-10-31): a tablet's
      // were so wide the icons sat far in from the sides but close under
      // the top; a phone's so narrow the names were cut with room to spare
      // either side. Now a tablet's slot is an icon and a half, a phone's
      // fills its width less the gutters; the top inset is the sides' (the
      // padding and half the slot round the icon); a name may take two lines.
      _openHtml(d, g) {
        var f = d.list.filter(function (x) { return x.kind === 'folder'; })[0];
        if (!f) return '';
        var self = this, n = Math.max(1, Math.min(g.phone ? 3 : 4, f.rooms.length)), pad = 12 * g.s;
        var size = this._size() || { W: window.innerWidth || 1180, H: window.innerHeight || 820 };
        var room = Math.max(n * g.icon, size.W - 2 * g.gutter - 2 * pad);
        var slot = g.phone ? room / n : Math.min(room / n, Math.max(g.icon * 1.5, 150 * g.s));
        var top = pad + Math.max(0, (slot - g.icon) / 2);
        var apps = f.rooms.map(function (rm) {
          return self._app(rm, d, g, 'width:' + slot.toFixed(1) + 'px;height:' + (SLOT_H * g.s).toFixed(1) + 'px');
        }).join('');
        return '<div class="open" data-close><div class="wrap"><h2>' + esc(f.title) + '</h2><div class="box" role="dialog" aria-label="' +
               esc(f.title) + '" style="padding:' + top.toFixed(1) + 'px ' + pad.toFixed(1) + 'px ' + pad.toFixed(1) +
               'px;max-height:' + Math.round(size.H * 0.7) + 'px"><div class="grid" style="grid-template-columns:repeat(' + n + ',' + slot.toFixed(1) + 'px)">' +
               apps + '</div></div></div></div>';
      }

      _mountWidgets(d) {
        var self = this, els = [];
        this._root.querySelectorAll('.wd[data-w]').forEach(function (slot) {
          var w = d.widgets[+slot.getAttribute('data-w')];
          var got = null;
          try { got = d.render(w.kind, w.size, { client: self.client, place: 'pages', side: w.place }); } catch (e) { got = null; }
          if (got && got.nodeType) slot.appendChild(got);
          else if (typeof got === 'string' && got) slot.innerHTML = got;
          else {
            // (nothing to draw: no widget there, nor its name)
            var nm = self._root.querySelector('.wdn[data-wn="' + slot.getAttribute('data-w') + '"]');
            if (nm) nm.remove();
            slot.remove();
          }
          if (got && got.nodeType) els.push(got);
        });
        this._widgetEls = els;
        this._feed();
      }

      _home() {
        var m = this._d && this._d.m, p = m && m.home && m.home.path;
        if (p && window.hkShell && window.hkShell.navigate) window.hkShell.navigate(p);
      }
      _wire(d) {
        var self = this, root = this._root;
        if (!this._wired) {
          this._wired = true;
          root.addEventListener('click', function (e) {
            var t = e.target && e.target.closest ? e.target : null;
            if (!t) return;
            var go = t.closest('[data-go]');
            if (go) { e.stopPropagation(); self._folder = false; window.hkShell.navigate(go.getAttribute('data-go')); return; }
            if (t.closest('[data-folder]')) { self._folder = true; self.redraw(); return; }
            if (t.closest('.pill')) { if (!self._pillSwiped) self._home(); self._pillSwiped = false; return; }
            if (t.closest('[data-close]') && !t.closest('.box')) { self._folder = false; self.redraw(); }
          });
          root.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && self._folder) { self._folder = false; self.redraw(); }
          });
          // a swipe up the Home pill goes Home, as the iPad's home indicator
          var y0 = null;
          root.addEventListener('pointerdown', function (e) { y0 = e.target && e.target.closest && e.target.closest('.pill') ? e.clientY : null; });
          root.addEventListener('pointerup', function (e) {
            if (y0 !== null && y0 - e.clientY > PILL_SWIPE) { self._pillSwiped = true; self._home(); }
            y0 = null;
          });
        }
      }
    }

    C.register('hk-pages-screen-card', HkPagesScreenCard, 'HK Pages Screen',
               'An iPad-style home screen of the screen’s pages (a generated screen’s Pages Screen).');
    // its own page's, never a card to add by hand
    if (C.unlisted) C.unlisted('hk-pages-screen-card');
    window.hkPagesScreen = { card: HkPagesScreenCard, _: { grid: grid, icons: icons, place: place, pillOn: pillOn,
                                                         gradient: gradient, badges: badges, ROOM_TINTS: window.hkCards.ROOM_TINTS } };
  });
})();
