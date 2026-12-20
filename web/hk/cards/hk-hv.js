// @ts-check
// hk-hv.js -- THE HOMEVIEW APPS' KIT (docs/phase36/PLAN.md, 2026-11-26).
//
// An Apple HomeView (web/shim/homeview.js) opens a screen's pages from its Apps screen, and each was a page made for a wall
// tablet squeezed onto a 544 x 440 pt window. The owner: "instead of forcing our existing pages to fit ... It needs to look
// and function like it belongs on the homeview". So on a HomeView each of those pages is drawn by a page card of its own
// (hk-hv-home.js, hk-hv-care.js, hk-hv-media.js, hk-hv-info.js), from the mockups he picked
// (https://claude.ai/artifact/Ngp59QvBqHSoG9krKsJWZR, "Scrolling pages"). This file is what they share:
//
//   THE FRAME   the page's name and one line upper left (the line leads with a number), one control at the right (the
//               page's one action, or a switch between real modes); then sections under plain headings, as many rows as
//               they need -- the page scrolls; a switch never hides more of the same. A page gone deeper (a room, a
//               camera, a channel) puts a back key before its title, on the same frame. The Home Pill (hk-pages-screen)
//               floats over it and goes back to Apps.
//   THE GRID    four across, 120 x 104 pt, 12 apart, 14 from the screen's sides: Small 1 x 1 (a centered tile), Wide 2 x 1
//               (a level you drag across), Tall 1 x 2, and half and full-width plates for lists, players and charts.
//               Nothing stretches.
//   POINTS      every size is the HomeView's own pt (its 544 across: the mockups' numbers), written P(n), so the page is
//               the same whatever width homeview.js lays it out at (440 today: a pt is 0.81 px).
//   THE PIECES  P, glyph, frame, section, tile, level, row(s), key, cap, seg, plate -- strings of HTML, in this card's
//               shadow root, with one stylesheet (CSS) and one click handler (the page card's act()).
//
// WHERE A PAGE'S ACCESSORIES COME FROM: the strategy (hk-strategy-views.js) builds every page as it always has, then on a
// HomeView hands that page's cards to its HomeView card as `src`. harvest(src) reads them -- the tiles under each room
// heading, the cards' own entity lists -- so which accessories a page shows, their order, rooms, names, glyphs and colors
// stay the build's decision. A page reads its states when it is told (rule 13), and only the ones it shows (sig()).
//
// TAPS (as every Mantel tile: the Home app splits the target): a tile's or a level's glyph toggles it, the rest opens its
// sheet; a level is dragged across (sent once, on letting go, and held 2.5 s for the device to answer, as the Wide block's).
// A door, a lock, the alarm or the heat is never one tap (hkCards' neverToggles): its glyph opens the sheet too.
(function () {
  'use strict';
  if (window.hkHV) return;                         // double-load guard
  /** @type {any} */
  var HV = window.hkHV = { version: '1.0.0', ready: false };

  function whenBase(/** @type {(C: any) => void} */ fn) {
    if (window.hkCards && window.hkCards.register) return fn(window.hkCards);
    window.addEventListener('hk-cards-ready', function () {
      if (window.hkCards && window.hkCards.register) fn(window.hkCards);
      else console.error('[hk-hv] hk-cards-ready fired without hk-base.js');
    }, { once: true });
  }

  // ------------------------------------------------------------------ points
  /** @param {number} n */
  function P(n) { return 'calc(' + n + ' * var(--pt))'; }
  /** @param {any} s */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return /** @type {any} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  // ------------------------------------------------------------------ colors
  // a palette name or a color, as css (hkTile.colourFor's names: the accessory's Color)
  var HUES = { yellow: '#ffcc00', orange: '#ff9f0a', blue: '#56bde4', green: '#30d158', red: '#ff453a', purple: '#bf5af2', pink: '#ff375f',
               teal: '#40c8e0', cyan: '#32ade6', mint: '#63e6e2', brown: '#ac8e68', indigo: '#5e5ce6', gray: 'rgba(200,200,200,.8)', grey: 'rgba(200,200,200,.8)' };
  // ON A WHITE PLATE a glyph takes its color a shade deeper, so a yellow bulb still reads (the mockups' lit tiles)
  var DEEP = { yellow: '#e8a200', orange: '#e58600', blue: '#1f9cc9', green: '#1fa846', red: '#e0352b', purple: '#9d4ddb', pink: '#e0244e',
               teal: '#1aa6bf', cyan: '#1691cc', mint: '#25b8b3', indigo: '#4b49d6' };
  /** @param {any} c */
  function hue(c) { var s = String(c || '').toLowerCase().trim(); return HUES[s] || (s ? String(c) : HUES.gray); }
  // a tile config's color name for an entity (its own, else its kind's), as hkTile decides it
  /** @param {any} cfg @param {any} st */
  function colorName(cfg, st) {
    var own = cfg && cfg.icon_color ? String(cfg.icon_color).toLowerCase() : '';
    if (own && HUES[own]) return own;
    var d = String((st && st.entity_id) || (cfg && cfg.entity) || '').split('.')[0];
    return ({ light: 'yellow', switch: 'orange', fan: 'blue', cover: 'blue', lock: 'teal', climate: 'orange', input_button: 'purple',
              script: 'purple', scene: 'purple', media_player: 'pink', vacuum: 'mint', valve: 'cyan', binary_sensor: 'teal', timer: 'orange' })[d] || 'gray';
  }
  // WHITE GLYPHS (the screen's Icons, hkSettings.tileIcons; Automatic is white on Bright Glass, as hkKit.ctx decides): a glyph
  // at rest is the words' own color; one that is on, or needs you, keeps its color
  function whiteGlyphs() {
    var S = window.hkSettings, icons = 'auto';
    try { icons = S && S.tileIcons ? S.tileIcons() : 'auto'; } catch (e) { icons = 'auto'; }
    var root = typeof document !== 'undefined' ? document.documentElement : null;
    return icons === 'white' || (icons === 'auto' && /^bright/.test(String((root && root.getAttribute('data-hk-glass')) || '')));
  }
  /** @param {any} cfg @param {any} st @param {boolean} lit @param {boolean} [needs] it needs you (open, unlocked, a leak): its color even at rest */
  function glyphColor(cfg, st, lit, needs) {
    if (!lit && !needs && whiteGlyphs()) return 'var(--hk-ink, rgba(255,255,255,0.94))';
    var own = cfg && cfg.icon_color && !HUES[String(cfg.icon_color).toLowerCase()] ? String(cfg.icon_color) : null;
    if (own) return own;
    var n = colorName(cfg, st);
    return lit ? DEEP[n] || hue(n) : hue(n);
  }

  // ------------------------------------------------------------------ the glyph
  // an icon name (hk:..., mdi:...) as the house's own glyph, `pt` points square
  /** @param {string} icon @param {number} pt @param {string} [color] @param {string} [cls] */
  function glyph(icon, pt, color, cls) {
    return '<span class="g' + (cls ? ' ' + cls : '') + '" style="--gs:' + P(pt) + (color ? ';color:' + color : '') + '"><hk-icon icon="' + esc(icon || 'mdi:help-circle-outline') +
      '"></hk-icon></span>';
  }
  // the icon a tile config draws in a state (its own for this state, else its icon, else the kind's)
  var KIND_ICON = { light: 'hk:lightbulb', switch: 'hk:power-plug', fan: 'hk:fan', cover: 'hk:blinds', lock: 'hk:lock', climate: 'hk:thermostat',
                    scene: 'hk:palette', script: 'hk:palette', input_button: 'hk:palette', vacuum: 'hk:robot-vacuum', valve: 'hk:valve',
                    binary_sensor: 'hk:door-closed', media_player: 'hk:speaker', timer: 'hk:timer-outline', camera: 'hk:cctv' };
  /** @param {any} cfg @param {any} st */
  function iconOf(cfg, st) {
    cfg = cfg || {};
    var s = st && st.state, own = cfg.icon_states && s && cfg.icon_states[s];
    if (own) return own;
    if (cfg.icon) return cfg.icon;
    var a = (st && st.attributes) || {};
    if (a.icon) return a.icon;
    return KIND_ICON[String(cfg.entity || (st && st.entity_id) || '').split('.')[0]] || 'mdi:help-circle-outline';
  }

  // ------------------------------------------------------------------ words
  var ON_STATES = ['on', 'open', 'opening', 'closing', 'unlocked', 'unlocking', 'playing', 'cleaning', 'heat', 'cool', 'heat_cool', 'auto', 'active'];
  /** @param {any} st */
  function isOn(st) { return !!st && ON_STATES.indexOf(st.state) >= 0; }
  /** @param {string} s */
  function sentence(s) { s = String(s || '').replace(/_/g, ' '); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
  // THE STATE IN THE HOME APP'S WORDS: one or two, Title Case (DESIGN.md "Content fundamentals")
  /** @param {any} st */
  function word(st) {
    if (!st) return 'Not Found';
    var s = st.state, d = String(st.entity_id || '').split('.')[0], a = st.attributes || {};
    if (s === 'unavailable' || s === 'unknown') return 'No Response';
    if (d === 'light' && s === 'on') return typeof a.brightness === 'number' ? Math.max(1, Math.round(a.brightness / 2.55)) + '%' : 'On';
    if (d === 'fan' && s === 'on') return typeof a.percentage === 'number' && a.percentage > 0 ? a.percentage + '%' : 'On';
    if (d === 'cover') {
      if (s === 'open' && typeof a.current_position === 'number' && a.current_position > 0 && a.current_position < 100) return a.current_position + '% Open';
      return ({ open: 'Open', closed: 'Closed', opening: 'Opening', closing: 'Closing' })[s] || sentence(s);
    }
    if (d === 'lock') return ({ locked: 'Locked', unlocked: 'Unlocked', locking: 'Locking', unlocking: 'Unlocking', jammed: 'Jammed', open: 'Open' })[s] || sentence(s);
    if (d === 'binary_sensor') {
      var dc = a.device_class;
      if (dc === 'moisture') return s === 'on' ? 'Leak' : 'Dry';
      if (dc === 'door' || dc === 'window' || dc === 'garage_door' || dc === 'opening') return s === 'on' ? 'Open' : 'Closed';
      if (dc === 'motion' || dc === 'occupancy') return s === 'on' ? 'Detected' : 'Clear';
      return s === 'on' ? 'On' : 'Off';
    }
    if (s === 'on') return 'On';
    if (s === 'off') return 'Off';
    return sentence(s);
  }
  // "since" words: now, 4m, 2h, Yesterday (iOS's, DESIGN.md)
  /** @param {any} when @param {number} [now] */
  function ago(when, now) {
    var t = new Date(when).getTime(), n = now || Date.now();
    if (!isFinite(t)) return '';
    var s = Math.max(0, Math.round((n - t) / 1000));
    if (s < 60) return 'now';
    if (s < 3600) return Math.round(s / 60) + 'm';
    if (s < 86400) return Math.round(s / 3600) + 'h';
    return Math.round(s / 86400) + 'd';
  }
  /** @param {any} when */
  function clock(when) {
    var d = new Date(when);
    if (!isFinite(d.getTime())) return '';
    try { return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); } catch (e) { return d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2); }
  }

  // ------------------------------------------------------------------ the page's accessories, from the build
  // HARVEST: every card config in `src` (the page the strategy built), depth first, with the room heading it sits under.
  //   { cards: [{ cfg, group }], tiles: [{ id, cfg, group, area }], groups: [{ name, ids }], byId: { id: tile } }
  /** @param {any} src */
  function harvest(src) {
    /** @type {any} */
    var out = { cards: [], tiles: [], groups: [], byId: {} };
    /** @param {any} c @param {string|null} group @param {number} depth */
    function walk(c, group, depth) {
      if (!c || typeof c !== 'object' || depth > 30) return;
      if (Array.isArray(c)) { var g = group; c.forEach(function (x) { if (x && x.type === 'custom:hk-heading-card' && x.name && !x.height) g = String(x.name); walk(x, g, depth + 1); }); return; }
      out.cards.push({ cfg: c, group: group });
      if (c.entity && typeof c.entity === 'string' && /^custom:hk-(tile|scene|light|fan|cover|climate|tall|favorite|media)/.test(String(c.type || '')) && !out.byId[c.entity]) {
        var t = { id: c.entity, cfg: c, group: group, area: c.hk_place && c.hk_place.area || null };
        out.byId[c.entity] = t;
        out.tiles.push(t);
        var gr = out.groups.filter(function (x) { return x.name === group; })[0];
        if (!gr) out.groups.push(gr = { name: group, ids: [] });
        gr.ids.push(c.entity);
      }
      if (Array.isArray(c.cards)) walk(c.cards, group, depth + 1);
      if (c.card) walk(c.card, group, depth + 1);
    }
    walk(Array.isArray(src) ? src : [], null, 0);
    return out;
  }
  // the first card of a type in a harvest (its config), or null
  /** @param {any} h @param {string} type */
  function cardOf(h, type) {
    var hit = (h.cards || []).filter(function (c) { return c.cfg.type === 'custom:' + type; })[0];
    return hit ? hit.cfg : null;
  }
  /** @param {any} h @param {string} type */
  function cardsOf(h, type) { return (h.cards || []).filter(function (c) { return c.cfg.type === 'custom:' + type; }).map(function (c) { return c.cfg; }); }

  // A PLACE IN THE SETTINGS, in the host's own words (hkShell.settingsPlace: "Mantel Settings → Accessories" in Mantel, HK
  // Settings' in Home Assistant), for a page with nothing to show that says where to set it up
  /** @param {string} path */
  function where(path) { var S = window.hkShell; return S && S.settingsPlace ? S.settingsPlace(path) : path; }

  // THE PURE PART, with no card base (tests/test_hv_kit.py runs it in node)
  HV.lib = { P: P, esc: esc, hue: hue, colorName: colorName, glyphColor: glyphColor, whiteGlyphs: whiteGlyphs, iconOf: iconOf, isOn: isOn, word: word, sentence: sentence,
             ago: ago, clock: clock, harvest: harvest, cardOf: cardOf, cardsOf: cardsOf };

  whenBase(function (C) {
  if (HV.ready) return;
  var HkBase = C.HkBase, register = C.register, v = C.v;

  // ------------------------------------------------------------------ the styles
  var CSS = [
    ':host{display:block}',
    // THE FRAME: on a HomeView (hvdev) the screen's width, whatever the view's column; on any other device (a screen with
    // HomeView Pages on, 2026-11-26: a computer, for a look and a screenshot) the HomeView's own 544, centered. A pt is the
    // frame's 544th. The top: 8 under the view's own room for Safari's buttons and the column's 4 px, so the title row sits
    // where the mockups put it.
    '.hv{container-type:inline-size}',
    // (on the host, in the frame's own terms: --pt is the page root's, below it)
    ':host{--hvw:min(100vw, 544px)}',
    ':host([hvdev]){--hvw:100vw}',
    '.hvi{--pt:calc(var(--hvw) / 544);box-sizing:border-box;width:var(--hvw);margin-left:calc(50% - var(--hvw) / 2);padding:' + P(8) + ' ' + P(14) + ' ' + P(64) + ';color:' + v('ink') +
      ';font-family:' + v('font-body') + ';-webkit-font-smoothing:antialiased;text-shadow:' + v('glow') + ';-webkit-tap-highlight-color:transparent}',
    '.hvi *{box-sizing:border-box}',
    'button{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}',
    'button:focus-visible{outline:2px solid ' + v('ink-2') + ';outline-offset:2px}',
    // THE TITLE ROW
    // (the words on the plates' text inset, 8 in from their edge; a control at the right ends on the plates' own edge)
    '.hd{display:flex;align-items:center;gap:' + P(10) + ';min-height:' + P(44) + ';margin:0 0 ' + P(8) + ' ' + P(8) + '}',
    '.ttl{font-size:' + P(26) + ';font-weight:700;letter-spacing:' + P(-0.5) + ';white-space:nowrap;line-height:1.15}',
    '.sum{font-size:' + P(16) + ';font-weight:500;color:' + v('ink-2') + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}',
    '.sum b{font-weight:600;color:' + v('ink') + '}',
    '.warn{color:' + v('warn', '#ffb340') + ';font-weight:600}',
    '.bad{color:' + v('fail', '#ff6961') + ';font-weight:600}',
    '.hdr{margin-left:auto;display:flex;gap:' + P(8) + ';align-items:center;flex:none}',
    // A SECTION'S HEADING
    '.sh{display:flex;align-items:baseline;gap:' + P(8) + ';margin:' + P(24) + ' ' + P(8) + ' ' + P(10) + ';font-size:' + P(20) + ';font-weight:700;letter-spacing:' + P(-0.35) + '}',
    '.sh .sum{font-size:' + P(15) + '}',
    '.sh .more{margin-left:auto;font-size:' + P(15) + ';font-weight:600;color:' + v('ink-2') + '}',
    // THE GRID: four across, rows of 104
    '.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:' + P(104) + ';gap:' + P(12) + '}',
    '.grid.two{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.dense{grid-auto-flow:row dense}',
    '.c2{grid-column:span 2}.c3{grid-column:span 3}.c4{grid-column:1 / -1}.r2{grid-row:span 2}.r3{grid-row:span 3}.r4{grid-row:span 4}',
    // THE PLATE (the screen's glass: hkCards.plate), and lit
    '.pl{' + C.plate('tile') + ';position:relative;display:block;overflow:hidden;border-radius:' + P(24) + ';color:' + v('ink') + '}',
    '.pl.pad{padding:' + P(16) + ' ' + P(18) + '}',
    '.pl.lit{background:#fff;color:#1c1c1e;text-shadow:none;--hk-glow:none;--hk-ink:#1c1c1e;--hk-ink-2:#767678;--hk-ink-3:rgba(60,60,67,.42);' +
      '--hk-key:rgba(0,0,0,.065);--hk-key-strong:rgba(0,0,0,.12);--hk-line:rgba(0,0,0,.1);border-color:transparent;backdrop-filter:none;-webkit-backdrop-filter:none}',
    '.pl:active{filter:brightness(.93)}',
    // A CENTERED TILE (HomeView's): the glyph bare, the name, the state
    // (12 a side: a long name's ellipsis keeps clear of the plate's edge, as the Centered tile's words do)
    '.tl{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 ' + P(12) + '}',
    '.tl>.g{margin-bottom:' + P(9) + '}',
    // WORDS
    '.nm{font-size:' + P(15) + ';font-weight:600;letter-spacing:' + P(-0.23) + ';line-height:' + P(19) + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}',
    '.st{font-size:' + P(13) + ';font-weight:500;line-height:' + P(17) + ';color:' + v('ink-2') + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}',
    '.hl{font-size:' + P(17) + ';font-weight:600;letter-spacing:' + P(-0.3) + '}',
    '.lbl{font-size:' + P(13) + ';font-weight:600;letter-spacing:' + P(0.3) + ';text-transform:uppercase;color:' + v('ink-2') + '}',
    '.fig{font-size:' + P(30) + ';font-weight:700;letter-spacing:' + P(-0.6) + ';font-variant-numeric:tabular-nums}',
    '.fig small{font-size:' + P(16) + ';font-weight:600;letter-spacing:0;margin-left:' + P(2) + ';color:' + v('ink-2') + '}',
    '.giant{font-weight:500;letter-spacing:-.04em;font-variant-numeric:tabular-nums;line-height:1}',
    '.num{font-variant-numeric:tabular-nums}',
    '.ink2{color:' + v('ink-2') + '}.ink3{color:' + v('ink-3') + '}',
    // A GLYPH
    '.g{display:inline-flex;align-items:center;justify-content:center;flex:none;width:var(--gs);height:var(--gs);line-height:0}',
    '.g hk-icon{--mdc-icon-size:var(--gs);width:var(--gs);height:var(--gs);display:inline-block}',
    '.g svg{width:var(--gs);height:var(--gs)}',
    // A LEVEL (Control Center's): the whole tile is the slider, the fill the thing's own color, the level at the right
    '.lv{touch-action:pan-y}',
    '.lv .fill{position:absolute;left:0;top:0;bottom:0;width:var(--v,0%);background:var(--f,#ffe6b0);pointer-events:none}',
    '.lv .row{position:absolute;inset:0;display:flex;align-items:center;gap:' + P(13) + ';padding:0 ' + P(18) + '}',
    '.lv .words{display:flex;flex-direction:column;min-width:0;flex:1}',
    '.lv .pct{margin-left:auto;font-size:' + P(17) + ';font-weight:600;font-variant-numeric:tabular-nums;flex:none}',
    '.lv .tg{display:flex;align-items:center;justify-content:center;width:' + P(36) + ';height:' + P(44) + ';margin-left:' + P(-4) + '}',
    '.lv.drag .fill{transition:none}',
    '.lv .fill{transition:width .2s cubic-bezier(.32,.72,0,1)}',
    // A LIST: rows with a bare glyph, the name, the state at the right, hairlines between
    '.rows{display:flex;flex-direction:column}',
    '.rw{position:relative;display:flex;align-items:center;gap:' + P(12) + ';min-height:' + P(52) + ';padding:0 ' + P(14) + ' 0 ' + P(6) + ';border-top:1px solid ' + v('line') +
      ';text-align:left;width:100%}',
    '.rw:first-child{border-top-color:transparent}',
    '.rw>.g{width:' + P(36) + '}',
    '.rw .mid{flex:1;min-width:0;display:flex;flex-direction:column}',
    '.rw .val{font-size:' + P(15) + ';font-weight:500;color:' + v('ink-2') + ';white-space:nowrap;font-variant-numeric:tabular-nums}',
    '.rw.lit{border-radius:' + P(16) + ';background:#fff;color:#1c1c1e;text-shadow:none;margin:' + P(2) + ' 0;border-top-color:transparent;--hk-ink-2:#767678}',
    '.rw.lit+.rw{border-top-color:transparent}',
    '.rw.lit .val{color:#767678}',
    // (the same inset both sides, so a lit row's white tile is as far from the plate's left edge as from its right)
    '.list{padding:' + P(6) + ' ' + P(8) + '}',
    // KEYS AND CAPSULES
    '.key{width:' + P(44) + ';height:' + P(44) + ';border-radius:50%;display:inline-flex;align-items:center;justify-content:center;flex:none;background:' + v('key') +
      ';box-shadow:inset 0 0 0 1px rgba(255,255,255,.16);color:' + v('ink') + '}',
    '.key.lg{width:' + P(60) + ';height:' + P(60) + '}.key.xl{width:' + P(72) + ';height:' + P(72) + '}.key.sm{width:' + P(36) + ';height:' + P(36) + '}',
    '.key.w,.cap.w{background:#fff;color:#1c1c1e;box-shadow:none;text-shadow:none}',
    '.key.bare{background:none;box-shadow:none}',
    '.key:active,.cap:active{filter:brightness(.88)}',
    '.cap{height:' + P(40) + ';padding:0 ' + P(16) + ';border-radius:' + P(20) + ';display:inline-flex;align-items:center;justify-content:center;gap:' + P(7) + ';background:' + v('key') +
      ';box-shadow:inset 0 0 0 1px rgba(255,255,255,.16);font-size:' + P(15) + ';font-weight:600;white-space:nowrap;color:' + v('ink') + '}',
    '.cap.lg{height:' + P(52) + ';border-radius:' + P(26) + ';padding:0 ' + P(22) + ';font-size:' + P(17) + '}',
    '.cap[disabled]{opacity:.4;pointer-events:none}',
    '.cap>.ct{min-width:0;overflow:hidden;text-overflow:ellipsis}',
    '.seg{display:inline-flex;height:' + P(36) + ';padding:' + P(3) + ';border-radius:' + P(18) + ';background:' + v('key') + ';box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);text-shadow:none}',
    '.seg button{display:inline-flex;align-items:center;padding:0 ' + P(13) + ';border-radius:' + P(15) + ';font-size:' + P(14) + ';font-weight:600;color:' + v('ink') + ';white-space:nowrap}',
    '.seg button.on{background:#fff;color:#1c1c1e}',
    // A TRACK
    '.trk{height:' + P(6) + ';border-radius:' + P(3) + ';background:' + v('line-strong') + ';position:relative;overflow:hidden}',
    '.trk>i{position:absolute;left:0;top:0;bottom:0;border-radius:' + P(3) + ';background:currentColor}',
    // THE HOME PILL (2026-11-26, the owner: "our standard HomeKit Pills", for Lights and Climate on a HomeView): Rule 5's
    // measured pill -- 70 tall, the 42 px well, the name 15/600 over the state 15/400 -- two across. Lit, the plate is white and
    // the well the thing's own color (a light's own, else yellow) with the glyph white; at rest the well is dark and the glyph its
    // color. The well toggles; the rest opens the thing's sheet (its slider, its colors).
    '.grid.pills{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:' + P(70) + ';gap:' + P(10) + ' ' + P(12) + '}',
    '.hp{display:flex;align-items:center;gap:' + P(10.7) + ';padding:0 ' + P(12) + ' 0 ' + P(12.8) + ';border-radius:' + P(23.5) + ';min-width:0;text-align:left}',
    '.hp .wl{width:' + P(42) + ';height:' + P(42) + ';border-radius:50%;display:flex;align-items:center;justify-content:center;flex:none;background:rgba(0,0,0,.24)}',
    '.hp .w{display:flex;flex-direction:column;min-width:0;flex:1}',
    '.hp .nm{line-height:' + P(18.6) + '}',
    '.hp .sv{font-size:' + P(15) + ';font-weight:400;line-height:' + P(18.6) + ';color:' + v('ink-2') + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    // A SECTION WITH A KEY: a heading whose key acts on everything under it (a room's lights off, every fan off)
    '.sh.shk{align-items:center;margin-right:0}',
    '.sh.shk .key{margin-left:auto}',
    // THE GLANCE (the owner's pick, mockup L4): one big number and what it is, a bar under it, the page's quick actions
    '.gl{padding:' + P(18) + ' ' + P(18) + ' ' + P(16) + ';display:flex;flex-direction:column;gap:' + P(14) + '}',
    '.gl .glt{display:flex;align-items:center;gap:' + P(14) + ';min-width:0}',
    '.gl .gbig{font-size:' + P(56) + ';font-weight:700;letter-spacing:' + P(-1.5) + ';line-height:1;font-variant-numeric:tabular-nums;flex:none}',
    '.gl .glw{display:flex;flex-direction:column;min-width:0}',
    '.gl .glw .hl{line-height:' + P(22) + '}',
    '.gbar{display:flex;gap:' + P(3) + ';height:' + P(12) + ';border-radius:' + P(6) + ';overflow:hidden}',
    '.gbar>i{display:block;min-width:' + P(6) + ';border-radius:' + P(2) + '}',
    '.gacts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:' + P(6) + '}',
    '.gacts .cap{height:' + P(36) + ';padding:0 ' + P(8) + ';font-size:' + P(13.5) + ';gap:' + P(5) + ';min-width:0;overflow:hidden}',
    '.gacts .cap .t{overflow:hidden;text-overflow:ellipsis}',
    // A LONG SLIDER (mockup L2's): a level a whole plate wide, a capsule 56 tall; its fill the thing's own color
    '.sls{display:flex;flex-direction:column;gap:' + P(8) + ';padding:' + P(10) + '}',
    '.pl.lv.sl{height:' + P(56) + ';border-radius:' + P(28) + ';box-shadow:none}',
    '.lv.sl .row{gap:' + P(12) + ';padding:0 ' + P(18) + ' 0 ' + P(12) + '}',
    '.lv.sl .words{flex-direction:row;align-items:center;gap:' + P(10) + '}',
    '.lv.sl .words .nm{flex:1}',
    '.lv.sl .words .st{flex:none;max-width:none;font-size:' + P(15) + '}',
    // A QUIET LINE where a section has nothing
    '.quiet{padding:' + P(18) + ';font-size:' + P(15) + ';color:' + v('ink-2') + ';text-align:center}',
    // TABS AT THE FOOT (the floating switch, below): the title row's switch is the bar's, and the page keeps room for it
    // above the Home pill's (64 + the bar's 44 + 16)
    ':host([hvtabs]) .hd .hdr>.seg{display:none}',
    // (the page's foot clears the floating bar however far Safari's bar has folded: the bar's 48 and 16 more, above the small
    // window's foot -- the large window's is lower by what the fold gave back)
    ':host([hvfoot]) .hvi{padding-bottom:calc(100lvh - 100svh + env(safe-area-inset-bottom, 0px) + ' + P(80) + ')}',
    // A PAGE IN ITS OWN FRAME, ON A HOMEVIEW (2026-12-20, the owner: the tabs "scroll with the page ... and even disappear when
    // you scroll past them"; then "make it as solid as possible!"): Safari 26-27 misplaces fixed elements while its bar hides
    // on a scroll (WebKit bug 297779), so the floating bar went with the page. On a HomeView the page is the small window's
    // height from its top (--hv-h, _fit) and scrolls inside itself, with iOS's own momentum and its bounce kept in the page;
    // the document never scrolls, so Safari's bar never folds and nothing fixed moves -- an app's way. Its foot keeps room
    // for the floating bar; no window fold to allow for.
    ':host([hvdev]){display:block;height:var(--hv-h, calc(var(--hv-foot, 100dvh) - var(--hk-safe-top, 0px) - 4px));min-height:0 !important}',
    ':host([hvdev]) .hv{height:100%}',
    // UP AND DOWN ONLY (the owner, 2026-12-20: "I can drag the page left and right and it moves..like it's too big for the
    // frame"): the body's pan-y (web/shim/homeview.js lock) stops at a scroller, so inside its own frame a page was Safari's
    // to pan sideways, pinch and double-tap to zoom -- and a zoomed page drags left and right. The frame says pan-y itself.
    ':host([hvdev]) .hvi{height:100%;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;' +
      'scrollbar-width:none;touch-action:pan-y}',
    ':host([hvdev]) .hvi::-webkit-scrollbar{display:none}',
    ':host([hvdev][hvfoot]) .hvi{padding-bottom:calc(env(safe-area-inset-bottom, 0px) + ' + P(80) + ')}',
    // MOTION OFF (Appearance -> Motion): nothing eases
    ':host([hk-still]) *{transition:none !important;animation:none !important}'
  ].join('\n');

  // ------------------------------------------------------------------ the pieces (HTML)
  /** @param {Record<string, any>} [d] */
  function data(d) {
    return Object.keys(d || {}).filter(function (k) { return d && d[k] != null; }).map(function (k) { return ' data-' + k + '="' + esc(/** @type {any} */ (d)[k]) + '"'; }).join('');
  }
  // the title row: o { title, sum (html), right (html), back (bool) }. A switch at its right (H.seg) also floats (floatShow).
  /** @param {any} o */
  function head(o) {
    return '<div class="hd">' + (o.back ? '<button class="key sm" data-act="back" aria-label="Back">' + chev('left', 16) + '</button>' : '') +
      '<div class="ttl">' + esc(o.title) + '</div>' + (o.sum ? '<div class="sum">' + o.sum + '</div>' : '') +
      (o.right ? '<div class="hdr">' + o.right + '</div>' : '') + '</div>';
  }
  // a section's heading: title, sum (html), more (html, at the right)
  /** @param {string} title @param {string} [sum] @param {string} [more] */
  function section(title, sum, more) {
    return '<div class="sh" role="heading" aria-level="2">' + esc(title) + (sum ? '<span class="sum">' + sum + '</span>' : '') + (more ? '<span class="more">' + more + '</span>' : '') + '</div>';
  }
  /** @param {string} dir @param {number} pt */
  function chev(dir, pt) {
    var d = { left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', up: 'M5 15.5l7-7 7 7', down: 'M5 8.5l7 7 7-7' }[dir] || '';
    return '<span class="g" style="--gs:' + P(pt) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d +
      '" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  }
  // inline glyphs the house's set has no name for
  var SVG = {
    power: '<path d="M12 2.5v9M6.6 5.8a8 8 0 1 0 10.8 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
    plus: '<path d="M12 4v16M4 12h16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
    minus: '<path d="M4 12h16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
    x: '<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
    check: '<path d="M4.5 12.5l5 5L19.5 7" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
    play: '<path d="M6.5 3.8v16.4a1 1 0 0 0 1.5.9l13-8.2a1 1 0 0 0 0-1.8l-13-8.2a1 1 0 0 0-1.5.9z" fill="currentColor"/>',
    pause: '<rect x="5" y="3.5" width="4.6" height="17" rx="1.2" fill="currentColor"/><rect x="14.4" y="3.5" width="4.6" height="17" rx="1.2" fill="currentColor"/>',
    next: '<path d="M1.5 5.2v13.6a.8.8 0 0 0 1.2.7L12 13v5.8a.8.8 0 0 0 1.2.7l9.4-6.8a.8.8 0 0 0 0-1.4l-9.4-6.8a.8.8 0 0 0-1.2.7V11L2.7 4.5a.8.8 0 0 0-1.2.7z" fill="currentColor"/>',
    prev: '<path d="M22.5 5.2v13.6a.8.8 0 0 1-1.2.7L12 13v5.8a.8.8 0 0 1-1.2.7l-9.4-6.8a.8.8 0 0 1 0-1.4l9.4-6.8a.8.8 0 0 1 1.2.7V11l9.3-6.5a.8.8 0 0 1 1.2.7z" fill="currentColor"/>',
    shuffle:
      '<path d="M3 7h3.5c4.5 0 6.5 10 11 10H21M3 17h3.5c1.8 0 3-1.5 4-3.5M13.5 10.5c1-2 2.2-3.5 4-3.5H21M18.5 4.5L21 7l-2.5 2.5M18.5 14.5L21 17l-2.5 2.5" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M15.5 15.5l5 5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
    list: '<path d="M8.5 6h12M8.5 12h12M8.5 18h12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="4" cy="6" r="1.6" fill="currentColor"/>' +
      '<circle cx="4" cy="12" r="1.6" fill="currentColor"/><circle cx="4" cy="18" r="1.6" fill="currentColor"/>',
    quiet: '<path d="M2.5 8.5h4l5.5-4.5v16l-5.5-4.5h-4z" fill="currentColor"/>',
    volume:
      '<path d="M2.5 8.5h4l5.5-4.5v16l-5.5-4.5h-4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round"/>',
    airplay: '<path d="M2.5 3.5h19v13h-4.2l-1.6-2.1h3.6V5.6H4.7v8.8h3.6l-1.6 2.1H2.5z" fill="currentColor"/><path d="M12 12.5l6.2 8.5H5.8z" fill="currentColor"/>'
  };
  /** @param {string} name @param {number} pt @param {string} [color] */
  function svg(name, pt, color) {
    return '<span class="g" style="--gs:' + P(pt) + (color ? ';color:' + color : '') + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + (/** @type {any} */ (SVG)[name] || '') + '</svg></span>';
  }
  // a key: o { g (html), label, cls ('lg', 'w', ...), act, data }
  /** @param {any} o */
  function key(o) {
    return '<button class="key ' + (o.cls || '') + '" aria-label="' + esc(o.label || '') + '"' + data(Object.assign({ act: o.act }, o.data || {})) + (o.off ? ' disabled' : '') + '>' + (o.g || '') +
      '</button>';
  }
  // a capsule: o { g (html), t, cls, act, data, off }
  /** @param {any} o */
  function cap(o) {
    return '<button class="cap ' + (o.cls || '') + '"' + data(Object.assign({ act: o.act }, o.data || {})) + (o.off ? ' disabled' : '') + (o.style ? ' style="' + o.style + '"' : '') + '>' +
      (o.g || '') + (o.clip ? '<span class="ct">' + esc(o.t || '') + '</span>' : esc(o.t || '')) + '</button>';
  }
  // a switch between modes: list [{ k, t }], the one on, the act its buttons send (data-k)
  /** @param {Array<{k: string, t: string}>} list @param {string} on @param {string} act */
  function seg(list, on, act) {
    return '<div class="seg" role="tablist">' + list.map(function (x) {
      return '<button role="tab" aria-selected="' + (x.k === on) + '" class="' + (x.k === on ? 'on' : '') + '" data-act="' + act + '" data-k="' + esc(x.k) + '">' + esc(x.t) + '</button>';
    }).join('') + '</div>';
  }
  // a plate: o { cls ('c2 r2 pad lit ...'), act, data, label, style }, its inside
  /** @param {any} o @param {string} inner */
  function plate(o, inner) {
    var tag = o.act ? 'button' : 'div';
    return '<' + tag + ' class="pl ' + (o.cls || '') + '"' + data(Object.assign({ act: o.act }, o.data || {})) + (o.label ? ' aria-label="' + esc(o.label) + '"' : '') +
      (o.style ? ' style="' + o.style + '"' : '') + '>' + inner + '</' + tag + '>';
  }
  // A CENTERED TILE: o { id, name, sub, icon, color, lit, cls, act (the plate's: 'sheet' by default), gact (the glyph's) }
  /** @param {any} o */
  function tile(o) {
    var g = glyph(o.icon, o.gpt || 30, o.color);
    var gl = o.gact ? '<span data-act="' + esc(o.gact) + '" data-id="' + esc(o.id || '') + '" style="display:inline-flex;margin-bottom:' + P(9) + '">' + g + '</span>' : g;
    return plate({ cls: 'tl ' + (o.lit ? 'lit ' : '') + (o.cls || ''), act: o.act || 'sheet', data: Object.assign({ id: o.id }, o.data || {}), label: (o.name || '') + ', ' + (o.sub || '') },
      gl + '<div class="nm">' + esc(o.name) + '</div>' + (o.sub != null ? '<div class="st">' + esc(o.sub) + '</div>' : ''));
  }
  // A LEVEL (Wide): o { id, name, sub, icon, color, fill, pct, lit, word, cls }; the whole tile is the slider
  /** @param {any} o */
  function level(o) {
    var pct = Math.max(0, Math.min(100, Math.round(o.pct || 0)));
    return '<div class="pl lv ' + (o.lit ? 'lit ' : '') + (o.cls || 'c2') + '" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct +
      '" aria-label="' + esc(o.name) + '" data-lv="' + esc(o.id) + '" style="--v:' + (o.lit ? pct : 0) + '%;--f:' + (o.fill || '#ffe6b0') + '">' +
      '<i class="fill"></i><div class="row"><span class="tg" data-act="' + (o.gact || 'toggle') + '" data-id="' + esc(o.id) + '">' + glyph(o.icon, 30, o.color) + '</span>' +
      '<div class="words" data-act="sheet" data-id="' + esc(o.id) + '"><div class="nm">' + esc(o.name) + '</div><div class="st">' + esc(o.sub || '') + '</div></div>' +
      '<div class="pct" data-act="sheet" data-id="' + esc(o.id) + '">' + esc(o.word != null ? o.word : o.lit ? pct + '%' : 'Off') + '</div></div></div>';
  }
  // A ROW: o { icon, color, name, sub, val (html), lit, act, data, g (html in place of the glyph) }
  /** @param {any} o */
  function row(o) {
    var tag = o.act ? 'button' : 'div';
    return '<' + tag + ' class="rw' + (o.lit ? ' lit' : '') + (o.cls ? ' ' + o.cls : '') + '"' + data(Object.assign({ act: o.act }, o.data || {})) + '>' +
      (o.g != null ? o.g : glyph(o.icon, o.gpt || 24, o.color)) + '<div class="mid"><div class="nm">' + esc(o.name) + '</div>' + (o.sub ? '<div class="st">' + esc(o.sub) + '</div>' : '') + '</div>' +
      (o.val != null ? '<div class="val">' + o.val + '</div>' : '') + '</' + tag + '>';
  }
  // A HOME PILL: o { id, name, sub, icon, well (its lit color), color (its glyph at rest), lit, act (the plate's: 'sheet'), gact
  // (the well's: 'toggle'), data }
  /** @param {any} o */
  function pill(o) {
    var w = '<span class="wl" data-act="' + esc(o.gact || 'toggle') + '" data-id="' + esc(o.id || '') + '"' + (o.lit ? ' style="background:' + (o.well || HUES.yellow) + '"' : '') + '>' +
      glyph(o.icon, 24, o.lit ? '#fff' : o.color) + '</span>';
    return plate({ cls: 'hp ' + (o.lit ? 'lit ' : '') + (o.cls || ''), act: o.act || 'sheet', data: Object.assign({ id: o.id }, o.data || {}), label: (o.name || '') + ', ' + (o.sub || '') },
      w + '<span class="w"><span class="nm">' + esc(o.name) + '</span><span class="sv">' + esc(o.sub || '') + '</span></span>');
  }
  // a section's heading with a key at its right: title, sum (html), the key's { label, act, data }
  /** @param {string} title @param {string} sum @param {any} [k] */
  function sectionKey(title, sum, k) {
    return '<div class="sh shk" role="heading" aria-level="2">' + esc(title) + (sum ? '<span class="sum">' + sum + '</span>' : '') +
      (k ? key({ g: svg('power', 16), label: k.label, cls: 'sm', act: k.act, data: k.data }) : '') + '</div>';
  }
  // THE GLANCE: o { big, line, sub, bar (html under it), acts [{ g, t, act, data, off }] }
  /** @param {any} o */
  function glance(o) {
    var acts = (o.acts || []).slice(0, 8);
    return plate({ cls: 'gl' }, '<div class="glt"><div class="gbig">' + esc(o.big) + '</div><div class="glw"><div class="hl">' + esc(o.line || '') + '</div>' +
      (o.sub ? '<div class="st">' + esc(o.sub) + '</div>' : '') + '</div></div>' + (o.bar || '') +
      (acts.length ? '<div class="gacts" style="grid-template-columns:repeat(' + Math.min(4, acts.length) + ',minmax(0,1fr))">' + acts.map(function (/** @type {any} */ a) {
        return '<button class="cap"' + data(Object.assign({ act: a.act }, a.data || {})) + (a.off ? ' disabled' : '') + ' aria-label="' + esc(a.t) + '">' + (a.g || '') +
          '<span class="t">' + esc(a.t) + '</span></button>';
      }).join('') + '</div>' : ''));
  }
  // a light's own color, full (a well's): its rgb, else the warm yellow of a bulb
  /** @param {any} st @param {string} [fallback] */
  function wellOf(st, fallback) {
    var c = st && st.state === 'on' && st.attributes && st.attributes.rgb_color, T = window.hkTile || {};
    if (Array.isArray(c) && c.length >= 3 && (!T.lightRgb || T.lightRgb(st))) return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
    return fallback || HUES.yellow;
  }
  /** @param {string[]} rowsHtml @param {string} [cls] */
  function list(rowsHtml, cls) { return '<div class="pl list ' + (cls || 'c4') + '"><div class="rows">' + rowsHtml.join('') + '</div></div>'; }

  // ------------------------------------------------------------------ THE FLOATING SWITCH, ON THE BODY
  // TABS AT THE FOOT (2026-12-20, the owner: "if the page does have tabs on the HomeView, we should move the tabs to the bottom
  // of the screen and make them floating"; and "the text on the selected tab doesn't show" in Flat -- the bar was Flat
  // Light's white overlay with white words, the chosen one a white pill): a page with a switch (H.seg in its title row) shows
  // it, always, as a bar floating at the screen's foot, centered above the Home pill (hk-layout-grid.js launcherPill, 30 px
  // and the safe area), its words the look's own ink on the look's solid overlay and the chosen one the other way round.
  // The page that is shown owns it: told as it draws, as it is put on and taken off the page, and as any view is shown
  // (hk-view-ready: another page, Home, a page kept beside the one shown for a swipe -- data-hk-offstage -- gives it back).
  // (the owner, 2026-11-26: "All the pages that have tabs at the top, they should probably float above the content as your
  // scroll down"; then, of a sticky copy inside the page, on the HomeView: "sometimes it appears as you scroll back up, but it
  // never floats and follows as you scroll" -- Safari on a Mac moved it, the HomeView's only once a scroll had ended.) So the
  // floating copy lives on the document's body, fixed to the window (rule 13: nothing fixed inside a page), one for the
  // document: the page on the screen lends it its switch while its title row is above the float's line, and takes it back
  // when the row comes back or the page goes (a swipe, Back, another page).
  // LOCKED IN PLACE, WITH HOME (2026-12-20, the owner: "when you scroll down it goes away until you slightly scroll up. I'd like
  // the tabs to be locked in their location the whole time"; "a home button ... on the lower left or right ... it needs to
  // float and align with the tabs if there are tabs on the page or it can stand alone in the same spot"): Safari's bar folds
  // as a page scrolls down and the window's foot moves under it, so a bar held to the window's foot went with it. The bar is
  // held to the SMALL window's foot (Safari's bar out: footY), which no fold moves or covers; every HomeView page shows it
  // with a Home button at its lower left (the screen's Home, /0, as the idle return goes: a Launcher screen's is its Launcher,
  // the Apps page, hk-view-host.js land()), its tabs centered beside it. The Apps page is no HomeView page and has none.
  // The page keeps room at its foot for it ([hvfoot]). LOWER (the owner, the same day: "lower it with the home button as
  // well"): 16 above the foot, not the 34 px that cleared the Launcher's Home pill, which no HomeView page shows; the round
  // Home key still clears the display's 70 pt corner. CLEAR OF THE CORNER (the owner, 2026-12-20, a photo: "really close to the
  // left edge"): at 14 in, the round key came within 2 pt of the display's 70 pt corner; 28 in -- Safari's own round back key
  // at the top left is as far in -- it is 11 pt clear of the curve, on the same line as the tabs.
  var FLOAT_CSS = [
    ':host{position:fixed;z-index:6;left:0;right:0;top:calc(var(--foot, 100svh) - env(safe-area-inset-bottom, 0px) - 64 * var(--pt));' +
      'height:calc(48 * var(--pt));pointer-events:none;opacity:0;transform:translateY(calc(10 * var(--pt)));' +
      'transition:opacity .2s ease,transform .34s cubic-bezier(.32,.72,0,1);font-family:' + v('font-body') + ';-webkit-font-smoothing:antialiased}',
    ':host([show]){opacity:1;transform:none}',
    ':host([still]){transition:none}',
    'button{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}',
    // (the row is the page's own width, centered as the page is: Home 28 in from its left edge, the tabs in its middle)
    '.row{position:relative;margin:0 auto;width:var(--w, 100%);height:100%;display:flex;justify-content:center}',
    ':host([show]) .seg,:host([show]) .home{pointer-events:auto}',
    '.home{position:absolute;left:calc(28 * var(--pt));top:0;width:calc(48 * var(--pt));height:calc(48 * var(--pt));border-radius:50%;display:flex;' +
      'align-items:center;justify-content:center;color:' + v('ink', 'rgba(255,255,255,.94)') + ';background:' + v('overlay-solid', 'rgba(24,24,28,0.93)') +
      ';box-shadow:0 calc(6 * var(--pt)) calc(20 * var(--pt)) rgba(0,0,0,.30),inset 0 0 0 1px rgba(127,127,127,.22)}',
    '.home svg{width:calc(24 * var(--pt));height:calc(24 * var(--pt));display:block}',
    // (44 tall, keys of 44 at least: the plan's "Made for the screen")
    '.seg{display:inline-flex;height:calc(48 * var(--pt));padding:calc(4 * var(--pt));box-sizing:border-box;border-radius:calc(24 * var(--pt));' +
      'background:' + v('overlay-solid', 'rgba(24,24,28,0.93)') + ';box-shadow:0 calc(6 * var(--pt)) calc(20 * var(--pt)) rgba(0,0,0,.30),' +
      'inset 0 0 0 1px rgba(127,127,127,.22)}',
    '.seg button{display:inline-flex;align-items:center;padding:0 calc(18 * var(--pt));border-radius:calc(20 * var(--pt));font-size:calc(16 * var(--pt));' +
      'font-weight:600;color:' + v('ink', 'rgba(255,255,255,.94)') + ';white-space:nowrap}',
    '.seg button.on{background:' + v('ink', '#fff') + ';color:' + v('overlay-solid', '#1c1c1e') + '}'
  ].join('');
  /** @type {{ el: any, card: any }} */
  var FLOAT = { el: null, card: null };
  function floatEl() {
    if (FLOAT.el && FLOAT.el.isConnected) return FLOAT.el;
    var el = /** @type {any} */ (document.createElement('div'));
    el.id = 'hk-hv-float';
    var sr = el.attachShadow({ mode: 'open' }), st = document.createElement('style');
    st.textContent = FLOAT_CSS;
    sr.appendChild(st);
    el._fin = document.createElement('div');
    sr.appendChild(el._fin);
    sr.addEventListener('click', function (/** @type {any} */ ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
      if (b && FLOAT.card) { ev.stopPropagation(); FLOAT.card._do(b, ev); }
    });
    document.body.appendChild(el);
    return FLOAT.el = el;
  }
  // the Home button (its glyph a house, the look's ink)
  var HOME_KEY = '<button class="home" data-act="home" aria-label="Home"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11.2L12 4l8.5 7.2" fill="none" ' +
    'stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 10v9.2c0 .5.4.8.8.8H10v-5.5h4V20h3.2c.4 0 .8-.3.8-.8V10" ' +
    'fill="currentColor"/></svg></button>';
  // THE SMALL WINDOW'S FOOT, in the page's px: the window's height with Safari's bar out -- the smallest seen at this width, a
  // fold growing it by less than FOLD kept as it was; taken again when the window really changes (a computer's window, the
  // HomeView's first layout). Measured, not 100svh: on the HomeView's scaled page (440 px laid out across 544 pt) WebKit
  // can give the viewport units in the screen's size, not the page's (the twin: 470 for a window 380 tall).
  var FOOT = { h: 0, w: 0 }, FOLD = 160;
  function footY() {
    var h = window.innerHeight, w = window.innerWidth;
    if (!FOOT.h || w !== FOOT.w || h < FOOT.h || h > FOOT.h + FOLD) { FOOT.h = h; FOOT.w = w; }
    return FOOT.h;
  }
  /** @param {any} card @param {string} html @param {number} pt @param {number} w */
  function floatShow(card, html, pt, w) {
    var el = floatEl(), S = window.hkSettings, still = false;
    try { still = !!(S && S.rendering && S.rendering().motion === false); } catch (e) { still = false; }
    FLOAT.card = card;
    if (el._html !== html) { el._html = html; el._fin.innerHTML = html; }
    el.style.setProperty('--pt', pt + 'px');
    el.style.setProperty('--w', w + 'px');
    el.style.setProperty('--foot', footY() + 'px');
    el.toggleAttribute('still', still);
    if (!el.hasAttribute('show')) el.setAttribute('show', '');
  }
  /** @param {any} card */
  function floatHide(card) {
    if (!FLOAT.el || (card && FLOAT.card !== card)) return;
    FLOAT.el.removeAttribute('show');
    FLOAT.card = null;
  }
  // THE WINDOW'S HEIGHTS, measured once: its smallest (Safari's bar out, 100svh) and its largest (the bar a pill, 100lvh), and
  // the room the view keeps at the top for Safari's buttons (--hk-safe-top). A probe on the body, absolutely placed.
  /** @type {{ s: number, l: number, top: number } | null} */
  var VH = null;
  function heights() {
    if (VH) return VH;
    var d = document.createElement('div');
    d.style.cssText = 'position:absolute;left:-9999px;top:0;width:1px;visibility:hidden;pointer-events:none;box-sizing:border-box;height:100svh;padding-top:var(--hk-safe-top,0px)';
    document.body.appendChild(d);
    var s = d.getBoundingClientRect().height, top = parseFloat(getComputedStyle(d).paddingTop) || 0;
    d.style.height = '100lvh';
    var l = d.getBoundingClientRect().height;
    d.remove();
    return VH = { s: s || window.innerHeight, l: l || window.innerHeight, top: top };
  }
  window.addEventListener('resize', function () { VH = null; }, { passive: true });
  // on a page that has gone off the screen (kept beside the one shown, for a swipe: data-hk-offstage), or hidden
  /** @param {any} el */
  function offstage(el) {
    for (var i = 0; el && i < 60; i++) {
      if (el.hasAttribute && el.hasAttribute('data-hk-offstage')) return true;
      el = el.parentNode || el.host;
    }
    return false;
  }

  var KEEP_MS = 8000;        // how long a scrolled page keeps its height through a shorter draw (_holdPlace)

  // ------------------------------------------------------------------ THE PAGE CARD (each page's base)
  // A page subclasses it and answers draw() (the page's HTML) and, where it has its own, act(name, el, ev). It reads its
  // states through st(id) while drawing, so the ids it reads are its signature (rule 13: told when one changes).
  class HvPage extends HkBase {
    constructor() {
      super();
      this._hv = { mode: null, deep: null };       // the page's mode (a switch's) and where it has gone deeper
      this._reads = [];
      this._html = '';
      var self = this;
      this._root.className = 'hv';
      this._root.addEventListener('click', function (ev) { self._click(ev); });
      wireLevels(this);
    }
    setConfig(config) {
      this._h = harvest((config || {}).src);
      // THE PAGE ENDS AT THIS CARD'S OWN FOOT (hk-layout-grid.js footOf, data-hk-foot): its bottom room (the Home Pill's) is
      // its own padding. Read as plates, a page that grew after it was measured -- a step deeper, channels arriving -- was
      // clipped at its first height.
      this.setAttribute('data-hk-foot', '0');
      if (window.hkHomeView && !window.hkHomeView.car) this.setAttribute('hvdev', ''); else this.removeAttribute('hvdev');
      super.setConfig(config);
    }
    // the states this page read when it last drew, and the clock's minute for the pages that say "4m ago"
    _sigOf() {
      var c = this.client, ids = this._reads, s = '';
      if (!c || !ids.length) return null;
      for (var i = 0; i < ids.length; i++) { var x = c.states[ids[i]]; s += ids[i] + '=' + (x ? x.last_updated : 'x') + ';'; }
      return s + (this.minutely ? Math.floor(Date.now() / 60000) : '');
    }
    /** @param {string} id */
    st(id) {
      if (!id) return null;
      if (this._reading && this._reading.indexOf(id) < 0) this._reading.push(id);
      var c = this.client;
      return (c && c.states && c.states[id]) || null;
    }
    // the harvest of the page the build made
    get h() { return this._h || (this._h = harvest((this._config || {}).src)); }
    _render() {
      if (!this.client || !this._config) return;
      if (this._dragging) { this._pending = true; return; }
      this._reading = [];
      var html = '';
      try { html = this.draw(); } catch (e) { console.error('[hk-hv] ' + this.localName + ' draw', e); html = head({ title: (this._config || {}).title || '' }) +
        '<div class="quiet">This page could not be drawn.</div>'; }
      this._reads = this._reading;
      this._reading = null;
      if (html !== this._html) {
        this._html = html;
        var hvi0 = this._root.firstElementChild;
        if (hvi0 && this.hasAttribute('hvdev')) this._drawInFrame(hvi0, html);
        else {
          if (!this.hasAttribute('hvdev')) this._holdPlace();
          this._root.innerHTML = '<div class="hvi">' + html + '</div>';
        }
        this._float();
        var self = this;
        requestAnimationFrame(function () { self._settle(); });
      }
      this._hkSig = this._sigOf();
    }
    draw() { return ''; }
    // THE FLOATING BAR (floatShow, on the body): Home and the title row's switch, at the screen's foot while this page is the
    // one shown. Checked as it draws, as it comes and goes, and as any view is shown (hk-view-ready), while it is on the page.
    _float() {
      var self = this, hd = this._root.querySelector('.hd'), tabs = !!(hd && hd.querySelector('.hdr>.seg'));
      if (tabs !== this.hasAttribute('hvtabs')) this.toggleAttribute('hvtabs', tabs);
      if (!this.hasAttribute('hvfoot')) this.setAttribute('hvfoot', '');
      if (!this._onView && this.isConnected) {
        this._onView = function () { self._floatCheck(); };
        window.addEventListener('hk-view-ready', this._onView);
        window.addEventListener('resize', this._onView, { passive: true });
      }
      this._floatCheck();
    }
    _floatCheck() {
      var hvi = this.isConnected ? this._root.firstElementChild : null, seg = hvi ? this._root.querySelector('.hd .hdr>.seg') : null;
      // (a page kept beside the one shown, or hidden: not its turn)
      if (!hvi || offstage(this) || !this.getClientRects().length) {
        // (a page that left goes back to its top, out of sight, as the window's scroll did: it comes back, by a swipe too, at its top)
        if (hvi && hvi.scrollTop && this.hasAttribute('hvdev')) hvi.scrollTop = 0;
        floatHide(this);
        return;
      }
      var w = hvi.getBoundingClientRect().width;
      if (!w) { floatHide(this); return; }
      if (this.hasAttribute('hvdev')) this._fit();            // (in its frame: sized to the window)
      floatShow(this, '<div class="row">' + HOME_KEY + (seg ? seg.outerHTML : '') + '</div>', w / 544, w);
      var ft = FOOT.h + 'px';
      if (this.style.getPropertyValue('--hv-foot') !== ft) this.style.setProperty('--hv-foot', ft);
    }
    // A PAGE THAT BARELY SCROLLS DOESN'T BOUNCE (the owner, 2026-11-26: "sometimes when I scroll down on a page, it bounces back
    // up"). Safari's bar folds to a pill as a page scrolls, and the window grows by what it gave back; the view is at least the
    // window tall (home.html: 100dvh), so a page between the small window and the large one stopped being taller than the
    // window the moment the bar folded, and Safari put it back at the top. Such a page is made a little taller than the large
    // window, so it scrolls the same whichever way the bar is; one that fits the small window doesn't scroll at all.
    _settle() {
      var hvi = this._root.firstElementChild;
      if (!hvi || !this.isConnected || this.hasAttribute('hvdev')) return;      // (a page in its own frame never moves the window)
      var V = heights(), want = '', h = hvi.getBoundingClientRect().height, k = this._keep;
      if (V.l > V.s + 2) {
        var top = this.getBoundingClientRect().top + (window.scrollY || 0), end = top + h;
        if (end > V.s + 1 && end < V.l + 24) want = Math.ceil(V.l + 24 - top) + 'px';
      }
      // (a held height: until the page is that tall again, or its time is up)
      if (k && (h >= k.h - 1 || Date.now() >= k.until)) { clearTimeout(k.t); this._keep = k = null; }
      if (k && k.h > (parseFloat(want) || 0)) want = Math.ceil(k.h) + 'px';
      if (this.style.minHeight !== want) this.style.minHeight = want;
    }
    // A PAGE KEEPS ITS PLACE ACROSS A REDRAW (2026-11-26, the owner, with a video: scrolled down the Power page, it jumped back
    // to the top as a reading changed). A draw that comes out shorter for a moment -- a state the screen let go of not back
    // yet, the registry read again -- would let the browser pull a scrolled page up to the new end, and the full draw a beat
    // later found it at the top. So while the page is scrolled it keeps its height through a redraw: until a draw is that tall
    // again, or KEEP_MS at most (a page that really is shorter then ends where it ends). Not for a step deeper or another
    // mode: those are the person's own, and start at their top.
    _holdPlace() {
      if (this._fresh || !this.isConnected || (window.scrollY || 0) < 1) { this._fresh = false; return; }
      var hvi = this._root.firstElementChild, h = hvi ? hvi.getBoundingClientRect().height : 0, k = this._keep, self = this;
      if (!h) return;
      if (k && k.h >= h) return;
      if (k) clearTimeout(k.t);
      k = this._keep = { h: h, until: Date.now() + KEEP_MS, t: 0 };
      k.t = setTimeout(function () { if (self._keep === k) self._settle(); }, KEEP_MS + 20);
      this.style.minHeight = Math.ceil(h) + 'px';
    }
    // A REDRAW IN THE FRAME: the frame stays and its contents change, so the page keeps its place; a step deeper or another
    // mode starts at its top. A draw that comes out shorter for a moment keeps the page's length (_holdPlace's rule, here a
    // spacer at its foot, KEEP_MS at most or until the next draw), so the place holds.
    /** @param {any} hvi @param {string} html */
    _drawInFrame(hvi, html) {
      var top = hvi.scrollTop, fresh = this._fresh, was = !fresh && top >= 1 ? hvi.scrollHeight : 0;
      this._fresh = false;
      hvi.innerHTML = html;
      if (fresh) { if (hvi.scrollTop) hvi.scrollTop = 0; return; }
      if (!was) return;
      var now = hvi.scrollHeight;
      if (now < was) {
        var pad = document.createElement('div');
        pad.className = 'hvkeep';
        pad.style.height = (was - now) + 'px';
        hvi.appendChild(pad);
        clearTimeout(this._keepT);
        this._keepT = setTimeout(function () { if (pad.parentNode) pad.parentNode.removeChild(pad); }, KEEP_MS);
      }
      if (hvi.scrollTop !== top) hvi.scrollTop = top;
    }
    // THE FRAME'S HEIGHT: from the page's top to the small window's foot (footY); anything below the page in the view would let
    // the window scroll and Safari fold its bar, so the page gives that back. Measured as the page is shown.
    _fit() {
      var top = this.getBoundingClientRect().top + (window.scrollY || 0), h = Math.max(160, Math.floor(footY() - top));
      if (this._fitH !== h) { this._fitH = h; this.style.setProperty('--hv-h', h + 'px'); }
      var se = document.scrollingElement, over = se ? se.scrollHeight - FOOT.h : 0;
      if (over > 0 && h - over >= 160) { this._fitH = h - over; this.style.setProperty('--hv-h', this._fitH + 'px'); }
    }
    // the page's own scroll: its frame on a HomeView, else the window's
    pageTop() { var f = this.hasAttribute('hvdev') ? this._root.firstElementChild : null; return f ? f.scrollTop : (window.scrollY || 0); }
    toTop() {
      var f = this.hasAttribute('hvdev') ? this._root.firstElementChild : null;
      try { if (f) f.scrollTop = 0; else window.scrollTo({ top: 0 }); } catch (e) { /* tests */ }
    }
    disconnectedCallback() {
      clearTimeout(this._keepT);
      if (this._onView) { window.removeEventListener('hk-view-ready', this._onView); window.removeEventListener('resize', this._onView); this._onView = null; }
      floatHide(this);
      if (super.disconnectedCallback) super.disconnectedCallback();
    }
    connectedCallback() {
      if (super.connectedCallback) super.connectedCallback();
      if (this._html) this._float();
    }
    // a mode switch, a step deeper and back: drawn again at once
    /** @param {any} m */
    mode(m) { if (m !== undefined) { this._hv.mode = m; this._fresh = true; this.redraw(); } return this._hv.mode; }
    /** @param {any} d */
    deep(d) { if (d !== undefined) { this._hv.deep = d; this._fresh = true; this.redraw(); this.toTop(); } return this._hv.deep; }
    /** @param {Event} ev */
    _click(ev) {
      var path = /** @type {any} */ (ev).composedPath ? /** @type {any} */ (ev).composedPath() : [];
      var el = null;
      for (var i = 0; i < path.length && path[i] !== this._root; i++) {
        if (path[i] && path[i].getAttribute && path[i].hasAttribute('data-act')) { el = path[i]; break; }
      }
      if (!el || el.hasAttribute('disabled')) return;
      if (this._eat) { this._eat = false; return; }
      ev.stopPropagation();
      this._do(el, ev);
    }
    // what a tap on an element with data-act does (the page's own, or the floating switch's: floatShow)
    /** @param {any} el @param {Event} ev */
    _do(el, ev) {
      var act = el.getAttribute('data-act'), id = el.getAttribute('data-id');
      if (this.act && this.act(act, el, ev) === true) return;
      if (act === 'back') { this.deep(null); return; }
      if (act === 'sheet' && id) { window.hkShell.moreInfo(id, this); return; }
      if (act === 'toggle' && id) { this.toggle(id); return; }
      if (act === 'mode') { this.mode(el.getAttribute('data-k')); return; }
      if (act === 'home') {
        var dash = String(location.pathname || '').split('/')[1];
        if (dash) this._act({ action: 'navigate', navigation_path: '/' + dash + '/0' + (location.search || '') }, false);
        return;
      }
      if (act === 'nav') { this._act({ action: 'navigate', navigation_path: el.getAttribute('data-to') }, false); return; }
      if (act === 'run' && id) { this.run(id); return; }
    }
    // a glyph's tap: toggles, unless it is never one tap (a lock, a door, the alarm, the heat: hkCards.neverToggles), which
    // opens its sheet; a scene, a script or a button runs
    /** @param {string} id */
    toggle(id) {
      var d = id.split('.')[0];
      if (d === 'scene' || d === 'script' || d === 'input_button' || d === 'button') { this.run(id); return; }
      if (C.neverToggles && C.neverToggles(this.client, id)) { window.hkShell.moreInfo(id, this); return; }
      this._call('homeassistant', 'toggle', { entity_id: id });
    }
    // a scene, a script or a button: run it
    /** @param {string} id */
    run(id) {
      var d = id.split('.')[0];
      if (d === 'scene') this._call('scene', 'turn_on', { entity_id: id });
      else if (d === 'script') this._call('script', 'turn_on', { entity_id: id });
      else if (d === 'input_button' || d === 'button') this._call(d, 'press', { entity_id: id });
    }
    getCardSize() { return 12; }
  }
  HvPage.CSS = CSS;

  // ------------------------------------------------------------------ A LEVEL'S DRAG (the Wide block's: hk-tile-base.js _levelWire)
  // Across sets it, relative to where the finger lands (the whole tile is 100 %); a drag that starts up or down is the page's
  // scroll. Sent once on letting go and held 2.5 s for the device to answer. While a finger is on it the page draws nothing
  // (a state arriving then waits for the lift), so the slider is never rebuilt under the finger.
  /** @param {any} card */
  function wireLevels(card) {
    var root = card._root, s = /** @type {any} */ (null);
    var T = function () { return window.hkTile || {}; };
    /** @param {string} id */
    var lvOf = function (id) { var st = card.client && card.client.states[id]; return T().levelOf ? T().levelOf(id, st) : null; };
    /** @param {any} el @param {number} p */
    var paint = function (el, p) {
      el.style.setProperty('--v', p + '%');
      var pc = el.querySelector('.pct'); if (pc) pc.textContent = p <= 0 ? 'Off' : p + '%';
      el.classList.toggle('lit', p > 0);
      el.setAttribute('aria-valuenow', String(p));
    };
    root.addEventListener('pointerdown', function (/** @type {PointerEvent} */ ev) {
      if (ev.button > 0) return;
      var el = /** @type {any} */ (ev.target) && /** @type {any} */ (ev.target).closest ? /** @type {any} */ (ev.target).closest('.lv') : null;
      if (!el) return;
      var id = el.getAttribute('data-lv'), lv = lvOf(id);
      if (!lv) return;
      var r = el.getBoundingClientRect();
      s = { el: el, id: id, lv: lv, x: ev.clientX, y: ev.clientY, w: Math.max(1, r.width), pct: lv.off ? 0 : lv.pct, p: null, moved: false, side: false, pid: ev.pointerId };
    });
    root.addEventListener('pointermove', function (/** @type {PointerEvent} */ ev) {
      if (!s || ev.pointerId !== s.pid || s.side) return;
      var dx = ev.clientX - s.x, dy = ev.clientY - s.y;
      if (!s.moved) {
        if (Math.hypot(dx, dy) < 6) return;
        if (Math.abs(dy) > Math.abs(dx)) { s.side = true; return; }
        s.moved = true;
        card._dragging = true;
        s.el.classList.add('drag');
        try { s.el.setPointerCapture(ev.pointerId); } catch (x) { /* a test page */ }
      }
      ev.preventDefault();
      s.p = Math.max(0, Math.min(100, Math.round(s.pct + dx / s.w * 100)));
      paint(s.el, s.p);
    });
    /** @param {PointerEvent} ev @param {boolean} ok */
    var end = function (ev, ok) {
      if (!s || ev.pointerId !== s.pid) return;
      var d = s; s = null;
      if (!d.moved) return;
      card._eat = ok; setTimeout(function () { card._eat = false; }, 0);
      d.el.classList.remove('drag');
      card._dragging = false;
      if (ok && d.p != null && d.p !== d.pct) {
        var c = d.lv.set(d.p);
        card._held = card._held || {};
        card._held[d.id] = { pct: d.p, until: Date.now() + 2500 };
        setTimeout(function () { if (card._held) delete card._held[d.id]; card.redraw(); }, 2600);
        card._call(c[0], c[1], c[2]).then(function (/** @type {boolean} */ good) { if (!good && card._held) { delete card._held[d.id]; card.redraw(); } });
      }
      if (card._pending) { card._pending = false; card.redraw(); }
    };
    root.addEventListener('pointerup', function (/** @type {PointerEvent} */ ev) { end(ev, true); });
    root.addEventListener('pointercancel', function (/** @type {PointerEvent} */ ev) { end(ev, false); });
    root.addEventListener('keydown', function (/** @type {KeyboardEvent} */ ev) {
      var el = /** @type {any} */ (ev.target);
      if (!el || !el.classList || !el.classList.contains('lv')) return;
      var id = el.getAttribute('data-lv'), lv = lvOf(id), k = ev.key;
      if (!lv) return;
      if (k === 'ArrowUp' || k === 'ArrowRight' || k === 'ArrowDown' || k === 'ArrowLeft') {
        ev.preventDefault();
        var p = Math.max(0, Math.min(100, (lv.off ? 0 : lv.pct) + (k === 'ArrowUp' || k === 'ArrowRight' ? 10 : -10))), c = lv.set(p);
        card._call(c[0], c[1], c[2]);
      } else if (k === 'Enter' || k === ' ') { ev.preventDefault(); card._call(lv.toggle[0], lv.toggle[1], lv.toggle[2]); }
    });
  }
  // the level a page draws for an entity: what the device says, or what a drag just set (held until it answers)
  /** @param {any} card @param {string} id @param {any} st */
  function levelNow(card, id, st) {
    var T = window.hkTile || {}, lv = T.levelOf ? T.levelOf(id, st) : null, held = card._held && card._held[id];
    if (!lv) return null;
    var pct = held && Date.now() < held.until ? held.pct : lv.off ? 0 : lv.pct;
    return { lv: lv, pct: pct };
  }
  // a light's fill: its own color, washed toward white, or the warm white of a bulb (the mockups' Pendants)
  /** @param {any} st @param {string} [fallback] */
  function fillOf(st, fallback) {
    var c = st && st.state === 'on' && st.attributes && st.attributes.rgb_color, T = window.hkTile || {};
    // (near white, it is the warm white of a bulb: on the white plate a white fill would not show -- hkTile.lightRgb)
    if (Array.isArray(c) && c.length >= 3 && (!T.lightRgb || T.lightRgb(st))) {
      var mix = function (/** @type {number} */ x) { return Math.round(x * 0.42 + 255 * 0.58); };
      return 'rgb(' + mix(c[0]) + ',' + mix(c[1]) + ',' + mix(c[2]) + ')';
    }
    return fallback || '#ffe6b0';
  }

  // the kit's own element, so its file is one a page asks for (mantel_server/hk_cards.py: a lazy file names its elements)
  class HvKit extends HkBase { _render() { /* nothing: the pages are the kit's cards */ } }
  register('hk-hv-kit-card', HvKit, 'HK HomeView Kit', 'The parts every HomeView page is drawn from. Not a card to place.');
  if (C.unlisted) C.unlisted('hk-hv-kit-card');

  Object.assign(HV, {
    P: P, esc: esc, hue: hue, HUES: HUES, DEEP: DEEP, colorName: colorName, glyphColor: glyphColor, whiteGlyphs: whiteGlyphs, glyph: glyph, iconOf: iconOf, isOn: isOn,
    word: word, sentence: sentence, ago: ago, clock: clock, harvest: harvest, cardOf: cardOf, cardsOf: cardsOf, CSS: CSS, data: data,
    head: head, section: section, chev: chev, svg: svg, SVG: SVG, key: key, cap: cap, seg: seg, plate: plate, tile: tile, level: level,
    row: row, list: list, pill: pill, sectionKey: sectionKey, glance: glance, wellOf: wellOf, where: where, levelNow: levelNow, fillOf: fillOf, Page: HvPage, register: register, C: C, ready: true
  });
  try { window.dispatchEvent(new CustomEvent('hk-hv-ready')); } catch (e) { /* tests */ }
  });
})();
