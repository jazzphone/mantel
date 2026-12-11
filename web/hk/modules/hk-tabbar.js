// hk-tabbar.js -- THE TAB BAR, after iOS 26's floating tab bar
// (docs/Tab-Bar.md): a pill of tabs floating above the bottom of the screen,
// with a round Rooms button beside it. A second way round a screen, beside
// the menu (hk-menu.js), not in place of it: a screen can have either, both
// or neither.
//
// NOTHING HERE NAMES A PAGE. The tabs are the menu's own list
// (hkMenu._.model): Home, then the menu's Categories in its order. What does
// not fit the width, and the pages at the top of the menu (Weather, Cameras,
// Live TV on a generated screen), are in a MORE sheet, and under them the
// rooms, in the menu's room order (or a Rooms button and sheet of their own:
// the menu's Rooms setting, roomsMode()). Per-user visibility, `menu: false`
// and a screen's Pages in Menu all apply, because it is the same list.
//
// WHERE IT SHOWS is the menu's to say (hk-base.js menu.tabBar): a screen's
// Menu "Tab Bar" -- the bar at every width, no side menu -- or its On Narrow
// Screens / When Folded "Tab Bar" -- the side menu where it fits and the bar
// where it would fold. The two never show together. Never in Home
// Assistant's edit mode, or off the dashboards.
//
// WHILE SCROLLING (`tab_bar_scroll`): shrink -- scrolling down folds the
// pill into one small round button holding the current page's icon, so it is
// never out of reach; hide -- it slides off the bottom; stay. Either way it
// comes back on any scroll up (UP px), at the top or the end of the page, on
// a page change, and (shrink) when the small button is tapped. A page too
// short to scroll never folds it.
//
// THE GLASS (`tab_bar_glass`): house -- the screen's own look (data-hk-glass,
// hk-settings.js): frosted stays frosted, every other look is one blur;
// blur -- ONE backdrop-filter for the bar (hk-glass.js measured that the bill
// is the number of blur surfaces, not their size); frosted -- a milky plate,
// no blur; clear -- a near-solid tint, no blur. Never see-through: a clear
// bar with no blur cannot be read over the tiles (mockups, 2026-10-05).
//
// THE PAGE MAKES ROOM: --hk-tabbar-h on <html> (the bar's top edge to the
// bottom of the window, while it shows) pads the view's bottom, so the last
// row scrolls clear of it, and puts the now-playing bar (hk-popup.js #media)
// above it, as iOS stacks its mini player over the tab bar.
//
// Mounted ONCE, in <home-assistant>'s shadow root beside the menu and the
// sheets, so it outlives every page change. Stacking: the bar at 6 (the
// menu's edge tab), under the pop-ups (7), the detail sheets (8) and the
// open menu (9); its own sheets open at 6 too, over the page.
// @ts-check
(function () {
  'use strict';
  // (the window's size as hk-base.js keeps it -- read once a size: on Android's WebView a read of window.innerWidth
  // lays the page out first; 2026-11-13)
  function IW() { var C = window.hkCards; return C && C.winSize ? C.winSize().w : window.innerWidth || 0; }
  function IH() { var C = window.hkCards; return C && C.winSize ? C.winSize().h : window.innerHeight || 0; }
  if (window.hkTabBar) return;
  // the host's page: where the bar mounts, its view, navigation
  var SH = window.hkShell;

  // ---------------------------------------------------------------- sizes
  // Measured against iOS 26's tab bar and fitted to a 402 px iPhone: a tab
  // is never narrower than TAB_MIN_W (a 10.5 px label like "Security" is
  // ~44 px of ink) nor wider than TAB_MAX_W; at most MAX_TABS, More
  // included, however wide the screen.
  var TAB_MIN_W = 54, TAB_MAX_W = 96, MAX_TABS = 10;
  // Tabs in Bar / in Rail count PAGES -- Home and More come on top (6 pages:
  // eight tabs in all)
  var PAGES_DEFAULT = 6;
  // A PHONE (under PHONE_W, hk-base.js MENU_NARROW) gets five unless its
  // Tabs in Bar on Phones says otherwise, More included, as Apple Music has:
  // Home and three more were the comfortable fit, four cramped (2026-10-05)
  // -- so three pages by default, four at most (PHONE_PAGES_MAX, 2026-10-27)
  var PHONE_W = 640, PHONE_PAGES = 3, PHONE_PAGES_MAX = 4;
  // ...and four, chosen, may be 2 px narrower each: six tabs then fit a
  // 390-393 px iPhone (53 px each) as well as a 402 px one
  var PHONE_SNUG = 2;
  // GUTTER: Apple Music's tab bar sits 21 pt in from each side of a 402 pt
  // iPhone (measured from a screenshot, 2026-10-05)
  // BAR_H and WIDEN after Apple Music on a 402 pt iPhone (screenshot,
  // 2026-10-05): a 60 pt bar, the selected tab's capsule ~76 x 53 pt -- ours
  // 77 x 54 (a 67 px tab plus 5 px each side)
  var GUTTER = 21, GAP = 10, ROUND = 62, PAD = 4, BAR_H = 60, LIFT = 14, TAB_GAP = 4, WIDEN = 5;
  // THE HIGHLIGHT'S GAPS GROW WITH THE BAR (2026-10-09): every gap inside
  // the bar -- the highlight from the bar's edge and ends, the space between
  // tabs, how far the highlight reaches into it, and a rail's the same -- is
  // the bar's thickness / GAP_RATIO. Apple Music's 4 px on a 60 px phone bar
  // is the ratio; PAD, TAB_GAP, WIDEN and RAIL_* above and below are those
  // gaps at that size, and gapsOf() scales them to any other.
  var GAP_RATIO = 15;
  function gapsOf(thick) {
    var g = thick / GAP_RATIO, k = g / 4;
    return { pad: PAD * k, tab: TAB_GAP * k, widen: WIDEN * k, railPad: RAIL_PAD * k, railGap: RAIL_GAP * k };
  }
  // THE BAR'S THICKNESS: a phone's 60 (Apple Music's), a tablet or wider 72
  // -- the rail's width too, so the bar and the rail are the same size
  // (2026-10-06). CSS reads it as --bh.
  var BAR_H_WIDE = 72;
  // TAB BAR SIZE (2026-10-06): Small, Medium (the sizes above) or Large --
  // 8 px thinner or thicker, on a phone and a tablet alike, the rail's width
  // and its tabs' height with it; the icons and names a step smaller or
  // larger (CSS: --ti, --ci, --tf). The highlight's gaps (4 px from the
  // bar's edge, the rail's ends) are padding, so they hold at every size.
  var SIZE_STEP = { small: -8, medium: 0, large: 8 };
  // ICONS ONLY (Labels, 2026-10-24): no names, so a bar 10 px thinner (a
  // rail 10 px narrower, its tabs 10 px shorter) at every size. Set from the
  // screen's settings as the bar is drawn (render()); the fit follows it.
  var ICONS_STEP = -10, iconsOnly = false;
  function step(size) { return (SIZE_STEP[size] || 0) + (iconsOnly ? ICONS_STEP : 0); }
  // `phone`: a phone's bar (hk-base.js menu.phone(): under 640 px, or a
  // phone held sideways); unset, by `width` (or the device, without one)
  function barH(width, size, phone) {
    var ph = phone !== undefined ? phone : width === undefined ? phoneAt() : width < PHONE_W;
    return (ph ? BAR_H : BAR_H_WIDE) + step(size);
  }
  // HOW HIGH IT FLOATS: 14 px, or on an iPhone down into the home indicator's
  // safe area as iOS's own tab bar sits (34 px of safe area: 22 px up) -- or,
  // while the now-playing bar is docked along the bottom (hk-popup.js
  // --hk-dock-h), riding 10 px above it. Everything placed by the lift (the
  // row, its sheets, the page's room) follows.
  var LIFT_CSS = 'max(' + LIFT + 'px, calc(env(safe-area-inset-bottom, 0px) - 12px), calc(var(--hk-dock-h, 0px) + 10px))';
  // AT THE TOP (Tab Bar Position): 12 px down, or just under an iPhone's
  // status bar and Dynamic Island
  var TOP_CSS = 'max(12px, calc(env(safe-area-inset-top, 0px) + 4px))';
  // THE RAIL (Left / Right, a tablet or wider): RAIL_W wide, the screen's
  // height less a gutter at each end; a tab RAIL_TAB tall, RAIL_GAP apart
  var RAIL_W = 72, RAIL_TAB = 66, RAIL_GAP = 6, RAIL_PAD = 10;
  // (at Medium: a rail is always a tablet's, as thick as its bar)
  function railW(size) { return RAIL_W + step(size); }
  // THE SHEETS: at least this share of the window (on a phone, up to about
  // the middle of the page), and never under SHEET_MIN px
  var SHEET_SHARE = 0.55, SHEET_MIN = 300;
  // a sheet never comes closer than this to the top of the window: the page
  // that shows there is where a tap closes it
  var TOP_GAP = 96;
  // A TABLET'S SHEET OF ICONS (2026-10-31): this wide at most, and this far
  // in from each side of the page, so there is page all round to tap out on.
  // A tablet: its shorter side at least SHEET_TABLET.
  var SHEET_BIG = 1040, SHEET_OUT = 72, SHEET_TABLET = 600;
  // (a tablet's sheet of its own leaves this much page above it: still a wide band to tap out on)
  var BIG_TOP = 56;
  // AN ITEM'S APP ICON: this size (a tablet's sheet the bigger), its corner
  // and its glyph shares of it -- iPadOS's 22.4 %, the Pages screen's
  var APP_ICON = 60, APP_ICON_BIG = 76, ICON_CORNER = 0.224, ICON_GLYPH = 0.53;
  // ...drawn as: the plate, the glyph, Calendar's weekday and date (shares of the icon)
  function appIconCss(px, pre) {
    var n = function (f) { return (px * f).toFixed(1) + 'px'; };
    return pre + '.ai{position:relative;flex:none;display:grid;place-items:center;width:' + px + 'px;height:' + px + 'px;border-radius:' + n(ICON_CORNER) + ';' +
        'color:#fff;box-shadow:0 5px 14px rgba(0,0,0,0.25)}' +
      pre + '.it .ai hk-icon,' + pre + '.it.here .ai hk-icon{--mdc-icon-size:' + n(ICON_GLYPH) + ';width:' + n(ICON_GLYPH) + ';height:' + n(ICON_GLYPH) + ';color:#fff}' +
      // (upright: the tile is an <i>, and its date leaned with it -- off centre, 2026-10-31, the owner; the date's
      // tracking given back on its right, so the figures sit in the middle)
      pre + '.ai.cal{background:#fff;color:#1c1c1e;grid-template-rows:auto auto;align-content:center;justify-items:center;line-height:1;font-style:normal}' +
      pre + '.ai.cal .calg{display:none}' +
      pre + '.ai.cal i{font-style:normal;font-size:' + n(0.2) + ';font-weight:600;color:' + ((window.hkCards && window.hkCards.ACCENTS) ? window.hkCards.ACCENTS.red : '#ff453a') + '}' +
      pre + '.ai.cal b{font-size:' + n(0.55) + ';font-weight:400;letter-spacing:-1px;margin-right:-1px}';
  }
  // A TAB NARROWER THAN THIS (six on a phone: ~55 px) has no room for the
  // highlight's capsule -- it would be a cramped circle -- so the page you
  // are on is its icon and name in the highlight colour, as iOS draws it.
  // ICONS ONLY has no name to make room for: its capsule shows whenever it
  // comes out at least as wide as it is tall (plateFits). The Tesla's ten
  // 63 px tabs lost it by a pixel and showed the page you were on only as a
  // darker icon (2026-11-10, the owner)
  var PLATE_MIN = 64;
  // the capsule round a tab `tab` wide on a bar `thick` thick: WIDEN-ish
  // into the gaps each side (CSS .tab.here::before, var(--g) * 1.25), the
  // bar's padding above and below (calc(var(--g) - 1px))
  function plateFits(tab, thick, icons) {
    if (!(icons === undefined ? iconsOnly : icons)) return tab >= PLATE_MIN;
    var g = thick / GAP_RATIO;
    return tab + 2.5 * g >= thick - 2 * (g - 1);
  }
  var DOWN = 28, UP = 12, EDGE = 4, SHORT = 48;

  // ------------------------------------------------------------ the fit
  // How many tabs show, and whether there is a More, for `n` tabs (Home and
  // the categories), `top` pages at the top of the menu, on a screen `width`
  // wide, with or without the Rooms button (`button`); `extra`: More has
  // something of its own to hold either way (the rooms, In More). Pure, for
  // the tests.
  // `most`: the screen's Tabs in Bar (Home and More included), 8 if unset;
  // `phoneMost`: a phone's (Phones' Tabs in Bar), PHONE_PAGES if unset
  // `size`: Tab Bar Size -- a tab's least and most width move with it
  // `phone`: a phone's fit (five at most, a phone's bar), even held
  // sideways; unset, a width under PHONE_W is one
  function fit(n, top, width, button, extra, most, size, phone, phoneMost) {
    var ph = phone !== undefined ? !!phone : width < PHONE_W;
    var gs = gapsOf(barH(width, size, ph)), pad = gs.pad, tg = gs.tab;
    // (`button`: the round buttons beside the pill -- Rooms, and Back on an upright screen -- a count, or true for one)
    var avail = Math.max(0, width - 2 * GUTTER - (+button || 0) * (barH(width, size, ph) + GAP) - 2 * pad);
    var snug = ph && phoneMost > PHONE_PAGES ? PHONE_SNUG : 0;
    var minW = TAB_MIN_W - snug + step(size) * 3 / 4, maxW = TAB_MAX_W + step(size);
    var cap = Math.min(MAX_TABS, (most || PAGES_DEFAULT) + 2);
    most = ph ? Math.min(Math.min(PHONE_PAGES_MAX, phoneMost || PHONE_PAGES) + 2, cap) : cap;
    var slots = Math.max(1, Math.min(most, Math.floor((avail + tg) / (minW + tg))));
    var more = top > 0 || n > slots || !!extra;
    var shown = more ? Math.max(0, Math.min(n, slots - 1)) : n;
    var cells = shown + (more ? 1 : 0);
    var inner = Math.min(avail, cells * maxW + Math.max(0, cells - 1) * tg);
    var tab = cells ? (inner - Math.max(0, cells - 1) * tg) / cells : 0;
    return { shown: shown, more: more, width: Math.round(inner + 2 * pad), plate: plateFits(tab, barH(width, size, ph)) };
  }

  // THE RAIL'S FIT: as fit(), down a rail `height` tall
  // `most`: the screen's Tabs in Rail. `height`: the rail as tall as its
  // tabs (it hugs them, centred on its side; opening More stretches it)
  function railFit(n, top, height, extra, most, size) {
    var gs = gapsOf(railW(size)), rp = gs.railPad, rg = gs.railGap;
    var avail = Math.max(0, height - 2 * GUTTER - 2 * rp), tab = RAIL_TAB + step(size);
    var slots = Math.max(1, Math.min(Math.min(MAX_TABS, (most || PAGES_DEFAULT) + 2), Math.floor((avail + rg) / (tab + rg))));
    var more = top > 0 || n > slots || !!extra;
    var shown = more ? Math.max(0, Math.min(n, slots - 1)) : n, cells = shown + (more ? 1 : 0);
    return { shown: shown, more: more, width: railW(size), plate: true,
             height: 2 * rp + cells * tab + Math.max(0, cells - 1) * rg };
  }
  // THE SIDE STRIP (Use the Side Strip, 2026-10-30, the owner on an iPhone
  // Duo: "it doesn't feel like a native Duo app"). The Duo keeps its camera,
  // a Live Activity, the time and Wi-Fi at the top of an 84 pt strip down its
  // right edge, and nothing below them; its own apps run their backgrounds
  // under the strip and put their controls in its empty foot. So does the
  // tab bar: a rail in the strip, standing on its foot, as wide as the strip
  // allows, its tabs a little shorter than a tablet rail's, with small names
  // -- and the page needs no room for it at the bottom.
  //   A STRIP is a side safe area of at least STRIP_MIN on ONE side only: a
  // phone turned has its Dynamic Island's 59-62 px at both sides (the island
  // in the middle of one), and is not one.
  //   IT NEVER REACHES THE SYSTEM'S ITEMS: STRIP_RESERVE of the strip's
  // height is kept clear above the rail -- more of a tall strip (portrait)
  // than a short one -- and the tabs that don't fit below it go to More, as
  // the bar's do. Fewer than Home and More: no rail, the bar as before.
  var STRIP_MIN = 60, STRIP_RESERVE = { portrait: 0.45, landscape: 0.35 };
  // the rail STRIP_EDGE in from each side of the strip, at least STRIP_FOOT
  // over its foot (or the home indicator's safe area less 12, as LIFT), its
  // tabs STRIP_TAB shorter than a rail's
  var STRIP_EDGE = 6, STRIP_FOOT = 16, STRIP_TAB = -6;
  // which side has a strip, from the side safe areas in px: 'left', 'right'
  // or null
  function stripSide(l, r) {
    l = Math.max(0, +l || 0); r = Math.max(0, +r || 0);
    if (r >= STRIP_MIN && l < r / 2) return 'right';
    if (l >= STRIP_MIN && r < l / 2) return 'left';
    return null;
  }
  // THE RAIL IN A STRIP: `n` tabs (Home and the categories), `top` pages at
  // the top of the menu, `s` the strip -- { inset: its width, width and
  // height: the window's, bottom: the bottom safe area, dock: the docked
  // now-playing bar's height } -- `extra` as
  // fit()'s, `most` the cells the bar would show (More included: the strip
  // shows the same, or fewer), `size` the Tab Bar Size. Null when it can't
  // hold Home and More. Pure, for the tests.
  function stripFit(n, top, s, extra, most, size) {
    s = s || {};
    var inset = +s.inset || 0, h = +s.height || 0, w = Math.min(railW(size), inset - 2 * STRIP_EDGE);
    if (!(w >= 40) || !(h > 0)) return null;
    var gs = gapsOf(w), rp = gs.railPad, rg = gs.railGap, tab = RAIL_TAB + step(size) + STRIP_TAB;
    // (above the docked now-playing bar, as a rail ends above it: it runs the screen's whole width)
    var foot = Math.max(STRIP_FOOT, (+s.bottom || 0) - 12, (+s.dock || 0) ? (+s.dock || 0) + 10 : 0);
    var reserve = Math.ceil(h * ((+s.width || 0) > h ? STRIP_RESERVE.landscape : STRIP_RESERVE.portrait));
    var room = h - reserve - foot;
    var slots = Math.min(Math.min(MAX_TABS, most || MAX_TABS), Math.floor((room - 2 * rp + rg) / (tab + rg)));
    if (slots < 2 && !(n <= 1 && !top && !extra && slots >= 1)) return null;
    var more = top > 0 || n > slots || !!extra;
    var shown = more ? Math.max(0, Math.min(n, slots - 1)) : n, cells = shown + (more ? 1 : 0);
    var height = 2 * rp + cells * tab + Math.max(0, cells - 1) * rg;
    return { shown: shown, more: more, width: w, height: height, tab: tab, plate: true, foot: foot,
             top: h - foot - height, reserve: reserve, x: (inset - w) / 2 };
  }
  // WHERE THE BAR SITS: the screen's Tab Bar Position, a narrow window (a
  // phone held upright) keeping the bottom for a rail's -- too little width
  // beside it. A phone held sideways (2026-10-24, the nightstand) is wide
  // enough and short: there the rail the screen asks for is the better use,
  // so it is the width that decides, not the device (`phone` is no longer
  // read; its callers still pass it).
  function position(pos, width, phone) {    // eslint-disable-line no-unused-vars
    pos = pos === 'top' || pos === 'left' || pos === 'right' ? pos : 'bottom';
    return (pos === 'left' || pos === 'right') && width < PHONE_W ? 'bottom' : pos;
  }

  // A PHONE'S OWN SETTINGS (the screen's Phones section): at `width` (the
  // tests), else as hk-base.js decides it -- under 640 px, or a phone's
  // screen held sideways (hkCards.menu.phone)
  function phoneAt(width) {
    if (width !== undefined) return width < PHONE_W;
    var Mn = window.hkCards && window.hkCards.menu;
    return Mn && Mn.phone ? !!Mn.phone() : (IW() || 1280) < PHONE_W;
  }
  // PHONES' SETTINGS HERE (While Scrolling, More): a phone, and a tablet
  // showing Phones' menu where its own doesn't fit (hkCards.menu.phoneForm)
  function phoneSet(width) {
    if (width !== undefined) return width < PHONE_W;
    var Mn = window.hkCards && window.hkCards.menu;
    return Mn && Mn.phoneForm ? !!Mn.phoneForm() : phoneAt();
  }
  // WHILE SCROLLING HERE: Phones' own where Phones' menu shows, else the
  // tablets'
  function scrollOf(b, width) {
    b = b || {};
    return phoneSet(width) ? (b.tab_bar_scroll_phone || 'shrink') : (b.tab_bar_scroll || 'shrink');
  }
  // MORE'S ROOMS HERE: Phones' own (tab_bar_rooms_phone) where Phones' menu
  // shows, else the tablets' -- In More, Own Button or Off (roomsMode)
  function roomsOf(b, width) {
    b = b || {};
    return roomsMode(phoneSet(width) ? b.tab_bar_rooms_phone : b.tab_bar_rooms);
  }
  // MORE'S STYLE HERE: Phones' own (List unless chosen) where Phones' menu
  // shows, else the tablets'
  function moreOf(b, width) {
    b = b || {};
    return phoneSet(width) ? (b.tab_bar_more_phone || 'list') : (b.tab_bar_more || 'icons');
  }

  // HOW THE PAGE MAKES ROOM FOR THE BAR (Adjust Content):
  //   'pad'   a fixed strip on the bar's side -- Stay, and the bottom (room
  //           at the page's end only, so the last row scrolls clear)
  //   'scale' a rail that shrinks or hides: the dashboard eases aside while
  //           the rail is full
  //   'shift' the top, shrinking or hiding: the page slides down clear of the
  //           full bar at the top of the page, and back up as it folds
  //   'none'  Adjust Content off, a rail: the bar floats over the page
  // A BAR ALONG THE BOTTOM OR THE TOP ALWAYS LEAVES ROOM AT THE PAGE'S END
  // (2026-10-13): with Adjust Content off it still floats over the page as
  // it scrolls -- nothing moves -- but the last row (the first, at the top)
  // can always be scrolled clear of it, as on iOS. Off, it once had no room
  // at all, and the last tiles on Home stayed under the bar.
  // A HOME GRID BESIDE A RAIL (2026-10-24, a phone on its side as a
  // nightstand): the rail's strip comes out of the grid's width ('pad') --
  // the grid fits itself to the room it has. Scaled aside, the whole grid
  // shrank a second time and hung from the top, a gap under it.
  function room(pos, scroll, adjust, grid) {
    if (adjust === false) return pos === 'left' || pos === 'right' ? 'none' : 'pad';
    if (scroll !== 'shrink' && scroll !== 'hide') return 'pad';
    if (pos === 'left' || pos === 'right') return grid ? 'pad' : 'scale';
    return pos === 'top' ? 'shift' : 'pad';
  }

  // What the bar holds, from the menu's list (hkMenu._.model's answer).
  function parts(m, f) {
    // (the Pages screen, Phase J, the second tab while it is on)
    var tabs = [m.home, m.pages].concat(m.categories || []).filter(Boolean);
    var shown = tabs.slice(0, f.shown);
    var more = f.more ? (m.top || []).concat(tabs.slice(f.shown)) : [];
    return { tabs: shown, more: more, rooms: (m.rooms || []).slice() };
  }

  // ---------------------------------------------------------- scrolling
  // One step of the bar's state as the page scrolls: `st` { mode: 'full' |
  // 'small' | 'gone', down, up }, the scroll's change `dy`, where it is now
  // `y` and the most it can go `max`, and the setting. Pure, for the tests.
  // `rest` 'small' (Start Small, with Shrink): the bar rests small -- only a
  // tap opens it, and scrolling down folds it again; nothing else brings it
  // back.
  function scrollStep(st, dy, y, max, setting, rest) {
    var s = { mode: st.mode || 'full', down: st.down || 0, up: st.up || 0 };
    if (setting === 'shrink' && rest === 'small') {
      if (dy > 0) { s.down += dy; s.up = 0; if (s.mode === 'full' && s.down >= DOWN) s.mode = 'small'; }
      else if (dy < 0) { s.down = 0; }
      return s;
    }
    if (setting === 'stay' || max < SHORT) return { mode: 'full', down: 0, up: 0 };
    // the top (an iPhone's rubber band goes past it) and the end
    if (y <= EDGE || y >= max - EDGE) return { mode: 'full', down: 0, up: 0 };
    if (dy > 0) {
      s.down += dy; s.up = 0;
      if (s.mode === 'full' && s.down >= DOWN) s.mode = setting === 'hide' ? 'gone' : 'small';
    } else if (dy < 0) {
      s.up -= dy; s.down = 0;
      if (s.mode !== 'full' && s.up >= UP) { s.mode = 'full'; s.up = 0; }
    }
    return s;
  }

  // WHERE THE ROOMS ARE (the menu's Rooms setting): 'more' -- a section of
  // More, under its pages (the default); 'button' -- a round button of their
  // own beside the tabs, with a sheet of its own; 'off'. A boolean from
  // before 2026-10-05 evening: true is In More.
  function roomsMode(v) {
    if (v === false || v === 'off') return 'off';
    return v === 'button' ? 'button' : 'more';
  }

  // The bar's material for a setting and the screen's look. Tinted is stored
  // `tinted` since entry 1.12 (settings.py tab_bar_glass); `clear` is its
  // name from before, which a cached copy may still hold. Only `clear` was
  // known here, so a bar set to Tinted fell through to the screen's look.
  function material(setting, look) {
    if (look === 'flat') return 'flat';
    if (setting === 'tinted' || setting === 'clear') return 'tinted';
    // CLEAR (2026-11-22, the owner: "standard glass has a clear option as well"): Clear Glass's see-through plate,
    // its edge and shadow, no blur -- `clear_glass`, as `clear` is Tinted's name from before entry 1.12
    if (setting === 'clear_glass') return 'clearg';
    if (setting === 'frosted' || setting === 'blur' || setting === 'bright') return setting;
    // Same as Screen on Bright Glass (2026-10-30), in any of its modes: the
    // bar's own Bright Glass
    if (look === 'bright' || look === 'bright_pre' || look === 'bright_each') return 'bright';
    // Same as Screen on Clear, Tinted or Frosted (2026-11-22, the owner: "match all three"): the screen's own card
    // surface -- its plate, edge and shadow (--hk-glass-plate, --hk-look-edge, --hk-look-shadow), no blur. Before, a
    // Clear screen's bar blurred, a Tinted one's was near-black whatever the Darkness, a Frosted one's a solid gray.
    if (look === 'clear' || look === 'tinted' || look === 'frosted') return 'surface';
    return 'blur';
  }

  // THE BAR WEARS THE PRE-RENDERED PICTURE (hk-glass.js pin) whenever the page's glass is pictured -- Blur or Bright
  // Pre-rendered, or Clear / Each Card with Bars & Side Pane Pre-rendered (hkGlass.pictured: their blur_pre or
  // bright_pre twin) -- for a bar of either blur: its own Bright Glass on a Clear screen too. Before (2026-11-22, the
  // owner: "it doesn't look like the Bright Glass navbar supports pre-rendered? I see leaves behind it moving in real
  // time") only Blur on blur_pre and Bright on bright_pre pinned, so a Bright Glass bar on Clear blurred live.
  // THE BAR'S DIM as a background layer: 'glass' (or unset) Bright Glass's Dim, a number its own percent
  function barShade(dim) {
    if (dim === 'glass' || dim === null || dim === undefined || dim === '') return 'var(--hk-bright-shade,linear-gradient(transparent,transparent))';
    var n = Math.max(0, Math.min(60, Number(dim) || 0)) / 100;
    return n > 0 ? 'linear-gradient(rgba(0,0,0,' + n + '),rgba(0,0,0,' + n + '))' : 'linear-gradient(transparent,transparent)';
  }
  function pinFor(mat, look) {
    return /_pre$/.test(look || '') && (mat === 'blur' || mat === 'bright') ? mat : null;
  }

  // A PAGE SWIPE'S HIGHLIGHT (2026-10-30, hk-pageswipe.js): the box `k` of
  // the way from the tab you are on (a) to the one the swipe is taking you
  // to (b) -- along a bar or down a rail alike -- and what puts the
  // highlight there from a's own box (follow()): the offsets slide() reads
  function between(a, b, k) {
    k = Math.max(0, Math.min(1, +k || 0));
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, w: a.w + (b.w - a.w) * k, h: a.h + (b.h - a.h) * k, pos: a.pos };
  }
  function offsetsOf(box, home) {
    return { hx: box.x - home.x, hy: box.y - home.y, sx: box.w / (home.w || 1), sy: box.h / (home.h || 1) };
  }

  window.hkTabBar = { version: '1.0.0', _: { between: between, offsetsOf: offsetsOf, fit: fit, parts: parts, scrollStep: scrollStep, material: material, pinFor: pinFor, barShade: barShade,
                                             plateFits: plateFits, roomsMode: roomsMode, roomsOf: roomsOf, moreOf: moreOf, phoneSet: phoneSet, railFit: railFit, position: position, room: room,
                                               scrollOf: scrollOf,
                                             stripSide: stripSide, stripFit: stripFit,
                                             SIZES: { TAB_MIN_W: TAB_MIN_W, TAB_MAX_W: TAB_MAX_W, MAX_TABS: MAX_TABS,
                                                      GUTTER: GUTTER, GAP: GAP, ROUND: ROUND, PAD: PAD, RAIL_PAD: RAIL_PAD,
                                                      RAIL_GAP: RAIL_GAP, SIZE_STEP: SIZE_STEP, GAP_RATIO: GAP_RATIO,
                                                      RAIL_TAB: RAIL_TAB, STRIP_MIN: STRIP_MIN, STRIP_RESERVE: STRIP_RESERVE,
                                                      STRIP_EDGE: STRIP_EDGE, STRIP_FOOT: STRIP_FOOT, STRIP_TAB: STRIP_TAB },
                                             gapsOf: gapsOf,
                                             barH: barH, railW: railW } };

  function whenReady(fn) {
    var done = false;
    function go() {
      if (done) return;
      var C = window.hkCards;
      if (!C || !C.menu || typeof C.menu.board !== 'function' || !window.hkMenu || !window.hkMenu._) return;
      done = true;
      fn(C);
    }
    go();
    if (!done) {
      window.addEventListener('hk-cards-ready', go);
      window.addEventListener('hk-module-ready', go);
    }
  }

  whenReady(function (C) {
    var M = C.menu, H = window.hkMenu._;
    var EASE = 'cubic-bezier(.32,.72,0,1)';
    // the highlight's slide: a touch past and back, as a UIKit spring
    var SPRING = 'cubic-bezier(.34,1.24,.42,1)';
    // THE PAGE'S EDGES, for the bar, its sheets and a rail: past Home
    // Assistant's sidebar and a Now Playing pane (hk-menu.js, hk-popup.js),
    // and never under a side safe area -- a phone turned with its Dynamic
    // Island at the side, the iPhone Duo's strip (2026-10-30; hk-base.js SAFE)
    var EDGE_L = 'max(var(--hk-content-left,0px) + var(--hk-pane-l,0px), var(--hk-safe-left,env(safe-area-inset-left,0px)))';
    var EDGE_R = 'max(var(--hk-pane-r,0px), var(--hk-safe-right,env(safe-area-inset-right,0px)))';
    var CSS = [
      ':host{all:initial;--bh:' + BAR_H + 'px;--ti:24px;--ci:26px;--tf:10.5px}',
      // the gaps' unit (gapsOf): the thickness / GAP_RATIO -- 4 px on a 60 px bar
      ':host{--g:calc(var(--bh) / ' + GAP_RATIO + ')}',
      ':host([data-size="small"]){--ti:22px;--ci:24px;--tf:10px}',
      ':host([data-size="large"]){--ti:26px;--ci:28px;--tf:11.5px}',
      // ...but a phone's names stay Medium's: its bar is already the
      // screen's width, so larger names would only be cut shorter
      ':host([data-size="large"]:not([data-wide])){--tf:10.5px}',
      ':host([data-wide]){--bh:' + BAR_H_WIDE + 'px}',
      // ICONS ONLY: the icons a step larger in the slimmer bar (the names
      // go at the end of the sheet, after the rail's own rule for them)
      ':host([data-icons]){--ti:26px}',
      ':host([data-icons][data-size="small"]){--ti:24px}',
      ':host([data-icons][data-size="large"]){--ti:28px}',
      '.root{position:fixed;left:0;top:0;width:0;height:0;z-index:6;',
      // the dashboard's font (hk-base.js FONT_ROOT), as the menu's
      '  ' + window.hkCards.FONT_ROOT + ';',
      '  -webkit-font-smoothing:antialiased;color:' + window.hkCards.v('ink') + ';-webkit-tap-highlight-color:transparent}',
      // THE ROW: the pill and the Rooms button, over the dashboard (past Home
      // Assistant's sidebar), clear of an iPhone's home indicator
      '.row{position:fixed;left:calc(' + EDGE_L + ' + ' + GUTTER + 'px);right:calc(' + GUTTER + 'px + ' + EDGE_R + ');',
      '  bottom:' + LIFT_CSS + ';display:none;justify-content:center;',
      // (left and right too: the Side Pane coming or going moves the page's edge, and the bar glides to its new middle
      // rather than jumping there -- 2026-11-01, the owner, swiping between pages: "jarring is always the issue")
      // (...and with the finger, during a swipe between pages -- hk-sidepane.js FOLLOW -- which writes the row's
      // `translate` and, through glide() below, its transition, on the row itself: as custom properties on the bar
      // every tab inherited them and was styled again, 12-16 ms a frame of a swipe on the Kitchen's tablet)
      '  align-items:center;gap:' + GAP + 'px;pointer-events:none;transition:translate 0s,transform .34s ' + EASE + ',bottom .3s ' + EASE +
        ',left .34s ' + EASE + ',right .34s ' + EASE + '}',
      '.root.on .row{display:flex}',
      '.root.gone .row{transform:translateY(calc(100% + 8px + ' + LIFT_CSS + '))}',
      '.root.small .row{justify-content:space-between}',
      // THE MATERIAL (material()): one blur, a milky plate, or a near-solid tint
      '.g{pointer-events:auto;box-sizing:border-box;border:1px solid rgba(255,255,255,0.14);',
      '  box-shadow:0 8px 28px rgba(0,0,0,0.30),inset 0 1px 0 rgba(255,255,255,0.10)}',
      // (Bright Glass's inside on the Blur bar, 2026-11-22, the owner, of a mockup -- "I was referring to how the inside
      // of the tab/nav bar looks, and how the highlight looks too" ... "C": its white wash over a light tint, under the
      // Blur bar's own 24 px blur and soft edge; the highlight below. Was a dark 0.52 plate.)
      '.blur .g{background:var(--bar-shade,linear-gradient(transparent,transparent)),linear-gradient(150deg,rgba(255,255,255,0.24),rgba(255,255,255,0.10)),rgba(14,18,30,0.30);',
      '  -webkit-backdrop-filter:blur(24px) saturate(1.6);backdrop-filter:blur(24px) saturate(1.6)}',
      ':host([data-pre-blur]) .blur :is(.pill,.roomsbtn){-webkit-backdrop-filter:var(--hk-blur-filter,blur(24px) saturate(1.6));' +
        'backdrop-filter:var(--hk-blur-filter,blur(24px) saturate(1.6))}',
      '.frosted .g{background:var(--bar-shade,linear-gradient(transparent,transparent)),rgba(62,64,74,0.95)}',
      '.tinted .g{background:var(--bar-shade,linear-gradient(transparent,transparent)),rgba(24,24,28,0.93)}',
      // (THE SCREEN'S SURFACE and CLEAR, material() above: Same as Screen's on Clear, Tinted and Frosted, and Clear's own)
      '.surface .g{background:var(--bar-shade,linear-gradient(transparent,transparent)),var(--hk-glass-plate,' + window.hkCards.v('glass-bg') + ');border:var(--hk-look-edge,' +
        window.hkCards.v('glass-border') + ');' +
        'box-shadow:var(--hk-look-shadow,' + window.hkCards.v('glass-shadow-pill') + ')}',
      '.clearg .g{background:var(--bar-shade,linear-gradient(transparent,transparent)),' + window.hkCards.v('glass-bg') + ';border:' + window.hkCards.v('glass-border') + ';box-shadow:' +
        window.hkCards.v('glass-shadow-pill') + '}',
      // BRIGHT GLASS (2026-10-30, DESIGN.md "Bright Glass"): a white wash over
      // the look's light blur (hkCards.BLUR.bright), the rim; the page you're
      // on a white pill, its name and icon the accent's, deepened to read on
      // white. Its sheets (More, Rooms) a heavier blur under a white .22.
      // (a little darker under the wash, 2026-10-30: over a light page -- the
      // Climate page's teal -- its names were hard to read)
      // (the look's Dim over it, 2026-11-01: --hk-bright-shade, hk-settings.js brightLook)
      '.bright .g{background:var(--bar-shade,linear-gradient(transparent,transparent)),linear-gradient(150deg,rgba(255,255,255,0.24),rgba(255,255,255,0.10)),rgba(14,18,30,0.30);' +
        'border-color:transparent;',
      '  -webkit-backdrop-filter:blur(4px) saturate(1.3) brightness(1.08);backdrop-filter:blur(4px) saturate(1.3) brightness(1.08);',
      '  box-shadow:inset 0 0 0 1.5px rgba(255,255,255,0.22),inset 0 1.5px 0 rgba(255,255,255,0.30),0 10px 30px rgba(0,0,0,0.18)}',
      // (...the Blur bar's page too, 2026-11-22: a white pill, its icon the accent's deepened; its sheets keep theirs)
      '.bright .tab.here::before,.bright .it.here,:is(.blur,.surface,.clearg) .tab.here::before{background:rgba(255,255,255,0.92)}',
      '.bright .tab.here,.bright .cur,.bright .roomsbtn.here,.bright .it.here span,.bright .it.here hk-icon,:is(.blur,.surface,.clearg) :is(.tab.here,.cur,.roomsbtn.here){color:color-mix(in srgb,' +
        window.hkCards.v('accent') + ' 64%,#000)}',
      '.bright .tab,.bright .roomsbtn,.bright .backbtn,:is(.blur,.surface,.clearg) :is(.tab,.roomsbtn,.backbtn){text-shadow:0 1px 2px rgba(0,0,0,0.30)}',
      '.bright .tab.here,:is(.blur,.surface,.clearg) .tab.here{text-shadow:none}',
      // THE PILL
      // TAB_GAP between tabs: two highlights side by side (the page you are
      // on, the one under the pointer) never touch
      '.pill{position:relative;display:flex;align-items:stretch;gap:var(--g);height:var(--bh);padding:calc(var(--g) - 1px);',
      '  border-radius:calc(var(--bh) / 2);width:var(--pill-w,auto);max-width:100%;overflow:hidden;',
      // a swipe on the bar is not the page's: it scrolled the page under it,
      // and Safari on an iPad then hid its own toolbar (2026-10-27)
      '  touch-action:none;transition:width .34s ' + EASE + '}',
      '.hk-swipe-glass{position:absolute;inset:0;border-radius:inherit;pointer-events:none}',
      '.tab{position:relative;z-index:0;flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;',
      // 10 px in from each side: the capsule's round ends curve ~9 px in at
      // the label's foot, so a long name's ellipsis stays inside it
      '  border:0;margin:0;padding:0 10px;border-radius:calc(var(--bh) / 2 - var(--g) + 1px);background:none;color:rgba(255,255,255,0.94);',
      '  font:inherit;font-size:var(--tf);font-weight:600;letter-spacing:0;cursor:pointer;transition:color .2s ease,background-color .2s ease,opacity .2s ease}',
      '.tab hk-icon{--mdc-icon-size:var(--ti);width:var(--ti);height:var(--ti);display:flex}',
      '.tab span{max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      // THE PAGE YOU ARE ON: its capsule reaches WIDEN px past the tab on each
      // side, into the gaps, as Apple Music's does -- nothing else ever
      // lights up beside it (no hover), so it has the room. The end tabs
      // reach inward only, staying inside the bar.
      '.tab.here{color:' + window.hkCards.v('accent') + '}',
      '.tab.here::before{content:"";position:absolute;z-index:-1;top:0;bottom:0;left:calc(var(--g) * -1.25);right:calc(var(--g) * -1.25);',
      '  border-radius:inherit;background:rgba(255,255,255,0.16);',
      // IT SLIDES TO THE NEW PAGE (2026-10-09, as iOS's does): slide() starts
      // it where the last page's was (--hx/--hy, --sx/--sy), then lets go --
      // a short spring along the bar, or down the rail
      '  transform-origin:0 0;transform:translate(var(--hx,0px),var(--hy,0px)) scale(var(--sx,1),var(--sy,1));',
      // (a layer of its own: under a page swipe it is moved with the finger every frame, and without one each move
      // was the whole bar drawn again -- its glass, every glyph -- 12-15 ms a frame on the Kitchen's tablet, 2026-11-14)
      '  will-change:transform;',
      '  transition:transform .46s ' + SPRING + '}',
      '.tab.here.slide-from::before{transition:none}',
      // a page swipe's landing: the spring at DUR.spring (DESIGN.md, "A page swipe"). On the pill, not the host: the
      // host's every element (More's and the rooms' lists with it) was styled again as the landing set these and again
      // as it took them off, 30 ms each on the Kitchen tablet (2026-12-04)
      '.pill[data-landing] .tab.here::before{transition-duration:var(--hk-swipe-ms,.42s);transition-timing-function:var(--hk-swipe-ease,' + SPRING + ')}',
      '.cur + .tab.here::before{left:0}',
      '.tab.here:last-child::before{right:0}',
      '.root.tight .tab.here::before{display:none}',
      '.tab:focus-visible,.roomsbtn:focus-visible,.backbtn:focus-visible,.cur:focus-visible,.it:focus-visible{outline:2px solid rgba(255,255,255,0.7);outline-offset:-2px}',
      // FOLDED (shrink): one round button with the current page's icon
      '.cur{position:relative;display:none;flex:1;align-items:center;justify-content:center;border:0;padding:0;margin:0;background:none;',
      '  color:' + window.hkCards.v('accent') + ';cursor:pointer;border-radius:50%;transition:color .2s ease}',
      '.cur hk-icon{--mdc-icon-size:var(--ci);width:var(--ci);height:var(--ci);display:flex}',
      '.root.small .pill{width:calc(var(--bh) - 6px);height:calc(var(--bh) - 6px);border-radius:50%}',
      '.root.small .tab{display:none}',
      '.root.small .cur{display:flex}',
      // THE ROOMS BUTTON
      '.roomsbtn{position:relative;flex:none;width:var(--bh);height:var(--bh);border-radius:50%;display:none;align-items:center;',
      '  justify-content:center;padding:0;margin:0;color:rgba(255,255,255,0.94);cursor:pointer;',
      '  transition:width .34s ' + EASE + ',height .34s ' + EASE + ',color .2s ease}',
      '.root.hasrooms .roomsbtn{display:flex}',
      '.roomsbtn hk-icon{position:relative;--mdc-icon-size:var(--ci);width:var(--ci);height:var(--ci);display:flex}',
      '.roomsbtn.here,.roomsbtn[aria-expanded="true"]{color:' + window.hkCards.v('accent') + '}',
      '.root.small .roomsbtn{width:calc(var(--bh) - 6px);height:calc(var(--bh) - 6px)}',
      // THE BACK BUTTON, HELD UPRIGHT (2026-11-29, the owner's mockup: "read at the top, touch at the bottom"): the page's
      // Back at the bar's left end, as the Rooms button is at its right; kept (unseen) on Home, so the bar never shifts
      '.backbtn{position:relative;flex:none;width:var(--bh);height:var(--bh);border-radius:50%;display:none;align-items:center;',
      '  justify-content:center;padding:0;margin:0;color:rgba(255,255,255,0.94);cursor:pointer;',
      '  transition:width .34s ' + EASE + ',height .34s ' + EASE + '}',
      '.root.hasback .backbtn{display:flex}',
      // (on Home, where it would go nowhere: gone, the bar centered -- 2026-11-29, the owner: "the nav bar doesn't center on the main
      // page ... It's in permanent position for the back arrow". The tabs are counted with its room on every page, so they stay)
      '.root.hasback .backbtn.home{display:none}',
      '.backbtn svg{width:calc(var(--ci) - 2px);height:calc(var(--ci) - 2px);fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}',
      '.root.small .backbtn{width:calc(var(--bh) - 6px);height:calc(var(--bh) - 6px)}',
      '.tab:active,.roomsbtn:active,.backbtn:active,.cur:active{filter:brightness(1.25)}',
      // THE SHEETS (More, Rooms): above the bar, the page still showing
      '.scrim{position:fixed;inset:0;display:none;pointer-events:auto}',
      '.root.sheeted .scrim{display:block}',
      '.sheet{position:fixed;left:calc(' + EDGE_L + ' + ' + GUTTER + 'px);right:calc(' + GUTTER + 'px + ' + EDGE_R + ');margin:0 auto;',
      '  bottom:calc(var(--bh) + 10px + ' + LIFT_CSS + ');max-width:var(--sheet-w,860px);box-sizing:border-box;',
      // ...as tall as it needs, but always leaving TOP_GAP of the page above
      // it to tap out on
      '  max-height:calc(var(--hk-vh,100dvh) - var(--bh) - ' + (10 + TOP_GAP) + 'px - ' + LIFT_CSS + ' - env(safe-area-inset-top,0px));',
      '  display:flex;flex-direction:column;overflow:hidden;',
      '  border-radius:28px;padding:16px 12px 0;opacity:0;transform:translateY(16px) scale(.98);pointer-events:none;',
      '  transition:opacity .22s ease,transform .3s ' + EASE + ',visibility 0s linear .3s;visibility:hidden}',
      // ONLY THE LIST SCROLLS, in a frame with the sheet's shadows at both
      // ends (hk-base.js edgeCss); the title stays
      '.body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;',
      '  scrollbar-width:none;padding:2px 0 16px}',
      '.body::-webkit-scrollbar{display:none}',
      '.sheet.open{opacity:1;transform:none;pointer-events:auto;visibility:visible;transition:opacity .22s ease,transform .3s ' + EASE + '}',
      // THE BAR GROWS INTO MORE (2026-10-06): with no Rooms button the bar and
      // More are one piece -- the bar widens to More's width and squares its
      // top, More stands on it and is uncovered upward from it (a clip, so
      // nothing is laid out again per frame), its content fading in after
      '.root.joined .sheet{bottom:calc(var(--bh) - 1px + ' + LIFT_CSS + ');border-radius:28px 28px 0 0;border-bottom:0;',
      // THE CLIP CARRIES THE SHEET'S ROUND CORNERS: a plain inset() is a
      // square clip, and Chrome then draws the frosted backdrop to its square
      // corners, outside the border-radius (2026-10-06)
      '  opacity:1;transform:none;clip-path:inset(100% var(--bar-gap,0px) 0 var(--bar-gap,0px) round 28px 28px 0 0);',
      '  transition:clip-path .4s ' + EASE + ',visibility 0s linear .4s}',
      '.root.joined .sheet.open{clip-path:inset(0 0 0 0 round 28px 28px 0 0);transition:clip-path .42s ' + EASE + '}',
      // (Back at the bar's left, held upright: the row centers Back and the bar together, so the bar's middle is half Back and
      // the gap right of the row's -- More and Rooms over the bar, not the row: 2026-11-29, the owner: "the pop out menu doesn't
      // follow the navbar when it moves to the right to make room for the back arrow")
      '.root.hasback.backshown .sheet{translate:calc((var(--bh) + ' + GAP + 'px) / 2) 0}',
      '.root.hasback.backshown.small .sheet{translate:calc((var(--bh) - 6px + ' + GAP + 'px) / 2) 0}',
      // the content is there from the start, uncovered as the shape opens
      // (a fade after the clip read as an empty slab, then a pop-in)
      '.root.joined.sheeted .pill{border-radius:0 0 calc(var(--bh) / 2) calc(var(--bh) / 2);border-top-color:transparent;',
      '  box-shadow:0 12px 24px -8px rgba(0,0,0,0.30)}',
      '.root.joined .pill{transition:width .42s ' + EASE + ',border-radius .3s ' + EASE + '}',
      '.root.joined.sheeted .pill{width:var(--pill-open-w,var(--pill-w,auto))}',
      // the More sheet: the overlay surface (hkCards.OVER), under a heavier blur than the bar
      '.blur .sheet.g{background:linear-gradient(145deg,rgba(255,255,255,0.10),rgba(255,255,255,0.03)),rgba(28,28,32,0.52);',
      '  -webkit-backdrop-filter:blur(34px) saturate(1.9);backdrop-filter:blur(34px) saturate(1.9)}',  // hkCards.BLUR.heavy
      // (Bright Glass's sheet plate, hk-settings.js BRIGHT.sheet: a deep tint under a sheen, so white names
      // and the icons' circles read over a bright wallpaper; and the page behind dimmed while one is open)
      // (the surface's and Clear's sheets, 2026-11-22: a see-through plate can't be read over the page -- the look's
      // floating plate where it has one, Tinted's solid with no blur, else the Blur sheet's)
      ':is(.surface,.clearg) .sheet.g{background:var(--hk-float-plate,linear-gradient(145deg,rgba(255,255,255,0.10),rgba(255,255,255,0.03)),rgba(28,28,32,0.52));' +
        'border-color:rgba(255,255,255,0.14);box-shadow:0 8px 28px rgba(0,0,0,0.30);-webkit-backdrop-filter:var(--hk-float-backdrop,blur(34px) saturate(1.9));' +
        'backdrop-filter:var(--hk-float-backdrop,blur(34px) saturate(1.9))}',
      '.bright .sheet.g{background:var(--hk-sheet-plate,rgba(14,20,38,0.55));-webkit-backdrop-filter:var(--hk-sheet-backdrop,blur(34px) saturate(1.5) brightness(0.86));',
      '  backdrop-filter:var(--hk-sheet-backdrop,blur(34px) saturate(1.5) brightness(0.86))}',
      '.root.bright.sheeted .scrim{background:rgba(6,10,22,0.22)}',
      '.bright .it span{text-shadow:0 1px 2px rgba(0,0,0,0.25)}',
      '.sheet h2{flex:none;margin:0 6px 12px;font-size:17px;font-weight:700;letter-spacing:-0.41px;color:' + window.hkCards.v('ink') + '}',
      // THE BIG GRID (2026-10-06): cells at least 84 px -- three across on a
      // phone, six on a computer -- big icons, and names on up to two lines
      // instead of cut off
      '.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:6px;align-content:start}',
      // the Rooms section in More, headed as the menu heads its sections
      '.sheet h3{margin:22px 6px 12px;font-size:15px;font-weight:600;letter-spacing:-0.24px;color:' + window.hkCards.v('ink-2') + '}',
      '.sheet h3[hidden],.grid[hidden]{display:none}',
      // MORE: the icon and its name, no plate (the Home Screen's look)
      '.it{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;min-width:0;min-height:104px;',
      '  box-sizing:border-box;padding:12px 4px 10px;border:0;margin:0;border-radius:22px;background:none;',
      '  color:' + window.hkCards.v('ink') + ';font:inherit;font-size:12px;font-weight:600;letter-spacing:-0.08px;',
      '  text-align:center;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background-color .15s ease}',
      // (the icons in the menu's own color -- Automatic's orange; only the
      // page you're on takes its page's: the side menu's rule. The user,
      // 2026-10-17: Climate turned every room and page blue.)
      '.it hk-icon{--mdc-icon-size:40px;width:40px;height:40px;flex:none;display:flex;color:var(--hk-accent-base,' + window.hkCards.v('accent') + ')}',
      '.it.here hk-icon{color:' + window.hkCards.v('accent') + '}',
      '.it span{max-width:100%;line-height:1.2;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;',
      '  overflow-wrap:anywhere}',
      // THE PAGE YOU ARE ON keeps a plate round its icon and name, as the
      // tab bar's capsule does; nothing lights up under the pointer
      '.it.here{background:rgba(255,255,255,0.16)}',
      '.it.here span{color:' + window.hkCards.v('accent') + '}',
      // APP ICONS (2026-10-31, the owner, from a mock-up of three: "App Icons,
      // Roomy, and the Rooms having their own Color"): every page and room in
      // More and on the Rooms sheet a rounded square in its colour, its glyph
      // white -- the Pages screen's icons (hkCards.iconGradient): a page in its
      // accent, a room in its tint by its place in the menu's rooms, the rest
      // grey; Calendar the day's date. They replaced More's bare glyphs and
      // the rooms' round plates (Control Center's look), so the two sheets
      // and the Pages screen look alike.
      appIconCss(APP_ICON, '') +
      // (the page you're on: its plate and its name in the highlight, as before, and a white ring round its icon)
      '.it.here .ai{box-shadow:0 0 0 3px rgba(255,255,255,0.9),0 5px 14px rgba(0,0,0,0.25)}',
      // A TABLET'S SHEET IS BIGGER (the owner: "It can be a lot bigger on the
      // tablet, as long as there is enough room around it to tap out"): up to
      // SHEET_BIG wide, SHEET_OUT clear of each side, the icons APP_ICON_BIG
      '.bigsheet .grid{grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:8px}',
      // ...AND ITS SIZE IS THE WINDOW'S (2026-11-08, the owner: "can't the pop up ... be bigger ... calculated on window size with
      // enough room to tap outside of it to close it"): a sheet of its own (not More grown from the bar) spans the window, over a
      // Side Pane too, SHEET_OUT clear of each side and BIG_TOP of the top -- the rooms in as few rows as the width allows,
      // scrolling only past that. (A bar on the left, the right or in the side strip keeps its own placement.)
      ':host(:not([data-pos=left]):not([data-pos=right]):not([data-pos=top]):not([data-strip])) .root.bigsheet:not(.joined) .sheet{' +
      '  left:max(' + SHEET_OUT + 'px, var(--hk-safe-left,env(safe-area-inset-left,0px)));right:max(' + SHEET_OUT + 'px, var(--hk-safe-right,env(safe-area-inset-right,0px)));' +
      '  max-width:none;max-height:calc(var(--hk-vh,100dvh) - var(--bh) - ' + (10 + BIG_TOP) + 'px - ' + LIFT_CSS + ' - env(safe-area-inset-top,0px))}',
      appIconCss(APP_ICON_BIG, '.bigsheet ') +
      '.bigsheet .it{min-height:132px;gap:10px;' + C.typeCss('body') + ';font-weight:600}',
      '.bigsheet .sheet{padding:22px 18px 0}.bigsheet .sheet h2{' + C.typeCss('title') + ';margin:0 8px 14px}',
      '.bigsheet .sheet h3{' + C.typeCss('headline') + '}',
      // the list (More Style: List) keeps its glyphs on their own
      '.sheet.list .ai{width:22px;height:22px;background:none!important;box-shadow:none!important;border-radius:0}',
      // ...Calendar there its glyph, as every other row's, never the icon's date (2026-10-31, the owner)
      '.sheet.list .ai.cal>i,.sheet.list .ai.cal>b{display:none}.sheet.list .ai.cal .calg{display:block}',
      '.sheet.list .it .ai hk-icon{--mdc-icon-size:22px;width:22px;height:22px;color:var(--hk-accent-base,' + window.hkCards.v('accent') + ')}',
      '.sheet.list .it.here .ai hk-icon{color:var(--hk-on-accent,#fff)}',
      '[data-sheet="rooms"] .roomgrid .it span{-webkit-line-clamp:3}',
      // ...every icon on one line across, however many lines its name takes
      // (centred, a two- or three-line name pushed its circle up, 2026-10-30)
      '.sheet:not(.list) .it{justify-content:flex-start}',
      // THE LIST (More Style: List): rows like the side menu's -- the icon
      // beside the whole name, the page you are on in the highlight colour --
      // and about a phone's width on every screen
      '.sheet.list .grid{grid-template-columns:1fr;gap:2px}',
      '.sheet.list .it{flex-direction:row;justify-content:flex-start;gap:14px;min-height:44px;padding:0 14px;border-radius:12px;',
      '  font-size:17px;font-weight:400;letter-spacing:-0.41px;text-align:left}',
      '.sheet.list .it hk-icon{--mdc-icon-size:22px;width:22px;height:22px}',
      '.sheet.list .it span{display:block;flex:1;min-width:0;white-space:nowrap;text-overflow:ellipsis}',
      '.sheet.list .it.here{background:' + window.hkCards.v('accent') + ';color:var(--hk-on-accent,#fff)}',
      '.sheet.list .it.here span,.sheet.list .it.here hk-icon{color:var(--hk-on-accent,#fff)}',
      '.it:active{filter:brightness(1.25)}',
      // ---- TAB BAR POSITION: TOP. The bottom's mirror: More hangs from the
      // bar, the bar hides upward
      ':host([data-pos="top"]) .row{top:' + TOP_CSS + ';bottom:auto}',
      ':host([data-pos="top"]) .root.gone .row{transform:translateY(calc(-100% - 8px - ' + TOP_CSS + '))}',
      ':host([data-pos="top"]) .sheet{top:calc(var(--bh) + 10px + ' + TOP_CSS + ');bottom:auto;transform:translateY(-16px) scale(.98);',
      '  max-height:calc(var(--hk-vh,100dvh) - var(--bh) - ' + (10 + TOP_GAP) + 'px - ' + TOP_CSS + ' - env(safe-area-inset-bottom,0px))}',
      ':host([data-pos="top"]) .sheet.open{transform:none}',
      ':host([data-pos="top"]) .root.joined .sheet{top:calc(var(--bh) - 1px + ' + TOP_CSS + ');border-radius:0 0 28px 28px;',
      '  border-bottom:1px solid rgba(255,255,255,0.14);border-top:0;transform:none;clip-path:inset(0 var(--bar-gap,0px) 100% var(--bar-gap,0px) round 0 0 28px 28px)}',
      ':host([data-pos="top"]) .root.joined .sheet.open{clip-path:inset(0 0 0 0 round 0 0 28px 28px)}',
      ':host([data-pos="top"]) .root.joined.sheeted .pill{border-radius:calc(var(--bh) / 2) calc(var(--bh) / 2) 0 0;',
      '  border-top-color:rgba(255,255,255,0.14);border-bottom-color:transparent;box-shadow:0 -6px 20px -8px rgba(0,0,0,0.25)}',
      // ---- LEFT / RIGHT: A RAIL the screen's height; the tabs stacked, icon
      // over name; More slides out sideways from it, as one piece
      // (its foot ends above the docked now-playing bar, which runs the
      // screen's whole width under it: hk-popup.js --hk-dock-h)
      ':host([data-pos="left"]) .row,:host([data-pos="right"]) .row{top:' + GUTTER + 'px;bottom:calc(' + GUTTER + 'px + var(--hk-dock-h, 0px));width:var(--bh);',
      '  flex-direction:column;justify-content:center;transform:none}',
      ':host([data-pos="left"]) .row{left:calc(' + EDGE_L + ' + ' + GUTTER + 'px);right:auto}',
      ':host([data-pos="right"]) .row{right:calc(' + GUTTER + 'px + ' + EDGE_R + ');left:auto}',
      // the pill hugs its tabs by top/bottom insets in its full-height column
      // (--rail-gap), and opening More takes them to 0: More and the rail
      // share one box exactly (a percentage height left Safari 4 px short)
      ':host([data-pos="left"]) .pill,:host([data-pos="right"]) .pill{position:absolute;left:0;right:0;top:var(--rail-gap,0px);',
      '  bottom:var(--rail-gap,0px);width:auto;height:auto;max-width:none;flex-direction:column;',
      '  justify-content:center;gap:calc(var(--g) * 1.5);border-radius:calc(var(--bh) / 2);padding:calc(var(--g) * 2.5) calc(var(--g) + 1px)}',
      // the highlight follows the rail's round ends: a capsule, its radius the
      // rail's less its 5 px inset (a bar's was the bar's, not the rail's)
      ':host([data-pos="left"]) .tab,:host([data-pos="right"]) .tab{flex:0 0 calc(var(--bh) - ' + (RAIL_W - RAIL_TAB) + 'px);width:100%;padding:0 4px;',
      '  border-radius:calc(var(--bh) / 2 - var(--g) - 1px)}',
      // opening More stretches the rail to More's full height, as one piece
      ':host([data-pos="left"]) .root.joined.sheeted .pill,:host([data-pos="right"]) .root.joined.sheeted .pill{top:0;bottom:0}',
      ':host([data-pos="left"]) .tab span,:host([data-pos="right"]) .tab span{white-space:normal;text-align:center;line-height:1.15;',
      '  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}',
      // ...and the page you are on: a VERTICAL pill, as the bar's is a
      // horizontal one -- taller than wide, its ends fully round
      // the bar's own rule, turned upright: the pill keeps the SAME gap from
      // the rail's edge all round -- 4 px, as the bar's capsule keeps from the
      // bar's (its border and 3 px) -- reaching into the gaps between tabs,
      // and at the ends only inward (measured: -6 leaves 4)
      ':host([data-pos="left"]) .tab.here::before,:host([data-pos="right"]) .tab.here::before{left:-2px;right:-2px;top:calc(var(--g) * -2);bottom:calc(var(--g) * -2);border-radius:38px}',
      ':host([data-pos="left"]) .cur + .tab.here::before,:host([data-pos="right"]) .cur + .tab.here::before{top:calc(var(--g) * -1.5)}',
      ':host([data-pos="left"]) .tab.here:last-child::before,:host([data-pos="right"]) .tab.here:last-child::before{bottom:calc(var(--g) * -1.5)}',
      ':host([data-pos="left"]) .roomsbtn,:host([data-pos="right"]) .roomsbtn,:host([data-pos="left"]) .backbtn,:host([data-pos="right"]) .backbtn{display:none}',
      // (More, beside the rail, ends where the rail does: above the docked bar)
      ':host([data-pos="left"]) .sheet,:host([data-pos="right"]) .sheet{top:' + GUTTER + 'px;bottom:calc(' + GUTTER + 'px + var(--hk-dock-h, 0px));max-height:none;',
      '  width:var(--sheet-w,640px);max-width:none;margin:0;border-bottom:1px solid rgba(255,255,255,0.14);transform:none}',
      ':host([data-pos="left"]) .root.joined .sheet{left:calc(' + EDGE_L + ' + var(--bh) + ' + (GUTTER - 1) + 'px);right:auto;',
      '  border-radius:0 28px 28px 0;border-left:0;clip-path:inset(var(--rail-gap,0px) 100% var(--rail-gap,0px) 0 round 0 28px 28px 0)}',
      ':host([data-pos="right"]) .root.joined .sheet{right:calc(var(--bh) + ' + EDGE_R + ' + ' + (GUTTER - 1) + 'px);left:auto;',
      '  border-radius:28px 0 0 28px;border-right:0;clip-path:inset(var(--rail-gap,0px) 0 var(--rail-gap,0px) 100% round 28px 0 0 28px)}',
      ':host([data-pos="left"]) .root.joined .sheet.open{clip-path:inset(0 0 0 0 round 0 28px 28px 0)}',
      ':host([data-pos="right"]) .root.joined .sheet.open{clip-path:inset(0 0 0 0 round 28px 0 0 28px)}',
      ':host([data-pos="left"]) .root.joined.sheeted .pill{border-radius:calc(var(--bh) / 2) 0 0 calc(var(--bh) / 2);',
      '  border-top-color:rgba(255,255,255,0.14);border-right-color:transparent}',
      ':host([data-pos="right"]) .root.joined.sheeted .pill{border-radius:0 calc(var(--bh) / 2) calc(var(--bh) / 2) 0;',
      '  border-top-color:rgba(255,255,255,0.14);border-left-color:transparent}',
      // ---- SHRINKS TO (tab_bar_fold): the small button at the bar's end --
      // a bar's right (the Rooms button, if any, swaps to the left), a
      // rail's bottom; its start (left / top) otherwise
      '.root.small.fold-end .row{flex-direction:row-reverse}',
      // a RAIL folds too: the small button at its top or bottom, centred in
      // the rail's column; Hide slides it off its own side
      ':host([data-pos="left"]) .root.small .row,:host([data-pos="right"]) .root.small .row{justify-content:flex-start;align-items:center}',
      ':host([data-pos="left"]) .root.small.fold-end .row,:host([data-pos="right"]) .root.small.fold-end .row{flex-direction:column;justify-content:flex-end}',
      ':host([data-pos="left"]) .root.small .pill,:host([data-pos="right"]) .root.small .pill{left:3px;right:3px;top:0;',
      '  bottom:calc(100% - var(--bh) + 6px);width:auto;height:auto;',
      '  padding:calc(var(--g) - 1px);border-radius:50%}',
      ':host([data-pos="left"]) .root.small.fold-end .pill,:host([data-pos="right"]) .root.small.fold-end .pill{top:calc(100% - var(--bh) + 6px);bottom:0}',
      ':host([data-pos="left"]) .pill,:host([data-pos="right"]) .pill{transition:top .42s ' + EASE + ',bottom .42s ' + EASE + ',left .34s ' + EASE + ',right .34s ' + EASE + ',border-radius .3s ' +
        EASE + '}',
      ':host([data-pos="left"]) .root.gone .row{transform:translateX(calc(-100% - ' + (GUTTER + 8) + 'px - ' + EDGE_L + '))}',
      ':host([data-pos="right"]) .root.gone .row{transform:translateX(calc(100% + ' + (GUTTER + 8) + 'px + ' + EDGE_R + '))}',
      ':host([data-pos="left"]) .row,:host([data-pos="right"]) .row{transition:transform .34s ' + EASE + '}',
      // ---- THE SIDE STRIP (stripFit): the rail in the strip, standing on
      // its foot (--strip-top / --strip-foot, worked out in build()) and
      // centred across it (--strip-x), its names a step smaller. It never
      // folds or hides: it lies over nothing. More opens beside the strip as
      // a sheet of its own (never joined: sync), from the top of the page
      // to the rail's foot -- joined, the rail would have grown up into the
      // strip's own items.
      ':host([data-strip]){--tf:10px}',
      ':host([data-strip]) .row{top:var(--strip-top,55%);bottom:var(--strip-foot,' + STRIP_FOOT + 'px)}',
      ':host([data-strip="right"]) .row{right:var(--strip-x,' + STRIP_EDGE + 'px);left:auto}',
      ':host([data-strip="left"]) .row{left:var(--strip-x,' + STRIP_EDGE + 'px);right:auto}',
      ':host([data-strip]) .tab{flex-basis:var(--strip-tab,60px)}',
      ':host([data-strip]) .sheet{top:max(' + GUTTER + 'px, calc(var(--hk-safe-top,env(safe-area-inset-top,0px)) + 8px));',
      '  bottom:var(--strip-foot,' + STRIP_FOOT + 'px);border-bottom:1px solid rgba(255,255,255,0.14)}',
      ':host([data-strip="right"]) .sheet{right:calc(var(--strip-w,84px) + 8px);left:auto;transform:translateX(16px)}',
      ':host([data-strip="left"]) .sheet{left:calc(var(--strip-w,84px) + 8px);right:auto;transform:translateX(-16px)}',
      ':host([data-strip]) .sheet.open{transform:none}',
      '@media (prefers-reduced-motion:reduce){.row,.pill,.roomsbtn,.backbtn,.sheet,.tab,.cur,.tab.here::before{transition:none}}',
      // ICONS ONLY: no names, on the bar and the rail alike
      ':host([data-icons]) .tab span{display:none}'
    ].join('\n');
    window.hkTabBar._.CSS = CSS;             // tests (test_csssnapshot)
    // EDIT MODE (hk-edit-menu.js): a tab or a page in More carried, where it
    // would land, and the page's ghost
    var EDIT_CSS = [
      '.root.editing .tab[data-p]{touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none}',
      '.root.editing .tab[data-p].lifted{z-index:3;filter:brightness(1.35);transition:none!important}',
      '.root.editing .it[data-p]{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}',
      '.root.editing .it.lifted{opacity:.35}',
      '.root.editing .it.hk-drop{box-shadow:inset 0 0 0 2px ' + window.hkCards.v('accent') + '}',
      '.root.editing .tab[data-t="more"].hk-drop{background:rgba(255,255,255,0.22)}',
      '.pill.hk-drop{box-shadow:0 0 0 2px ' + window.hkCards.v('accent') + '}',
      '.hk-ghost{position:fixed;z-index:20;display:flex;align-items:center;gap:8px;padding:9px 14px 9px 10px;border-radius:22px;',
      '  pointer-events:none;background:' + window.hkCards.OVER.solid + ';color:#fff;font:600 15px/20px -apple-system,BlinkMacSystemFont,sans-serif;',
      '  box-shadow:0 12px 32px rgba(0,0,0,0.45);white-space:nowrap}',
      '.hk-ghost hk-icon{--mdc-icon-size:22px;width:22px;height:22px;display:flex;color:' + window.hkCards.v('accent') + '}'
    ].join('\n');

    var MORE_ICON = 'mdi:dots-horizontal', ROOMS_ICON = 'mdi:view-grid';

    var S = { host: null, root: null, on: false, mode: 'full', down: 0, up: 0, sheet: null, built: '', ha: [], haPrefs: undefined,
              tabs: [], more: [], hostRows: [], rooms: [], last: new WeakMap(), view: null, viewPad: null };

    function haRoot() { return SH.overlayRoot(); }
    function esc(v) {
      return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
      });
    }
    function icon(i) { return esc(H.glyph(i)); }

    function mount() {
      if (S.host && S.host.isConnected) return true;
      var r = haRoot();
      if (!r) return false;
      S.host = document.createElement('div');
      S.host.id = 'hk-tabbar';
      var sr = S.host.attachShadow({ mode: 'open' });
      C.flatSurface(S.host, 'navigation');
      sr.innerHTML = '<style>' + CSS + EDIT_CSS + C.flatCss() + (C.edgeCss ? C.edgeCss() : '') +
        ':host([hk-flat]) .g{background:var(--hk-flat-elevated)!important;box-shadow:var(--hk-flat-elevated-shadow);border-color:var(--hk-line)}' +
        ':host([hk-flat]) .tab,:host([hk-flat]) .roomsbtn,:host([hk-flat]) .backbtn,:host([hk-flat]) .it{color:var(--hk-ink-2)}' +
        ':host([hk-flat]) .tab.here,:host([hk-flat]) .roomsbtn.here{color:var(--hk-accent)}' +
        ':host([hk-flat]) .tab.here::before{background:color-mix(in srgb,var(--hk-accent) 12%,var(--hk-flat-elevated));transform:none}' +
        '</style>' +
        '<div class="root">' +
          '<div class="scrim"></div>' +
          '<section class="sheet g" data-sheet="more" aria-label="More"><h2>More</h2><div class="hk-edge"><div class="body">' +
            '<div class="grid pages"></div><h3 class="ch" hidden>Categories</h3><div class="grid pages2" hidden></div>' +
            '<h3 class="hh" hidden>Home Assistant</h3><div class="grid hagrid" hidden></div>' +
            '<h3 class="rh" hidden>Rooms</h3><div class="grid roomgrid" hidden></div>' +
            '<h3 class="mh" hidden></h3><div class="grid mgrid" hidden></div>' +
            '<h3 class="eh" hidden>This Page</h3><div class="grid egrid" hidden></div></div></div></section>' +
          '<section class="sheet g" data-sheet="rooms" aria-label="Rooms"><h2>Rooms</h2><div class="hk-edge"><div class="body">' +
            '<div class="grid roomgrid"></div></div></div></section>' +
          '<div class="row">' +
            '<button class="backbtn g" aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4.5 L7.5 12 L15 19.5"/></svg></button>' +
            '<nav class="pill g" aria-label="Tab Bar"><button class="cur" aria-label="Show the tab bar"><hk-icon></hk-icon></button></nav>' +
            '<button class="roomsbtn g" aria-label="Rooms" aria-expanded="false"><hk-icon icon="' + icon(ROOMS_ICON) + '"></hk-icon></button>' +
          '</div>' +
        '</div>';
      S.root = sr.querySelector('.root');
      if (C.edges) C.edges(sr);
      S.pill = sr.querySelector('.pill'); S.tabHtml = null;
      S.cur = sr.querySelector('.cur');
      S.roomsBtn = sr.querySelector('.roomsbtn');
      S.backBtn = sr.querySelector('.backbtn');
      S.sheets = { more: sr.querySelector('[data-sheet="more"]'), rooms: sr.querySelector('[data-sheet="rooms"]') };
      // a sheet slid, the bar hid or the pill grew: pinned glass cut again
      S.root.addEventListener('transitionend', function (e) {
        if (e.propertyName !== 'color' && window.hkGlass && window.hkGlass.repin) window.hkGlass.repin();
      });
      sr.querySelector('.scrim').addEventListener('click', function () { closeSheet(); });
      S.cur.addEventListener('click', function (e) { e.stopPropagation(); setMode('full'); });
      S.roomsBtn.addEventListener('click', function (e) { e.stopPropagation(); toggleSheet('rooms'); });
      S.backBtn.addEventListener('click', function (e) {
        e.stopPropagation(); closeSheet();
        if (window.hkCards.goBack) window.hkCards.goBack(S.backBtn);
      });
      S.pill.addEventListener('click', onTab);
      Object.keys(S.sheets).forEach(function (k) { S.sheets[k].addEventListener('click', onSheet); });
      r.appendChild(S.host);
      return true;
    }

    // WITH A PICTURE OF THE SKY (Blur Mode Pre-rendered, hk-glass.js
    // PINNED) a blurred bar, its rooms button and its sheets wear their slice
    // of it under their own tints instead of blurring the moving sky live
    // (the Blur bar's inside is Bright Glass's wash since 2026-11-22: the same over its picture)
    var BAR_TINT =
      'var(--bar-shade,linear-gradient(transparent,transparent)),linear-gradient(150deg,rgba(255,255,255,0.24),rgba(255,255,255,0.10)),linear-gradient(rgba(14,18,30,0.30),rgba(14,18,30,0.30))';
    var SHEET_TINT = 'linear-gradient(145deg,rgba(255,255,255,0.10),rgba(255,255,255,0.03)),linear-gradient(rgba(28,28,32,0.52),rgba(28,28,32,0.52))';
    // ...AND IN BRIGHT GLASS (Pre-rendered, 2026-11-07): the bar and its rooms
    // button wear the same picture -- painted with the look's own light blur
    // (--hk-blur-filter), the bar's -- under the bar's Bright wash and Dim
    // (.bright .g above). Its sheets keep their live 34 px blur: open, they
    // lie over the page's cards, which a picture of the sky cannot show.
    var BRIGHT_TINT =
      'var(--bar-shade,linear-gradient(transparent,transparent)),linear-gradient(150deg,rgba(255,255,255,0.24),rgba(255,255,255,0.10)),linear-gradient(rgba(14,18,30,0.30),rgba(14,18,30,0.30))';
    // `mode`: 'blur' (Blur's Pre-rendered), 'bright' (Bright Glass's), or none
    function pinGlass(mode) {
      var G = window.hkGlass;
      if (!G || !G.pin) return;
      S.host.toggleAttribute('data-pre-blur', mode === 'blur');
      var bar = mode === 'bright' ? BRIGHT_TINT : mode === 'blur' ? BAR_TINT : null, sheet = mode === 'blur' ? SHEET_TINT : null;
      [[S.pill, bar], [S.roomsBtn, bar], [S.backBtn, bar], [S.sheets && S.sheets.more, sheet], [S.sheets && S.sheets.rooms, sheet]].forEach(function (p, i) {
        if (p[0]) { if (p[1]) G.pin(p[0], p[1], mode === 'blur' && i < 3); else G.unpin(p[0]); }
      });
    }

    // ------------------------------------------------------- when it shows
    function editing() {
      var p = M.panel();
      return !!(p && p.lovelace && p.lovelace.editMode);
    }
    // hk-base.js decides (menu.tabBar): the screen's Menu is Tab Bar, or its
    // narrow choice is and the side menu would fold here
    function wanted() {
      if (typeof M.tabBar !== 'function' || !M.tabBar()) return false;
      return !!M.config() && !editing();
    }

    // ---------------------------------------------------------- the list
    function model() {
      var cfg = M.config(), h = C.client(), b = M.board();
      return H.model(cfg, h && h.areas, { dash: M.dash(), order: b.menu_rooms === 'order' ? 'order' : 'az',
                                          roomOrder: b.room_order, user: h && h.user && h.user.id,
                                          categories: b.categories, top: b.menu_top, chips: b.chips,
                                          chipsRow: b.chips_row, pageOrder: H.pagePaths(b.pages, b.custom_pages),
                                          ha: false });
    }
    var CFGS = new WeakMap(), CFGN = 0;
    function cfgId(cfg) {
      if (!cfg || typeof cfg !== 'object') return 0;
      if (!CFGS.has(cfg)) CFGS.set(cfg, ++CFGN);
      return CFGS.get(cfg);
    }
    // THE RAIL'S HEIGHT: the window's, less the docked now-playing bar it
    // ends above (hk-popup.js --hk-dock-h) -- what its tabs must fit in, or
    // its ends run past the rail as the bar comes up (2026-10-10)
    function railH() {
      // (hk-popup.js dockRoom writes it on <html>'s own style, or takes it off: read there. Through getComputedStyle it
      // worked out the whole page's styles right after the bar's own write, 15-29 ms of a landing at 4x CPU, 2026-11-13)
      var de = document.documentElement, d = 0;
      try { d = parseFloat(de && de.style ? de.style.getPropertyValue('--hk-dock-h') : '') || 0; } catch (e) { d = 0; }
      return Math.max(0, (IH() || 800) - d);
    }
    // THE SIDE SAFE AREAS in px (hk-base.js safeArea), and the page's width
    // between them (EDGE_L / EDGE_R): what the bar's tabs are fitted to
    function safe() { return C.safeArea ? C.safeArea() : { top: 0, right: 0, bottom: 0, left: 0 }; }
    function pageW(sa) {
      sa = sa || safe();
      // Fit once for the narrowest page beside a Home-only pane. The row's actual edges still move with the pane;
      // only the pill's fit stays put, so landing doesn't trigger another width animation or replace its tabs.
      var P = window.hkSidePane, room = P && P.navigationRoom ? P.navigationRoom() : null;
      var left = leftOf(), right = paneR();
      if (room) {
        if (room.side === 'left') left = Math.max(left, leftOf0() + room.width);
        else right = Math.max(right, room.width);
      }
      return Math.max(0, (IW() || 0) - Math.max(left, sa.left) - Math.max(right, sa.right));
    }
    // THE STRIP HERE (stripSide), for stripFit -- null without one, or with
    // Use the Side Strip off
    function stripNow(b) {
      if ((b || {}).tab_bar_strip === false) return null;
      var sa = safe(), side = stripSide(sa.left, sa.right);
      if (!side) return null;
      return { side: side, inset: Math.round(side === 'right' ? sa.right : sa.left), width: IW() || 0,
               height: IH() || 0, bottom: Math.round(sa.bottom), dock: Math.round((IH() || 0) - railH()) };
    }
    function listKey(width) {
      var h = C.client(), side = H.sidebarSource(), b = M.board();
      return [M.dash(), cfgId(M.config()), width, railH(),
              C.upright && C.upright() ? 'up' : '', JSON.stringify(stripNow(b)), b.ha_place, b.tab_bar_pos, b.tab_bar_rooms, b.tab_bar_rooms_phone, phoneAt(), phoneSet(), b.tab_bar_more,
        b.tab_bar_more_phone, b.tab_bar_size, b.tab_bar_labels, b.tab_bar_tabs, b.tab_bar_tabs_rail, b.tab_bar_tabs_phone, b.ha_row, JSON.stringify(S.haPrefs || null),
              h && h.user && h.user.is_admin, H.hostItems().map(function (x) { return x.title + x.href; }).join(','),
              H.editKey ? H.editKey(h) : '', arranging() ? 'ed' : '', !!(window.hkEdit && window.hkEdit.editAny && window.hkEdit.editAny(h)), side && side.panels ? Object.keys(side.panels).join(',') :
                '', H.haKey ? H.haKey() : '', b.menu_rooms, JSON.stringify(b.room_order),
              JSON.stringify(b.categories), JSON.stringify(b.menu_top || []), JSON.stringify(b.pages || []),
              JSON.stringify(b.chips || []), b.chips_row, h && h.user && h.user.id,
              JSON.stringify(h && h.areas ? Object.keys(h.areas).map(function (k) {
                return k + ':' + h.areas[k].name + ':' + (h.areas[k].icon || '');
              }) : [])].join('|');
    }
    function build() {
      var b = M.board(), m = model();
      var width = pageW();
      // a phone, by its screen as well as its width: a phone held
      // sideways keeps a phone's bar and fit -- and its rail, when the
      // screen puts the bar at a side (position: by the width)
      var ph = phoneAt();
      var pos = position(b.tab_bar_pos, IW() || 1280, ph), rail = pos === 'left' || pos === 'right';
      var rm = m.rooms.length ? roomsOf(b) : 'off';
      if (rail && rm === 'button') rm = 'more';      // a rail has no room for a second button
      var roomsOn = rm === 'button';
      // BACK IN THE BAR on a screen held upright (hkCards.upright), never on a phone, a rail or a strip -- room for it on
      // every page, Home too, so the tabs fit the same everywhere
      var backOn = !rail && !ph && !!(C.upright && C.upright());
      // THE HOME ASSISTANT SECTION, between the pages and the rooms (the
      // screen's Menu -> Home Assistant
      // Section), the side menu's own list (hkMenu._.haItems) as it shows
      // folded: Integrations, Automations, Settings, Notifications, Show
      // Menu (Home Assistant's whole sidebar, for the rest) and Profile
      // the host's sidebar (hkShell.sidebarData(), through hkMenu._.sidebarSource)
      S.ha = b.ha_row ? (H.haList ? H.haList(S.haPrefs, { moreOpen: false, sidebarShown: false }) : [])
        .filter(function (it) { return it.kind !== 'more'; }) : [];
      if (b.ha_row && S.haPrefs === undefined) loadPrefs();
      // THE HOST'S OWN PAGES (a host's settings; none in Home Assistant): the side menu's host section
      // (hkMenu._.hostItems), at the end of More, under the host's own name for it
      S.hostRows = H.hostItems ? H.hostItems() : [];
      // EDIT PAGE (hk-edit.js): More's last row, on a page with something to
      // arrange. More itself is there for an editor on EVERY page
      // (hkEdit.editAny), so the bar's tabs do not change from page to page.
      S.edit = H.editItems ? H.editItems(C.client()) : [];
      var mayEdit = !!(window.hkEdit && window.hkEdit.editAny && window.hkEdit.editAny(C.client()));
      var tabs = [m.home, m.pages].concat(m.categories).filter(Boolean);
      var sz = b.tab_bar_size;
      var more0 = rm === 'more' || S.ha.length > 0 || S.hostRows.length > 0 || mayEdit;
      var f = rail ? railFit(tabs.length, m.top.length, railH(), more0, b.tab_bar_tabs_rail, sz)
                   : fit(tabs.length, m.top.length, width, (roomsOn ? 1 : 0) + (backOn ? 1 : 0), more0, b.tab_bar_tabs, sz, ph, b.tab_bar_tabs_phone);
      // IN A SIDE STRIP (stripFit): the tabs the bar would show here, or
      // fewer, down a rail in the strip -- the bar's own place where it
      // can't hold Home and More
      var st = stripNow(b), sf = null;
      if (st) {
        var fb = fit(tabs.length, m.top.length, width, false, rm !== 'off' || more0, b.tab_bar_tabs, sz, ph, b.tab_bar_tabs_phone);
        sf = stripFit(tabs.length, m.top.length, st, rm !== 'off' || more0, fb.shown + (fb.more ? 1 : 0), sz);
      }
      if (sf) {
        pos = st.side; rail = true;
        if (rm === 'button') rm = 'more';
        roomsOn = false; backOn = false;
        f = sf;
      }
      S.strip = sf ? { side: st.side, inset: st.inset, width: sf.width, tab: sf.tab, top: sf.top, foot: sf.foot, x: sf.x } : null;
      S.pos = pos;
      if (S.posWas !== pos && S.mode !== 'full') setMode('full');
      S.posWas = pos;
      // Start Small switched on or off (or first drawn): rest there
      var r = rest();
      if (S.restWas !== r) { S.restWas = r; setMode(r); }
      var p = parts(m, f);
      S.tabs = p.tabs; S.more = p.more; S.rooms = rm === 'off' ? [] : p.rooms; S.roomsMode = rm;
      var html = '', ed = arranging();
      S.editing = ed;
      p.tabs.forEach(function (it, i) {
        // (its name as its label too: Icons Only hides the name it shows;
        // in Edit mode a page's tab says which page it is, to be dragged)
        // (Home and the Pages screen stay where they are: no handle)
        html += '<button class="tab" data-t="' + i + '"' + (ed && i > 0 && it.kind !== 'pages' ? ' data-p="' + esc(viewPath(it)) + '"' : '') +
          ' aria-label="' + esc(it.title) + '"><hk-icon icon="' + icon(it.icon) + '"></hk-icon><span>' +
          esc(it.title) + '</span></button>';
      });
      if (f.more) {
        html += '<button class="tab" data-t="more" aria-label="More" aria-expanded="false"><hk-icon icon="' + icon(MORE_ICON) +
          '"></hk-icon><span>More</span></button>';
      }
      // THE SAME TABS ARE KEPT, not drawn again: a module arriving on a new
      // page (hk-module-ready) asks for a rebuild, and new buttons would cut
      // the highlight's slide short and flash the icons (2026-10-09)
      if (html !== S.tabHtml) {
        S.pill.querySelectorAll('.tab').forEach(function (x) { x.remove(); });
        S.pill.insertAdjacentHTML('beforeend', html);
        S.tabHtml = html;
      }
      // ONE WIDTH FOR THE BAR AND MORE (joined, no Rooms button): the wider
      // of the two -- More's (860 px of icons, 420 of list) or what the tabs
      // need -- within the screen, so opening More never widens anything
      // More Style: a phone's own, else the tablet's (moreOf)
      var list = moreOf(b) === 'list', big = !list && Math.min(width, IH() || width) >= SHEET_TABLET;
      var sheetW = list ? 420 : big ? Math.min(SHEET_BIG, width - 2 * SHEET_OUT) : 860;
      S.big = big;
      // (less the Back button's room, beside it: More grows from the pill, never under Back)
      var joinW = Math.min(Math.max(0, width - 2 * GUTTER - (backOn ? barH(width, sz, ph) + GAP : 0)), Math.max(f.width, sheetW));
      // a rail's More slides out beside it: 380 px as a list, 640 as icons
      if (rail) joinW = Math.min(Math.max(0, width - 2 * GUTTER - railW(sz) - 16), list ? 380 : 640);
      // (beside a strip: the page's width, the strip already out of it)
      if (S.strip) joinW = Math.min(Math.max(0, width - 2 * GUTTER), list ? 380 : 640);
      // HUG AND GROW (2026-10-06): at rest the bar is as wide as its tabs (a
      // rail as tall as them); opening More grows it to More's size in the
      // same motion, so they meet as one shape
      S.pill.style.setProperty('--pill-w', f.width + 'px');
      // (a rail grows in height only: it keeps its own width)
      S.pill.style.setProperty('--pill-open-w', (S.strip ? f.width : rail ? railW(sz) : roomsOn ? f.width : joinW) + 'px');
      // ONE SHAPE GROWING: More's clip starts exactly where the bar is --
      // a bar's width inside More's (--bar-gap each side), a rail's height
      // inside the screen's (--rail-gap above and below) -- and opens with it
      // (not rounded: the rail is exactly its tabs and gaps tall, so the
      // highlight's gap at its ends is the same as at its sides)
      var railGap = rail && f.height && !S.strip ? Math.max(0, (railH() - 2 * GUTTER - f.height) / 2) : 0;
      var barGap = !rail && !roomsOn ? Math.max(0, Math.round((joinW - f.width) / 2)) : 0;
      S.host.style.setProperty('--rail-gap', railGap + 'px');
      S.host.style.setProperty('--bar-gap', barGap + 'px');
      S.root.classList.toggle('hasrooms', roomsOn);
      S.backOn = backOn;
      S.root.classList.toggle('hasback', backOn);
      S.tight = !f.plate;
      // the pages: one grid, or -- the Home Assistant section placed above
      // Categories -- the top pages, then the section, then the rest
      var place = b.ha_place || 'rooms', split = place === 'categories' && S.ha.length && f.more ? (m.top || []).length : -1;
      var pg = S.sheets.more.querySelector('.pages'), pg2 = S.sheets.more.querySelector('.pages2');
      fill(pg, split >= 0 ? S.more.slice(0, split) : S.more, 'p');
      fill(pg2, split >= 0 ? S.more.slice(split) : [], 'p', split >= 0 ? split : 0);
      pg2.hidden = split < 0 || !S.more.slice(split).length;
      var ch = S.sheets.more.querySelector('.ch');
      ch.hidden = pg2.hidden;          // after the section, the rest headed as the side menu heads them
      var mr = S.sheets.more.querySelector('.roomgrid');
      fill(mr, rm === 'more' ? S.rooms : [], 'r');
      mr.hidden = S.sheets.more.querySelector('.rh').hidden = rm !== 'more';
      // only rooms in More: no heading
      if (rm === 'more' && !S.more.length && !S.ha.length) S.sheets.more.querySelector('.rh').hidden = true;
      pg.hidden = split >= 0 ? !split : !S.more.length;
      fill(S.sheets.rooms.querySelector('.roomgrid'), rm === 'button' ? S.rooms : [], 'r');
      var hg = S.sheets.more.querySelector('.hagrid');
      fill(hg, S.ha, 'h');
      hg.hidden = S.sheets.more.querySelector('.hh').hidden = !S.ha.length;
      var mg = S.sheets.more.querySelector('.mgrid'), mh = S.sheets.more.querySelector('.mh');
      fill(mg, S.hostRows, 'm');
      mh.textContent = S.hostRows.length ? S.hostRows[0].section || 'More' : '';
      mg.hidden = mh.hidden = !S.hostRows.length;
      var eg = S.sheets.more.querySelector('.egrid'), eh = S.sheets.more.querySelector('.eh');
      fill(eg, S.edit, 'e');
      eg.hidden = eh.hidden = !S.edit.length;
      // ...and the section where the screen puts it
      var body = S.sheets.more.querySelector('.body'), hh = S.sheets.more.querySelector('.hh');
      var rh = S.sheets.more.querySelector('.rh'), rg = S.sheets.more.querySelector('.roomgrid');
      var order = place === 'top' ? [hh, hg, pg, ch, pg2, rh, rg] : place === 'categories' ? [pg, hh, hg, ch, pg2, rh, rg]
        : place === 'bottom' ? [pg, ch, pg2, rh, rg, hh, hg] : [pg, ch, pg2, hh, hg, rh, rg];
      order.concat([mh, mg, eh, eg]).forEach(function (el) { body.appendChild(el); });
      // More Style: the list, about a phone's width; the icons, wide -- and
      // joined, exactly the bar's width
      Object.keys(S.sheets).forEach(function (k) {
        S.sheets[k].classList.toggle('list', list);
        S.sheets[k].style.setProperty('--sheet-w', (roomsOn ? sheetW : joinW) + 'px');
      });
      S.built = listKey(width);
      boxWatch();
      // EDIT MODE: the tabs and More's pages and rooms drag (hk-edit-menu.js)
      if (ed) {
        window.hkEditMenu.wireBar({ pill: S.pill, sheet: S.sheets.more, roomsSheet: S.sheets.rooms, rail: rail,
                                    visible: Math.max(0, p.tabs.filter(function (t) { return t.kind !== 'pages'; }).length - 1), root: S.root });
      }
    }
    // HK's Edit mode with the menu's lists (hk-edit-menu.js) -- not Home
    // Assistant's own edit mode (editing(), above)
    function arranging() { return !!(window.hkEditMenu && window.hkEditMenu.on()); }
    function viewPath(it) { var p = it.paths || []; return String(p[1] != null ? p[1] : p[0]); }
    // (the same list is not written again, 2026-11-14: a page with the Side Pane beside it is narrower, so every swipe
    // between it and one without built the bar again, and More's and the rooms' lists -- 62 buttons and their icons --
    // were made anew to be laid out in a landing, on the Kitchen's tablet)
    function fill(grid, items, k, at) {
      var ed = arranging() && (k === 'p' || k === 'r');
      var html = items.map(function (it, i) {
        return '<button class="it" data-k="' + k + '" data-i="' + (i + (at || 0)) + '"' +
          (ed ? ' data-p="' + esc(k === 'r' ? it.path : viewPath(it)) + '"' : '') + '>' + appIcon(it, k, i + (at || 0)) + '<span>' +
          esc(it.title) + '</span></button>';
      }).join('');
      if (grid.__hkFill === html && grid.childElementCount === items.length) return;
      grid.innerHTML = html;
      grid.__hkFill = html;
    }
    // AN ITEM'S APP ICON (the CSS's APP ICONS): a page in its accent (Home
    // and a page with none, the menu's orange), a room in its tint by its
    // place, anything else -- Home Assistant's pages, Notifications, This
    // Page's -- grey; Calendar the day's date
    function appIcon(it, k, i) {
      var A = C.ACCENTS || {}, hex = '#8e8e93', kind = '';
      if (k === 'r') hex = A[C.roomTint ? C.roomTint(i) : 'orange'] || hex;
      else if (k === 'p') {
        var v = viewPath(it);
        kind = (C.PAGE_OF_PATH || {})[v] || v;
        hex = (C.pageAccentHex && C.pageAccentHex(kind)) || A.orange || '#ff9f0a';
      }
      if (kind === 'calendar') {
        var now = new Date(), L = window.hkLocale, tag = L && L.tag ? L.tag() : undefined, day = '', wd = '';
        try { wd = now.toLocaleDateString(tag, { weekday: 'short' }); day = now.toLocaleDateString(tag, { day: 'numeric' }); } catch (e) { day = String(now.getDate()); }
        return '<i class="ai cal" aria-hidden="true"><i>' + esc(wd) + '</i><b>' + esc(day) + '</b><hk-icon class="calg" icon="' + icon(it.icon) + '"></hk-icon></i>';
      }
      var g = C.iconGradient ? C.iconGradient(hex) : [hex, hex];
      return '<i class="ai" style="background:linear-gradient(180deg,' + g[0] + ',' + g[1] + ')"><hk-icon icon="' + icon(it.icon) + '"></hk-icon></i>';
    }
    // the Now Playing pane's width on the right (hk-popup.js, on <html>'s
    // own style); on the left it is in leftOf
    function paneR() {
      var n = parseFloat(document.documentElement.style.getPropertyValue('--hk-pane-r'));
      return n > 0 ? n : 0;
    }
    function leftOf() {
      var pl = parseFloat(document.documentElement.style.getPropertyValue('--hk-pane-l'));
      return leftOf0() + (pl > 0 ? pl : 0);
    }
    function leftOf0() {
      // (hk-menu.js writes it on <html>'s own style: read there first. Through getComputedStyle it worked out the whole
      // document's styles each time, ~10-14 ms of a page swipe's landing at 4x CPU, 2026-11-07)
      var de = document.documentElement, own = de && de.style ? de.style.getPropertyValue('--hk-content-left') : '';
      // (...and what it wrote is the answer, 0 included -- no menu docked: read as "not known", the panel was measured
      // after every write, twice in each landing, 15 ms each at 4x CPU, 2026-11-13)
      if (own) return Math.max(0, parseFloat(own) || 0);
      var v = 0;
      try { v = parseFloat(getComputedStyle(de).getPropertyValue('--hk-content-left')) || 0; } catch (e) { v = 0; }
      if (!v) {
        var p = M.panel(), r = p && p.getBoundingClientRect ? p.getBoundingClientRect() : null;
        v = r ? Math.max(0, r.left) : 0;
      }
      return v;
    }

    // ------------------------------------------------- the current page
    // THE HIGHLIGHT GLIDES from the page you were on to the one you are on:
    // the new tab's capsule starts over the old one's box (relative to the
    // bar, so a re-drawn bar still knows where it was) and eases home. Not
    // while folded, nor where the tabs are too narrow for a capsule.
    function slide(el, from, to) {
      if (!from || !to || from.pos !== to.pos || S.mode !== 'full' || S.tight) return;
      if (from.ink) {
        var css = getComputedStyle(el, '::before');
        to = { x: to.x + (parseFloat(css.left) || 0), y: to.y + (parseFloat(css.top) || 0),
               w: parseFloat(css.width) || to.w, h: parseFloat(css.height) || to.h, pos: to.pos };
      }
      if (Math.abs(from.x - to.x) < 1 && Math.abs(from.y - to.y) < 1) return;
      el.classList.add('slide-from');
      el.style.setProperty('--hx', (from.x - to.x) + 'px');
      el.style.setProperty('--hy', (from.y - to.y) + 'px');
      el.style.setProperty('--sx', String(from.w / (to.w || 1)));
      el.style.setProperty('--sy', String(from.h / (to.h || 1)));
      // that start, styled: a transition starts from the style worked out before the change, so the styles are worked
      // out here and nothing more. `offsetWidth` laid the whole page out too, in the task the finger let go in -- 28-32
      // ms of each swipe on the Kitchen tablet (2026-12-04)
      void getComputedStyle(el, '::before').opacity;
      el.classList.remove('slide-from');
      ['--hx', '--hy', '--sx', '--sy'].forEach(function (v) { el.style.removeProperty(v); });
    }
    // A TAB'S BOX IN THE PILL, measured once (2026-11-13, swipe landings on the Loft): a swipe measured the tab it
    // follows to, its landing (markHere) the same tab again, and the page change's sync a third time -- each the first
    // read after the frame's writes, a layout of the whole page each, 15 ms a swipe. A tab's place in the pill changes
    // only when the bar is built again or a tab or the pill changes size (boxWatch), or the window does; `.here` moves
    // only the highlight drawn behind it. Each caller gets its own copy (drawnBoxOf adds to it).
    var boxes = null, boxRo = null, boxMo = null;
    function boxesGone() { boxes = null; }
    function boxWatch() {
      boxesGone();
      if (!S.pill) return;
      // (Edit mode's drag puts a tab in another place without any size changing)
      if (typeof MutationObserver === 'function') {
        if (!boxMo) boxMo = new MutationObserver(boxesGone);
        boxMo.disconnect();
        boxMo.observe(S.pill, { childList: true });
      }
      if (typeof ResizeObserver !== 'function') return;
      if (!boxRo) boxRo = new ResizeObserver(boxesGone);
      boxRo.disconnect();
      boxRo.observe(S.pill);
      S.pill.querySelectorAll('.tab').forEach(function (t) { boxRo.observe(t); });
    }
    function boxOf(el) {
      var b = boxes && boxes.get(el);
      if (!b || b.pos !== S.pos) {
        var p = S.pill.getBoundingClientRect(), r = el.getBoundingClientRect();
        b = { x: r.left - p.left, y: r.top - p.top, w: r.width, h: r.height, pos: S.pos };
        // (a tab not laid out yet -- the bar hidden -- is measured again next time)
        if (r.width && typeof WeakMap === 'function') (boxes = boxes || new WeakMap()).set(el, b);
      }
      return { x: b.x, y: b.y, w: b.w, h: b.h, pos: b.pos };
    }
    // A second tab tap catches the capsule where it is, rather than where the first tap was sending it.
    // Only read on a selection change: a swipe supplies its own measured box through follow()/land().
    function drawnBoxOf(el) {
      var box = Object.assign(boxOf(el), { ink: true }), css = getComputedStyle(el, '::before'), tr = css.transform;
      box.x += parseFloat(css.left) || 0; box.y += parseFloat(css.top) || 0;
      box.w = parseFloat(css.width) || box.w; box.h = parseFloat(css.height) || box.h;
      var m = /^matrix\(([^)]+)\)$/.exec(tr || '');
      if (m) {
        var n = m[1].split(',').map(Number);
        box.x += n[4]; box.y += n[5]; box.w *= n[0]; box.h *= n[3];
      }
      return box;
    }
    function markHere(keepBox) {
      // (a page swipe landing: the page it lands on, before the address is)
      var path = S.landing || location.pathname, curIcon = null, hereEl = null;
      if (!keepBox && S.herePath && S.herePath !== path) {
        var previous = S.pill.querySelector('.tab.here');
        if (previous && S.mode === 'full' && !S.tight) S.hereBox = drawnBoxOf(previous);
      }
      S.herePath = path;
      // The highlight can arrive before navigation changes the address. Resolve its color from the same page.
      var a = M.accent && M.accent(path);
      if (a && S.host.style.getPropertyValue('--hk-accent') !== a.color) S.host.style.setProperty('--hk-accent', a.color);
      if (a && S.host.style.getPropertyValue('--hk-on-accent') !== a.on) S.host.style.setProperty('--hk-on-accent', a.on);
      if (a && S.host.style.getPropertyValue('--hk-accent-base') !== (a.base || a.color)) S.host.style.setProperty('--hk-accent-base', a.base || a.color);
      S.pill.querySelectorAll('.tab').forEach(function (el) {
        var k = el.getAttribute('data-t');
        var here = k === 'more' ? S.more.concat(S.roomsMode === 'more' ? S.rooms : [])
                                    .some(function (it) { return H.isHere(it, path); })
                                : !!S.tabs[+k] && H.isHere(S.tabs[+k], path);
        el.classList.toggle('here', here);
        if (here) { el.setAttribute('aria-current', 'page'); curIcon = k === 'more' ? MORE_ICON : S.tabs[+k].icon; hereEl = el; }
        else el.removeAttribute('aria-current');
      });
      var box = hereEl && S.on ? boxOf(hereEl) : null;
      if (box && S.hereBox) slide(hereEl, S.hereBox, box);
      S.hereBox = box;
      var inRoom = S.rooms.some(function (it) { return H.isHere(it, path); });
      // (Back, held upright: unseen where it would go nowhere -- Home)
      if (S.backBtn) {
        var home = (S.tabs[0] && H.isHere(S.tabs[0], path)) || !C.backPath || C.backPath(null, path) === path.replace(/\/$/, '');
        S.backBtn.classList.toggle('home', !!home);
        S.root.classList.toggle('backshown', !home);
      }
      S.roomsBtn.classList.toggle('here', inRoom && S.roomsMode === 'button');
      Object.keys(S.sheets).forEach(function (k) {
        S.sheets[k].querySelectorAll('.it').forEach(function (el) {
          var it = listOf(el.getAttribute('data-k'))[+el.getAttribute('data-i')];
          el.classList.toggle('here', !!it && H.isHere(it, path));
        });
      });
      // folded, the button shows where you are: the page's tab, More, a
      // room, else Home
      var ci = curIcon || (inRoom ? ROOMS_ICON : (S.tabs[0] && S.tabs[0].icon) || 'mdi:home');
      var ie = S.cur.querySelector('hk-icon'), want = H.glyph(ci);
      if (ie.getAttribute('icon') !== want) ie.setAttribute('icon', want);
    }

    // --------------------------------------------------------- choosing
    // THE TAP IS ANSWERED BEFORE THE PAGE IS MADE (2026-11-14, the Kitchen's tablet: a tab tapped, and nothing for 420 ms
    // -- the page's cards attached, laid out and its glass placed, all in the tap's own task, the highlight waiting
    // with them). The highlight goes to the tab at once, in a frame of its own (as a swipe's landing says where it is
    // going before the address does: S.landing), and the page is asked for once that frame is drawn. The last tap
    // wins, as before; a page that draws no frames goes by the timer.
    var TAP_FRAME_MS = 120, goT = 0;
    function go(it) {
      closeSheet();
      if (!it || H.isHere(it, location.pathname)) return;
      var path = it.path;
      if (!S.root || !S.on || typeof requestAnimationFrame !== 'function' || document.hidden) { SH.navigate(path); return; }
      S.landing = path;
      markHere();
      var gone = false, turn = ++goT;
      var nav = function () {
        if (gone) return;
        gone = true;
        // (overtaken by a later tap: that one's page, not this)
        if (turn === goT) SH.navigate(path);
      };
      requestAnimationFrame(function () { setTimeout(nav, 0); });
      setTimeout(nav, TAP_FRAME_MS);
    }
    function onTab(e) {
      var el = e.target.closest && e.target.closest('.tab');
      if (!el) return;
      e.stopPropagation();
      var k = el.getAttribute('data-t');
      if (k === 'more') { toggleSheet('more'); return; }
      // Edit mode: a tab is arranged, never followed
      if (arranging()) return;
      go(S.tabs[+k]);
    }
    function onSheet(e) {
      var el = e.target.closest && e.target.closest('.it');
      if (!el) return;
      var k = el.getAttribute('data-k'), it = listOf(k)[+el.getAttribute('data-i')];
      // Edit mode: More's pages and rooms are arranged; nothing leaves the page
      if (arranging()) return;
      if (k === 'h') haGo(it);
      // (a host row opens a page, or asks the host to do something: hk-menu.js hostItems)
      // Edit Page: More goes, the page goes into Edit mode
      else if (k === 'e') { closeSheet(true); if (window.hkEdit && window.hkEdit.enter) window.hkEdit.enter(C.client()); }
      else if (k === 'm') {
        if (it && it.run) { closeSheet(true); try { it.run(); } catch (x) { /* the host's own */ } }
        else if (it && it.href) { closeSheet(true); location.assign(it.href); }
      }
      else go(it);
    }
    function listOf(k) { return k === 'r' ? S.rooms : k === 'h' ? S.ha : k === 'm' ? S.hostRows : k === 'e' ? (S.edit || []) : S.more; }
    // A HOME ASSISTANT ROW does what the side menu's does (hk-menu.js onList):
    // Show Menu opens Home Assistant's own sidebar over the page,
    // Notifications its drawer, the rest open Home Assistant's page
    function haGo(it) {
      if (!it) return;
      closeSheet(true);
      if (it.kind === 'ha') { if (!SH.openHaMenu() && window.hkMenu && window.hkMenu.openHaSidebar) window.hkMenu.openHaSidebar(); return; }
      if (it.kind === 'notif') { SH.showNotifications(); return; }
      if (it.kind === 'halink') { H.haOpen(it); return; }
      if (!it.path) return;
      try { sessionStorage.setItem('hk-ha-row-used', '1'); } catch (e) { /* private mode */ }
      SH.haNavigate(it.path);
    }
    // this user's Home Assistant sidebar order and hidden pages (More's Home
    // Assistant section follows them, as the side menu's does): read once
    function loadPrefs() {
      S.haPrefs = null;
      var c = C.client();                  // a read: the current client's read path
      if (!c || typeof c.callWS !== 'function') return;
      c.callWS({ type: 'frontend/get_user_data', key: 'sidebar' }).then(function (r) {
        S.haPrefs = (r && r.value) || null;
        S.built = ''; sync();
      }, function () { /* no prefs: Home Assistant's own order */ });
    }
    function toggleSheet(k) { if (S.sheet === k) closeSheet(); else openSheet(k); }
    function openSheet(k) {
      if (!S.sheets[k]) return;
      closeSheet(true);
      S.sheet = k;
      setMode('full');
      sizeSheets();
      S.sheets[k].classList.add('open');
      S.root.classList.add('sheeted');
      var btn = k === 'rooms' ? S.roomsBtn : S.pill.querySelector('[data-t="more"]');
      if (btn) btn.setAttribute('aria-expanded', 'true');
      // the menu and the tab bar never both open
      if (window.hkMenu && typeof window.hkMenu.isOpen === 'function' && window.hkMenu.isOpen()) window.hkMenu.close(true);
    }
    // THE SHEETS' HEIGHT. Rooms in More: one sheet, as tall as it needs up
    // to the top gap, scrolling past that. A Rooms button: both sheets the
    // same height (More's, at least SHEET_SHARE of the window), so switching
    // between them nothing jumps. Measured at each opening -- the window, the
    // lists and the fonts can all have changed.
    function sizeSheets() {
      var more = S.sheets.more, rooms = S.sheets.rooms;
      [more, rooms].forEach(function (el) { el.style.height = ''; });
      if (S.roomsMode === 'button') {
        var room = parseFloat(getComputedStyle(more).maxHeight) || 0;
        var want = S.more.length ? more.scrollHeight : rooms.scrollHeight;
        var h = Math.round(Math.max(SHEET_MIN, want, (IH() || 0) * SHEET_SHARE));
        if (room) h = Math.min(h, room);
        [more, rooms].forEach(function (el) { el.style.height = h + 'px'; });
      }
      // (their edges, now the lists are in: hk-base.js edges)
      if (C.edges) [more, rooms].forEach(function (el) { C.edges(el); });
    }
    function closeSheet(quiet) {
      if (!S.root) return;
      Object.keys(S.sheets).forEach(function (k) { S.sheets[k].classList.remove('open'); });
      S.root.classList.remove('sheeted');
      [S.roomsBtn, S.pill.querySelector('[data-t="more"]')].forEach(function (b) {
        if (b) b.setAttribute('aria-expanded', 'false');
      });
      S.sheet = null;
      void quiet;
    }

    // -------------------------------------------------------- scrolling
    function setMode(mode) {
      S.down = 0; S.up = 0;
      if (S.mode === mode) return;
      S.mode = mode;
      if (!S.root) return;
      S.root.classList.toggle('small', mode === 'small');
      S.root.classList.toggle('gone', mode === 'gone');
      aside();
      foldPub();
      // (a Home Grid's room beside a rail follows the rail: publish lays it again)
      if (S.on && (S.pos === 'left' || S.pos === 'right')) publish(true);
    }
    // WHAT IT IS DOING, along the bottom, for what floats beside it (the
    // now-playing bar's stash button, hk-popup.js): `hk-tabbar-fold` on
    // <html> -- start / end while folded to its small button at that end,
    // gone while hidden -- and its row (--hk-tabbar-row: the bar's bottom
    // edge from the window's; --hk-tabbar-bh: its height), so a button can
    // sit in that row on the other side
    function foldPub(on) {
      var de = document.documentElement;
      if (!de || !de.setAttribute) return;
      var bottom = (on === undefined ? S.on : on) && (S.pos || 'bottom') === 'bottom', b = M.board() || {};
      var v = !bottom ? '' : S.mode === 'small' ? (b.tab_bar_fold === 'end' ? 'end' : 'start') : S.mode === 'gone' ? 'gone' : '';
      if (de.getAttribute('hk-tabbar-fold') !== (v || null)) {
        if (v) de.setAttribute('hk-tabbar-fold', v); else de.removeAttribute('hk-tabbar-fold');
      }
      var row = bottom ? LIFT_CSS : '', bh = bottom ? barH(undefined, sizeNow()) + 'px' : '';
      if (de.style.getPropertyValue('--hk-tabbar-row') !== row) {
        if (row) de.style.setProperty('--hk-tabbar-row', row); else de.style.removeProperty('--hk-tabbar-row');
      }
      if (de.style.getPropertyValue('--hk-tabbar-bh') !== bh) {
        if (bh) de.style.setProperty('--hk-tabbar-bh', bh); else de.style.removeProperty('--hk-tabbar-bh');
      }
      roomSoon(bottom && !v);
    }
    // ROOM BESIDE THE FULL BAR (2026-10-15): a bar along the bottom that
    // doesn't run the whole width (centered on a tablet) leaves the corner
    // beside it free -- `hk-tabbar-room` says so, and the now-playing bar's
    // stash sits there, in the bar's row, as beside a folded bar
    // (hk-popup.js), not above it over the page. Measured in the next frame,
    // never in the middle of a change.
    var roomRaf = 0;
    function roomSoon(want) {
      if (roomRaf) cancelAnimationFrame(roomRaf);
      roomRaf = requestAnimationFrame(function () {
        roomRaf = 0;
        var de = document.documentElement, ok = false;
        if (want && S.on && S.mode === 'full' && S.root) {
          var r = 0;
          ['.pill', '.roomsbtn'].forEach(function (sel) {
            var e = S.root.querySelector(sel), b = e && e.getBoundingClientRect();
            if (b && b.width) r = Math.max(r, b.right);
          });
          // the stash (as tall as the bar) and a gutter either side of it
          var need = barH(undefined, sizeNow()) + 2 * GUTTER;
          ok = r > 0 && (IW() || 0) - Math.max(paneR(), safe().right) - r >= need;
        }
        if (de.hasAttribute('hk-tabbar-room') !== ok) { if (ok) de.setAttribute('hk-tabbar-room', 'end'); else de.removeAttribute('hk-tabbar-room'); }
      });
    }
    function onScroll(e) {
      // (a rail in the side strip lies over nothing: it stays)
      if (!S.on || S.sheet || arranging() || S.strip) return;
      var t = e.target;
      var el = (t === document || t === document.documentElement) ? document.scrollingElement : t;
      if (!el || el.nodeType !== 1 || el === S.host) return;
      var y = el.scrollTop, max = el.scrollHeight - el.clientHeight;
      var band = S.shift ? (y < S.shift) !== ((S.scrollY || 0) < S.shift) : false;
      S.scrollY = y;
      if (band) aside();
      var prev = S.last.get(el);
      S.last.set(el, y);
      if (prev === undefined || prev === y) return;
      var b = M.board() || {};
      var st = scrollStep({ mode: S.mode, down: S.down, up: S.up }, y - prev, y, max, scrollOf(b), b.tab_bar_start);
      var was = S.mode;
      setMode(st.mode);
      if (st.mode === was) { S.down = st.down; S.up = st.up; }
    }

    // ------------------------------------------- the room it takes, below
    // the rule that takes the bar's room out of the view's minimum height,
    // once in the view's own shadow root, where the kiosk rule it answers is
    // (more particular than its `hui-view`, so its !important gives way)
    function barRoomCss(view) {
      var root = view.getRootNode && view.getRootNode();
      if (!root || !root.querySelector) return;
      var st = root.querySelector('style#hk-bar-room');
      // 100dvh, the window as it shows now: on an iPad in Safari 100vh is the
      // window with its toolbars hidden, so a Home Grid that fits the window
      // (100dvh) still scrolled by the toolbars' height (2026-10-24); less
      // the Side Pane's band under the page and Edit mode's bar while they
      // show, as a Home Grid's own height has them (hk-layout.js --g-room:
      // the grid ran under the band, upright, 2026-10-31)
      // (a Home Grid's: Home's band, published from any page -- hk-sidepane.js homeBand -- so Home waiting beside another
      // page is no taller than it lands, 2026-11-29)
      // (any other view's: the band's height written here, in px, whenever it changes -- the Side Pane keeps it on no
      // element, as one on <html> had the whole document's styles worked out again at every landing on Home, 2026-12-04)
      var P = window.hkSidePane, room = P && P.published ? P.published() : { b: 0, t: 0 };
      var home = SH.tags.view === 'hk-home-grid-view', pb = home ? 'var(--hk-home-pane-b,0px)' : (room.b || 0) + 'px',
        pt = home ? 'var(--hk-home-pane-t,0px)' : (room.t || 0) + 'px';
      var text = '#view[hk-bar-room]>' + SH.tags.view + '{min-height:calc(100vh - var(--hk-bar-room,0px) - ' + pb + ' - ' + pt + ' - var(--hk-edit-room,0px))!important;' +
        'min-height:calc(100dvh - var(--hk-bar-room,0px) - ' + pb + ' - ' + pt + ' - var(--hk-edit-room,0px))!important}' +
        // (and Home Assistant's own #view, min-height:100vh, the same way)
        '#view[hk-bar-room]{min-height:100vh;min-height:100dvh}';
      if (st) { if (st.textContent !== text) st.textContent = text; return; }
      st = document.createElement('style');
      st.id = 'hk-bar-room';
      st.textContent = text;
      // (a view in the document itself -- a host with no shadow roots: the head)
      (root.appendChild && root !== document ? root : document.head).appendChild(st);
    }
    function viewEl() { return SH.viewSlot(M.panel()); }
    function isGrid(hv) { return !!(hv && hv.localName === 'hk-home-grid-view'); }
    // A FULL RAIL PUSHES THE PAGE ASIDE (Shrink or Hide; Stay keeps a strip
    // of room instead): while the rail is full the dashboard is scaled down
    // away from it, just enough to clear it, and eased back as it folds or
    // hides -- a transform, so the compositor animates it and nothing is
    // laid out again. On hui-view, not the view container: the sky (fixed)
    // lives in the container and must stay put.
    function sizeNow() { return (M.board() || {}).tab_bar_size; }
    function asideW() { return GUTTER + railW(sizeNow()) + 8; }
    // THE NOW-PLAYING BAR KEEPS CLEAR OF A RAIL (hk-popup.js reads these):
    // the rail's column, while the rail shows (full or folded), on its side
    function railRoom() {
      var de = document.documentElement;
      if (!de || !de.style) return;
      // (none beside a rail in the side strip: the page already keeps clear of the strip)
      var pos = S.on ? S.pos : null, show = (pos === 'left' || pos === 'right') && S.mode !== 'gone' && !S.strip;
      [['--hk-tabbar-l', 'left'], ['--hk-tabbar-r', 'right']].forEach(function (kv) {
        var v = show && pos === kv[1] ? (GUTTER + railW(sizeNow()) + 12) + 'px' : '';      // 12 px clear of the rail
        if (de.style.getPropertyValue(kv[0]) !== v) {
          if (v) de.style.setProperty(kv[0], v); else de.style.removeProperty(kv[0]);
        }
      });
    }
    function aside() {
      railRoom();
      var b = M.board() || {}, pos = S.pos;
      var v = viewEl(), hv = SH.view(v);
      var how = S.on && pos && !S.strip ? room(pos, scrollOf(b), b.tab_bar_adjust, isGrid(hv)) : 'none';
      var on = how === 'scale' || how === 'shift';
      // (a page a swipe keeps beside this one is the swipe's to place: hk-pageswipe.js gives it back as it wore it)
      if (S.asideEl && S.asideEl !== hv) {
        if (!S.asideEl.hasAttribute('data-hk-offstage')) { S.asideEl.style.transform = ''; S.asideEl.style.transformOrigin = ''; }
        S.asideEl = null;
      }
      if (!hv || !on) {
        if (hv && S.asideEl === hv) { hv.style.transform = ''; S.asideEl = null; }
        S.asideScale = 1; S.shift = 0;
        return;
      }
      S.asideEl = hv;
      hv.style.transition = 'transform .34s cubic-bezier(.32,.72,0,1)';
      var full = S.mode === 'full';
      if (how === 'shift') {
        // the bar's foot, from its own resolved top (safe area included):
        // only while the page is at its top -- mid-page the bar is over the
        // content, as at the bottom
        var top = 12;
        try { top = parseFloat(getComputedStyle(S.root.querySelector('.row')).top) || 12; } catch (e) { /* default */ }
        var px = Math.round(top + barH(undefined, sizeNow()) + 8);
        S.shift = px;
        hv.style.transformOrigin = '';
        hv.style.transform = full && (S.scrollY || 0) < px ? 'translateY(' + px + 'px)' : '';
        S.asideScale = 1;
        return;
      }
      var w = hv.getBoundingClientRect().width / (S.asideScale || 1) || IW() || 1280;
      var k = Math.max(0.5, (w - asideW()) / w);
      hv.style.transformOrigin = (pos === 'left' ? 'right' : 'left') + ' top';
      hv.style.transform = full ? 'scale(' + k.toFixed(4) + ')' : '';
      S.asideScale = full ? k : 1;
    }

    // THE PAGE MAKES ROOM on the bar's side: --hk-tabbar-h at the bottom
    // (the now-playing bar stands on it too), the view's top at the top, its
    // side beside a rail
    var SIDES = { bottom: 'paddingBottom', top: 'paddingTop', left: 'paddingLeft', right: 'paddingRight' };
    function publish(on) {
      var de = document.documentElement;
      if (!de || !de.style) return;
      // (a rail in the side strip takes nothing: the page keeps clear of the
      // strip whatever is in it, hk-layout.js)
      var pos = on && !S.strip ? (S.pos || 'bottom') : null;
      // A RAIL THAT SHRINKS OR HIDES keeps no strip of the page's width: the
      // page runs full width under it (2026-10-06). A bar along the bottom or
      // the top only pads the page's ends, so it is over the content as soon
      // as the page scrolls, whatever it does.
      // WHERE IT IS, padding or not (--hk-tabbar-top: its top edge, and a
      // 10 px gap, from the window's bottom) -- what floats in a corner above
      // it reads this: the now-playing bar's stash button (hk-popup.js)
      var top = pos === 'bottom' ? 'calc(' + (barH(undefined, sizeNow()) + 10) + 'px + ' + LIFT_CSS + ')' : '';
      if (de.style.getPropertyValue('--hk-tabbar-top') !== top) {
        if (top) de.style.setProperty('--hk-tabbar-top', top);
        else de.style.removeProperty('--hk-tabbar-top');
      }
      // A BAR AT THE TOP (--hk-tabbar-below: its bottom edge from the
      // window's top, while it shows): what is pinned along the top goes
      // under it -- Edit mode's bar (hk-edit.js), never over the tabs
      var below = pos === 'top' ? 'calc(' + barH(undefined, sizeNow()) + 'px + ' + TOP_CSS + ')' : '';
      if (de.style.getPropertyValue('--hk-tabbar-below') !== below) {
        if (below) de.style.setProperty('--hk-tabbar-below', below);
        else de.style.removeProperty('--hk-tabbar-below');
      }
      foldPub(on);
      var b = M.board() || {};
      if (pos && room(pos, scrollOf(b), b.tab_bar_adjust, isGrid(SH.view(viewEl()))) !== 'pad') pos = null;
      var v = pos === 'bottom' ? 'calc(' + (barH(undefined, sizeNow()) + 10) + 'px + ' + LIFT_CSS + ')' : '';
      if (de.style.getPropertyValue('--hk-tabbar-h') !== v) {
        if (v) de.style.setProperty('--hk-tabbar-h', v);
        else de.style.removeProperty('--hk-tabbar-h');
      }
      // the view's own padding on that side, plus the bar's
      var view = pos ? viewEl() : null;
      // what the bar adds -- a new size or a turn past 640 px changes it, and
      // the padding is laid again
      // (a Home Grid beside a rail at rest -- folded to its small button, or
      // hidden: the grid takes the whole width and centres on the screen, the
      // button floating in its corner clear of the blocks; the rail's strip
      // comes back as it opens)
      var gridRest = (pos === 'left' || pos === 'right') && S.mode !== 'full' && isGrid(SH.view(viewEl()));
      var add = pos === 'bottom' ? 'var(--hk-tabbar-h,0px)'
        : pos === 'top' ? 'calc(' + (barH(undefined, sizeNow()) + 8) + 'px + ' + TOP_CSS + ')'
        : gridRest ? '0px' : pos ? asideW() + 'px' : '';
      if (S.view && (S.view !== view || S.viewSide !== pos || S.viewAdd !== add)) {
        S.view.style.removeProperty(S.viewProp || 'padding-bottom');
        if (S.viewPad) S.view.style.setProperty(S.viewProp, S.viewPad);
        S.view.removeAttribute('hk-bar-room');
        S.view.style.removeProperty('--hk-bar-room');
        S.view.style.removeProperty('--hk-rail-l'); S.view.style.removeProperty('--hk-rail-r');
        S.view = null;
      }
      if (view && S.view !== view) {
        var prop = { bottom: 'padding-bottom', top: 'padding-top', left: 'padding-left', right: 'padding-right' }[pos];
        S.viewProp = prop; S.viewSide = pos;
        S.viewPad = view.style.getPropertyValue(prop);
        var base = getComputedStyle(view)[SIDES[pos]] || '0px';
        S.viewAdd = add;
        // !important: a kiosk screen's own rule sets the view's top padding
        view.style.setProperty(prop, 'calc(' + base + ' + ' + add + ')', pos === 'top' ? 'important' : '');
        // ...AND THE VIEW IS THAT MUCH SHORTER (2026-10-17): a kiosk
        // stylesheet (Kiosk Mode's `hui-view{min-height:100vh !important}`,
        // on the wall tablets) holds the view at the whole window, so the
        // bar's room came on top of it and a page that fits the window
        // (Calendar, Live TV) scrolled by the bar's height. Above or below,
        // the room comes out of the view's own minimum.
        // ...AND BESIDE A RAIL its room is published (2026-10-31, the owner on
        // the phone: the rows that swipe sideways -- the chips, the cameras,
        // the scenes -- run under the rail to the screen's edge, as HomeView's
        // do, their first pill still on the page's inset; hk-row.js)
        if ((pos === 'left' || pos === 'right') && add && add !== '0px') view.style.setProperty(pos === 'left' ? '--hk-rail-l' : '--hk-rail-r', add);
        if (pos === 'bottom' || pos === 'top') {
          barRoomCss(view);
          view.style.setProperty('--hk-bar-room', add);
          view.setAttribute('hk-bar-room', '');
        }
        S.view = view;
      }
    }

    // ------------------------------------------------------------ sync
    // Everything that can change what shows: page changes, settings, resize,
    // state pushes. Cheap and idempotent.
    function sync() {
      var on = wanted();
      if (!on) {
        if (S.root) { closeSheet(true); S.root.className = 'root'; }
        S.on = false;
        publishHeader();
        publish(false);
        aside();
        return;
      }
      if (!mount()) return;
      var b = M.board() || {};
      var own = document.documentElement.getAttribute('data-hk-glass'), look = own;
      // (the frost picture over a sky the tablet app draws: as Pre-rendered, hk-glass.js pictured)
      if (window.hkGlass && window.hkGlass.pictured) look = window.hkGlass.pictured(own);
      // (the material from the screen's own look -- Clear stays Clear with Bars & Side Pane Pre-rendered, whose picture
      // is for a bar that blurs -- and the pin from the pictured one)
      var mat = material(b.tab_bar_glass, own === 'flat' || look === 'flat' ? 'flat' : own);
      pinGlass(pinFor(mat, look));
      // THE BAR'S DIM (2026-11-22, the owner: "we may need a dim slider for all of them"): Same as the Glass (the
      // default: Bright Glass's Dim where the page wears it, as the Side Pane's) or its own, 0-60 %
      S.host.style.setProperty('--bar-shade', barShade(b.tab_bar_dim));
      var width = pageW();
      iconsOnly = b.tab_bar_labels === 'icons';
      S.host.toggleAttribute('data-icons', iconsOnly);
      if (listKey(width) !== S.built) build();
      if (S.host.getAttribute('data-pos') !== S.pos) S.host.setAttribute('data-pos', S.pos || 'bottom');
      // (a rail is always a tablet's -- railW, what its fit and its room are
      // worked out from -- a phone held sideways's too: drawn at a phone's
      // 60 its tabs came out smaller than the fit, the difference left as
      // gaps above the first and below More, 2026-10-25)
      var railed = S.pos === 'left' || S.pos === 'right';
      S.host.toggleAttribute('data-wide', railed || barH() !== BAR_H);
      // TAB BAR SIZE: the thickness itself, and the icons' and names' step
      var size = SIZE_STEP[b.tab_bar_size] !== undefined ? b.tab_bar_size : 'medium';
      S.host.style.setProperty('--bh', (S.strip ? S.strip.width : railed ? railW(size) : barH(undefined, size)) + 'px');
      // IN THE SIDE STRIP: where the rail stands, and how wide the strip is
      // (More opens beside it)
      var sv = S.strip ? { side: S.strip.side, top: S.strip.top + 'px', foot: S.strip.foot + 'px', x: S.strip.x + 'px',
                           w: S.strip.inset + 'px', tab: S.strip.tab + 'px' } : null;
      if (S.host.getAttribute('data-strip') !== (sv ? sv.side : null)) {
        if (sv) S.host.setAttribute('data-strip', sv.side); else S.host.removeAttribute('data-strip');
      }
      [['--strip-top', 'top'], ['--strip-foot', 'foot'], ['--strip-x', 'x'], ['--strip-w', 'w'], ['--strip-tab', 'tab']].forEach(function (kv) {
        if (sv) S.host.style.setProperty(kv[0], sv[kv[1]]); else S.host.style.removeProperty(kv[0]);
      });
      if (S.host.getAttribute('data-size') !== size) S.host.setAttribute('data-size', size);
      var cls = ['root', 'on', mat];
      if (S.roomsMode === 'button' && S.rooms.length) cls.push('hasrooms');
      if (S.backOn) cls.push('hasback');
      if (S.backOn && S.backBtn && !S.backBtn.classList.contains('home')) cls.push('backshown');
      if (S.tight) cls.push('tight');
      if (S.big) cls.push('bigsheet');
      if (S.mode === 'small') cls.push('small');
      if (S.mode === 'gone') cls.push('gone');
      if (S.sheet) cls.push('sheeted');
      // (More beside a rail in the side strip is a sheet of its own)
      if (S.roomsMode !== 'button' && !S.strip) cls.push('joined');
      if ((M.board() || {}).tab_bar_fold === 'end') cls.push('fold-end');
      // Edit mode: the whole bar, never folded, its tabs to drag
      if (arranging()) { cls.push('editing'); if (S.mode !== 'full') { setMode('full'); cls = cls.filter(function (c) { return c !== 'small' && c !== 'gone'; }); } }
      S.root.className = cls.join(' ');
      S.on = true;
      markHere();
      publishHeader();
      publish(true);
      aside();
    }
    // where the bar rests: small with Start Small (and Shrink), else full
    function rest() {
      var b = M.board() || {};
      if (S.strip) return 'full';
      return scrollOf(b) === 'shrink' && b.tab_bar_start === 'small' ? 'small' : 'full';
    }
    // THE REST AT THE START OF THE NEXT FRAME, as the menu does: the address
    // changes before Home Assistant builds the page, and sync measures
    // (computed style, the panel's box) -- read here, mid-change, it laid the
    // half-built page out once more than the frame does. The new view says
    // when it is in (hk-view-ready, hk-layout.js) -- not a timer.
    var navFrame = 0;
    function onNav() {
      S.landing = null;
      closeSheet(true);
      S.scrollY = 0;
      setMode(rest());
      S.last = new WeakMap();
      if (navFrame) return;
      navFrame = requestAnimationFrame(function () { navFrame = 0; sync(); });
    }
    SH.onNavigate(onNav);
    window.addEventListener('popstate', onNav);
    // (the Side Pane's room changed: once, in the frame it happens in -- a page swipe landing between Home and the Pages
    // screen said it with navigation, and the bar was worked out again between the menu's and the pane's writes, 2026-11-07)
    function syncSoon() {
      if (navFrame) return;
      navFrame = requestAnimationFrame(function () { navFrame = 0; sync(); });
    }
    // (the page says it is in from its connectedCallback, while it is being built: worked out then, the highlight's
    // reads laid the half-made page out -- 107 ms of a tap that opened Climate on the Kitchen tablet, 2026-12-05 --
    // and the page was laid out again once its cards were in. At the next frame, with everything in.)
    window.addEventListener('hk-view-ready', syncSoon);
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && S.sheet) { e.stopPropagation(); closeSheet(); }
    });
    document.addEventListener('visibilitychange', function () { if (document.hidden) closeSheet(true); });
    // (and again once a rotation's safe areas have come: WebKit says resize first, and an iPhone turned upright kept the
    // Side Strip of its sideways inset until the next resize -- hkCards.safeArea measures afresh at 250 and 800 ms, 2026-11-10)
    window.addEventListener('resize', function () { boxesGone(); sync(); setTimeout(sync, 300); setTimeout(sync, 900); });
    // the docked bar came, went or changed height: the rail's room did
    // (once a frame: the bar says so from inside its own publish, between its writes -- 2026-11-13)
    window.addEventListener('hk-dock', syncSoon);
    window.addEventListener('hk-pane', syncSoon);
    // (a band's height into the view's rule as the Side Pane publishes it: a view other than a Home Grid reads it there)
    window.addEventListener('hk-pane', function () { if (S.view && (S.viewSide === 'bottom' || S.viewSide === 'top')) barRoomCss(S.view); });
    window.addEventListener('hk-module-ready', function () { S.built = ''; sync(); });
    window.addEventListener('hk-glass-frost', function () { sync(); });
    // the host's Home Assistant rows changed (hkShell.haNav: it learned where the page is)
    window.addEventListener('hk-ha-nav-changed', function () { S.built = ''; sync(); });
    // Edit mode begun or ended (hk-edit.js): More's Edit Page row goes or comes back
    window.addEventListener('hk-edit', function () { S.built = ''; sync(); });
    // the window's scroll, and <body>'s on a phone (scroll events do not
    // bubble: captured at the document, as hk-menu.js does)
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    // HA pushes ~33 state changes a second: only what the list is made of
    // is looked at here -- the dashboard, its config and the areas, each by
    // identity (a new object only when it changed)
    C.onClient(function () {
      var h = C.client(), cfg = M.config(), d = M.dash(), areas = h && h.areas;
      if (d === S.dash && cfg === S.cfg && areas === S.areas) return;
      S.dash = d; S.cfg = cfg; S.areas = areas;
      sync();
    });
    sync();
    setTimeout(sync, 1500);    // the panel and config can land after us on a cold load

    window.hkTabBar.headerContext = function () {
      var available = !!S.on && M.tabBar();
      // A bar starting small does not show the selected page's name.
      return { available: available, exact: available && rest() === 'full' && S.tabs.some(function (it) { return H.isHere(it, location.pathname); }) };
    };
    var headerKey = '';
    function publishHeader() {
      if (!window.hkTabBar.headerContext) return;
      var key = JSON.stringify(window.hkTabBar.headerContext()) + location.pathname;
      if (key === headerKey) return;
      headerKey = key;
      window.dispatchEvent(new CustomEvent('hk-page-navigation'));
    }
    // ------------------------------------------------ swipe between pages
    // THE PAGES A SWIPE MOVES THROUGH (hk-pageswipe.js): the bar's tabs, left to right as it shows them, then More's
    // pages in More's order (2026-11-06, the owner: "swipe left and right to all pages except the room pages"; decision
    // 8 of 2026-10-30 stopped at the last tab). Rooms are never in it. With no bar, the side menu's order -- Home, the
    // Pages screen, the top of the menu, then its Categories.
    function swipePages() {
      if (S.on) return { bar: true, items: S.tabs.concat(S.more || []) };
      if (!M.config()) return { bar: false, items: [] };
      var m = model();
      return { bar: false, items: [m.home, m.pages].concat(m.top || [], m.categories || []).filter(Boolean) };
    }
    function tabOf(path) {
      var at = -1;
      S.tabs.forEach(function (it, i) { if (at < 0 && H.isHere(it, path)) at = i; });
      if (at < 0 && (S.more || []).some(function (it) { return H.isHere(it, path); })) return S.pill && S.pill.querySelector('.tab[data-t="more"]');
      return at < 0 || !S.pill ? null : S.pill.querySelector('.tab[data-t="' + at + '"]');
    }
    function calm() {
      try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
    }
    // THE HIGHLIGHT FOLLOWS THE FINGER: `k` (0..1) of the way to the tab of
    // `path`, drawn on the tab you are on and held there (slide-from), so
    // the landing starts from where it is (S.hereBox). Not folded, nor too
    // tight for a capsule, nor with Reduce Motion (it jumps as it lands).
    var followed = null;
    function follow(k, path) {
      if (!S.on || S.mode !== 'full' || S.tight || calm()) return false;
      // (a settle caught on its way to another tab: the finger has it again, from the page it is on)
      if (S.landing) { S.landing = null; markHere(); }
      // (the two tabs' boxes measured once a swipe, not each frame: read after the frame's writes, each one laid the
      // document out again -- 2026-11-02 -- and a bar drawn again starts over)
      var f = followed;
      if (!f || f.path !== path || !f.here.isConnected || !f.here.classList.contains('here')) {
        var a = S.pill.querySelector('.tab.here'), b = tabOf(path);
        if (!a || !b) return false;
        f = followed = { path: path, here: a, home: boxOf(a), to: boxOf(b) };
      }
      var here = f.here, home = f.home, box = between(home, f.to, k), o = offsetsOf(box, home);
      here.classList.add('slide-from');
      here.style.setProperty('--hx', o.hx + 'px');
      here.style.setProperty('--hy', o.hy + 'px');
      here.style.setProperty('--sx', String(o.sx));
      here.style.setProperty('--sy', String(o.sy));
      S.hereBox = box;
      return true;
    }
    // ...AND LANDS on the spring, on the page the swipe lands on (null: back
    // where it was, the swipe let go short)
    var landT = 0;
    function land(path, motion) {
      if (!S.root) return;
      followed = null;
      S.landing = path || null;
      S.pill.querySelectorAll('.tab').forEach(function (el) {
        el.classList.remove('slide-from');
        ['--hx', '--hy', '--sx', '--sy'].forEach(function (v) { el.style.removeProperty(v); });
      });
      var pill = S.pill;
      if (motion) { pill.style.setProperty('--hk-swipe-ms', motion.ms + 'ms'); pill.style.setProperty('--hk-swipe-ease', motion.ease); }
      pill.setAttribute('data-landing', '');
      clearTimeout(landT);
      landT = setTimeout(function () { pill.removeAttribute('data-landing'); pill.style.removeProperty('--hk-swipe-ms'); pill.style.removeProperty('--hk-swipe-ease'); }, motion ?
        motion.ms + 250 : 600);
      markHere(true);
    }
    window.hkTabBar.pages = swipePages;
    // THE TAB OF A PAGE, ITS BOX ON THE SCREEN [x, y, w, h] (null: the page shown's): where the highlight goes on a swipe
    // toward it, for the tablet app that draws the swipe (hk-appdraw.js). Null where the bar doesn't slide it (follow).
    window.hkTabBar.tabRect = function (path) {
      if (!S.on || S.mode !== 'full' || S.tight || calm() || !S.pill) return null;
      var el = path == null ? S.pill.querySelector('.tab.here') : tabOf(path);
      if (!el) return null;
      var r = el.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height];
    };
    window.hkTabBar.follow = follow;
    window.hkTabBar.land = land;
    // WITH THE SIDE PANE, UNDER THE FINGER (hk-sidepane.js follow): the row `px` from its place, null back in it. Its
    // glass keeps the slice of its place meanwhile (hk-glass.js pinAll, `_hkCarry`), cut again where it has landed.
    // (A layer of its own while it moves -- will-change -- was tried on the Kitchen's tablet, 2026-11-14: no frame
    // was drawn sooner for it, and the layer was made in the swipe's first frame.)
    // BACK IS IN THE BAR (held upright): the page's own chevron stands down (hk-layout-small.js barBack)
    window.hkTabBar.backShown = function () { return !!(S.root && S.on && S.backOn); };
    window.hkTabBar.shift = function (px) {
      var row = S.root && S.root.querySelector('.row'), parts = [S.pill, S.roomsBtn, S.backBtn];
      if (!row) return;
      if (px === null || px === undefined) {
        row.style.removeProperty('translate');
        parts.forEach(function (el) { if (el) delete el._hkCarry; });
        return;
      }
      row.style.setProperty('translate', (+px).toFixed(1) + 'px 0');
      parts.forEach(function (el) { if (el) el._hkCarry = +px; });
    };
    // THE SIDE PANE'S GLIDE: how long the row takes to its new middle (translate) and its new edges (left, right) --
    // `ms` null gives the row's own back
    window.hkTabBar.glide = function (ms, ease) {
      var row = S.root && S.root.querySelector('.row');
      if (!row) return;
      if (ms === null || ms === undefined) { row.style.removeProperty('transition'); return; }
      var t = ms + 'ms ' + (ease || EASE);
      row.style.setProperty('transition', 'translate ' + t + ',transform .34s ' + EASE + ',bottom .3s ' + EASE + ',left ' + t + ',right ' + t);
    };
    window.hkTabBar.sync = sync;
    window.hkTabBar.open = openSheet;
    window.hkTabBar.close = closeSheet;
    window.hkTabBar.mode = function () { return S.mode; };
    window.hkTabBar._.state = function () { return S; };
    // NO hk-module-ready HERE: that event redraws every card on the page
    // (hk-base.js MODULE WAKE) and no card reads the bar -- the now-playing
    // bar follows it through --hk-tabbar-h / -l / -r alone. Announcing
    // ourselves cost every screen, tab bar or not, a whole-page redraw (and
    // this bar a second build) on every load.
  });
})();
