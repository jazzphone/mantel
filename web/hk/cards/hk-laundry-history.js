// @ts-check
// hk-laundry-history.js -- THE LAUNDRY PAGE'S HISTORY ROW (phase 37, 2026-11-29; docs/phase37/PLAN.md, the mockup the owner approved).
//
//   hk-laundry-load-card   This Load: what the load running now has used (kWh), the watts now, its power colored by step (hkLaundry.trace),
//                          when it started, the door and the leak sensor. While no machine runs, Last Load in the same place: how long the
//                          last one ran, its cycle and when it finished (the row never changes, the owner 2026-12-11).
//   hk-laundry-week-card   This Week: seven days of bars, minutes washing under minutes drying (a washer's and a dryer's where there are two),
//                          the loads and their hours; hover, touch or the arrow keys read a day (hkCards.scrub), as the vacuums' week does.
//   hk-laundry-last-card   Last Loads: the cycle, when, how long; Run Again puts that load's cycle and the settings the controls' own history
//                          recorded back into Next Load, where its machine waits for a load.
//
// {machines: [ids]} (all by default), {height}. Every one reads hkLaundry.loads (a week of the status's history as words, hk-stats.js: null while it
// comes, [] where this screen reads none), and is told again when it lands (the card is what hkStats wakes). Per-load kWh is left out on
// purpose (a week of raw watts is too much to fetch): This Load has the kWh of the load running. Read when told, nothing loops (rule 13).
(function () {
  'use strict';
  if (window.hkLaundryHistory) return;                 // double-load guard
  window.hkLaundryHistory = { version: '1.0.0' };

  function whenBase(fn) {
    if (window.hkCards && window.hkCards.register) return fn(window.hkCards);
    window.addEventListener('hk-cards-ready', function () {
      if (window.hkCards && window.hkCards.register) fn(window.hkCards);
      else console.error('[hk-laundry-history] hk-cards-ready fired without hk-base.js');
    }, { once: true });
  }

  whenBase(function (C) {
  if (window.hkLaundryHistory.Load) return;
  var HkBase = C.HkBase, register = C.register, esc = C.esc, v = C.v, T = C.TYPE;
  function type(role) {
    var t = T[role];
    return 'font-size:' + t.size + 'px;font-weight:' + t.weight + (t.track ? ';letter-spacing:' + t.track : '');
  }
  var MIN = 60000, DAY = 86400000;
  var WASH = '#0a84ff', DRY = '#ffb15c';                  // the step colors (hkLaundry.STEP_COLORS: wash blue, dry the heat lines' warm)
  var CSS = [
    ':host{display:block;min-width:0}',
    C.pageCardCss('lh'),
    'hk-plate.lh{height:var(--hk-ep-h,262px);min-width:0}',
    '.ttl b{' + type('headline') + ';flex:none}.ttl span{' + type('body') + ';min-width:0;overflow:hidden;text-overflow:ellipsis}',
    '.fig{display:flex;align-items:baseline;gap:6px;margin-top:4px;flex:none;min-width:0}',
    '.fig .n{' + type('figure') + '}.fig .u{' + type('headline') + '}.fig .x{' + type('body') + ';color:' + v('ink-2') + ';margin-left:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.lst{' + type('body') + ';color:' + v('ink-2') + ';margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.sec{' + type('caption') + ';font-weight:600;color:' + v('ink-2') + '}',
    '.foot{margin-top:auto;font-size:13px;font-weight:600;color:' + v('ink-2') + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    // THIS LOAD: its power, a step's color at a time
    '.gr{position:relative;margin-top:12px;height:96px;flex:none}.gr svg{display:block;width:100%;height:100%;overflow:visible}',
    '.ax{position:relative;height:16px;margin-top:6px;font-size:11px;font-weight:600;color:' + v('ink-3') + '}.ax span{position:absolute;white-space:nowrap}',
    '.ax .now{color:' + v('ink') + ';transform:translateX(-50%)}',
    // THIS WEEK: a column a day, its bars stacked (washing under drying), its name under it
    '.bc{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));column-gap:10px;align-items:end;height:96px;margin-top:12px;touch-action:pan-y;-webkit-user-select:none;user-select:none;' +
      'flex:none}',
    '.bc .d{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;height:100%}',
    '.bc .b{width:min(100%,36px);flex:none}.bc .b.w{border-radius:2px 2px 6px 6px}.bc .b.y{border-radius:6px 6px 2px 2px}.bc .b.only{border-radius:6px}',
    '.bc .b.nil{height:4px;border-radius:2px;background:' + v('line-strong') + '}',
    '.bc .d.today .b.top{box-shadow:0 0 0 1.5px ' + v('ink') + '}',
    '.bc .b{transition:opacity .12s ease}.bc.on .d:not(.hit) .b{opacity:.4}',
    '.bc:focus-visible{outline:2px solid ' + v('ink-2') + ';outline-offset:4px;border-radius:8px}',
    '.dn{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));column-gap:10px;margin-top:6px;text-align:center;font-size:13px;font-weight:600;color:' + v('ink-2') + ';flex:none}',
    '.dn .l{display:inline}.dn .s{display:none}.dn .t{color:' + v('ink') + '}.dn .q{color:' + v('ink-3') + '}',
    '.ft{margin-top:auto;display:flex;align-items:center;gap:12px;min-width:0;font-size:13px;font-weight:600}',
    '.ft .rdo{flex:1;min-width:0;color:' + v('ink-2') + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.lg{display:flex;gap:16px;white-space:nowrap}.lg span{display:flex;align-items:center;gap:6px}.lg i{width:9px;height:9px;border-radius:50%}',
    // narrow (a third of a tablet's page): the legend alone, the readout only while a day is read
    '@container (max-width:400px){.ft .rdo{display:none}.bc.on ~ .ft .rdo{display:block}.bc.on ~ .ft .lg{display:none}}',
    '@container (max-width:340px){.dn .l{display:none}.dn .s{display:inline}.bc{column-gap:8px}}',
    // LAST LOADS: a row each -- the cycle over when and how long, Run Again at the right
    '.rows{display:flex;flex-direction:column;margin-top:8px;min-height:0}',
    '.lr{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid ' + v('line') + '}.lr:last-child{border-bottom:0}',
    '.lr svg.k{width:26px;height:26px;flex:none}.lr .tx{flex:1;min-width:0}',
    '.lr b{display:block;' + type('headline') + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.lr b em{font-style:normal;font-weight:500;color:' + v('ink-3') + '}',
    '.lr .s{display:block;' + type('body') + ';color:' + v('ink-2') + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.again{all:unset;box-sizing:border-box;flex:none;height:34px;padding:0 14px;border-radius:17px;display:flex;align-items:center;background:' + v('key') + ';color:' + v('ink') + ';',
    '  font-size:15px;font-weight:600;cursor:pointer;-webkit-tap-highlight-color:transparent}.again:active{opacity:.8}.again[disabled]{opacity:.4;cursor:default}',
    '.again:focus-visible{outline:2px solid ' + v('ink-2') + ';outline-offset:2px}',
    '.none{' + type('body') + ';color:' + v('ink-2') + ';margin:auto 0}',
    '@media (max-width:640px){hk-plate.lh{height:auto;min-height:200px}.gr{height:104px}}'
  ].join('');

  function clock(ms) {
    var d = new Date(ms), h = d.getHours(), mi = d.getMinutes();
    return ((h % 12) || 12) + ':' + (mi < 10 ? '0' : '') + mi + ' ' + (h < 12 ? 'AM' : 'PM');
  }
  function dur(min) { min = Math.max(1, Math.round(min)); var h = Math.floor(min / 60); return h ? h + ' h' + (min % 60 ? ' ' + (min % 60) + ' min' : '') : min + ' min'; }
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  // "Today 3:10 PM", "Saturday 6:40 PM", "Nov 20 3:10 PM"
  function when(ms, now, timeToo) {
    var d0 = new Date(now); d0.setHours(0, 0, 0, 0);
    var days = Math.round((d0.getTime() - new Date(new Date(ms).setHours(0, 0, 0, 0)).getTime()) / DAY);
    var day = days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 7 ? new Date(ms).toLocaleDateString('en-US', { weekday: 'long' }) :
      new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return day + (timeToo === false ? '' : ' ' + clock(ms));
  }

  class HistCard extends HkBase {
    static get CSS() { return CSS + (window.hkLaundry ? window.hkLaundry.CSS : ''); }
    getCardSize() { return 5; }
    _all() {
      var L = window.hkLaundry, c = this._config || {}, all = L && this.client ? L.machines(this.client) : [];
      return c.machines ? all.filter(function (m) { return c.machines.indexOf(m.id) >= 0; }) : all;
    }
    _sigOf() {
      var L = window.hkLaundry, s = (this.client && this.client.states) || {}, out = (this._ver || 0) + '|' + Math.floor(Date.now() / MIN) + '|';
      if (!L || !this.client) return out + 'none';
      this._all().forEach(function (m) {
        L.ids(this.client, m).forEach(function (id) { var st = s[id]; out += id + '=' + (st ? st.state + '@' + (st.last_changed || '') : 'x') + ';'; });
      }, this);
      return out;
    }
    redraw() { this._ver = (this._ver || 0) + 1; this._hkSig = null; if (this.client) super.redraw(); }
    _plate(html, cls) {
      if (!this._built) {
        this._root.innerHTML = '<hk-plate class="lh ' + cls + '" data-hk-role="card"></hk-plate>';
        this._card = this._root.querySelector('hk-plate');
        var h = this._config && this._config.height;
        if (h) this._card.style.setProperty('--hk-ep-h', String(h));
        this._built = true;
        this._wire && this._wire();
      }
      if (this._last === html) return;
      this._last = html;
      C.morph(this._card, html);
    }
    // every machine's loads at once: [] none, null while any comes -- [{load, m}], the latest first
    _loads(now) {
      var L = window.hkLaundry, out = [], wait = false;
      this._all().forEach(function (m) {
        var ls = L.loads(this.client, m, this, now);
        if (ls === null) wait = true; else ls.forEach(function (r) { out.push({ r: r, m: m }); });
      }, this);
      if (wait) return null;
      return out.sort(function (a, b) { return b.r.start - a.r.start; });
    }
  }

  // ------------------------------------------------------------------------------------------------ THIS LOAD
  class HkLaundryLoadCard extends HistCard {
    _render() {
      var L = window.hkLaundry, client = this.client;
      if (!L || !client) return;
      var now = Date.now(), looks = this._all().map(function (m) { return L.look(client, m, now); }), self = this;
      var o = looks.filter(function (x) { return x.runs && x.machine !== 'delayed'; })[0];
      if (!o) return this._lastLoad(looks, now);
      var m = L.byId(client, o.id), tr = m && m.power ? L.trace(client, m, o, this, now) : null, h, started = '';
      var head = function () { return '<div class="ttl"><b>This Load</b><span>' + esc(started) + '</span></div>'; };
      if (tr && !tr.wait && !tr.bare) {
        started = 'Started ' + clock(tr.start);
        h = head() + '<div class="fig"><span class="n num">' + (tr.kwh < 10 ? tr.kwh.toFixed(1) : fmt(tr.kwh)) + '</span><span class="u">kWh</span><span class="x">' + fmt(tr.watts) +
          ' W now</span></div>' + this._graph(tr, o);
      } else if (tr && tr.bare) {
        h = head() + '<div class="fig"><span class="n num">' + fmt(tr.watts) + '</span><span class="u">W</span><span class="x">now</span></div>';
      } else if (tr) {
        h = head() + '<div class="fig"><span class="n num">' + fmt((o.watts || 0)) + '</span><span class="u">W</span><span class="x">now</span></div>';
      } else {
        h = head() + '<div class="fig"><span class="n num">' + esc(o.left != null ? L.dur(o.left) : o.title) + '</span><span class="x">' + (o.left != null ? 'left' : '') + '</span></div>';
      }
      this._plate(h + this._facts(o, m), 'load');
    }
    // the door and the leak sensor, at the foot
    _facts(o, m) {
      var facts = [];
      if (o.door) facts.push('Door ' + o.door.toLowerCase());
      if (m && m.leak) facts.push(o.leak ? 'Leak sensor wet' : 'Leak sensor dry');
      return facts.length ? '<div class="foot">' + esc(facts.join(' · ')) + '</div>' : '';
    }
    // NOTHING RUNNING: the last load, in the same place -- how long it ran, its cycle, when it finished
    _lastLoad(looks, now) {
      var L = window.hkLaundry, ls = this._loads(now), x = ls ? ls.filter(function (y) { return !y.r.on; })[0] : null;
      var o = looks[0], m = o ? L.byId(this.client, o.id) : null, h;
      if (ls === null) h = '<div class="ttl"><b>Last Load</b></div><div class="wait">Loading…</div>';
      else if (!x) h = '<div class="ttl"><b>Last Load</b></div><div class="wait">No loads in the past week</div>';
      else {
        var mi = Math.max(1, Math.round(x.r.mins)), hh = Math.floor(mi / 60), mm = mi % 60, kind = x.m.kind;
        h = '<div class="ttl"><b>Last Load</b><span>Finished ' + esc(when(x.r.end, now)) + '</span></div><div class="fig">' +
          (hh ? '<span class="n num">' + hh + '</span><span class="u">h</span>' : '') + (mm || !hh ? '<span class="n num">' + mm + '</span><span class="u">min</span>' : '') + '</div>' +
          '<div class="lst">' + esc((x.r.cycle || (kind === 'dryer' ? 'Dry' : 'Wash')) + (kind === 'combo' && x.r.dry === 0 && x.r.wash > 0 ? ' · washed only' : '')) + '</div>';
      }
      this._plate(h + (o ? this._facts(o, m) : ''), 'load');
    }
    // its watts since it started, each stretch the color of the step it was in, a dashed line on to the finish and a mark at now
    _graph(t, o) {
      var L = window.hkLaundry, W = 372, H = 104, max = Math.max(500, t.peak * 1.1), span = Math.max(1, t.end - t.start);
      var X = function (x) { return ((x - t.start) / span * W).toFixed(1); }, Y = function (w) { return (H - 2 - Math.min(1, w / max) * (H - 8)).toFixed(1); };
      var groups = [], svg = '';
      t.bins.forEach(function (b) {
        var p = { x: (b.t0 + b.t1) / 2, w: b.w }, g = groups[groups.length - 1];
        if (!g || g.k !== b.k) groups.push({ k: b.k, p: g ? [g.p[g.p.length - 1], p] : [{ x: t.start, w: b.w }, p] }); else g.p.push(p);
      });
      if (!groups.length) return '';
      groups[groups.length - 1].p.push({ x: t.now, w: t.watts });
      groups.forEach(function (g) {
        var c = L.STEP_COLORS[g.k] || '#63e6e2', line = g.p.map(function (p, k) { return (k ? 'L' : 'M') + X(p.x) + ' ' + Y(p.w); }).join(' ');
        svg += '<path d="' + line + ' L' + X(g.p[g.p.length - 1].x) + ' ' + H + ' L' + X(g.p[0].x) + ' ' + H + ' Z" fill="' + c + '" fill-opacity=".55"/>' +
          '<path d="' + line + '" fill="none" stroke="' + c + '" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>';
      });
      var nx = X(t.now);
      svg += '<line x1="' + nx + '" y1="0" x2="' + nx + '" y2="' + H + '" stroke="' + v('ink-2') + '" stroke-width="1.5" vector-effect="non-scaling-stroke"/>';
      if (t.end > t.now + MIN) svg += '<line x1="' + nx + '" y1="' + (H - 1) + '" x2="' + W + '" y2="' + (H - 1) + '" stroke="' + v('mark') +
        '" stroke-width="2" stroke-dasharray="3 5" vector-effect="non-scaling-stroke"/>';
      var pc = Math.max(8, Math.min(92, (t.now - t.start) / span * 100));
      return '<div class="gr"><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="This load’s power, colored by step">' + svg + '</svg></div>' +
        '<div class="ax"><span style="left:0">' + clock(t.start) + '</span><span class="now" style="left:' + pc.toFixed(1) + '%">Now</span>' +
        (pc < 66 && t.end > t.now + 5 * MIN ? '<span style="right:0">' + clock(t.end) + '</span>' : '') + '</div>';
    }
  }

  // ------------------------------------------------------------------------------------------------ THIS WEEK
  class HkLaundryWeekCard extends HistCard {
    _wire() {
      var self = this;
      this._card.addEventListener('click', function (e) { e.stopPropagation(); });
      this._tied = false;
      this._tie = function () {
        var box = self._card.querySelector('.bc');
        if (box && C.scrub) C.scrub(self, box, {
          say: function (i) { return self._say ? self._say(i) : ''; }, name: 'Laundry by day',
          count: function () { return 7; }, nowI: function () { return 6; },
          rest: function () { return self._rest || ''; },
          readout: function () { return self._card && self._card.querySelector('.rdo'); },
          index: function (x, y, b) { var r = b.getBoundingClientRect(); return r.width ? Math.max(0, Math.min(6, Math.floor((x - r.left) / r.width * 7))) : -1; }
        });
      };
    }
    _render() {
      var L = window.hkLaundry, client = this.client;
      if (!L || !client) return;
      var now = Date.now(), all = this._all(), self = this;
      var pair = all.length > 1, title = pair ? 'Laundry This Week' : 'This Week', ttl = '<div class="ttl"><b>' + title + '</b><span>Last 7 days</span></div>';
      var loads = this._loads(now);
      if (loads === null) return this._plate(ttl + '<div class="wait">Loading the week…</div>', 'week');
      var days = L.week(loads.map(function (x) { return x.r; }), now);
      // a dryer's minutes are drying whichever step it says (hkLaundry.loads); the washer's are washing: one color each, by what the machine does
      var n = loads.length, mins = days.reduce(function (a, d) { return a + d.wash + d.dry; }, 0);
      if (!n) return this._plate(ttl + '<div class="wait">No loads in the past week</div>', 'week');
      var mx = Math.max(120, Math.max.apply(null, days.map(function (d) { return d.wash + d.dry; }))), H = 96, last = days.length - 1;
      var hh = function (m) { return Math.max(3, Math.round((H - 2) * m / mx)); };
      var cols = days.map(function (d, i) {
        var both = d.wash > 0 && d.dry > 0, y = d.dry > 0 ? '<div class="b y' + (both ? '' : ' only') + ' top" style="height:' + hh(d.dry) + 'px;background:' + DRY + '"></div>' : '';
        var w = d.wash > 0 ? '<div class="b w' + (both ? '' : ' only') + (d.dry > 0 ? '' : ' top') + '" style="height:' + hh(d.wash) + 'px;background:' + WASH + '"></div>' : '';
        return '<div class="d' + (i === last ? ' today' : '') + '" data-i="' + i + '">' + (d.wash + d.dry > 0 ? y + w : '<div class="b nil"></div>') + '</div>';
      }).join('');
      var names = days.map(function (d, i) {
        return '<div class="' + (i === last ? 't' : d.wash + d.dry > 0 ? '' : 'q') + '"><span class="l">' + esc(d.name) + '</span><span class="s">' + esc(i === last ? 'Today' : d.name.charAt(0)) +
          '</span></div>';
      }).join('');
      var kinds = this._all().map(function (m) { return m.kind; }), split = pair || kinds.indexOf('dryer') >= 0;
      var legend = '<span class="lg"><span><i style="background:' + WASH + '"></i>' + (split ? 'Washer' : 'Washing') + '</span><span><i style="background:' + DRY + '"></i>' +
        (split ? 'Dryer' : 'Drying') + '</span></span>';
      this._rest = 'Hover or touch a day for its loads';
      this._say = function (i) {
        var d = days[i];
        if (!d.n && d.wash + d.dry === 0) return d.name + ' · No loads';
        return d.name + ' · ' + d.n + (d.n === 1 ? ' load' : ' loads') + ' · ' + (d.wash ? dur(d.wash) + (split ? ' washer' : ' washing') : '') +
          (d.wash && d.dry ? ', ' : '') + (d.dry ? dur(d.dry) + (split ? ' dryer' : ' drying') : '');
      };
      this._plate(ttl + '<div class="fig"><span class="n num">' + n + '</span><span class="u">' + (n === 1 ? 'load' : 'loads') + '</span><span class="x">' + esc(dur(mins)) + '</span></div>' +
        '<div class="bc" role="group">' + cols + '</div><div class="dn">' + names + '</div><div class="ft"><span class="rdo">' + this._rest + '</span>' + legend + '</div>', 'week');
      if (this._tie) this._tie();
    }
  }

  // ------------------------------------------------------------------------------------------------ LAST LOADS
  var GLYPH =
    '<svg class="k" viewBox="0 0 24 24" aria-hidden="true" style="fill:none;stroke:COLOR;stroke-width:1.9;stroke-linecap:round;' +
    'stroke-linejoin:round"><rect x="4" y="3" width="16" height="18" rx="3"/>' +
    '<line x1="4" y1="7.5" x2="20" y2="7.5"/><circle cx="12" cy="14" r="4.5"/>DOT</svg>';
  // what a control said at a moment: its history as words, the last row at or before t (null where this screen reads none)
  function said(client, id, t, card) {
    var h = window.hkStats && id ? window.hkStats.history(client, id, 168, card, true) : null, at = null;
    (h || []).forEach(function (r) { if (+r.t <= t + MIN) at = r.s; });
    return at;
  }
  // THE SETTINGS A PAST LOAD RAN WITH, where the controls' own history recorded them, and the current choice each is among:
  // {role: {value, name}} -- a cycle that is no choice now is no load to run again (the machine has changed its list), a setting that is
  // none is left out, so Run Again puts back what is known and no more
  var ROLES = ['cycle', 'temperature', 'spin', 'dry_level'];
  function pastSettings(client, m, load, pn, card) {
    var out = {};
    ROLES.forEach(function (role) {
      var row = pn.settings.filter(function (r) { return r.role === role; })[0], id = pn.ctl[role];
      if (!row || !id) return;
      var raw = said(client, id, load.start, card), ch = raw ? row.choices.filter(function (c) { return c.value === raw; })[0] : null;
      if (ch) out[role] = ch;
    });
    return out;
  }
  class HkLaundryLastCard extends HistCard {
    _wire() {
      var self = this;
      this._card.addEventListener('click', function (e) {
        var b = e.target && e.target.closest ? e.target.closest('[data-again]') : null;
        if (!b || b.hasAttribute('disabled')) return;
        e.stopPropagation();
        self._again(b.getAttribute('data-again'));
      });
    }
    // Run Again: the cycle and the settings known, one call each, into the machine's Next Load (it then Starts there)
    _again(i) {
      var L = window.hkLaundry, row = (this._rows || [])[+i];
      if (!row) return;
      var self = this;
      Object.keys(row.set).forEach(function (role) { var c = L.controlCall(row.pn.ctl, role, row.set[role].value); if (c) self._call(c[0], c[1], c[2]); });
    }
    _render() {
      var L = window.hkLaundry, client = this.client;
      if (!L || !client) return;
      var now = Date.now(), pair = this._all().length > 1, loads = this._loads(now);
      var span = loads === null ? '' : 'Past 7 days';
      var ttl = function (right) { return '<div class="ttl"><b>Last Loads</b><span>' + esc(right || span) + '</span></div>'; };
      if (loads === null) return this._plate(ttl('') + '<div class="wait">Loading…</div>', 'last');
      loads = loads.filter(function (x) { return !x.r.on; });
      if (!loads.length) return this._plate(ttl('') + '<div class="wait">No loads in the past week</div>', 'last');
      var rows = [], self = this, shown = loads.slice(0, +((this._config || {}).rows) || 3);
      shown.forEach(function (x) {
        var pn = L.panel(client, x.m), o = L.look(client, x.m, now), again = L.settable(o.machine) && !(pn.power && !pn.power.on) && pn.settings.length;
        var set = again ? pastSettings(client, x.m, x.r, pn, self) : {};
        rows.push({ x: x, pn: pn, set: set, again: !!(again && set.cycle) });
      });
      this._rows = rows;
      var any = rows.some(function (r) { return r.again; });
      var html = ttl(any ? 'Tap to run again' : '') + '<div class="rows">' + rows.map(function (r, i) {
        var x = r.x, kind = x.m.kind, dry = kind === 'dryer', combo = kind === 'combo';
        var name = x.r.cycle || (dry ? 'Dry' : 'Wash'), tag = pair ? ' <em>· ' + (dry ? 'Dryer' : 'Washer') + '</em>' : combo && x.r.dry === 0 && x.r.wash > 0 ? ' <em>· washed only</em>' : '';
        var words = Object.keys(r.set).filter(function (k) { return k !== 'cycle'; }).map(function (k) { return r.set[k].name; });
        var line = r.again && words.length ? when(x.r.start, now, false) + ' · ' + words.join(' · ') : when(x.r.start, now) + ' · ' + dur(x.r.mins);
        var g = pair ? GLYPH.replace('COLOR', dry ? DRY : WASH).replace('DOT', dry ? '<path d="M17 5.3h.01"/>' : '') : '';
        return '<div class="lr">' + g + '<div class="tx"><b>' + esc(name) + tag + '</b><span class="s">' + esc(line) + '</span></div>' +
          (r.again ? '<button type="button" class="again" data-again="' + i + '">Run Again</button>' : '') + '</div>';
      }).join('') + '</div>';
      this._plate(html, 'last');
    }
  }

  register('hk-laundry-load-card', HkLaundryLoadCard, 'HK Laundry This Load',
    'The load running now: what it has used, its watts, its power colored by step (the Laundry page).', [{ name: 'height', selector: { text: {} } }], function () { return {}; });
  register('hk-laundry-week-card', HkLaundryWeekCard, 'HK Laundry This Week',
    'Seven days of laundry: minutes washing and drying, the loads and their hours (the Laundry page).', [{ name: 'height', selector: { text: {} } }], function () { return {}; });
  register('hk-laundry-last-card', HkLaundryLastCard, 'HK Last Loads',
    'The last loads: the cycle, when, how long, and Run Again where a machine waits for a load (the Laundry page).', [{ name: 'height', selector: { text: {} } }], function () { return {}; });
  window.hkLaundryHistory.Load = HkLaundryLoadCard;
  window.hkLaundryHistory.Week = HkLaundryWeekCard;
  window.hkLaundryHistory.Last = HkLaundryLastCard;
  // the machine's Next Load orders its cycles by how often the week's loads ran them
  window.hkLaundryHistory.loadsOf = function (client, m, card, now) { var L = window.hkLaundry; return L ? L.loads(client, m, card, now) : null; };
  });
})();
