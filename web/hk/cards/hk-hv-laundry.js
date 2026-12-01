// @ts-check
// hk-hv-laundry.js -- THE LAUNDRY PAGE FOR AN APPLE HOMEVIEW (docs/phase37/PLAN.md, 2026-11-29).
// The mockup board "HomeView", approved by the owner ("All of this looks great! Lets do it!"). One page card, `hk-hv-laundry-card`, drawn on the HomeView's frame (hk-hv.js: the title
// upper left with one line that leads with a number, one grid four across, plates, keys of 44 pt and more, nothing under 13 pt).
//
//   a leak first         a red plate over everything while a machine's leak sensor is wet
//   each machine         a section of its own ("Washer & Dryer . Drying"): the plate with the drawing, what it is doing, the time left and
//                        when it is done, the cycle's steps, the load's settings, Pause / Stop (Clear on a Done) and the Power key at its
//                        upper right (turning it off while it runs asks first)
//     running            Controls (Wrinkle Prevent, Drum Light) and This Load (its watts since it started, colored by step)
//     ready or done      Next Load: the cycle as keys ("All N" is one step deeper on the same frame, with a back key), temperature, dry
//                        level and spin, when to start, the options, and Start (only where the machine allows a start from away,
//                        else it says why)
//   the week             This Week (minutes washing under minutes drying), Last Loads (Run Again puts a load's cycle into Next Load)
//
// WHAT IT READS is hkLaundry's (hk-laundry.js: machines, look, panel, controls, keys, loads, week, trace); every change is one service call
// from hkLaundry.controlCall through the page base's _call, the way the block and the sheet send theirs. The page is the HomeView's only:
// the strategy hands it `src` (the page it built) but laundry is no Home Assistant kind, so the machines are read, not harvested.
//
// "When It's Done" (the board's row to Settings -> Notifications -> Laundry) is left out: an Apple HomeView has no way to open Settings.
(function () {
  'use strict';
  if (window.hkHvLaundry) return;                  // double-load guard
  /** @type {any} */
  var LND = window.hkHvLaundry = { version: '1.0.0' };

  // ------------------------------------------------------------------ the pure part (tests/test_hv_laundry.py runs it in node)
  /** @param {any} s */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return /** @type {any} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  // a machine's own words in a line: "24 min left", else "Done", "Needs Help", "Leak"
  /** @param {any} o a look @param {string} word what the page calls it (Ready, Off) @param {(s: number) => string} durf */
  function phrase(o, word, durf) {
    if (o.state === 'leak') return 'Leak';
    if (o.state === 'error') return 'Needs Help';
    if (o.runs && o.machine !== 'delayed' && o.left != null) return durf(o.left) + ' left';
    return word;
  }
  // THE TITLE ROW'S LINE, which leads with a number: one machine "24 min left . Done at 7:06 PM", two "2 Machines . Washer Done . Dryer 52 min left"
  /** @param {Array<{ o: any, word: string }>} ws @param {(s: number) => string} durf */
  function sumLine(ws, durf) {
    if (!ws.length) return 'None';
    var leak = ws.some(function (w) { return w.o.state === 'leak'; }), lead = leak ? '<span class="bad">Water Leak</span> · ' : '';
    if (ws.length === 1) {
      var o = ws[0].o;
      if (o.state === 'leak') return '<span class="bad">Water Leak</span>';
      if (o.state === 'error') return '<span class="bad">Needs Help</span>';
      if (o.runs && o.machine !== 'delayed' && o.left != null) return '<b>' + esc(durf(o.left)) + '</b> left' + (o.endsWords ? ' · ' + esc(o.endsWords) : '');
      return '<b>' + esc(ws[0].word) + '</b>' + (o.state === 'done' && o.sub ? ' · ' + esc(o.sub) : '');
    }
    return lead + '<b>' + ws.length + ' Machines</b> · ' + ws.map(function (w) { return esc(w.o.name) + ' ' + esc(phrase(w.o, w.word, durf)); }).join(' · ');
  }
  // THE CYCLE'S KEYS: all of them up to `max`, else the first max - 1 and an "All N" key; the one chosen is always among those shown
  /** @param {Array<{ value: string, name: string }>} list @param {string} value @param {number} max */
  function cells(list, value, max) {
    if (list.length <= max) return { shown: list, all: 0 };
    var shown = list.slice(0, max - 1), at = list.map(function (c) { return c.value; }).indexOf(value);
    if (at >= max - 1) shown[max - 2] = list[at];
    return { shown: shown, all: list.length };
  }
  // THE WEEK'S BARS: minutes washing under minutes drying, in points no taller than `tall`; a day with none is a hairline
  /** @param {Array<any>} days hkLaundry.week @param {number} tall */
  function bars(days, tall) {
    var top = 0;
    days.forEach(function (d) { top = Math.max(top, d.wash + d.dry); });
    var k = top ? tall / top : 0;
    return days.map(function (d, i) {
      var empty = d.wash + d.dry <= 0;
      return { name: d.name, n: d.n, today: i === days.length - 1, empty: empty, hw: d.wash ? Math.max(4, Math.round(d.wash * k)) : 0, hd: d.dry ? Math.max(4, Math.round(d.dry * k)) : 0 };
    });
  }
  // a delay's hours stepped (0 to 24), and a finish time stepped by half hours around the clock ("19:30:00")
  /** @param {any} v @param {number} dir */
  function stepDelay(v, dir) { var n = parseFloat(v); return Math.max(0, Math.min(24, Math.round(isFinite(n) ? n : 0) + dir)); }
  /** @param {any} v @param {number} dir */
  function stepTime(v, dir) {
    var m = /^(\d+):(\d\d)/.exec(String(v == null ? '' : v)), t = (m ? +m[1] * 60 + +m[2] : 0) + dir * 30;
    t = ((t % 1440) + 1440) % 1440;
    return ('0' + Math.floor(t / 60)).slice(-2) + ':' + ('0' + (t % 60)).slice(-2) + ':00';
  }
  /** @param {any} v */
  function timeWords(v) {
    var m = /^(\d+):(\d\d)/.exec(String(v == null ? '' : v));
    if (!m) return '';
    var h = +m[1];
    return ((h % 12) || 12) + ':' + m[2] + ' ' + (h < 12 ? 'AM' : 'PM');
  }
  // THE LOAD'S SETTINGS AS ONE LINE: "AI OptiWash+Dry . Cold . Extra High . Normal Dry"
  /** @param {any} p hkLaundry.panel @param {string} fallback */
  function cycleLine(p, fallback) {
    var words = ((p && p.settings) || []).filter(function (/** @type {any} */ r) { return !(r.role === 'dry_time' && r.word === 'Off'); })
      .map(function (/** @type {any} */ r) { return r.word; }).filter(Boolean);
    return words.length ? words.join(' · ') : fallback || '';
  }
  // WHAT THE PAGE CALLS A MACHINE: Ready (idle and on, or one with no power key to say), Off (its Power key is off), else the machine's own title
  /** @param {any} o @param {any} p @param {any} [names] hkLaundry.NAMES */
  function wordOf(o, p, names) {
    // (a leak has the red plate over the page; the machine's own plate says what it is doing)
    if (o.state === 'leak') return (names && names[o.machine]) || o.title;
    var idle = o.machine === 'off' && o.state !== 'leak';
    if (idle && p.power && !p.power.on) return 'Off';
    if (idle && (p.power ? p.power.on : (p.start || (p.settings && p.settings.length)))) return 'Ready';
    return o.title;
  }
  // may a next load be set up: the machine waits for one (off or done), isn't powered off, and has something to set or start
  /** @param {any} o @param {any} p */
  function nextLoad(o, p) {
    if ((o.machine !== 'off' && o.machine !== 'done' && o.machine !== 'wrinkle') || o.state === 'offline' || o.state === 'leak') return false;
    if (p.power && !p.power.on) return false;
    return !!(p.start || (p.settings && p.settings.length) || (p.options && p.options.length));
  }
  // is a dryer's timer worth a row: the cycle is a timed one, or a length is set already (its first option, Off, is no length)
  /** @param {any} cycle @param {any} row @param {any} value */
  function wantsDryTime(cycle, row, value) {
    var first = row && row.choices && row.choices[0] ? row.choices[0].value : '';
    return /time/i.test(String(cycle || '')) || (value != null && String(value) !== '' && String(value) !== String(first));
  }
  LND.lib = { esc: esc, phrase: phrase, sumLine: sumLine, cells: cells, bars: bars, stepDelay: stepDelay, stepTime: stepTime, timeWords: timeWords, cycleLine: cycleLine,
              wordOf: wordOf, nextLoad: nextLoad, wantsDryTime: wantsDryTime };

  function whenKit(/** @type {(H: any) => void} */ fn) {
    if (window.hkHV && window.hkHV.ready) return fn(window.hkHV);
    window.addEventListener('hk-hv-ready', function () { fn(window.hkHV); }, { once: true });
    if (window.hkNeed && window.hkNeed.file) window.hkNeed.file('hk-hv.js');
  }

  whenKit(function (H) {
  if (LND.ready) return;
  LND.ready = true;
  var P = H.P, C = H.C, v = C.v, RED = '#ff6961';
  var HOLD_MS = 2600;                              // how long a tapped setting shows the choice made while the device answers

  // the stylesheet this page adds to the kit's
  function css() {
    return [
      // THE MACHINE'S PLATE: the drawing at the left, the words beside it, the Power key at the upper right
      '.lm{position:relative;padding:' + P(18) + '}',
      '.lm .top{display:flex;gap:' + P(22) + ';align-items:center;padding-right:' + P(58) + '}',
      '.lm .art{width:' + P(124) + ';flex:none;display:block}',
      '.lm .txt{display:flex;flex-direction:column;min-width:0}',
      '.lm .big{font-size:' + P(34) + ';font-weight:700;letter-spacing:' + P(-0.8) + ';line-height:' + P(40) + ';white-space:nowrap}',
      '.lm .big.bad{color:' + RED + '}',
      '.lm .ln{font-size:' + P(17) + ';font-weight:500;color:' + v('ink-2') + ';line-height:' + P(22) + '}',
      '.lm .ln.bad{color:' + RED + ';font-weight:600}',
      '.lm .pwr{position:absolute;top:' + P(14) + ';right:' + P(14) + ';width:' + P(52) + ';height:' + P(52) + '}',
      '.lm .pwr.on{background:#fff;color:#1c1c1e;box-shadow:none;text-shadow:none}',
      // THE STEPS: a bar each in its color, the one it is in named in ink
      '.stp{display:flex;gap:' + P(8) + ';margin-top:' + P(16) + '}',
      '.stp>div{flex:1;min-width:0}',
      '.stp .b{height:' + P(6) + ';border-radius:' + P(3) + ';background:' + v('line-strong') + ';overflow:hidden}',
      '.stp .b i{display:block;height:100%}',
      '.stp .n{margin-top:' + P(7) + ';font-size:' + P(15) + ';font-weight:600;color:' + v('ink-2') + ';white-space:nowrap}',
      '.stp .now .n{color:' + v('ink') + ';font-weight:700}',
      '.cyc{margin-top:' + P(12) + ';font-size:' + P(15) + ';font-weight:500;color:' + v('ink-2') + ';line-height:' + P(20) + '}',
      '.cyc.lk{color:' + v('ink-3') + ';margin-top:' + P(2) + ';font-size:' + P(13) + ';line-height:' + P(18) + '}',
      '.kr{display:grid;gap:' + P(12) + ';margin-top:' + P(16) + '}',
      '.kr .cap{width:100%}',
      '.kr .cap.stop{color:' + RED + '}',
      '.why{margin-top:' + P(10) + ';font-size:' + P(14) + ';font-weight:500;color:' + v('ink-2') + ';line-height:' + P(19) + '}',
      // A LEAK, first
      '.lk2{display:flex;align-items:center;gap:' + P(14) + ';padding:' + P(16) + ' ' + P(18) + ';background:rgba(255,69,58,.92);color:#fff;text-shadow:none;margin-bottom:' + P(12) + '}',
      '.lk2 .hl{font-size:' + P(20) + ';font-weight:700;line-height:' + P(25) + '}',
      '.lk2 .st{color:rgba(255,255,255,.9);font-size:' + P(15) + '}',
      // CONTROLS AND LAST LOADS: rows with a bare glyph, the name, a key at the right (44 tall)
      '.cr{display:flex;align-items:center;gap:' + P(14) + ';min-height:' + P(60) + ';padding:' + P(4) + ' ' + P(10) + ' ' + P(4) + ' ' + P(10) + ';border-top:1px solid ' + v('line') + '}',
      '.cr:first-child{border-top-color:transparent}',
      '.cr .mid{flex:1;min-width:0;display:flex;flex-direction:column}',
      '.cr .nm{font-size:' + P(17) + ';font-weight:600;line-height:' + P(22) + '}',
      '.cr .st{font-size:' + P(14) + ';line-height:' + P(18) + '}',
      '.tgl{display:inline-flex;align-items:center;justify-content:center;height:' + P(44) + ';min-width:' + P(74) + ';padding:0 ' + P(16) + ';border-radius:' + P(22) + ';background:' + v('key') +
        ';box-shadow:inset 0 0 0 1px rgba(255,255,255,.16);font-size:' + P(15) + ';font-weight:600;color:' + v('ink') + ';flex:none}',
      '.tgl.on{background:#fff;color:#1c1c1e;box-shadow:none;text-shadow:none}',
      '.tgl[disabled]{opacity:.4;pointer-events:none}',
      '.tgl:active{filter:brightness(.88)}',
      // NEXT LOAD: labeled groups of keys in the grid's four columns, segments, a stepper, Start
      '.nl{padding:' + P(16) + ' ' + P(18) + ' ' + P(18) + '}',
      '.nl .lbl{margin:' + P(18) + ' 0 ' + P(8) + '}',
      '.nl .lbl:first-child{margin-top:0}',
      '.cg{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:' + P(8) + '}',
      '.ck{display:flex;align-items:center;justify-content:center;text-align:center;min-height:' + P(52) + ';padding:' + P(4) + ' ' + P(3) + ';border-radius:' + P(16) + ';background:' + v('key') +
        ';box-shadow:inset 0 0 0 1px rgba(255,255,255,.16);font-size:' + P(14) + ';font-weight:600;line-height:' + P(17) + ';color:' + v('ink') + ';overflow:hidden}',
      '.ck span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-width:0}',
      '.ck.on{background:#fff;color:#1c1c1e;box-shadow:none;text-shadow:none}',
      '.ck.all{gap:' + P(4) + '}',
      '.ck[disabled]{opacity:.4;pointer-events:none}',
      '.ck:active{filter:brightness(.88)}',
      '.sg{display:flex;gap:' + P(2) + ';height:' + P(50) + ';padding:' + P(3) + ';border-radius:' + P(25) + ';background:' + v('key') +
        ';box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);text-shadow:none}',
      '.sg button{flex:1;min-width:0;display:flex;align-items:center;justify-content:center;border-radius:' + P(22) + ';padding:0 ' + P(4) + ';font-size:' + P(14) + ';font-weight:600;color:' +
        v('ink') +
        ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.sg button.on{background:#fff;color:#1c1c1e}',
      '.sg.off{opacity:.4;pointer-events:none}',
      '.stpr{display:flex;align-items:center;justify-content:center;gap:' + P(18) + ';margin-top:' + P(10) + '}',
      '.stpr .val{min-width:' + P(120) + ';text-align:center;font-size:' + P(22) + ';font-weight:700;font-variant-numeric:tabular-nums}',
      '.go{margin-top:' + P(20) + ';padding-top:' + P(16) + ';border-top:1px solid ' + v('line') + '}',
      '.go .cap{width:100%;height:' + P(60) + ';border-radius:' + P(30) + ';font-size:' + P(19) + ';background:#fff;color:#1c1c1e;box-shadow:none;text-shadow:none}',
      '.go .cap[disabled]{background:' + v('key') + ';color:' + v('ink') + ';opacity:.5}',
      '.go .why{text-align:center}',
      // THIS LOAD: the watts since it began, in the steps' colors; THIS WEEK: bars; LAST LOADS: rows
      '.tl2{padding:' + P(18) + '}',
      '.tl2 svg{display:block;width:100%;height:' + P(104) + ';overflow:visible}',
      '.tl2 .ax{position:relative;height:' + P(18) + ';margin-top:' + P(6) + ';font-size:' + P(13) + ';font-weight:600;color:' + v('ink-2') + '}',
      '.tl2 .ax span{position:absolute;top:0;white-space:nowrap}',
      '.tl2 .rd{margin-top:' + P(12) + ';font-size:' + P(15) + ';font-weight:500;color:' + v('ink-2') + '}',
      '.wk{padding:' + P(18) + '}',
      '.wk .cols{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));column-gap:' + P(12) + ';align-items:end;height:' + P(96) + '}',
      '.wk .col{display:flex;flex-direction:column;align-items:center;gap:' + P(2) + '}',
      '.wk .col i{display:block;width:' + P(34) + ';max-width:100%}',
      '.wk .col .d{border-radius:' + P(6) + ' ' + P(6) + ' ' + P(2) + ' ' + P(2) + ';background:#ffb15c}',
      '.wk .col .w{border-radius:' + P(2) + ' ' + P(2) + ' ' + P(6) + ' ' + P(6) + ';background:#0a84ff}',
      '.wk .col .z{height:' + P(4) + ';border-radius:' + P(2) + ';background:' + v('line-strong') + '}',
      '.wk .col .t{box-shadow:0 0 0 1.5px rgba(255,255,255,.75)}',
      '.wk .nms{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));column-gap:' + P(12) + ';margin-top:' + P(6) + ';text-align:center;font-size:' + P(14) + ';font-weight:600;color:' +
        v('ink-2') + '}',
      '.wk .nms .t{color:' + v('ink') + '}',
      '.again{height:' + P(44) + ';padding:0 ' + P(16) + ';border-radius:' + P(22) + ';font-size:' + P(14) + ';flex:none}',
      '.ll{padding:' + P(4) + ' ' + P(8) + '}'
    ].join('\n');
  }
  var CSS = '';

  // ------------------------------------------------------------------ small words
  /** @param {number} ms */
  function clk(ms) { return H.clock(ms); }
  // "Today 3:10 PM", "Yesterday 6:40 PM", "Saturday 6:40 PM"
  /** @param {number} ms */
  function dayClock(ms) {
    var d = new Date(ms), n = new Date(), y = new Date(n.getTime() - 864e5);
    if (!isFinite(d.getTime())) return '';
    var t = clk(ms);
    if (d.toDateString() === n.toDateString()) return 'Today ' + t;
    if (d.toDateString() === y.toDateString()) return 'Yesterday ' + t;
    try { return d.toLocaleDateString([], { weekday: 'long' }) + ' ' + t; } catch (e) { return t; }
  }
  /** @param {number} n */
  function fmtN(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  class HvLaundry extends H.Page {
    constructor() {
      super();
      this.minutely = true;                        // ("24 min left" moves on: the signature carries the minute)
      this._held = /** @type {any} */ ({});        // the choices just made, shown until the machine answers: 'machine|role' -> { v, until }
      this._when = /** @type {any} */ ({});        // each machine's When to start: now, delay, finish
      this._look = /** @type {any} */ ({});
    }
    static get CSS() { return H.CSS + (CSS || (CSS = css())) + (window.hkLaundry ? window.hkLaundry.CSS : ''); }
    connectedCallback() { super.connectedCallback(); }

    // WHAT EACH MACHINE IS DOING and what it offers, everything read through st() so the page is told when one moves (rule 13)
    _looks() {
      var self = this, L = window.hkLaundry, c = this.client, now = Date.now();
      if (!L || !c) return [];
      return L.machines(c).map(function (/** @type {any} */ m) {
        L.ids(c, m).forEach(function (/** @type {string} */ id) { self.st(id); });
        var o = L.look(c, m, now), p = L.panel(c, m, o);
        return { m: m, o: o, p: p, word: wordOf(o, p, L.NAMES), next: nextLoad(o, p) };
      });
    }
    /** @param {string} id @param {string} role @param {any} now */
    _val(id, role, now) { var h = this._held[id + '|' + role]; return h && Date.now() < h.until ? h.v : now; }
    // a setting sent: shown at once, held while the device answers
    /** @param {any} w @param {string} role @param {any} value */
    _send(w, role, value) {
      var L = window.hkLaundry, call = L.controlCall(w.p.ctl, role, value), self = this;
      if (!call) return;
      var key = w.m.id + '|' + role;
      this._held[key] = { v: value, until: Date.now() + HOLD_MS };
      setTimeout(function () { if (self._held[key] && Date.now() >= self._held[key].until) delete self._held[key]; self.redraw(); }, HOLD_MS + 40);
      this._call(call[0], call[1], call[2]).then(function (/** @type {boolean} */ ok) { if (!ok) { delete self._held[key]; self.redraw(); } });
      this.redraw();
    }

    draw() {
      var L = window.hkLaundry, title = (this._config || {}).title || 'Laundry';
      if (!L) return H.head({ title: title }) + '<div class="pl pad quiet">Laundry is not available here.</div>';
      var ws = this._looks(), dur = L.dur;
      if (!ws.length) {
        return H.head({ title: title, sum: 'None' }) + '<div class="pl pad quiet">No washer or dryer yet. Add one in ' + esc(H.where('Accessories → Laundry')) + '.</div>';
      }
      var deep = this.deep();
      if (deep && deep.k === 'cycles') {
        var dw = ws.filter(function (/** @type {any} */ w) { return w.m.id === deep.m; })[0];
        if (dw) return this._allCycles(dw, title);
        this._hv.deep = null;
      }
      var multi = ws.length > 1, out = H.head({ title: title, sum: sumLine(ws, dur) });
      var wet = ws.filter(function (/** @type {any} */ w) { return w.o.leak; });
      wet.forEach(function (/** @type {any} */ w) {
        out += '<div class="pl lk2">' + H.glyph('mdi:water-alert', 32, '#fff') + '<div><div class="hl">Water Leak</div><div class="st">' + esc(w.o.sub) + '</div></div></div>';
      });
      for (var i = 0; i < ws.length; i++) out += this._machine(ws[i], multi, i);
      out += this._history(ws, multi);
      return out;
    }

    // ONE MACHINE: its heading, its plate, then Controls and This Load while it runs, or Next Load while it waits
    /** @param {any} w @param {boolean} multi @param {number} i */
    _machine(w, multi, i) {
      var L = window.hkLaundry, o = w.o, p = w.p, out = '';
      out += H.section(o.name, esc(o.state === 'error' ? o.short : w.word));
      out += this._plate(w);
      if (o.runs && o.state !== 'leak') out += this._controls(w, multi);
      if (w.next) out += this._nextLoad(w, multi);
      if (o.runs && o.machine !== 'delayed' && o.state !== 'offline') out += this._thisLoad(w, multi);
      return out;
    }

    // THE MACHINE'S PLATE
    /** @param {any} w */
    _plate(w) {
      var L = window.hkLaundry, o = w.o, p = w.p, c = this.client, bad = o.state === 'error';
      var Art = L.art(o.state, o.kind, { display: L.display(o), label: o.name + ', ' + o.title });
      var sub = o.sub, line2 = o.endsWords || '';
      if (o.state === 'leak') sub = o.left != null ? L.dur(o.left) + ' left' : '';
      if (w.word === 'Ready') { sub = this._readyLine(w); line2 = ''; }
      else if (w.word === 'Off') { sub = p.power && p.power.can ? 'Turn it on to set up a load.' : ''; line2 = ''; }
      var out = '<div class="pl lm" role="group" aria-label="' + esc(o.name + ', ' + w.word + (o.sub ? ', ' + o.sub : '')) + '">';
      if (p.power && o.state !== 'offline') {
        out += H.key({ cls: 'pwr' + (p.power.on ? ' on' : ''), label: 'Power: ' + (p.power.on ? 'on' : 'off'), act: 'lpower', data: { m: w.m.id }, off: !p.power.can,
          g: H.svg('power', 22) });
      }
      out += '<div class="top"><span class="art">' + Art + '</span><div class="txt"><div class="big' + (bad ? ' bad' : '') + '">' + esc(w.word) + '</div>' +
        (sub ? '<div class="ln">' + esc(sub) + '</div>' : '') + (line2 ? '<div class="ln">' + esc(line2) + '</div>' : '') + '</div></div>';
      if (o.steps) {
        out += '<div class="stp">' + o.steps.map(function (/** @type {any} */ s) {
          return '<div class="' + (s.now ? 'now' : '') + '"><div class="b"><i style="width:' + (s.done ? 100 : s.now ? 50 : 0) + '%;background:' + esc(s.color) + '"></i></div><div class="n">' +
            esc(s.name) + '</div></div>';
        }).join('') + '</div>';
      }
      if (o.runs) {
        var cl = cycleLine(p, window.hkLaundry.settingsOf ? window.hkLaundry.settingsOf(c, w.m) : '');
        if (cl) out += '<div class="cyc">' + esc(cl) + '</div><div class="cyc lk">Settings are set before a load starts.</div>';
      }
      // THE KEYS: Clear on a Done the server holds; Pause (Resume) and Stop where the machine takes them and allows remote control
      var keys = L.keys(c, o), ctl = L.controls(c, w.m);
      if (keys.length) {
        out += '<div class="kr" style="grid-template-columns:repeat(' + keys.length + ',minmax(0,1fr))">' + keys.map(function (/** @type {any} */ k) {
          var g = k.k === 'clear' ? H.svg('check', 18) : k.k === 'pause' ? H.svg('pause', 18) : k.k === 'resume' ? H.svg('play', 18) : H.glyph('mdi:stop', 18);
          return H.cap({ cls: 'lg' + (k.k === 'stop' ? ' stop' : k.k === 'pause' || k.k === 'resume' || k.k === 'clear' ? ' w' : ''), g: g, t: k.name, act: 'lkey', data: { m: w.m.id, k: k.k } });
        }).join('') + '</div>';
      } else if (o.runs && o.machine !== 'delayed' && ctl.why) out += '<div class="why">' + esc(ctl.why) + '</div>';
      return out + '</div>';
    }
    // what a machine ready for a load says under its word: the door and Smart Control, as the board reads them
    /** @param {any} w */
    _readyLine(w) {
      var bits = [], o = w.o, ctl = w.p.ctl, st = ctl && ctl.smart ? this.st(ctl.smart) : null;
      if (o.door) bits.push('Door ' + o.door.toLowerCase());
      if (st) bits.push('Smart Control ' + (/^(on|true)$/i.test(String(st.state)) ? 'on' : 'off'));
      return bits.join(' · ') || 'Ready for a load';
    }

    // CONTROLS while it runs: Wrinkle Prevent and the Drum Light, each an On / Off key. ("When It's Done" is left out: no Settings here.)
    /** @param {any} w @param {boolean} multi */
    _controls(w, multi) {
      var rows = w.p.live;
      if (!rows.length) return '';
      var self = this, glyphs = /** @type {any} */ ({ wrinkle: 'mdi:wave', light: 'mdi:lightbulb-outline' });
      var subs = /** @type {any} */ ({ wrinkle: 'Tumbles now and then after it’s dry' });
      return H.section('Controls', multi ? esc(w.o.name) : 'While it runs') + '<div class="pl list c4">' + rows.map(function (/** @type {any} */ r) {
        var on = !!self._val(w.m.id, r.role, r.on);
        return '<div class="cr">' + H.glyph(glyphs[r.role] || 'mdi:tune', 26) + '<div class="mid"><div class="nm">' + esc(r.name) + '</div>' +
          (subs[r.role] ? '<div class="st ink2">' + esc(subs[r.role]) + '</div>' : '') + '</div>' +
          '<button class="tgl' + (on ? ' on' : '') + '" aria-pressed="' + on + '" aria-label="' + esc(r.name) + '"' + H.data({ act: 'ltog', m: w.m.id, r: r.role }) + (r.can ? '' : ' disabled') + '>' +
          (on ? 'On' : 'Off') + '</button></div>';
      }).join('') + '</div>';
    }

    // NEXT LOAD: what is set for the load to come, and Start
    /** @param {any} w @param {boolean} multi */
    _nextLoad(w, multi) {
      var L = window.hkLaundry, p = w.p, self = this, out = '', body = '', mid = w.m.id;
      var get = function (/** @type {string} */ role) { return p.settings.filter(function (/** @type {any} */ r) { return r.role === role; })[0] || null; };
      var cyc = get('cycle');
      if (cyc) {
        var cur = this._val(mid, 'cycle', cyc.value), cs = cells(cyc.choices, cur, 8);
        body += '<div class="lbl">Cycle</div><div class="cg">' + cs.shown.map(function (/** @type {any} */ x) {
          return '<button class="ck' + (x.value === cur ? ' on' : '') + '"' + H.data({ act: 'lset', m: mid, r: 'cycle', val: x.value }) + ' aria-pressed="' + (x.value === cur) + '"><span>' +
            esc(x.name) + '</span></button>';
        }).join('') + (cs.all ? '<button class="ck all"' + H.data({ act: 'lall', m: mid }) + ' aria-label="All ' + cs.all + ' cycles"><span>All ' + cs.all + '</span>' + H.chev('right', 14) +
          '</button>' : '') + '</div>';
      }
      p.settings.forEach(function (/** @type {any} */ r) {
        if (r.role === 'cycle') return;
        // (a dryer's timer matters to a timed cycle, or once set: its eleven lengths aren't a row of every load's)
        if (r.role === 'dry_time' && !wantsDryTime(cyc ? self._val(mid, 'cycle', cyc.value) : '', r, self._val(mid, 'dry_time', r.value))) return;
        body += '<div class="lbl">' + esc(r.name) + '</div>' + self._choose(w, r);
      });
      body += this._whenBlock(w);
      if (p.options.length) {
        body += '<div class="lbl">Options</div><div class="cg">' + p.options.map(function (/** @type {any} */ r) {
          var on = !!self._val(mid, r.role, r.on);
          return '<button class="ck' + (on ? ' on' : '') + '"' + H.data({ act: 'ltog', m: mid, r: r.role }) + ' aria-pressed="' + on + '"' + (r.can ? '' : ' disabled') + '><span>' + esc(r.name) +
            '</span></button>';
        }).join('') + '</div>';
      }
      if (p.start) {
        body += '<div class="go">' + H.cap({ cls: 'lg', g: H.svg('play', 18), t: 'Start', act: 'lstart', data: { m: mid }, off: !p.start.ok }) +
          (!p.start.ok && p.start.why ? '<div class="why">' + esc(p.start.why) + '</div>' : '') + '</div>';
      } else body += '<div class="go"><div class="why">Start it at the ' + (w.o.kind === 'dryer' ? 'dryer' : 'washer') + '.</div></div>';
      out += H.section('Next Load', multi ? esc(w.o.name) : 'Load the drum and close the door first');
      return out + '<div class="pl nl">' + body + '</div>';
    }
    // one setting: segments for up to five choices, keys in the grid for more
    /** @param {any} w @param {any} r a settings row */
    _choose(w, r) {
      var mid = w.m.id, cur = this._val(mid, r.role, r.value), list = r.choices || [];
      if (list.length <= 5) {
        return '<div class="sg' + (r.can ? '' : ' off') + '" role="group" aria-label="' + esc(r.name) + '">' + list.map(function (/** @type {any} */ x) {
          return '<button class="' + (x.value === cur ? 'on' : '') + '"' + H.data({ act: 'lset', m: mid, r: r.role, val: x.value }) + ' aria-pressed="' + (x.value === cur) + '">' + esc(x.name) +
            '</button>';
        }).join('') + '</div>';
      }
      return '<div class="cg">' + list.map(function (/** @type {any} */ x) {
        return '<button class="ck' + (x.value === cur ? ' on' : '') + '"' + H.data({ act: 'lset', m: mid, r: r.role, val: x.value }) + ' aria-pressed="' + (x.value === cur) + '"' +
          (r.can ? '' : ' disabled') + '><span>' + esc(x.name) + '</span></button>';
      }).join('') + '</div>';
    }
    // WHEN TO START: Now, Delay (hours) and Finish By (a time), for the ones the machine has
    /** @param {any} w */
    _whenBlock(w) {
      var p = w.p, mid = w.m.id, delay = p.when.filter(function (/** @type {any} */ r) { return r.role === 'delay'; })[0],
        fin = p.when.filter(function (/** @type {any} */ r) { return r.role === 'finish_by'; })[0];
      if (!delay && !fin) return '';
      var dn = delay ? parseFloat(this._val(mid, 'delay', delay.value)) : 0, mode = this._when[mid] || (dn > 0 ? 'delay' : 'now');
      var tabs = [{ k: 'now', t: 'Now' }];
      if (delay) tabs.push({ k: 'delay', t: 'Delay…' });
      if (fin) tabs.push({ k: 'finish', t: 'Finish By…' });
      var out = '<div class="lbl">Start</div><div class="sg" role="group" aria-label="When to start">' + tabs.map(function (x) {
        return '<button class="' + (x.k === mode ? 'on' : '') + '"' + H.data({ act: 'lwhen', m: mid, k: x.k }) + ' aria-pressed="' + (x.k === mode) + '">' + esc(x.t) + '</button>';
      }).join('') + '</div>';
      if (mode === 'delay' && delay) {
        out += '<div class="stpr">' + H.key({ cls: '', label: 'Less', act: 'lstep', data: { m: mid, r: 'delay', d: -1 }, g: H.svg('minus', 18) }) +
          '<div class="val">' + (isFinite(dn) ? Math.round(dn) : 0) + ' hr</div>' + H.key({ cls: '', label: 'More', act: 'lstep', data: { m: mid, r: 'delay', d: 1 }, g: H.svg('plus', 18) }) +
            '</div>';
      } else if (mode === 'finish' && fin) {
        var tv = this._val(mid, 'finish_by', fin.value);
        out += '<div class="stpr">' + H.key({ cls: '', label: 'Earlier', act: 'lstep', data: { m: mid, r: 'finish_by', d: -1 }, g: H.svg('minus', 18) }) +
          '<div class="val">' + esc(timeWords(tv) || '--') + '</div>' + H.key({ cls: '', label: 'Later', act: 'lstep', data: { m: mid, r: 'finish_by', d: 1 }, g: H.svg('plus', 18) }) + '</div>';
      }
      return out;
    }
    // ALL CYCLES, one step deeper on the same frame, with a back key before the title
    /** @param {any} w @param {string} title */
    _allCycles(w, title) {
      var cyc = w.p.settings.filter(function (/** @type {any} */ r) { return r.role === 'cycle'; })[0], mid = w.m.id;
      var out = H.head({ back: true, title: 'All Cycles', sum: esc(w.o.name) });
      if (!cyc) return out + '<div class="pl pad quiet">This machine has no cycles to choose.</div>';
      var cur = this._val(mid, 'cycle', cyc.value);
      return out + H.list(cyc.choices.map(function (/** @type {any} */ x) {
        return H.row({ g: H.glyph('mdi:check', 22, x.value === cur ? undefined : 'transparent'), name: x.name, lit: x.value === cur, act: 'lset',
          data: { m: mid, r: 'cycle', val: x.value, back: 1 } });
      }));
    }

    // THIS LOAD: the watts since it began, each stretch the color of its step (hkLaundry.trace)
    /** @param {any} w @param {boolean} multi */
    _thisLoad(w, multi) {
      var L = window.hkLaundry, o = w.o, m = w.m, c = this.client;
      if (!m.power) return '';
      var t = L.trace(c, m, o, this, Date.now());
      if (!t || t.wait) return '';
      var facts = [fmtN(t.watts) + ' W now'];
      if (o.door) facts.push('Door ' + o.door.toLowerCase());
      if (m.leak) facts.push('Leak sensor ' + (o.leak ? 'wet' : 'dry'));
      if (t.bare) return H.section('This Load', multi ? esc(o.name) : '') + '<div class="pl tl2"><div class="rd" style="margin:0">' + esc(facts.join(' · ')) + '</div></div>';
      var W = 372, Hh = 104, span = Math.max(1, t.end - t.start), max = Math.max(500, t.peak * 1.1), svg = '';
      var X = function (/** @type {number} */ x) { return ((x - t.start) / span * W).toFixed(1); };
      var Y = function (/** @type {number} */ x) { return (Hh - 2 - Math.min(1, x / max) * (Hh - 8)).toFixed(1); };
      var groups = /** @type {any[]} */ ([]);
      t.bins.forEach(function (/** @type {any} */ b) {
        var pt = { x: (b.t0 + b.t1) / 2, w: b.w }, g = groups[groups.length - 1];
        if (!g || g.k !== b.k) groups.push({ k: b.k, p: g ? [g.p[g.p.length - 1], pt] : [{ x: t.start, w: b.w }, pt] }); else g.p.push(pt);
      });
      if (!groups.length) return '';
      groups[groups.length - 1].p.push({ x: t.now, w: t.watts });
      groups.forEach(function (g) {
        var col = L.STEP_COLORS[g.k] || '#63e6e2', line = g.p.map(function (/** @type {any} */ q, /** @type {number} */ k) { return (k ? 'L' : 'M') + X(q.x) + ' ' + Y(q.w); }).join('');
        svg += '<path d="' + line + 'L' + X(g.p[g.p.length - 1].x) + ' ' + Hh + 'L' + X(g.p[0].x) + ' ' + Hh + 'Z" fill="' + col + '" fill-opacity=".5"/>' +
          '<path d="' + line + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>';
      });
      var nx = X(t.now), ahead = t.end > t.now + 60000;
      svg += '<line x1="' + nx + '" y1="0" x2="' + nx + '" y2="' + Hh + '" stroke="rgba(255,255,255,.55)" stroke-width="1.5" vector-effect="non-scaling-stroke"/>' +
        (ahead ? '<line x1="' + nx + '" y1="' + (Hh - 1) + '" x2="' + W + '" y2="' + (Hh - 1) +
          '" stroke="rgba(255,255,255,.32)" stroke-width="2" stroke-dasharray="3 5" vector-effect="non-scaling-stroke"/>' : '');
      var nowPct = Math.max(0, Math.min(78, (t.now - t.start) / span * 100));
      var ax = '<span style="left:0">' + esc(clk(t.start)) + '</span><span style="left:' + nowPct.toFixed(1) + '%;color:' + v('ink') + '">Now</span>' +
        (ahead ? '<span style="right:0">' + esc(clk(t.end)) + '</span>' : '');
      var sum = (t.kwh < 10 ? t.kwh.toFixed(1) : fmtN(t.kwh)) + ' kWh · since ' + clk(t.start);
      return H.section('This Load', (multi ? esc(o.name) + ' · ' : '') + esc(sum)) + '<div class="pl tl2"><svg viewBox="0 0 ' + W + ' ' + Hh +
        '" preserveAspectRatio="none" role="img" aria-label="This load’s power, colored by step">' +
        svg + '</svg><div class="ax">' + ax + '</div><div class="rd">' + esc(facts.join(' · ')) + '</div></div>';
    }

    // THIS WEEK and LAST LOADS, for every machine together
    /** @param {Array<any>} ws @param {boolean} multi */
    _history(ws, multi) {
      var L = window.hkLaundry, c = this.client, self = this, all = /** @type {any[]} */ ([]), loading = false;
      ws.forEach(function (/** @type {any} */ w) {
        var ls = L.loads(c, w.m, self, Date.now());
        if (ls === null) { loading = true; return; }
        ls.forEach(function (/** @type {any} */ r) { all.push(Object.assign({ mid: w.m.id, name: w.o.name, kind: w.o.kind }, r)); });
      });
      if (loading && !all.length) return H.section('This Week') + '<div class="pl pad quiet">Looking back through the week…</div>';
      if (!all.length) return H.section('Last Loads') + '<div class="pl pad quiet">No loads in the past week</div>';
      var days = L.week(all, Date.now()), tot = days.reduce(function (/** @type {number} */ n, /** @type {any} */ d) { return n + d.wash + d.dry; }, 0), nl = all.length;
      var bs = bars(days, 78), mins = Math.round(tot), hrs = mins >= 60 ? (mins / 60).toFixed(1).replace(/\.0$/, '') + ' hr' : mins + ' min';
      var out = H.section('This Week', nl + (nl === 1 ? ' load' : ' loads') + ' · ' + hrs) + '<div class="pl wk"><div class="cols">' + bs.map(function (b) {
        return '<div class="col">' + (b.empty ? '<i class="z"></i>' : (b.hd ? '<i class="d' + (b.today ? ' t' : '') + '" style="height:' + P(b.hd) + '"></i>' : '') +
          (b.hw ? '<i class="w" style="height:' + P(b.hw) + '"></i>' : '')) + '</div>';
      }).join('') + '</div><div class="nms">' + bs.map(function (b) { return '<span class="' + (b.today ? 't' : '') + '">' + esc(b.name) + '</span>'; }).join('') + '</div></div>';
      // LAST LOADS: the ones that have finished, the latest first; Run Again where the machine waits for a load and offers that cycle
      var done = all.filter(function (/** @type {any} */ r) { return !r.on; }).sort(function (/** @type {any} */ a, /** @type {any} */ b) { return b.start - a.start; }).slice(0, 5);
      out += H.section('Last Loads');
      if (!done.length) return out + '<div class="pl pad quiet">No loads in the past week</div>';
      return out + '<div class="pl list ll c4">' + done.map(function (/** @type {any} */ r) {
        var w = ws.filter(function (/** @type {any} */ x) { return x.m.id === r.mid; })[0], again = '';
        var cyc = w && w.next ? w.p.settings.filter(function (/** @type {any} */ s) { return s.role === 'cycle'; })[0] : null;
        var ch = cyc && r.cycle ? cyc.choices.filter(function (/** @type {any} */ x) { return x.name === r.cycle; })[0] : null;
        if (ch) again = '<button class="tgl again"' + H.data({ act: 'lagain', m: r.mid, val: ch.value }) + '>Run Again</button>';
        var sub = dayClock(r.start) + ' · ' + L.dur((r.end - r.start) / 1000) + (multi ? ' · ' + r.name : '');
        return '<div class="cr">' + H.glyph(L.glyph(r.kind), 26, undefined) + '<div class="mid"><div class="nm">' + esc(r.cycle || (r.kind === 'dryer' ? 'Dry Load' : 'Load')) +
          '</div><div class="st ink2">' + esc(sub) + '</div></div>' + again + '</div>';
      }).join('') + '</div>';
    }

    // WHAT A TAP DOES
    /** @param {string} name @param {any} el */
    act(name, el) {
      var L = window.hkLaundry, c = this.client, mid = el.getAttribute('data-m') || '', self = this;
      var ws = /** @type {any[]} */ (this._looks()), w = ws.filter(function (/** @type {any} */ x) { return x.m.id === mid; })[0];
      if (name.charAt(0) !== 'l' || !w) return false;
      var r = el.getAttribute('data-r') || '', val = el.getAttribute('data-val');
      if (name === 'lpower') {
        var pw = w.p.power;
        if (!pw) return true;
        var call = L.controlCall(w.p.ctl, 'on_off', !pw.on);
        if (!call) return true;
        var go = function () { self._call(call[0], call[1], call[2]); };
        if (pw.on && w.o.runs && C.confirmSheet) C.confirmSheet('Turn Off the ' + w.o.name + '? This stops the load.', go, { yes: 'Turn Off', destructive: true });
        else go();
        return true;
      }
      if (name === 'lkey') {
        var k = el.getAttribute('data-k') || '';
        if (k === 'clear') { this._call.apply(this, L.clearCall(this.client, mid)); return true; }
        var cc = L.controls(c, w.m)[k];
        if (cc) this._call(cc[0], cc[1], cc[2]);
        return true;
      }
      if (name === 'ltog') {
        var row = w.p.live.concat(w.p.options).filter(function (/** @type {any} */ x) { return x.role === r; })[0];
        if (row) this._send(w, r, !this._val(mid, r, row.on));
        return true;
      }
      if (name === 'lset') {
        if (val != null) this._send(w, r, val);
        if (el.getAttribute('data-back')) this.deep(null);
        return true;
      }
      if (name === 'lall') { this.deep({ k: 'cycles', m: mid }); return true; }
      if (name === 'lstart') { if (w.p.start && w.p.start.ok) this._send(w, 'start', true); return true; }
      if (name === 'lagain') { if (val != null) this._send(w, 'cycle', val); try { window.scrollTo({ top: 0 }); } catch (e) { /* tests */ } return true; }
      if (name === 'lwhen') {
        var kk = el.getAttribute('data-k') || 'now';
        this._when[mid] = kk;
        if (kk === 'now' && w.p.ctl.delay) this._send(w, 'delay', 0);
        else this.redraw();
        return true;
      }
      if (name === 'lstep') {
        var d = Number(el.getAttribute('data-d')) || 0, rows = w.p.when.filter(function (/** @type {any} */ x) { return x.role === r; })[0];
        if (!rows) return true;
        var now = this._val(mid, r, rows.value);
        this._send(w, r, r === 'delay' ? stepDelay(now, d) : stepTime(now, d));
        return true;
      }
      return false;
    }
  }
  H.register('hk-hv-laundry-card', HvLaundry, 'HK HomeView Laundry', 'The Laundry page on an Apple HomeView: each machine, its controls, the next load, this load’s power and the week.');
  Object.assign(LND, { Laundry: HvLaundry });
  });
})();
