// hk-sheet-water.js - The water sheets: a Flowprint fixture's day, week and teaching, Running Now, and the review of what Flowprint found (phase 38, docs/phase38/PLAN.md).
//
// PART OF THE DETAIL SHEETS (hk-detail.js). Not a card and not run on its own: it registers one
// function, which hk-detail.js calls with the shared kit K once every part has loaded (the
// order is its PARTS list). What this file uses from the shell or from an earlier file it takes
// from K at the top; what the shell or a later file uses of it, it hands back at the bottom.
// @ts-check
(function () {
  'use strict';
  (window.hkSheets = window.hkSheets || {})['hk-sheet-water'] = function (K) {
    var esc = K.esc, Panel = K.Panel, PANEL_CSS = K.PANEL_CSS, SP = K.SP;

    var waterVar = function (n) { return window.hkCards.v(n); };
    var WARN = waterVar('warn'), FAIL = waterVar('fail');

    // THE SHEETS' SHARED LOOK: a card of rows, a label over it, the rows' value right
    var WATER_CSS = [
      ':host{display:flex;flex-direction:column}',
      ':host > div{flex:1 1 auto;min-height:0;display:flex;flex-direction:column}',
      '.pn{flex:1 1 auto;min-height:0;gap:' + SP.block + 'px;align-items:stretch;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none}',
      '.pn::-webkit-scrollbar{display:none}',
      '.crd{padding:' + SP.cardPad + ';border-radius:' + SP.cardR + 'px;background:rgba(255,255,255,0.08);display:flex;flex-direction:column;gap:10px}',
      ':host([hk-flat]) .crd{background:' + waterVar('key') + '}',
      '.lab{margin:0;display:flex;justify-content:space-between;gap:12px}',
      '.lab span{font-weight:500;text-transform:none;letter-spacing:0;color:' + waterVar('ink-2') + '}',
      '.rows{display:flex;flex-direction:column}',
      '.rows .r{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid ' + waterVar('line') + ';font-size:15px;color:' + waterVar('ink-2') + '}',
      '.rows .r:first-child{border-top:0;padding-top:2px}.rows .r:last-child{padding-bottom:0}',
      '.rows .r b{font-weight:600;color:' + waterVar('ink') + ';text-align:right;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}',
      '.note{font-size:13px;line-height:18px;color:' + waterVar('ink-2') + ';padding:0 ' + SP.inset + 'px}',
      '.none{font-size:15px;color:' + waterVar('ink-2') + ';text-align:center;margin:auto}'
    ].join('');

    function unitOf(h, id) { return window.hkWater.liters(h, id); }
    function amt(v) { return window.hkWater.amount(v); }
    function mins(s) {
      s = Math.round(Number(s) || 0);
      if (s < 60) return s + ' s';
      var m = Math.round(s / 60);
      return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
    }
    // "Today, 10:25 AM", "Yesterday, 2:21 PM", "Friday, 6:57 PM", "Nov 20, 7:02 AM"
    function whenOf(iso) {
      var L = window.hkLocale, d = new Date(iso), now = new Date();
      var days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
                             new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 864e5);
      var t = L ? L.time(d, { hour: 'numeric', minute: '2-digit' }) : d.toTimeString().slice(0, 5);
      var day = days === 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 7 ? (L ? L.date(d, { weekday: 'long' }) : '') :
        (L ? L.date(d, { month: 'short', day: 'numeric' }) : '');
      return day + ', ' + t;
    }
    // a use of each kind, in words: "A Shower", "A Flush"
    var ONE = { toilet: 'A Flush', shower: 'A Shower', bath: 'A Bath', faucet: 'A Use', appliance: 'A Run', irrigation: 'A Watering' };
    var MANY = { toilet: ['Flush', 'Flushes'], shower: ['Shower', 'Showers'], bath: ['Bath', 'Baths'], appliance: ['Run', 'Runs'] };
    function uses(kind, n) { var w = MANY[kind] || ['Use', 'Uses']; return n + ' ' + w[n === 1 ? 0 : 1]; }

    // ------------------------------------------------------------ a fixture
    // ITS DAY (the hero), its week against a usual day (dotted), its usual use and its last few. Everything from its Water
    // today sensor's attributes (Flowprint's report.py): liters there, the house's unit here.
    class WaterFixturePanel extends Panel {
      static get CSS() {
        return PANEL_CSS + WATER_CSS + [
          '.hero{display:flex;flex-direction:column;align-items:center;gap:6px;padding:6px 0 4px;text-align:center}',
          '.hero .big u{text-decoration:none;font-size:17px;font-weight:600;letter-spacing:0;margin-left:6px;color:' + waterVar('ink-2') + '}',
          '.wk{position:relative;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px;height:96px;align-items:end}',
          '.wk i{display:block;border-radius:8px;min-height:3px}',
          '.wk .us{position:absolute;left:0;right:0;border-top:2px dotted ' + waterVar('ink-2') + ';pointer-events:none}',
          '.dy{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px;font-size:13px;color:' + waterVar('ink-2') + ';text-align:center}',
          '.dy .now{color:' + waterVar('ink') + ';font-weight:600}',
          // A RECENT USE THAT WASN'T THIS FIXTURE: tapped, the kept fixtures it could have been (Flowprint 0.2.7's ids)
          '.rows button.r{appearance:none;border:0;border-top:1px solid ' + waterVar('line') + ';background:none;font:inherit;text-align:left;width:100%;cursor:pointer;',
          '  -webkit-tap-highlight-color:transparent}',
          '.rows button.r:first-child{border-top:0}',
          '.rows button.r:focus-visible{outline:2px solid ' + waterVar('ink-2') + ';outline-offset:2px}',
          '.mv{display:flex;flex-wrap:wrap;gap:8px;padding:4px 0 10px}',
          '.mv small{flex-basis:100%;font-size:13px;color:' + waterVar('ink-2') + '}',
          '.mv button{appearance:none;border:0;height:36px;padding:0 14px;border-radius:18px;background:' + waterVar('key') + ';color:' + waterVar('ink') + ';',
          '  font:inherit;font-size:15px;font-weight:600;cursor:pointer}',
          '.mv button[disabled]{opacity:.4;cursor:default}',
          '.tch .tb{font-size:15px;line-height:20px;color:' + waterVar('ink-2') + '}',
          '.tch .btn{align-self:stretch}'
        ].join('');
      }
      hkWidthKind() { return 'water_fixture'; }
      hkFill() { return true; }
      hkNoGear() { return true; }
      // Running Now's state (Flowprint 0.2.7): its teaching and what the last teaching learned
      _now() { var h = this.client, id = window.hkWater && window.hkWater.find(h).now; return id ? h.states[id] : null; }
      _sigOf() {
        var s = this._stateObj, nw = this._now();
        return (s ? s.state + '@' + (s.last_updated || s.last_changed || '') + '|' + Math.floor(Date.now() / 60000) : 'none') + '|' + (this._open || '') +
          '|' + (nw ? nw.last_updated || nw.last_changed : '') +
          '|' + (this._note || '') + '|' + !!this._busy + '|' + !!this._all;
      }
      // the kept fixtures a use could move to: this one's kind (all of them once Something Else is tapped), by name; and
      // Not a Fixture (Other)
      _choices() {
        var h = this.client, W = window.hkWater, me = this._stateObj, kind = me && me.attributes.kind;
        var out = W.find(h).fixtures.filter(function (id) { return id !== (me && me.entity_id) && h.states[id] && h.states[id].attributes.fixture_id; })
          .map(function (id) { var f = W.fixture(h, id); return { id: h.states[id].attributes.fixture_id, name: f.name, same: f.kind === kind }; });
        out.sort(function (x, y) { return (Number(y.same) - Number(x.same)) || x.name.localeCompare(y.name); });
        var same = out.filter(function (c) { return c.same; });
        if (!this._all && same.length && same.length < out.length) return same.concat([{ more: true, name: 'Something Else\u2026' }]);
        return out.concat([{ id: null, name: 'Not a Fixture' }]);
      }
      // TEACH FLOWPRINT: run this fixture on its own, and Flowprint learns that use as it (an appliance's fills for 90 min)
      _teachCard(a, kind) {
        var nw = this._now();
        if (!nw || !a.fixture_id) return '';
        var t = nw.attributes.teaching, last = nw.attributes.last_taught, name = (this._stateObj && window.hkWater.fixture(this.client, this._stateObj.entity_id).name) || '';
        var body, key;
        if (t && t.fixture_id === a.fixture_id) {
          body = t.appliance ? 'Run it now. Each fill counts until ' + whenOf(t.until).split(', ').pop() + (t.uses ? ' (' + t.uses + ' so far)' : '') + '.' :
            'Turn it on now, and only it. Flowprint is waiting for the water.';
          key = '<button type="button" class="btn" data-teach="stop">Stop Teaching</button>';
        } else {
          var mine = last && last.fixture_id === a.fixture_id && Date.now() - Date.parse(last.at) < 600000;
          body = !mine ? 'Run ' + (kind === 'appliance' ? 'it' : 'only it') + ', and Flowprint learns its flow and length for sure.' :
            !last.uses ? 'No water ran. Try again, and turn it on within 2 minutes.' :
            !last.clean ? 'Something else ran at the same time. Try again with nothing else running.' :
            'Learned: ' + amt((last.flow_lpm || 0) * unitOf(this.client, this._stateObj.entity_id).k) + ' ' + unitOf(this.client, this._stateObj.entity_id).unit + '/min for ' + mins(last.seconds) +
              '.';
          key = '<button type="button" class="btn" data-teach>Teach Flowprint</button>';
        }
        return '<div class="crd tch"><div class="lab">Teach Flowprint</div><div class="tb">' + esc(body) + '</div>' + key + '</div>';
      }
      _move(useId, fixtureId, name) {
        var self = this;
        this._busy = true;
        this._render();
        this._callResp('flowprint', 'relabel_use', { use_id: useId, fixture_id: fixtureId }).then(function (res) {
          self._busy = false;
          self._open = null;
          self._note = res && res.ok === false ? 'That did not go through' : 'Moved to ' + name + '. Flowprint learns from it.';
          self._render();
        });
      }
      _render() {
        var h = this.client, s = this._stateObj, W = window.hkWater;
        if (!W || !s || s.state === 'unavailable') {
          this._root.innerHTML = '<div class="pn"><div class="none">Flowprint has nothing for this fixture right now.</div></div>';
          return;
        }
        var a = s.attributes || {}, U = unitOf(h, s.entity_id), unit = U.unit, kind = a.kind || 'other', color = W.chartColor(kind);
        var recent = a.recent || [], n = Number(a.uses_today) || 0, last = recent[0];
        var sub = n ? uses(kind, n) + (last ? ' · Last at ' + whenOf(last.start).split(', ').pop() : '') : 'None today';
        if (n === 1 && last) sub = uses(kind, 1) + ' · ' + mins(last.duration_s) + ' · At ' + whenOf(last.start).split(', ').pop();
        // THE WEEK: seven days, today's in full, the six before softer; a usual day dotted (those six's mean)
        var week = (a.week || []).map(function (l) { return (Number(l) || 0) * U.k; });
        var before = week.slice(0, 6), usual = before.length ? before.reduce(function (t, x) { return t + x; }, 0) / before.length : 0;
        var top = Math.max.apply(null, week.concat([usual, 0.001])), tot = week.reduce(function (t, x) { return t + x; }, 0);
        var names = [], today = new Date();
        for (var i = 6; i >= 0; i--) {
          var d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
          names.push(window.hkLocale ? window.hkLocale.date(d, { weekday: 'short', timeZone: 'local' }) : String(d.getDay()));
        }
        var bars = week.map(function (x, j) {
          return '<i style="height:' + Math.max(3, Math.round(x / top * 96)) + 'px;background:' + color + (j < 6 ? ';opacity:.62' : '') + '"></i>';
        }).join('');
        var u = a.usual || {}, rows = [];
        if (u.liters != null) rows.push([ONE[kind] || 'A Use', amt(u.liters * U.k) + ' ' + unit]);
        if (u.duration_s != null) rows.push(['For', mins(u.duration_s)]);
        if (u.flow_lpm != null) rows.push(['Flow', amt(u.flow_lpm * U.k) + ' ' + unit + '/min']);
        if (u.hot) rows.push(['Water', u.hot === 'hot' ? 'Hot' : u.hot === 'warm' ? 'Warm' : 'Cold']);
        var row = function (r) { return '<div class="r">' + esc(r[0]) + '<b>' + esc(r[1]) + '</b></div>'; };
        var self = this, open = this._open, dis = this._busy ? ' disabled' : '';
        var was = this._root.querySelector('.pn'), scroll = was ? was.scrollTop : 0;
        var recentRow = function (r) {
          var what = mins(r.duration_s) + ' · ' + amt(r.liters * U.k) + ' ' + unit;
          if (!r.id) return row([whenOf(r.start), what]);
          return '<button type="button" class="r" data-use="' + esc(r.id) + '" aria-expanded="' + (open === r.id) + '">' + esc(whenOf(r.start)) + '<b>' + esc(what) + '</b></button>' +
            (open === r.id ? '<div class="mv"><small>Which fixture was it?</small>' + self._choices().map(function (c) {
              if (c.more) return '<button type="button" data-more' + dis + '>' + esc(c.name) + '</button>';
              return '<button type="button" data-to="' + esc(c.id == null ? '' : c.id) + '" data-name="' + esc(c.name) + '"' + dis + '>' + esc(c.name) + '</button>';
            }).join('') + '</div>' : '');
        };
        this._root.innerHTML = '<div class="pn">' +
          '<div class="hero"><div class="big">' + amt(Number(s.state) || 0) + '<u>' + esc(unit) + ' today</u></div><div class="muted">' + esc(sub) + '</div></div>' +
          '<div class="crd"><div class="lab">This Week<span>' + amt(tot) + ' ' + esc(unit) + '</span></div>' +
          '<div class="wk" role="img" aria-label="' + esc(unit) + ' a day this week, the last bar today">' + bars +
          (usual > 0 ? '<div class="us" style="bottom:' + Math.round(usual / top * 96) + 'px"></div>' : '') + '</div>' +
          '<div class="dy">' + names.map(function (x, j) { return '<span' + (j === 6 ? ' class="now"' : '') + '>' + esc(x) + '</span>'; }).join('') + '</div></div>' +
          (usual > 0 ? '<div class="note">Dotted: a usual day, ' + amt(usual) + ' ' + esc(unit) + '</div>' : '') +
          (rows.length ? '<div class="crd"><div class="lab">Usually</div><div class="rows">' + rows.map(row).join('') + '</div></div>' : '') +
          (recent.length ? '<div class="crd"><div class="lab">Recent' + (recent[0].id ? '<span>Tap one that wasn\u2019t this</span>' : '') + '</div><div class="rows">' +
            recent.map(recentRow).join('') + '</div></div>' : '') +
          (this._note ? '<div class="note">' + esc(this._note) + '</div>' : '') +
          this._teachCard(a, kind) +
          '</div>';
        // (a redraw keeps the place: a use tapped near the foot stays in view)
        var pn = this._root.querySelector('.pn');
        if (pn && scroll) pn.scrollTop = scroll;
        this._root.querySelectorAll('[data-use]').forEach(function (b) {
          b.addEventListener('click', function () { var id = b.getAttribute('data-use'); self._open = self._open === id ? null : id; self._all = false; self._note = ''; self._render(); });
        });
        this._root.querySelectorAll('[data-teach]').forEach(function (b) {
          b.addEventListener('click', function () {
            var stop = b.getAttribute('data-teach') === 'stop';
            self._callResp('flowprint', stop ? 'stop_teaching' : 'teach', stop ? {} : { fixture_id: a.fixture_id, appliance: kind === 'appliance' });
          });
        });
        this._root.querySelectorAll('[data-more]').forEach(function (b) {
          b.addEventListener('click', function () { self._all = true; self._render(); });
        });
        this._root.querySelectorAll('[data-to]').forEach(function (b) {
          b.addEventListener('click', function () { self._move(self._open, b.getAttribute('data-to') || null, b.getAttribute('data-name')); });
        });
      }
    }

    // ------------------------------------------------------------ the review
    // WHAT FLOWPRINT FOUND (flowprint.get_fixtures, a service with a response): its sure recommendations, Accept All; then
    // one candidate at a time -- its recommendation, how sure, why -- Accept, Not a Fixture or Skip. Each answer is a
    // Flowprint service (audited like any command); the list is asked again after one.
    var CONF = { high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence' };
    // a kind as a room's own (Guest Bathroom Sink), and as its fixture's name (Guest Bathroom Faucet, Flowprint's)
    var FOUND_WORD = { faucet: 'Sink', toilet: 'Toilet', shower: 'Shower', bath: 'Bath' };
    var FIXTURE_WORD = { faucet: 'Faucet', toilet: 'Toilet', shower: 'Shower', bath: 'Bath' };
    // Flowprint's reasons, as a sentence: joined, the first letter up
    function why(r) { var t = ((r && r.reasons) || []).join('; '); return t.charAt(0).toUpperCase() + t.slice(1); }
    class WaterReviewPanel extends Panel {
      static get CSS() {
        return PANEL_CSS + WATER_CSS + [
          '.pn{display:grid;grid-template-columns:minmax(0,1fr);gap:' + SP.piece + 'px;align-content:start}',
          ':host([wide]) .pn{grid-template-columns:minmax(0,1fr) minmax(0,1fr);padding:0}',
          '.col{display:flex;flex-direction:column;gap:' + SP.block + 'px;min-width:0}',
          '.it{display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-top:1px solid ' + waterVar('line') + '}',
          '.it:first-child{border-top:0;padding-top:4px}.it:last-child{padding-bottom:4px}',
          '.it .g{flex:none;width:12px;height:12px;border-radius:50%;margin-top:4px}',
          '.it b{display:block;font-size:15px;font-weight:600}',
          '.it small{display:block;margin-top:3px;font-size:13px;line-height:18px;color:' + waterVar('ink-2') + '}',
          '.hd2{display:flex;justify-content:space-between;align-items:baseline;gap:12px}',
          '.hd2 b{font-size:17px;font-weight:600}.hd2 span{font-size:13px;color:' + waterVar('ink-2') + ';white-space:nowrap}',
          '.rec b{font-size:15px;font-weight:600}',
          '.rec .cf{font-size:13px;font-weight:500}',
          '.rec .cf.medium,.rec .cf.low{color:' + WARN + '}',
          '.rec small{font-size:13px;line-height:18px;color:' + waterVar('ink-2') + '}',
          '.keys{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:' + SP.block + 'px}',
          '.keys .btn{min-width:0;padding:0 10px}',
          '.btn.all{width:100%}',
          '.err{font-size:13px;color:' + FAIL + ';padding:0 ' + SP.inset + 'px}',
          // NOT FOUND YET (Flowprint 0.2.8): what a room was said to have that no kept fixture is yet, each to Teach
          '.nf{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0;border-top:1px solid ' + waterVar('line') + '}',
          '.nf:first-child{border-top:0}',
          '.nf span{font-size:15px;font-weight:600;min-width:0}',
          '.nf button{appearance:none;border:0;flex:none;height:36px;padding:0 16px;border-radius:18px;background:' + waterVar('key') + ';color:' + waterVar('ink') + ';',
          '  font:inherit;font-size:15px;font-weight:600;cursor:pointer}',
          '.nf button[disabled]{opacity:.4;cursor:default}'
        ].join('');
      }
      hkWidthKind() { return 'water_review'; }
      hkFill() { return true; }
      hkNoGear() { return true; }
      _wideAt() { return 700; }
      _onWide() { this._render(); }
      _sigOf() { return (this._ver || 0) + '|' + this.hasAttribute('wide'); }
      connectedCallback() {
        super.connectedCallback();
        this._load();
      }
      _load() {
        var self = this;
        this._busy = true;
        this._callResp('flowprint', 'get_fixtures', { recent: 4 }).then(function (res) {
          self._busy = false;
          self._data = (res && res.response) || null;
          self._err = res && res.ok === false ? 'Flowprint could not be reached' : '';
          self._ver = (self._ver || 0) + 1;
          self._render();
        });
      }
      // the candidates and the kept fixtures with something to say, sure ones first
      _lists() {
        var skip = this._skip || {}, fx = ((this._data && this._data.fixtures) || []).filter(function (f) { return f.recommendation && !f.ignored; });
        return {
          sure: fx.filter(function (f) { return f.recommendation.confidence === 'high'; }),
          open: fx.filter(function (f) { return f.recommendation.confidence !== 'high' && !skip[f.id]; })
        };
      }
      _do(svc, data) {
        var self = this;
        this._busy = true;
        this._render();
        this._callResp('flowprint', svc, data || {}).then(function (res) {
          self._err = res && res.ok === false ? 'That did not go through: ' + (res.error || 'Flowprint said no') : '';
          self._load();
        });
      }
      _render() {
        var self = this, h = this.client, W = window.hkWater;
        if (!W) return;
        if (!this._data) {
          this._root.innerHTML = '<div class="pn"><div class="none">' + (this._err ? esc(this._err) : 'Asking Flowprint…') + '</div></div>';
          return;
        }
        var main = W.find(h).main, U = main ? unitOf(h, main) : { k: 1, unit: 'L' }, L = this._lists(), cur = L.open[0];
        var item = function (f) {
          var r = f.recommendation;
          return '<div class="it"><span class="g" style="background:' + W.chartColor(r.kind || f.kind) + '"></span><span><b>' + esc(f.name + ': ' + r.text) +
            '</b><small>' + esc(why(r)) + '</small></span></div>';
        };
        var dis = this._busy ? ' disabled' : '';
        var sure = '<div class="col"><div class="lab">Sure · ' + L.sure.length + '</div>' +
          (L.sure.length ? '<div class="crd">' + L.sure.map(item).join('') + '</div>' +
            '<button type="button" class="btn sel all" data-k="all"' + dis + '>Accept All ' + L.sure.length + '</button>' +
            '<div class="note">Each one can be undone from Flowprint in Home Assistant.</div>'
            : '<div class="crd"><div class="muted">Nothing Flowprint is sure of right now.</div></div>') + '</div>';
        // NOT FOUND YET: Teach makes the next use of it a kept fixture, named for its room
        var nf = (this._data.not_found || []);
        if (nf.length) {
          sure += '<div class="col"><div class="lab">Not Found Yet \u00b7 ' + nf.length + '</div><div class="crd">' + nf.map(function (x) {
            return '<div class="nf"><span>' + esc(x.room + ' ' + (FOUND_WORD[x.kind] || x.kind)) + '</span><button type="button" data-teach="' + esc(x.room) + '|' + esc(x.kind) + '"' +
              dis + '>Teach</button></div>';
          }).join('') + '</div>' + (this._teach ? '<div class="note">Turn on the ' + esc(this._teach) + ' now, and nothing else. Flowprint learns it when it stops.</div>' :
            '<div class="note">Tap Teach, then run it on its own: Flowprint keeps it from then on.</div>') + '</div>';
        }
        var open = '<div class="col"><div class="lab">Not Sure' + (L.open.length ? ' · 1 of ' + L.open.length : '') + '</div>';
        if (cur) {
          var r = cur.recommendation, each = cur.volume_l != null ? amt(cur.volume_l * U.k) + ' ' + U.unit + ' each' : '';
          var typ = [cur.flow_lpm != null ? amt(cur.flow_lpm * U.k) + ' ' + U.unit + '/min' : '', cur.duration_s != null ? 'for ' + mins(cur.duration_s) : '']
            .filter(Boolean).join(' ');
          open += '<div class="crd"><div class="hd2"><b>' + esc(cur.name) + ' · ' + cur.uses + (cur.uses === 1 ? ' use' : ' uses') + '</b><span>' + esc(each) + '</span></div>' +
            (typ ? '<small class="note" style="padding:0">A typical one: ' + esc(typ) + '</small>' : '') +
            ((cur.recent || []).length ? '<div class="rows">' + cur.recent.slice().reverse().map(function (u) {
              return '<div class="r">' + esc(whenOf(u.start)) + '<b>' + esc(mins(u.duration_s) + ' · ' + amt(u.volume_l * U.k) + ' ' + U.unit) + '</b></div>';
            }).join('') + '</div>' : '') + '</div>' +
            '<div class="crd rec"><b>Recommended: ' + esc(r.text) + '</b><span class="cf ' + esc(r.confidence) + '">' + esc(CONF[r.confidence] || '') + '</span>' +
            '<small>' + esc(why(r)) + '</small></div>' +
            '<div class="keys"><button type="button" class="btn sel" data-k="yes"' + dis + '>Accept</button>' +
            '<button type="button" class="btn" data-k="no"' + dis + '>Not a Fixture</button>' +
            '<button type="button" class="btn" data-k="skip"' + dis + '>Skip</button></div>';
        } else open += '<div class="crd"><div class="muted">Nothing else to look at.</div></div>';
        open += '</div>';
        this._root.innerHTML = '<div class="pn">' + sure + open + (this._err ? '<div class="err">' + esc(this._err) + '</div>' : '') + '</div>';
        this._root.querySelectorAll('[data-teach]').forEach(function (b) {
          b.addEventListener('click', function () {
            var p = b.getAttribute('data-teach').split('|'), room = p[0], kind = p[1];
            self._teach = room + ' ' + (FOUND_WORD[kind] || kind).toLowerCase();
            self._do('teach', { name: room + ' ' + (FIXTURE_WORD[kind] || 'Fixture'), kind: kind });
          });
        });
        this._root.querySelectorAll('[data-k]').forEach(function (b) {
          b.addEventListener('click', function () {
            var k = b.getAttribute('data-k'), c = self._lists().open[0];
            if (k === 'all') self._do('accept_sure');
            else if (k === 'skip' && c) { (self._skip = self._skip || {})[c.id] = true; self._render(); }
            else if (k === 'yes' && c) self._do('accept_recommendation', { fixture_id: c.id });
            else if (k === 'no' && c) self._do('ignore_fixture', { fixture_id: c.id });
          });
        });
      }
    }

    // ------------------------------------------------------------ running now
    // WHAT THE WATER RUNNING NOW IS (Flowprint 0.2.7's Running now select): its likeliest fixtures, and a pick that labels
    // the use (or the one that just ended). select.select_option, audited like any command.
    var NOTHING = 'Nothing running', NOT_SURE = 'Not sure', NOT_A_FIXTURE = 'Not a fixture';
    class WaterNowPanel extends Panel {
      static get CSS() {
        return PANEL_CSS + WATER_CSS + [
          '.hero{display:flex;flex-direction:column;align-items:center;gap:6px;padding:6px 0 4px;text-align:center}',
          '.hero .big{font-size:34px;letter-spacing:-0.6px;line-height:1.1}',
          '.mv{display:flex;flex-wrap:wrap;gap:8px}',
          '.mv button{appearance:none;border:0;height:40px;padding:0 16px;border-radius:20px;background:' + waterVar('key') + ';color:' + waterVar('ink') + ';',
          '  font:inherit;font-size:15px;font-weight:600;cursor:pointer}',
          '.mv button.sel{background:rgba(255,255,255,0.95);color:rgba(0,0,0,0.88)}',
          '.mv button[disabled]{opacity:.4;cursor:default}'
        ].join('');
      }
      hkWidthKind() { return 'water_now'; }
      hkFill() { return true; }
      hkNoGear() { return true; }
      _sigOf() { var s = this._stateObj; return (s ? s.state + '@' + (s.last_updated || '') : 'none') + '|' + !!this._all + '|' + (this._note || '') + '|' + !!this._busy; }
      _render() {
        var self = this, s = this._stateObj;
        if (!s || s.state === 'unavailable') {
          this._root.innerHTML = '<div class="pn"><div class="none">Flowprint isn\u2019t answering right now.</div></div>';
          return;
        }
        var a = s.attributes || {}, open = a.running || a.use_id, dis = this._busy ? ' disabled' : '';
        var big = s.state === NOTHING ? 'Nothing Running' : s.state === NOT_SURE ? (a.running ? 'Water Running' : 'Not Sure') : s.state === NOT_A_FIXTURE ? 'Not a Fixture' : s.state;
        var sub = a.running ? 'Running since ' + whenOf(a.since).split(', ').pop() + (a.label ? '' : ' \u00b7 Flowprint\u2019s guess') :
          a.use_id ? 'Just ended' : 'When water runs, this says what Flowprint takes it for.';
        var guess = (a.guess || []).map(function (g) { return g.fixture; });
        var all = (a.options || []).filter(function (o) { return o !== NOTHING && o !== NOT_SURE && o !== NOT_A_FIXTURE; });
        var list = this._all || !guess.length ? all : guess;
        var chips = list.map(function (o) { return [o, o]; });
        if (!this._all && guess.length && guess.length < all.length) chips.push(['', 'Something Else\u2026']);
        chips.push([NOT_A_FIXTURE, 'Not a Fixture']);
        this._root.innerHTML = '<div class="pn"><div class="hero"><div class="big">' + esc(big) + '</div><div class="muted">' + esc(sub) + '</div></div>' +
          (a.teaching ? '<div class="note">Teaching ' + esc(a.teaching.fixture || '') + ': ' + (a.teaching.appliance ? 'each fill counts.' : 'turn it on now, and only it.') + '</div>' : '') +
          (open ? '<div class="crd"><div class="lab">Which Is It?</div><div class="mv">' + chips.map(function (c) {
            return '<button type="button"' + (c[0] ? ' data-pick="' + esc(c[0]) + '"' : ' data-more') + (c[0] === s.state ? ' class="sel"' : '') + dis + '>' + esc(c[1]) + '</button>';
          }).join('') + '</div><div class="note" style="padding:0">Your pick labels this use. Flowprint learns from it.</div></div>' : '') +
          (this._note ? '<div class="note">' + esc(this._note) + '</div>' : '') + '</div>';
        this._root.querySelectorAll('[data-more]').forEach(function (b) { b.addEventListener('click', function () { self._all = true; self._render(); }); });
        this._root.querySelectorAll('[data-pick]').forEach(function (b) {
          b.addEventListener('click', function () {
            var o = b.getAttribute('data-pick');
            self._busy = true;
            self._render();
            self._callResp('select', 'select_option', { entity_id: s.entity_id, option: o }).then(function (res) {
              self._busy = false;
              self._note = res && res.ok === false ? 'That did not go through' : '';
              self._render();
            });
          });
        });
      }
    }

    if (!customElements.get('hk-detail-water-now')) customElements.define('hk-detail-water-now', /** @type {any} */ (WaterNowPanel));
    if (!customElements.get('hk-detail-water-fixture')) customElements.define('hk-detail-water-fixture', /** @type {any} */ (WaterFixturePanel));
    if (!customElements.get('hk-detail-water-review')) customElements.define('hk-detail-water-review', /** @type {any} */ (WaterReviewPanel));
  };
})();
