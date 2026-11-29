// @ts-check
// hk-laundry-page.js -- THE LAUNDRY PAGE'S MACHINES (phase 37, 2026-11-29; docs/phase37/PLAN.md, the mockup the owner approved).
//
//   hk-laundry-machine-card   One row of the page for the house's machines, in Energy's columns (--hk-energy-cols: three on a tablet, two in
//       {machine, machines,   the iPad band, one on a phone). layout 'row' (one machine, a washer-dryer or a house with one): the machine's
//        layout, height}      plate (two columns) with its Power key, and beside it by state -- Controls while it runs (Pause / Stop, Wrinkle
//                             Prevent, Drum Light, When It's Done) or Next Load while it waits for one (cycle, temperature, dry level, spin,
//                             when, options, the machine's own estimate and Start). layout 'compact' (two or more machines, a washer and
//                             a dryer): one plate per machine with its keys inside, side by side where the row has room, and Next Load
//                             opened under the plate that is ready. The card draws every state itself, so a machine that finishes does not
//                             rebuild the page: the page builder (hk-strategy-pages.js) only says which machines.
//
// The reads are hk-laundry.js's (look, panel, controls: hk_core/laundry.py has the same rules); every change is one service call
// (hkLaundry.controlCall) sent the way the Laundry block sends one. READ WHEN TOLD (rule 13): _render reads what it shows, _sigOf the
// ids hkLaundry.ids lists; nothing loops here but the drawing while a machine runs (hk-laundry.js CSS: Motion's hk-still, the
// Background's Animations). Glass is the plate's own (hkCards.pageCardCss), nothing is fixed, nothing has a layer.
(function () {
  'use strict';
  if (window.hkLaundryPage) return;                    // double-load guard
  window.hkLaundryPage = { version: '1.0.0' };

  function whenBase(fn) {
    if (window.hkCards && window.hkCards.register) return fn(window.hkCards);
    window.addEventListener('hk-cards-ready', function () {
      if (window.hkCards && window.hkCards.register) fn(window.hkCards);
      else console.error('[hk-laundry-page] hk-cards-ready fired without hk-base.js');
    }, { once: true });
  }

  whenBase(function (C) {
  if (window.hkLaundryPage.Card) return;
  var HkBase = C.HkBase, register = C.register, esc = C.esc, v = C.v, T = C.TYPE;
  function type(role) {
    var t = T[role];
    return 'font-size:' + t.size + 'px;font-weight:' + t.weight + (t.track ? ';letter-spacing:' + t.track : '');
  }
  var RED = (C.ACCENTS && C.ACCENTS.red) || '#ff453a', MINT = (C.ACCENTS && C.ACCENTS.mint) || '#63e6e2';
  var MIN = 60000;
  // the glyphs of the keys and rows, drawn on a 24 grid in the currentColor
  var G = {
    pause:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.5" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1.5" fill="currentColor"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" fill="currentColor"/></svg>',
    stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    power: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v8M6.3 6.8a8 8 0 1 0 11.4 0" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    bell:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
      'stroke-linejoin="round"/></svg>',
    lock:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" ' +
      'fill="none" stroke="currentColor" stroke-width="2.2"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    updown:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9l5-5 5 5M7 15l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    wave:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9c2-2 4-2 6 0s4 2 6 0 3-1.5 4-1M4 15c2-2 4-2 6 0s4 2 6 0 3-1.5 4-1" fill="none" stroke="currentColor" stroke-width="1.9" ' +
      'stroke-linecap="round"/></svg>',
    bulb:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z" fill="none" stroke="currentColor" ' +
      'stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  var WHY = { wrinkle: 'Tumbles now and then after it’s dry' };
  var CSS = [
    ':host{display:block;min-width:0}',
    C.pageCardCss('lp'),
    'hk-plate.lp{height:auto;position:relative;min-width:0}',
    '.grid{display:grid;grid-template-columns:var(--hk-energy-cols,repeat(3,minmax(0,1fr)));gap:var(--hk-gap,10px);align-items:stretch}',
    '.grid.cmp{grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr))}',
    '.mc.two{grid-column:var(--hk-energy-hero,span 2);min-height:var(--hk-lp-h,332px)}.mc.one{grid-column:var(--hk-energy-hl,auto)}',
    '.side{grid-column:var(--hk-energy-hl,auto)}.side.next{grid-column:var(--hk-energy-hero,span 2)}',
    '.cmp .next{grid-column:1/-1}.mc.cp{grid-column:auto;min-height:0}',
    '.ttl b{' + type('headline') + ';flex:none}.ttl span{' + type('body') + ';min-width:0;overflow:hidden;text-overflow:ellipsis}',
    // (a plate a third of a small page wide, or a phone's Next Load: its title alone, the rows' second lines left out)
    '@container (max-width:480px){.nl .ttl span{display:none}}@container (max-width:330px){.ctl .ttl span,.ln .tx span{display:none}}',
    // the Power key: a 44 px circle at the plate's top right, white while on, the key's dark when off
    '.pwr{all:unset;box-sizing:border-box;position:absolute;top:16px;right:16px;width:44px;height:44px;border-radius:22px;display:grid;place-items:center;cursor:pointer;',
    '  background:' + v('key') + ';color:' + v('ink') + ';-webkit-tap-highlight-color:transparent}',
    '.pwr[aria-pressed=true]{background:' + C.SELECTED_BG + ';color:' + C.SELECTED_TEXT + ';text-shadow:none}',
    '.pwr svg{width:20px;height:20px}.pwr:active{opacity:.8}.pwr[disabled]{opacity:.4;cursor:default}',
    // THE MACHINE'S PLATE
    '.mc{padding:20px 22px;display:flex;flex-direction:column;gap:0}',
    '.mc .top{display:flex;gap:26px;flex:1;min-height:0}',
    '.mc .art{width:214px;flex:none;display:flex;align-items:center;justify-content:center}',
    '.mc .col{flex:1;min-width:0;display:flex;flex-direction:column;padding-right:46px}',
    '.lbl{' + C.labelCss('label') + ';line-height:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.hero{' + type('hero') + ';line-height:52px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.hero.mint{color:' + MINT + '}.hero.red{color:' + RED + '}',
    '.sub{' + type('headline') + ';font-weight:500;color:' + v('ink-2') + '}',
    '.sub2{' + type('body') + ';color:' + v('ink-2') + '}',
    '.steps{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);column-gap:8px;margin-top:20px}',
    '.steps .b{height:6px;border-radius:3px;background:' + v('line-strong') + ';overflow:hidden}.steps .b i{display:block;height:100%}',
    '.steps .n{' + type('body') + ';font-weight:600;color:' + v('ink-2') + ';margin-top:7px}.steps .now .n{color:' + v('ink') + ';font-weight:700}',
    '.steps .s{display:flex;flex-direction:column}',
    // what it is set to: a row of readings, the value over its name
    '.rd{display:grid;text-align:left;column-gap:12px;row-gap:10px;border-top:1px solid ' + v('line') + ';padding-top:12px;margin-top:auto}',
    '.rd b{display:block;' + type('headline') + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.rd span{display:block;' + type('caption') + ';color:' + v('ink-2') + '}',
    '.lockn{display:flex;align-items:center;gap:6px;' + type('caption') + ';color:' + v('ink-3') + ';margin-top:8px}.lockn svg{width:13px;height:13px;flex:none}',
    '.mc .foot{margin-top:auto;display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
    '.mc .foot .note{margin-left:auto;' + type('caption') + ';color:' + v('ink-2') + ';text-align:right}',
    // the machine's plate on its own, one column (a machine that waits for a load): drawing over words, the readings at the foot
    '.mc.one{align-items:stretch}.mc.one .top{flex:1;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:6px}',
    '.mc.one .art{width:min(100%,190px)}.mc.one .col{padding-right:0;align-items:center;width:100%;flex:none}',
    '.mc.one .lbl{position:absolute;top:20px;left:22px;right:70px;text-align:left}.mc.one .rd{width:100%;margin-top:auto;padding-top:12px}',
    // (one column wide: the cycle's name across the plate, the rest two across under it)
    '.mc.one .rd{grid-template-columns:repeat(2,minmax(0,1fr)) !important;row-gap:10px}.mc.one .rd .cy{grid-column:1/-1}',
    '.mc.one .rd b{white-space:normal}.mc.one .hero{margin-top:0}.mc.one .foot{margin-top:14px}.mc.one .foot .note{margin-left:0;text-align:left;flex-basis:100%}',
    // KEYS: the standard capsules (DESIGN.md: 44 px for a key, the key's fill, a white one for what is on, dark words on it)
    '.key{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 22px;border-radius:22px;cursor:pointer;',
    '  background:' + v('key') + ';color:' + v('ink') + ';font-size:17px;font-weight:600;line-height:1;white-space:nowrap;-webkit-tap-highlight-color:transparent}',
    '.key.lit,.chip.on,.sc button.on{background:' + C.SELECTED_BG + ';color:' + C.SELECTED_TEXT + ';text-shadow:none}',
    '.key.stop{color:' + v('fail') + '}.key.sm{font-size:15px;padding:0 16px}.key.ic{width:44px;padding:0}',
    '.key svg{width:18px;height:18px;flex:none}.key.ic svg{width:20px;height:20px}',
    '.key:active,.chip:active,.sc button:active,.menu:active,.tog:active{opacity:.8}',
    '.key[disabled],.chip[disabled],.sc button[disabled],.menu[disabled],.tog[disabled]{opacity:.4;cursor:default}',
    '.key:focus-visible,.chip:focus-visible,.sc button:focus-visible,.menu:focus-visible,.tog:focus-visible,.pwr:focus-visible{outline:2px solid ' + v('ink-2') + ';outline-offset:2px}',
    '.keys{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:14px 0}',
    '.why{' + type('caption') + ';color:' + v('ink-3') + ';margin:-6px 0 8px}',
    // CONTROLS: rows of a name and an On / Off key, hairlines between
    '.ctl{padding:20px 22px 8px}',
    '.ln{display:flex;align-items:center;gap:12px;min-height:52px;border-top:1px solid ' + v('line') + ';color:' + v('ink') + '}',
    'a.ln{text-decoration:none;color:inherit;cursor:pointer}',
    '.ln > svg{width:22px;height:22px;flex:none}.ln .tx{flex:1;min-width:0}',
    '.ln .tx b{display:block;' + type('headline') + '}.ln .tx span{display:block;' + type('caption') + ';color:' + v('ink-2') + '}',
    '.ln .go{display:flex;color:' + v('mark') + '}.ln .go svg{width:16px;height:16px}',
    '.tog{all:unset;box-sizing:border-box;height:32px;min-width:64px;border-radius:16px;display:grid;place-items:center;padding:0 14px;cursor:pointer;',
    '  background:' + v('key') + ';color:' + v('ink') + ';font-size:15px;font-weight:600;-webkit-tap-highlight-color:transparent}',
    '.tog[aria-pressed=true]{background:' + C.SELECTED_BG + ';color:' + C.SELECTED_TEXT + ';text-shadow:none}',
    // NEXT LOAD
    '.nl{padding:20px 22px;gap:0}.nl .lbl{margin-top:16px}.nl .lbl:first-of-type{margin-top:14px}',
    '.chips{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin-top:8px}',
    // (the ninth cycle only where five fit across: under that the nine and "All" would leave a row of one)
    '@container (max-width:700px){.chips .x9{display:none}}',
    '.chip{all:unset;box-sizing:border-box;height:40px;border-radius:20px;display:flex;align-items:center;justify-content:center;gap:6px;padding:0 12px;cursor:pointer;',
    '  background:' + v('key') + ';color:' + v('ink') + ';font-size:15px;font-weight:600;white-space:nowrap;-webkit-tap-highlight-color:transparent}',
    '.chip svg{width:13px;height:13px;flex:none}.chip .t{min-width:0;overflow:hidden;text-overflow:ellipsis}',
    '.two2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:22px}',
    '.sc{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);height:40px;border-radius:20px;background:' + v('key') + ';padding:3px;gap:2px;margin-top:8px}',
    '.sc button{all:unset;box-sizing:border-box;border-radius:17px;display:grid;place-items:center;cursor:pointer;' + C.PILL_LABEL + ';white-space:nowrap;',
    '  overflow:hidden;text-overflow:ellipsis;padding:0 4px;-webkit-tap-highlight-color:transparent}',
    '.menu{all:unset;box-sizing:border-box;width:100%;height:40px;border-radius:20px;display:flex;align-items:center;justify-content:space-between;padding:0 14px 0 16px;margin-top:8px;' +
      'cursor:pointer;',
    '  background:' + v('key') + ';color:' + v('ink') + ';font-size:15px;font-weight:600;-webkit-tap-highlight-color:transparent}',
    '.menu svg{width:15px;height:15px;color:' + v('mark') + '}',
    '.opts{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.opts .chip{padding:0 16px}',
    '.est{margin-top:auto;border-top:1px solid ' + v('line') + ';padding-top:16px;display:flex;align-items:center;gap:16px}.nl .est{margin-top:18px}',
    '.est .tx{flex:1;min-width:0}.est .tx b{display:block;' + type('title') + '}.est .tx span{display:block;' + type('body') + ';color:' + v('ink-2') + '}',
    '.key.start{height:52px;border-radius:26px;padding:0 34px;font-size:19px}',
    '.none{' + type('body') + ';color:' + v('ink-2') + ';margin:auto 0}',
    // NARROW (a phone, an iPad's half): the machine's drawing over its words; Next Load's cycles two across
    // (a plate under 700 wide: the settings two across, each with room for its words)
    '@container (max-width:700px){.mc.two .rd{grid-template-columns:repeat(2,minmax(0,1fr)) !important}}',
    '@container (max-width:560px){.mc.two .top,.mc.cp .top{flex-direction:column;align-items:center;text-align:center;gap:6px}.mc.two .col,.mc.cp .col{padding-right:0;align-items:center;width:100%}',
    '  .mc.two .art,.mc.cp .art{width:150px}.mc.two .hero,.mc.cp .hero{font-size:30px;line-height:36px;font-weight:700;letter-spacing:-.6px}.mc .lbl{align-self:flex-start}.steps,.rd{width:100%}',
    '  .rd{grid-template-columns:repeat(2,minmax(0,1fr)) !important}.chips{grid-template-columns:repeat(2,minmax(0,1fr))}.two2{grid-template-columns:minmax(0,1fr)}',
    '  .est{flex-direction:column;align-items:stretch}.key.start{width:100%}.cmp .mc{padding:16px 18px 18px}}',
    '@media (max-width:640px){.mc.two,.mc.one{min-height:0}.chips{grid-template-columns:repeat(2,minmax(0,1fr))}.two2{grid-template-columns:minmax(0,1fr);row-gap:0}' +
      '.mc.two .art,.mc.cp .art{width:150px}.mc.one .art{width:150px}.mc.one .hero{font-size:30px;line-height:36px;font-weight:700;letter-spacing:-.6px}}'
  ].join('');
  var CSS_END = '@media (prefers-reduced-motion:reduce){.pwr:active,.key:active{opacity:1}}';

  function area(client, id) {
    var L = window.hkLaundry, m = L.byId(client, id), a = m ? L.areaOf(client, m) : null;
    return a && client.areas && client.areas[a] ? client.areas[a].name || '' : '';
  }
  function clockWords(ms) {
    var d = new Date(ms), h = d.getHours(), mi = d.getMinutes();
    return ((h % 12) || 12) + ':' + (mi < 10 ? '0' : '') + mi + ' ' + (h < 12 ? 'AM' : 'PM');
  }
  function dur(s) { var m = Math.max(1, Math.round(s / 60)), h = Math.floor(m / 60); return h ? h + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min'; }
  // THE MACHINE'S OWN ESTIMATE while it waits for a load: its time sensor, where it says one in the future (a finish time) or a duration; null otherwise
  function estimate(client, m, now) {
    var st = m && m.time && client.states ? client.states[m.time] : null;
    if (!st) return null;
    var a = st.attributes || {}, val = st.state, sec = null;
    if (a.device_class === 'timestamp' || /^\d{4}-\d\d-\d\dT/.test(String(val))) { var t = Date.parse(val); sec = isFinite(t) && t > now ? (t - now) / 1000 : null; }
    else {
      var n = parseFloat(val), u = String(a.unit_of_measurement || 'min').toLowerCase();
      if (isFinite(n) && n > 0) sec = /^(s|sec|seconds?)$/.test(u) ? n : /^(h|hr|hours?)$/.test(u) ? n * 3600 : n * 60;
    }
    return sec ? { sec: sec, ends: now + sec * 1000 } : null;
  }
  // WHETHER THE LAUNDRY'S NOTIFICATIONS ARE ON ("When It's Done"): another part of the phase adds a 'laundry' category to Notifications
  // (hk_core/notifications); the settings feed says it when it has a list of the notifications' items (each with its `category`). Without
  // that list this screen cannot tell: null, and the row says what it does ("Notify the phones")
  function notifyOn() {
    var S = window.hkSettings, n = null;
    try { n = S && S.get ? S.get('notifications', null) : null; } catch (e) { n = null; }
    var items = n && Array.isArray(n.items) ? n.items : null;
    return items ? items.some(function (i) { return i && i.category === 'laundry'; }) : null;
  }
  // WHERE THE LAUNDRY'S NOTIFICATIONS ARE SET (Settings -> Notifications -> Laundry, '#/features/notify/c/laundry'), in either host (/hk-settings forwards to Mantel Settings with its fragment kept);
  // null where
  // a person may not open settings (Mantel gives a wall tablet or a Child none: hkShell.screensaverEditor is its answer for who may)
  function settingsHref() {
    var S = window.hkShell;
    if (S && typeof S.screensaverEditor === 'function' && !S.screensaverEditor('x')) return null;
    return ((window.__mantelBase || '') + '/hk-settings#/features/notify/c/laundry');
  }

  class HkLaundryMachineCard extends HkBase {
    static get CSS() { return CSS + (window.hkLaundry ? window.hkLaundry.CSS : '') + CSS_END; }
    getCardSize() { return 6; }
    _all() {
      var L = window.hkLaundry, c = this._config || {}, all = L && this.client ? L.machines(this.client) : [];
      var want = c.machines || (c.machine ? [c.machine] : null);
      return want ? all.filter(function (m) { return want.indexOf(m.id) >= 0; }) : all;
    }
    _machines() {
      var L = window.hkLaundry, list = this._all();
      // a leak or an error first, the house's order otherwise
      var rank = {}, self = this;
      list.forEach(function (m) { var s = L.stateOf(self.client, m); rank[m.id] = (L.look(self.client, m).state === 'leak' || s === 'error') ? 0 : 1; });
      return list.map(function (m, i) { return { m: m, i: i }; }).sort(function (a, b) { return rank[a.m.id] - rank[b.m.id] || a.i - b.i; }).map(function (x) { return x.m; });
    }
    _sigOf() {
      var L = window.hkLaundry, s = (this.client && this.client.states) || {}, out = (this._ver || 0) + '|' + JSON.stringify(this._config || {}) + '|' + Math.floor(Date.now() / 30000) + '|';
      if (!L || !this.client) return out + 'none';
      this._all().forEach(function (m) {
        out += m.id + ':';
        L.ids(this.client, m).forEach(function (id) { var st = s[id]; out += id + '=' + (st ? st.state + '@' + (st.last_changed || '') : 'x') + ';'; });
      }, this);
      return out + (this._open || '');
    }
    redraw() { this._ver = (this._ver || 0) + 1; this._hkSig = null; if (this.client) super.redraw(); }
    connectedCallback() {
      super.connectedCallback();
      var self = this;
      clearInterval(this._tick);
      // (the time left and "Finished 12 min ago" move on with the minutes; the host's own look is every 15 s and the signature holds half a minute)
      this._tick = setInterval(function () { self.redraw(); }, 30000);
    }
    disconnectedCallback() {
      super.disconnectedCallback();
      clearInterval(this._tick); this._tick = null;
    }
    // ---------------------------------------------------------------- one machine, as the page draws it
    _view(m, now) {
      var L = window.hkLaundry, o = L.look(this.client, m, now), pn = L.panel(this.client, m, o), c = L.controls(this.client, m);
      var off = pn.power && !pn.power.on;
      var title = o.title, sub = o.sub;
      if (o.machine === 'off' && o.state === 'off') {
        title = off ? 'Off' : 'Ready';
        sub = off ? 'Turn it on to set up a load' : '';
      }
      // UNAVAILABLE: hkLaundry reads a status that is gone, with a step beside it that is gone too, as Off; here it is told as it is
      var gone = function (id) { var x = id && client.states ? client.states[id] : null; return !!x && String(x.state) === 'unavailable'; }, client = this.client;
      var dead = o.state === 'off' && (gone(m.status) || (!m.status && (gone(m.running) || gone(m.power))));
      if (dead) { title = 'Unavailable'; sub = 'Not answering'; }
      var tone = o.state === 'leak' || o.state === 'error' ? 'red' : o.state === 'done' || o.state === 'wrinkle' ? 'mint' : '';
      var settable = L.settable(o.machine) && !dead;
      return { m: m, o: o, pn: pn, c: c, off: off, dead: dead, title: title, sub: sub, tone: tone, settable: settable, label: o.kind === 'combo' ? L.KIND_NAMES.combo : o.name };
    }
    _art(vw) {
      var L = window.hkLaundry, o = vw.o, key = o.state + '|' + o.kind + '|' + L.display(o);
      this._arts = this._arts || {};
      var a = this._arts[vw.m.id];
      if (!a || a.key !== key) a = this._arts[vw.m.id] = { key: key, html: L.art(o.state, o.kind, { display: L.display(o), label: vw.label + ', ' + o.title }) };
      return a.html;
    }
    _power(vw) {
      var p = vw.pn.power;
      if (!p) return '';
      return '<button type="button" class="pwr" data-act="power" data-m="' + esc(vw.m.id) + '" aria-label="Power: ' + (p.on ? 'on' : 'off') + '" aria-pressed="' + p.on +
        '"' + (p.can ? '' : ' disabled') + '>' + G.power + '</button>';
    }
    _steps(o) {
      if (!o.steps) return '';
      return '<div class="steps">' + o.steps.map(function (s) {
        return '<div class="s' + (s.now ? ' now' : '') + '"><div class="b"><i style="width:' + (s.done ? 100 : s.now ? 50 : 0) + '%;background:' + (s.color || MINT) + '"></i></div><div class="n">' +
          esc(s.name) + '</div></div>';
      }).join('') + '</div>';
    }
    // what it is set to, as readings (locked while it runs); the machine's own settings, else what hkLaundry.facts finds
    _readings(vw, max) {
      var L = window.hkLaundry, rows = vw.pn.settings.map(function (r) { return { t: r.word || r.value, b: r.name, role: r.role }; }).filter(function (r) { return r.t; });
      if (!rows.length) rows = L.facts(this.client, vw.o).filter(function (r) { return r.b !== 'Progress'; });
      rows = rows.slice(0, max || 4);
      if (!rows.length) return '';
      var cols = (rows[0].role === 'cycle' || rows[0].b === 'Cycle' ? '1.6fr ' : '1fr ') + 'repeat(' + (rows.length - 1) + ',minmax(0,1fr))';
      return '<div class="rd" style="grid-template-columns:' + cols + '">' +
        rows.map(function (r) { return '<div' + (r.role === 'cycle' ? ' class="cy"' : '') + '><b>' + esc(r.t) + '</b><span>' + esc(r.b) + '</span></div>'; }).join('') + '</div>';
    }
    _subline(vw) {
      var o = vw.o;
      return esc(vw.sub) + (o.runs && o.endsWords && o.left != null && vw.sub ? ' · ' + esc(o.endsWords) : '');
    }
    // THE KEYS ON A LIVE MACHINE: Pause or Resume, Stop -- where it offers them (dimmed, with why, where Remote Control is off)
    _live(vw) {
      var o = vw.o, c = vw.c, out = [], going = o.runs;
      if (!going) return out;
      if (o.machine === 'paused' && c.resume) out.push({ k: 'resume', name: 'Resume', g: G.play, lit: true });
      else if (o.machine !== 'paused' && o.machine !== 'delayed' && c.pause) out.push({ k: 'pause', name: 'Pause', g: G.pause, lit: true });
      if (c.stop) out.push({ k: 'stop', name: 'Stop', g: G.stop, stop: true });
      return out;
    }
    _keyHtml(vw, k, extra) {
      var dis = vw.c.why && k.k !== 'clear' ? ' disabled' : '';
      return '<button type="button" class="key' + (k.lit ? ' lit' : '') + (k.stop ? ' stop' : '') + (extra || '') + '" data-act="' + k.k + '" data-m="' + esc(vw.m.id) + '"' + dis +
        ' aria-label="' + esc(k.name + ' the ' + String(vw.m.name || 'machine').toLowerCase()) + '">' + k.g + esc(k.name) + '</button>';
    }
    _holds(vw) { return vw.o.held && (vw.o.machine === 'done' || vw.o.machine === 'wrinkle'); }
    _liveRow(vw, role) {
      var r = vw.pn.live.filter(function (x) { return x.role === role; })[0];
      return r || null;
    }
    // ---------------------------------------------------------------- the plates
    _machinePlate(vw, wide) {
      var o = vw.o, L = window.hkLaundry, rd = this._readings(vw, wide ? 4 : 3);
      var held = this._holds(vw), hours = (window.hkCards.setting && window.hkCards.setting('features.laundry_clear', 4)) || 4;
      var foot = '';
      if (held) foot = '<div class="foot"><button type="button" class="key lit" data-act="clear" data-m="' + esc(vw.m.id) + '">' + G.check + 'Clear</button>' +
        '<span class="note">Clears when the door opens, or after ' + esc(String(hours)) + ' hours</span></div>';
      var lockn = wide && o.runs && vw.pn.settings.length ? '<div class="lockn">' + G.lock + 'Settings are set before a load starts</div>' : '';
      return '<hk-plate class="lp mc ' + (wide ? 'two' : 'one') + '" data-hk-role="card" role="group" aria-label="' + esc(vw.label + ', ' + vw.title) + '" data-m="' + esc(vw.m.id) + '">' +
        this._power(vw) + '<div class="top"><div class="art">' + this._art(vw) + '</div><div class="col"><div class="lbl">' +
        esc(vw.label + (area(this.client, vw.m.id) ? ' · ' + area(this.client, vw.m.id) : '')) + '</div><div class="hero ' + vw.tone + '">' + esc(vw.title) + '</div>' +
        '<div class="sub">' + this._subline(vw) + '</div>' + (wide ? this._steps(o) : '') + (wide ? rd : '') + lockn + '</div></div>' + (wide ? '' : rd) + foot + '</hk-plate>';
    }
    _controls(vw) {
      var o = vw.o, keys = this._live(vw), self = this;
      var head = '<div class="ttl"><b>Controls</b>' + (o.remote !== null ? '<span>Remote Control ' + (o.remote ? 'on' : 'off') + '</span>' : '') + '</div>';
      var kh = keys.length ? '<div class="keys">' + keys.map(function (k) { return self._keyHtml(vw, k); }).join('') + '</div>' + (vw.c.why ? '<div class="why">' + esc(vw.c.why) + '</div>' : '') :
        '<div class="why" style="margin:14px 0">' + esc(o.runs ? 'This machine doesn’t take Pause or Stop from here.' : vw.title === 'Unavailable' ? 'Not answering.' :
          'Nothing to set here. Start a load at the ' + (o.kind === 'dryer' ? 'dryer' : 'washer') + '; its controls show here while it runs.') + '</div>';
      if (this._holds(vw)) kh = '<div class="keys"><button type="button" class="key lit" data-act="clear" data-m="' + esc(vw.m.id) + '">' + G.check + 'Clear</button></div>';
      var rows = '';
      var wr = this._liveRow(vw, 'wrinkle'), dl = this._liveRow(vw, 'light');
      var row = function (r, glyph, why) {
        return '<div class="ln">' + glyph + '<div class="tx"><b>' + esc(r.name) + '</b>' + (why ? '<span>' + esc(why) + '</span>' : '') + '</div>' +
          '<button type="button" class="tog" data-act="live" data-role="' + r.role + '" data-m="' + esc(vw.m.id) + '" aria-pressed="' + !!r.on + '"' + (r.can ? '' : ' disabled') + '>' +
          (r.on ? 'On' : 'Off') + '</button></div>';
      };
      if (wr) rows += row(wr, G.wave, WHY.wrinkle);
      if (dl) rows += row(dl, G.bulb, '');
      rows += this._whenRow();
      return '<hk-plate class="lp ctl side" data-hk-role="card" role="group" aria-label="Controls">' + head + kh + rows + '</hk-plate>';
    }
    // WHEN IT'S DONE: opens Settings -> Notifications (Laundry); says whether they are on where the settings feed says
    _whenRow() {
      var on = notifyOn(), href = settingsHref(), words = on === null ? 'Notify the phones' : on ? 'Laundry notifications are on' : 'Laundry notifications are off';
      var inner = G.bell + '<div class="tx"><b>When It’s Done</b><span>' + words + '</span></div>' + (href ? '<span class="go">' + G.chev + '</span>' : '');
      return href ? '<a class="ln" href="' + esc(href) + '" data-act="when-done">' + inner + '</a>' : '<div class="ln">' + inner + '</div>';
    }
    _chipFor(vw, r, ch, on, i) {
      return '<button type="button" class="chip' + (on ? ' on' : '') + (i === 8 ? ' x9' : '') + '" data-act="set" data-role="' + r.role + '" data-m="' + esc(vw.m.id) + '" data-val="' + esc(ch.value) +
        '" aria-pressed="' + on + '"' +
        (r.can && !vw.off ? '' : ' disabled') + '><span class="t">' + esc(ch.name) + '</span></button>';
    }
    _seg(vw, r, label) {
      var self = this;
      return '<div><div class="lbl">' + esc(label || r.name) + '</div><div class="sc" role="group" aria-label="' + esc(r.name) + '">' + r.choices.map(function (ch) {
        var on = ch.value === r.value;
        return '<button type="button" data-act="set" data-role="' + r.role + '" data-m="' + esc(vw.m.id) + '" data-val="' + esc(ch.value) + '" class="' + (on ? 'on' : '') + '" aria-pressed="' + on +
          '"' +
          (r.can && !vw.off ? '' : ' disabled') + '>' + esc(ch.name) + '</button>';
      }).join('') + '</div></div>';
    }
    _menu(vw, r) {
      return '<div><div class="lbl">' + esc(r.name) + '</div><button type="button" class="menu" data-act="menu" data-role="' + r.role + '" data-m="' + esc(vw.m.id) + '"' +
        (r.can && !vw.off ? '' : ' disabled') + '>' +
        '<span>' + esc(r.word || '') + '</span>' + G.updown + '</button></div>';
    }
    // the most common cycles first: the one chosen now, then by how often the week's loads ran it, then the machine's own order
    _cycles(vw, r, now) {
      var L = window.hkLaundry, cnt = {};
      var ls = window.hkLaundryHistory && window.hkLaundryHistory.loadsOf ? window.hkLaundryHistory.loadsOf(this.client, vw.m, this, now) : null;
      (ls || []).forEach(function (x) { if (x.cycle) cnt[x.cycle] = (cnt[x.cycle] || 0) + 1; });
      return r.choices.map(function (ch, i) { return { ch: ch, i: i, now: ch.value === r.value ? 1 : 0, n: cnt[ch.name] || 0 }; })
        .sort(function (a, b) { return b.now - a.now || b.n - a.n || a.i - b.i; }).map(function (x) { return x.ch; });
    }
    _nextLoad(vw, now) {
      var self = this, L = window.hkLaundry, pn = vw.pn, byRole = {};
      pn.settings.forEach(function (r) { byRole[r.role] = r; });
      var h = '<div class="ttl"><b>Next Load</b><span>' + esc(vw.off ? 'Turn it on first' : 'Load the drum and close the door first') + '</span></div>';
      var cy = byRole.cycle;
      if (cy) {
        var ordered = this._cycles(vw, cy, now), max = 9, shown = ordered.length > max + 1 ? ordered.slice(0, max) : ordered;
        h += '<div class="lbl">Cycle</div><div class="chips">' + shown.map(function (ch, i) { return self._chipFor(vw, cy, ch, ch.value === cy.value, i); }).join('') +
          (shown.length < ordered.length ? '<button type="button" class="chip" data-act="all-cycles" data-m="' + esc(vw.m.id) + '"' + (cy.can && !vw.off ? '' : ' disabled') + '>All ' +
            ordered.length + G.chev + '</button>' : '') + '</div>';
      }
      var seg = function (role) { var r = byRole[role]; return r ? (r.choices.length <= 5 ? self._seg(vw, r) : self._menu(vw, r)) : ''; };
      var a = seg('temperature') + seg('dry_level');
      if (a) h += '<div class="two2" style="margin-top:18px">' + a + '</div>';
      var wh = this._whenControl(vw), b = (byRole.spin ? this._menu(vw, byRole.spin) : '') + (byRole.dry_time ? this._menu(vw, byRole.dry_time) : '') + wh;
      if (b) h += '<div class="two2" style="margin-top:16px">' + b + '</div>';
      if (pn.options.length) {
        h += '<div class="lbl">Options</div><div class="opts">' + pn.options.map(function (r) {
          return '<button type="button" class="chip' + (r.on ? ' on' : '') + '" data-act="live" data-role="' + r.role + '" data-m="' + esc(vw.m.id) + '" aria-pressed="' + !!r.on + '"' +
            (r.can && !vw.off ? '' : ' disabled') + '><span class="t">' + esc(r.name) + '</span></button>';
        }).join('') + '</div>';
      }
      // the machine's own estimate (its time sensor), and Start where it may; the reason it can't, in place of the key's words
      var est = estimate(this.client, vw.m, now), st = pn.start, why = st && !st.ok ? st.why : null;
      if (!st) why = 'Start it at the ' + (vw.o.kind === 'dryer' ? 'dryer' : 'washer') + '.';
      h += '<div class="est"><div class="tx">' + (est ? '<b>About ' + esc(dur(est.sec)) + '</b><span>Done at ' + esc(clockWords(est.ends)) + ' · the machine’s own estimate</span>' :
        '<b>' + (why ? 'Ready to set up' : 'Ready') + '</b><span>' + esc(why || 'Start it when the drum is loaded') + '</span>') + '</div>' +
        '<button type="button" class="key lit start" data-act="start" data-m="' + esc(vw.m.id) + '"' + (st && st.ok ? '' : ' disabled') + '>' + G.play + 'Start</button></div>';
      return '<hk-plate class="lp nl side next" data-hk-role="card" role="group" aria-label="Next Load">' + h + '</hk-plate>';
    }
    // START: Now, Finish By... (a time), Delay... (hours), where the machine has them
    _whenControl(vw) {
      var pn = vw.pn, d = pn.when.filter(function (r) { return r.role === 'delay'; })[0], f = pn.when.filter(function (r) { return r.role === 'finish_by'; })[0];
      if (!d && !f) return '';
      var sel = (this._whenSel || {})[vw.m.id], hours = d ? parseFloat(d.value) : 0, dis = vw.off || !((d && d.can) || (f && f.can)) ? ' disabled' : '';
      var which = hours > 0 ? 'delay' : sel === 'finish' && f ? 'finish' : 'now', id = esc(vw.m.id);
      var b = function (k, text) { return '<button type="button" data-act="when" data-w="' + k + '" data-m="' + id + '" class="' + (which === k ? 'on' : '') + '" aria-pressed="' + (which === k) +
        '"' + dis + '>' + text + '</button>'; };
      return '<div><div class="lbl">Start</div><div class="sc" role="group" aria-label="When to start">' + b('now', 'Now') +
        (f ? b('finish', 'Finish By…') : '') + (d ? b('delay', hours > 0 ? 'Delay ' + esc(String(hours)) + ' h' : 'Delay…') : '') + '</div></div>';
    }
    // ONE PLATE PER MACHINE, keys inside (two or more machines; the Tablet-Pair board)
    _compact(vw, open) {
      var self = this, o = vw.o, keys = this._live(vw), c = vw.c;
      var rd = vw.pn.settings.map(function (r) { return r.word || r.value; }).filter(Boolean).slice(0, 3).join(' · ');
      var foot = '';
      if (this._holds(vw)) foot = '<button type="button" class="key lit" data-act="clear" data-m="' + esc(vw.m.id) + '">' + G.check + 'Clear</button>';
      else foot = keys.map(function (k) { return self._keyHtml(vw, k); }).join('');
      var wr = this._liveRow(vw, 'wrinkle'), dl = this._liveRow(vw, 'light');
      if (wr) foot += '<button type="button" class="key sm' + (wr.on ? ' lit' : '') + '" data-act="live" data-role="wrinkle" data-m="' + esc(vw.m.id) + '" aria-pressed="' + !!wr.on + '"' +
        (wr.can ? '' : ' disabled') + '>Wrinkle Prevent</button>';
      if (dl) foot += '<button type="button" class="key sm' + (dl.on ? ' lit' : '') + '" data-act="live" data-role="light" data-m="' + esc(vw.m.id) + '" aria-pressed="' + !!dl.on + '"' +
        (dl.can ? '' : ' disabled') + '>Drum Light</button>';
      if (vw.settable && vw.pn.settings.length) foot += '<button type="button" class="key sm' + (open ? ' lit' : '') + '" data-act="open-next" data-m="' + esc(vw.m.id) + '" aria-pressed="' + !!open +
        '">Next Load</button>';
      foot += this._whenKey();
      return '<hk-plate class="lp mc cp" data-hk-role="card" role="group" aria-label="' + esc(vw.label + ', ' + vw.title) + '">' + this._power(vw) +
        '<div class="top"><div class="art" style="width:150px">' + this._art(vw) + '</div><div class="col"><div class="lbl">' + esc(vw.label) +
          (area(this.client, vw.m.id) ? ' · ' + esc(area(this.client, vw.m.id)) : '') +
        '</div><div class="hero ' + vw.tone + '">' + esc(vw.title) + '</div><div class="sub">' + this._subline(vw) + '</div>' +
        (rd ? '<div class="sub2" style="margin-top:12px">' + esc(rd) + '</div>' : '') + '</div></div>' + this._steps(o) +
        '<div class="foot" style="margin-top:14px">' + foot + '</div>' + (c.why && keys.length ? '<div class="why" style="margin:8px 0 0">' + esc(c.why) + '</div>' : '') + '</hk-plate>';
    }
    _whenKey() {
      var href = settingsHref();
      if (!href) return '';
      return '<a class="key sm ic" style="margin-left:auto" href="' + esc(href) + '" aria-label="When it’s done: notifications">' + G.bell + '</a>';
    }
    _render() {
      var L = window.hkLaundry, client = this.client;
      if (!L || !client) return;
      var cfg = this._config || {}, list = this._machines(), now = Date.now(), html;
      if (!list.length) {
        var where = window.hkShell && window.hkShell.settingsPlace ? window.hkShell.settingsPlace('Accessories → Laundry') : 'Accessories → Laundry';
        html = '<hk-plate class="lp mc one" data-hk-role="card" style="min-height:0"><div class="ttl"><b>Laundry</b></div><div class="none">No washer or dryer yet. Add one in ' + esc(where) +
          '.</div></hk-plate>';
      } else if (cfg.layout === 'compact' && list.length > 1) {
        var views = list.map(function (m) { return this._view(m, now); }, this);
        // Next Load opens under the plate that is ready: the one asked for, else the only one waiting for a load
        var ready = views.filter(function (x) { return x.settable && x.pn.settings.length; });
        var open = this._open && ready.filter(function (x) { return x.m.id === this._open; }, this)[0] || (ready.length === 1 && views.some(function (x) { return x.o.runs; }) ? ready[0] : null);
        html = '<div class="grid cmp">' + views.map(function (x) { return this._compact(x, open === x); }, this).join('') + (open ? this._nextLoad(open, now) : '') + '</div>';
      } else {
        var vw = this._view(list[0], now);
        html = '<div class="grid">' + this._machinePlate(vw, !vw.settable) + (vw.settable && vw.pn.settings.length ? this._nextLoad(vw, now) : this._controls(vw)) + '</div>';
      }
      var self = this;
      if (!this._built) {
        this._root.innerHTML = '<div class="body"></div>';
        this._body = this._root.querySelector('.body');
        this._root.addEventListener('click', function (e) { self._click(e); });
        this._built = true;
      }
      if (cfg.height && this._body) this._body.style.setProperty('--hk-lp-h', String(cfg.height).indexOf('px') > 0 ? String(cfg.height) : cfg.height + 'px');
      if (this._html === html) return;
      this._html = html;
      C.morph(this._body, html);
    }
    // ---------------------------------------------------------------- what a tap asks of the machine
    _send(call) { if (call) this._call(call[0], call[1], call[2]); }
    _set(m, role, val) { var L = window.hkLaundry; this._send(L.controlCall(L.controlsOf(this.client, m), role, val)); }
    _pick(title, options, then) {
      if (C.chooseSheet) C.chooseSheet(title, options, function (o) { then(o); });
    }
    _click(e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
      if (!el || el.hasAttribute('disabled')) return;
      var act = el.getAttribute('data-act');
      if (act === 'when-done') return;                               // (a link to Settings: the browser takes it)
      var L = window.hkLaundry, id = el.getAttribute('data-m'), m = L.byId(this.client, id), self = this, role = el.getAttribute('data-role');
      if (!m) return;
      e.stopPropagation();
      var pn = L.panel(this.client, m), ctl = pn.ctl;
      if (act === 'power') {
        var on = !!(pn.power && pn.power.on), o = L.look(this.client, m), go = function () { self._set(m, 'on_off', !on); };
        if (on && o.runs) C.confirmSheet('Turn Off the ' + (o.kind === 'combo' ? L.KIND_NAMES.combo : o.name) + '? This stops the load.', go, { yes: 'Turn Off', destructive: true });
        else go();
      } else if (act === 'pause' || act === 'resume' || act === 'stop') {
        var c = L.controls(this.client, m)[act];
        if (c) this._call(c[0], c[1], c[2]);
      } else if (act === 'clear') this._call('script', L.CLEAR, { machine: id });
      else if (act === 'live') {
        var row = pn.live.concat(pn.options).filter(function (r) { return r.role === role; })[0];
        if (row) this._set(m, role, !row.on);
      } else if (act === 'set') this._set(m, role, el.getAttribute('data-val'));
      else if (act === 'menu' || act === 'all-cycles') {
        var r = pn.settings.filter(function (x) { return x.role === (act === 'menu' ? role : 'cycle'); })[0];
        if (r) this._pick(r.name, r.choices, function (c2) { self._set(m, r.role, c2.value); });
      } else if (act === 'start') this._send(L.controlCall(ctl, 'start', true));
      else if (act === 'open-next') { this._open = this._open === id ? null : id; this.redraw(); }
      else if (act === 'when') this._when(m, pn, el.getAttribute('data-w'));
    }
    // Start: Now puts the delay back to nothing; Finish By... picks a time (half an hour apart, the next day's too); Delay... a number of hours
    _when(m, pn, which) {
      var self = this, L = window.hkLaundry, d = pn.when.filter(function (r) { return r.role === 'delay'; })[0];
      this._whenSel = this._whenSel || {};
      if (which === 'now') { this._whenSel[m.id] = 'now'; if (d && parseFloat(d.value) > 0) this._set(m, 'delay', 0); else this.redraw(); return; }
      if (which === 'delay') {
        var hrs = [1, 2, 3, 4, 5, 6, 8, 10, 12, 18, 24].map(function (n) { return { value: n, name: n + (n === 1 ? ' hour' : ' hours') }; });
        this._pick('Delay Start', hrs, function (o) { self._whenSel[m.id] = 'delay'; self._set(m, 'delay', o.value); });
        return;
      }
      var times = [];
      for (var i = 0; i < 48; i++) {
        var hh = Math.floor(i / 2), mm = i % 2 ? 30 : 0;
        times.push({ value: (hh < 10 ? '0' : '') + hh + ':' + (mm ? '30' : '00') + ':00', name: clockWords(new Date(2000, 0, 1, hh, mm).getTime()) });
      }
      this._pick('Finish By', times, function (o) { self._whenSel[m.id] = 'finish'; self._set(m, 'finish_by', o.value); });
    }
  }

  register('hk-laundry-machine-card', HkLaundryMachineCard, 'HK Laundry Machines',
    'The Laundry page’s machines: what each is doing, its controls while it runs, and the next load to set up while it waits (the Laundry page).',
    [{ name: 'machine', selector: { text: {} } }, { name: 'layout', selector: { select: { options: ['row', 'compact'] } } }],
    function () { return {}; });
  window.hkLaundryPage.Card = HkLaundryMachineCard;
  window.hkLaundryPage.estimate = estimate;
  });
})();
