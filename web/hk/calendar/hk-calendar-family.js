// hk-calendar-family.js - the family blocks: Countdowns, Meals and Chores.
//
// PART OF THE CALENDAR CARDS (hk-calendar.js). Not a card and not run on its own: it registers one
// function, which hk-calendar.js calls with the shared kit K once every part has loaded (the
// order is its PARTS list). What this file uses from the shell or from an earlier file it takes
// from K at the top; what the shell or a later file uses of it, it hands back at the bottom.
// @ts-check
(function () {
  'use strict';
  (window.hkCalendarParts = window.hkCalendarParts || {})['hk-calendar-family'] = function (K) {
    var C = K.C, esc = K.esc, HkBase = /** @type {HkLooseElementConstructor} */ (K.HkBase), load = K.load, calIds = K.calIds, day0 = K.day0,
        addDays = K.addDays, onDay = K.onDay, DOW_LONG = K.DOW_LONG, MON3 = K.MON3, store = K.store, DAY_MS = K.DAY_MS, show = K.show, writer = K.writer;

    // ============================================================ THE FAMILY BLOCKS
    // (2026-11-29, the owner's mockups "Mantel Calendar, Reimagined", a calendar-first Home): `kind` --
    //   countdowns  the events ahead whose titles have one of calendar.countdowns' words, nearest first, each its days to go
    //   meals       the meals calendar's (calendar.meals) events: today's, then the coming days'
    //   chores      each person's chores (calendar.people's `chores`, a to-do list): what is left and how much is done
    // Drawn by the kit (hk-kit.js), its head and its rows, as the Calendar block is; a tap on an event its sheet, on the plate
    // the Calendar page (countdowns, meals).
    var KINDS = { countdowns: ['Countdowns', 'mdi:timer-sand', '#30d158'], meals: ['Meals', 'mdi:silverware-fork-knife', '#ff9f0a'],
                  chores: ['Chores', 'mdi:check-circle-outline', '#64d2ff'] };
    // (2026-11-29, the owner: "add meals via a meal keyword ... Dinner, lunch, breakfast ... we only manage one calendar"): a
    // meal is an event whose name has one of calendar.meal_words (or any event of the meals calendar) -- `words` those words.
    // -> { meal: the word it has ("Dinner"), what: the name without "Dinner:" at its front, n: the word's place (the day's order) }
    function mealOf(title, words) {
      var t = String(title || ''), low = t.toLowerCase(), list = words || [], n = -1, w = '';
      list.forEach(function (x, i) {
        var lw = String(x || '').trim().toLowerCase();
        if (n < 0 && lw && new RegExp('(^|[^a-z0-9])' + lw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:e?s)?($|[^a-z0-9])').test(low)) { n = i; w = String(x).trim(); }
      });
      var m = w ? new RegExp('^\\s*' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:e?s)?\\s*[:\\-–—]\\s*(.+)$', 'i').exec(t) : null;
      return { meal: w ? w.charAt(0).toUpperCase() + w.slice(1) : '', what: m ? m[1] : t, n: n };
    }
    function setting(path, dflt) { var HS = window.hkSettings; var v = HS && HS.get ? HS.get(path) : null; return v == null ? dflt : v; }
    function people() { var HS = window.hkSettings; return HS && HS.calendarPeople ? HS.calendarPeople() : []; }
    function pRgb(p) { var hue = (C.PALETTE && C.PALETTE.chart) || {}; return p.color === 'white' ? [235, 235, 240] : hue[p.color] || [255, 159, 10]; }
    // a person's picture (their Home Assistant person's), else their initial on their color
    function face(p, h, px) {
      var HS = window.hkSettings, pic = HS && HS.personPic ? HS.personPic(p, h && h.states) : '', c = pRgb(p);
      return '<span style="display:flex;align-items:center;justify-content:center;width:' + px + 'px;height:' + px + 'px;border-radius:50%;overflow:hidden;background:rgb(' + c.join(',') +
        ');color:#fff;font-weight:700;font-size:' + Math.round(px * 0.45) + 'px;text-shadow:none">' +
        (pic ? '<img alt="" src="' + esc(pic) + '" style="width:100%;height:100%;object-fit:cover;display:block">' : esc(p.name.charAt(0).toUpperCase())) + '</span>';
    }
    function TD() { return window.hkSidePane && window.hkSidePane.todo; }
    // a meal's name drawn as a row's title (20 / 600): its width, by the page's own font where it can be measured
    var _mc = null;
    function mealWidth(t) {
      try {
        if (!_mc) { _mc = document.createElement('canvas').getContext('2d'); }
        var fam = getComputedStyle(document.documentElement).getPropertyValue('--hk-font-body').trim() || '-apple-system,BlinkMacSystemFont,sans-serif';
        _mc.font = '600 20px ' + fam;
        return _mc.measureText(String(t)).width;
      } catch (e) { return String(t).length * 11; }
    }
    function ymdOf(d) { return d.getFullYear() + '-' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1) + '-' + (d.getDate() < 10 ? '0' : '') + d.getDate(); }

    // A CHORE'S DAY, its complete-by (2026-11-29, the owner: "a week of chores ... with the date it was put on, as the complete by
    // date"): the day its event is on; done is kept for that day (calendar.chores_done "<key>@<its day>"), ticked off any day
    function dueOf(e) { return day0(e.start); }
    // a chore's name without its chore word in front ("Chore: Trash", "Chores - Pack" are Trash, Pack)
    function choreName(title) {
      var out = String(title || '');
      (setting('calendar.chore_words', []) || []).forEach(function (w) {
        var m = new RegExp('^\\s*' + String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:e?s)?\\s*[:\\-–—]\\s*(.+)$', 'i').exec(out);
        if (m) out = m[1];
      });
      return out;
    }
    // a chore on its person's own list without their name in it ("Trash Emma" is Trash on Emma's list): their keywords taken out
    // where something is left (2026-11-29, the review: the names cut off on a Tall list, each saying whose it is)
    function notWho(name, p) {
      var out = String(name || '');
      ((p && p.keywords) || (p && p.name ? [p.name] : [])).forEach(function (w) {
        var q = String(w || '').trim();
        if (!q) return;
        var t = out.replace(new RegExp('(^|\\s)' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:[’\']s)?(?=\\s|$|[:,\\-–—])', 'ig'), ' ')
          .replace(/^[\s:,\-–—]+|[\s:,\-–—]+$/g, '').replace(/\s{2,}/g, ' ');
        if (t) out = t;
      });
      return out;
    }
    function choreIsDone(e) { var HS = window.hkSettings; return !!(HS && HS.choreDone && HS.choreDone(e.title, e.uid, ymdOf(dueOf(e)))); }
    // -> its day as a chore says it, and whether it is late: Today, Tomorrow, a weekday this week, else "Dec 2"; a day gone by
    // and not done, Overdue
    function dueWord(e, t0) {
      var n = Math.round((dueOf(e) - t0) / DAY_MS), d = e.start;
      if (n < 0) return { t: choreIsDone(e) ? DOW_LONG[d.getDay()].slice(0, 3) : 'Overdue', late: !choreIsDone(e) };
      return { t: n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 7 ? DOW_LONG[d.getDay()].slice(0, 3) + ' ' + d.getDate() : MON3[d.getMonth()] + ' ' + d.getDate(), late: false };
    }

    class HkFamilyCard extends HkBase {
      static get CSS() { return ':host{display:block;height:100%}'; }
      getCardSize() { return 4; }
      _kind() { var k = (this._config || {}).kind; return KINDS[k] ? k : 'countdowns'; }
      // (every block answers a tap: the Calendar page, Chores too -- its keys keep their own)
      _tapTarget() { return [{ page: 'calendar' }]; }
      constructor() {
        super(); this._evs = []; this._have = ''; this._n = 0; var self = this; this._landed = function () { self._n++; self.redraw(); };
        this._onChanged = function () { self._have = ''; self._fetch(); };
      }
      // ASKED AGAIN as the Calendar block is (2026-11-29, the owner: a chore added to the calendar never showed): on an edit
      // made here, and every 5 minutes for one made anywhere else -- it asked once an hour
      connectedCallback() {
        if (super.connectedCallback) super.connectedCallback();
        var self = this;
        window.addEventListener('hk-calendar-changed', this._onChanged);
        if (!this._poll) this._poll = setInterval(function () { self._have = ''; self._fetch(); }, 300000);
      }
      disconnectedCallback() {
        if (super.disconnectedCallback) super.disconnectedCallback();
        window.removeEventListener('hk-calendar-changed', this._onChanged);
        if (this._poll) { clearInterval(this._poll); this._poll = null; }
      }
      // the events it reads: the countdowns' days ahead, or the meals calendar's week
      _fetch() {
        var h = this.client, kind = this._kind();
        if (!h) return;
        // (meals: the meals calendar, and every calendar while there are meal words -- a meal is wherever its word is)
        var t0 = day0(new Date()), cd = setting('calendar.countdowns', {}) || {}, mealIds = [setting('calendar.meals', '')].concat((setting('calendar.meal_words', []) || []).length ? calIds(h) : []);
        var ids = kind === 'meals' ? mealIds.filter(function (x, i, a) { return x && a.indexOf(x) === i; }) : calIds(h);
        var to = addDays(t0, kind === 'meals' ? 7 : kind === 'chores' ? 7 : cd.days || 120), from = kind === 'chores' ? addDays(t0, -7) : t0;
        var want = ids.join(',') + '|' + (+from) + '|' + (+to) + '|' + store.ver;
        if (!ids.length || want === this._have) return;
        this._have = want;
        var self = this;
        load(h, ids, from, to).then(function (got) { if (self._have !== want) return; self._evs = got.evs; self._n++; self.redraw(); });
      }
      _sigOf() {
        var h = this.client;
        if (!h || !this._config) return null;
        var kind = this._kind(), ppl = people(), extra = '';
        if (kind === 'chores') extra = ppl.map(function (p) { var s = p.chores && h.states[p.chores]; return p.id + '=' + (s ? s.state + '/' + s.last_updated : '') +
          (p.person && h.states[p.person] ? '/' + ((h.states[p.person].attributes || {}).entity_picture || '') : ''); }).join(',');
        return kind + '|' + this._cellSize() + '|' + this._n + '|' + (this._who == null ? '-' : this._who) +
          '|' + extra + '|' + JSON.stringify([setting('calendar.countdowns', null), setting('calendar.meals', ''),
          kind === 'chores' ? [setting('calendar.event_marks', {}), setting('calendar.chores_done', []), setting('calendar.people', [])] : 0]) +
          '|' + new Date().toDateString();
      }
      _render() {
        var Kit = window.hkKit, h = this.client;
        if (!h || !this._config || !this._root) return;
        this._fetch();
        if (this._watchBlock) this._watchBlock();
        var kind = this._kind(), k = Kit ? Kit.ctx(this) : null, self = this;
        if (!Kit || !k) { this._root.innerHTML = '<div style="padding:18px">' + esc(KINDS[kind][0]) + '</div>'; return; }
        var html = kind === 'meals' ? this._meals(Kit, k) : kind === 'chores' ? this._chores(Kit, k, h) : this._countdowns(Kit, k);
        Kit.draw(this, Kit.plate(k, html, { label: KINDS[kind][0] }), function (root) {
          root.querySelectorAll('[data-ev]').forEach(function (/** @type {any} */ b) {
            b.addEventListener('click', function () { var e = (self._shown || [])[+b.getAttribute('data-ev')]; if (e) show(self.client, e); });
          });
          root.querySelectorAll('[data-chore]').forEach(function (/** @type {any} */ b) { b.addEventListener('click', function () { self._tick(+b.getAttribute('data-chore')); }); });
          // (a person's row opens their list; All goes back)
          root.querySelectorAll('[data-who]').forEach(function (/** @type {any} */ b) {
            b.addEventListener('click', function () { var v = b.getAttribute('data-who'); self._who = v || ((self._config || {}).person ? '' : null); self.redraw(); });
          });
          // (a to-do list's item ticked off on its list: todo.update_item through the page's action port, hkSidePane.todo)
          root.querySelectorAll('[data-todo]').forEach(function (/** @type {any} */ b) {
            b.addEventListener('click', function () {
              var T = TD();
              if (T && T.check) Promise.resolve(T.check(self.client, b.getAttribute('data-list'), b.getAttribute('data-todo'))).then(function () { self.redraw(); });
            });
          });
        });
      }
      _head(Kit, k, sub, more) {
        var K2 = KINDS[this._kind()];
        return Kit.head(k, { g: Kit.glyph(K2[1], 28, K2[2], true), title: K2[0], sub: sub, more: more || 0 });
      }
      // COUNTDOWNS: the number of days large in its color beside what it is and its date; Small the nearest alone
      _countdowns(Kit, k) {
        var cd = setting('calendar.countdowns', {}) || {}, words = (cd.words || []).map(function (w) { return String(w).toLowerCase(); }), t0 = day0(new Date()), seen = {};
        var list = this._evs.filter(function (e) {
          var t = String(e.title || '').toLowerCase(), key = e.uid || e.title;
          if (seen[key] || !words.some(function (w) { return w && t.indexOf(w) >= 0; })) return false;
          seen[key] = 1;
          return true;
        }).map(function (e) { return { e: e, d: Math.round((day0(e.start) - t0) / DAY_MS) }; }).filter(function (x) { return x.d >= 0; }).sort(function (a, b) { return a.d - b.d; });
        this._shown = list.map(function (x) { return x.e; });
        var when = function (x) { return x.d === 0 ? 'Today' : x.d === 1 ? 'Tomorrow' : DOW_LONG[x.e.start.getDay()].slice(0, 3) + ', ' + MON3[x.e.start.getMonth()] + ' ' + x.e.start.getDate(); };
        if (this._cellSize() === 'S') {
          var x0 = list[0];
          return '<button type="button" class="hit" data-notap data-ev="0" aria-label="' + esc(x0 ? x0.e.title + ', ' + x0.d + ' days' : 'Countdowns') + '" style="inset:0"></button>' +
            Kit.box(0, 0, k.w, k.h, '', 'pointer-events:none', Kit.tile(k, '<span class="kh num" style="font-size:' + (x0 && x0.d === 0 ? 30 : k.h >= 180 ? 64 : 48) +
              'px;color:#30d158">' + (x0 ? (x0.d === 0 ? 'Today' : x0.d) : '–') + '</span>', x0 ? x0.e.title : 'Countdowns',
              x0 ? (x0.d === 0 ? 'Is today' : x0.d === 1 ? 'day to go' : 'days to go') : 'Nothing ahead'));
        }
        // (2026-11-29, the review: on Tall and in Wide's two columns the number's column cut every name, "Mountai…", "Thu, Dec …"):
        // where a column is under 300 px the days to go go under the name, in green, beside its date -- the name takes the width
        var cols = this._cellSize() === 'W' || k.w >= 600 ? 2 : 1, narrow = (k.w - 2 * k.X) / cols < 300;
        var date = function (x) { return DOW_LONG[x.e.start.getDay()].slice(0, 3) + ', ' + MON3[x.e.start.getMonth()] + ' ' + x.e.start.getDate(); };
        // (a one-column narrow block: the month and day alone, the days to go beside it say the rest)
        var tight = narrow && cols === 1, dateN = function (x) { return tight ? MON3[x.e.start.getMonth()] + ' ' + x.e.start.getDate() : date(x); };
        var items = list.map(function (x, n) {
          if (narrow) {
            var left = x.d === 0 ? 'Today' : x.d + (x.d === 1 ? ' day' : ' days');
            return { t: x.e.title, b: '<span style="color:#30d158;font-weight:600">' + esc(left) + '</span> · ' + esc(dateN(x)), bHtml: true,
                     label: x.e.title + ', ' + left + ', ' + date(x), data: { ev: n } };
          }
          // (today's: the word, not a 0)
          var fig = x.d === 0 ? '<span class="kt" style="color:#30d158;width:56px;text-align:right;display:block">Today</span>'
            : '<span class="kh num" style="font-size:30px;color:#30d158;width:56px;text-align:right;display:block">' + x.d + '</span>';
          return { lead: fig, lw: 56, lh: 32, t: x.e.title,
                   b: x.d === 0 ? date(x) : when(x), label: x.e.title + ', ' + x.d + (x.d === 1 ? ' day' : ' days') + ', ' + when(x), data: { ev: n } };
        });
        // (Wide: two columns of 54 px rows, as the Calendar block's)
        var rows = this._cellSize() === 'W' ? Kit.rows(k, 0, k.w, 70, k.h - k.E, 2, items, 54) : Kit.rows(k, 0, k.w, 70, k.h - k.E, k.w >= 600 ? 2 : 1, items);
        var none = items.length ? '' : Kit.tx(k.X, 76, k.w - 2 * k.X, 'kb', esc(words.length ? 'Nothing ahead with ' + (cd.words || []).slice(0, 3).join(', ') + ' in its title.' :
          'Choose countdown words in Settings → Calendar.'), 'white-space:normal');
        // (under 300 px what is cut goes on the line under the title, as the chores', so "Countdowns" is never cut for it)
        var sub = items.length ? items.length + ' ahead' + (k.w < 300 && rows.more ? ' · +' + rows.more : '') : '';
        return this._head(Kit, k, sub, k.w < 300 ? 0 : rows.more) + rows.html + none;
      }
      // MEALS UNDER THEIR DAY (2026-11-29, the owner on the Tall block: "not thrilled with the layout ... I'm not sure what the dot on
      // the left represents"): as the Side Pane's calendar (the day before its events as a header, not a second line) and HomeView's
      // list -- each day's name once (Today in the meals' orange), its meals under it by name, a name on up to two lines rather than cut;
      // the meal word only where it says something: beside the day when the day has one meal ("Today · Dinner"), under each meal when it
      // has several, never when the meal is only its word ("Lunch"). No dot, no lead column: the words take the width. Columns from 380 px.
      _meals(Kit, k) {
        var t0 = day0(new Date()), id = setting('calendar.meals', ''), words = setting('calendar.meal_words', []) || [], days = [], self = this, seen = [];
        for (var i = 0; i < 7; i++) {
          var day = [];
          onDay(self._evs, addDays(t0, i)).forEach(function (e) {
            if (seen.indexOf(e) >= 0) return;
            var m = mealOf(e.title, words);
            if (e.cal !== id && m.n < 0) return;
            seen.push(e);
            day.push({ e: e, n: m.n < 0 ? 99 : m.n, t: m.what, meal: m.what.trim().toLowerCase() === m.meal.toLowerCase() ? '' : m.meal });
          });
          // (a day's meals in the words' order -- Breakfast, Lunch, Dinner -- then by time)
          if (day.length) days.push({ i: i, list: day.sort(function (a, b) { return a.n - b.n || a.e.start - b.e.start; }) });
        }
        var all = [];
        days.forEach(function (d) { d.list.forEach(function (x) { x.ev = all.length; all.push(x.e); }); });
        this._shown = all;
        if (!all.length) {
          return this._head(Kit, k, '', 0) + Kit.tx(k.X, 76, k.w - 2 * k.X, 'kb', esc(id || words.length ? 'No meals planned this week. Add one as “Dinner: Tacos”.' :
            'Add meal words or a meals calendar in Settings → Calendar.'), 'white-space:normal');
        }
        var GAP = 24, cols = k.w >= 560 ? 3 : k.w >= 380 ? 2 : 1, cw = (k.w - 2 * k.X - (cols - 1) * GAP) / cols, yTop = 76, yMax = k.h - k.X;
        var HDR = 22, LINE = 24, SUB = 22, ROWPAD = 10, DAYGAP = 14, col = 0, y = yTop, o = '', shown = 0, orange = KINDS.meals[2];
        // a name's lines at its width (20 / 600, the kit's row title), two at most
        var lines = function (t) { return mealWidth(t) > cw ? 2 : 1; };
        var dayName = function (n) { return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : DOW_LONG[addDays(t0, n).getDay()]; };
        var stop = false;
        days.forEach(function (d) {
          if (stop) return;
          var one = d.list.length === 1 && d.list[0].meal, head = dayName(d.i) + (one ? ' · ' + d.list[0].meal : '');
          d.list.forEach(function (x, j) {
            if (stop) return;
            var ln = lines(x.t), sub = !one && x.meal, rh = ln * LINE + (sub ? SUB : 0) + ROWPAD, needHead = j === 0 || y === yTop;
            var need = (needHead ? HDR : 0) + rh;
            if (y + need > yMax) {
              // the next column, the day named again at its top; none left: the rest are "N more"
              if (++col >= cols) { stop = true; return; }
              y = yTop; needHead = true;
            }
            var cx = k.X + col * (cw + GAP);
            if (needHead) {
              if (y > yTop && j === 0) y += DAYGAP - ROWPAD;
              o += Kit.tx(cx, y, cw, 'kl', esc(head), d.i === 0 ? 'color:' + orange : '');
              y += HDR;
            }
            o += '<button type="button" class="row" data-notap data-ev="' + x.ev + '" aria-label="' + esc(x.t + ', ' + head + (sub ? ', ' + x.meal : '')) + '" style="' +
              Kit.st(cx - 6, y, cw + 12, rh) + 'border-radius:12px"></button>';
            o += Kit.tx(cx, y + 2, cw, 'kt', esc(x.t), 'pointer-events:none' + (ln > 1 ? ';white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;' +
              'height:' + 2 * LINE + 'px' : ''));
            if (sub) o += Kit.tx(cx, y + 2 + ln * LINE, cw, 'kb', esc(x.meal), 'pointer-events:none');
            y += rh;
            shown++;
          });
        });
        return this._head(Kit, k, all.length + (all.length === 1 ? ' meal' : ' meals') + ' this week', all.length - shown) + o;
      }
      // CHORES (2026-11-29, the owner: "add calendar events and mark them as chores...add glyphs"): a row a person -- their
      // picture, their name and how much is done -- and the week's chores as glyph keys at the right: the calendar's events marked
      // Chore (its sheet, or a chore word) that are theirs (keywords, calendars; Everyone's on a row of its own), a tap ticks one off
      // for its own day (hk_frontend/calendar/mark, calendar.chores_done); their to-do list (calendar.people's `chores`) counted in
      _chores(Kit, k, h) {
        var HS = window.hkSettings, T = TD(), self = this, t0 = day0(new Date()), all = 0, done = 0;
        var isChore = function (e) { return HS && HS.eventMark && HS.eventMark(e.title, e.uid).chore; };
        // THE WEEK'S CHORES (2026-11-29, the owner: "a week of chores ... with the date it was put on, as the complete by date"; his
        // "Chores - Pack for the trip", on Wednesday, never showed on a today-only block): today's and the next six days', and
        // those of the week gone by not yet done (Overdue) -- by their day, a chore that repeats once a day
        var wk = addDays(t0, 7), seen = {};
        var chores = this._evs.filter(function (e) {
          var due = dueOf(e), id = (e.uid || e.title) + '@' + ymdOf(due);
          if (seen[id] || due >= wk || !isChore(e) || (due < t0 && choreIsDone(e))) return false;
          seen[id] = 1;
          return true;
        }).sort(function (a, b) { return dueOf(a) - dueOf(b) || a.start - b.start; });
        var ppl = people().concat([{ id: '', name: 'Everyone', color: 'white' }]);
        this._shown = chores;
        var whose = function (p) { return function (e) { var w = HS.eventPeople(e.cal, e.title); return p.id ? w.some(function (q) { return q.id === p.id; }) : !w.length; }; };
        var rows = ppl.map(function (p) {
          var mine = chores.filter(whose(p));
          var t = p.chores && T ? T.items(h, p.chores, true, self._landed) : null, got = (t && t.got && t.got.items) || [];
          var dn = mine.filter(choreIsDone).length + got.filter(function (it) { return it.done; }).length, n = mine.length + got.length;
          all += n; done += dn;
          return { p: p, mine: mine, n: n, dn: dn, left: got.filter(function (it) { return !it.done; }) };
        }).filter(function (r) { return r.n > 0 || (r.p.id && r.p.chores); });
        var o = '', ink2 = Kit.v('ink-2', 'rgba(255,255,255,0.68)'), shown = 0, sz = this._cellSize();
        // a chore's key (40 px, a finger's with the 8 between): to do, its glyph in the person's color on a tint; done, white on the
        // color with a check -- each reads on a light card and on glass. Everyone's color a neutral gray (its white would vanish)
        var key = function (e, c, x, y) {
          var m = HS.eventMark(e.title, e.uid), isDone = choreIsDone(e), fg = isDone ? '#fff' : 'rgb(' + c.join(',') + ')';
          return '<button type="button" class="hit" data-notap data-chore="' + chores.indexOf(e) + '" aria-pressed="' + isDone + '" aria-label="' + esc(e.title + (isDone ? ', done' : '')) +
            '" style="' + Kit.st(x, y, 40, 40) + 'border-radius:12px;display:flex;align-items:center;justify-content:center;background:' +
            (isDone ? 'rgb(' + c.join(',') + ')' : 'rgba(' + c.join(',') + ',0.18)') + '">' +
            (m.glyph ? Kit.glyph(m.glyph, 22, fg, true) : '<span class="kb" style="font-weight:700;color:' + fg + '">' + esc(choreName(e.title).charAt(0).toUpperCase()) + '</span>') +
            (isDone ? '<span style="position:absolute;right:-3px;top:-3px;width:16px;height:16px;border-radius:50%;background:#fff;display:flex">' +
              Kit.glyph('mdi:check', 16, 'rgb(' + c.join(',') + ')', true) + '</span>' : '') + '</button>';
        };
        var pic = function (r, px) {
          return r.p.id ? face(r.p, h, px) : '<span style="display:flex;align-items:center;justify-content:center;width:' + px + 'px;height:' + px + 'px;border-radius:50%;background:' +
            Kit.v('key-strong', 'rgba(255,255,255,.24)') + '">' + Kit.glyph('mdi:home', Math.round(px * 0.55), '#fff', true) + '</span>';
        };
        var colorOf = function (r) { return r.p.id ? pRgb(r.p) : [142, 142, 147]; };
        // ONE PERSON'S LIST (2026-11-29, the owner: "how do i know what the chores are? ... a list of chores for a person selected...so
        // in my case, my daughter...she could tap them for completion"): the block's Person, or a person tapped on everyone's view (All
        // goes back) -- their chores by name, each a row to tap done (again: not done), their to-do list's under them
        var cfgWho = (this._config || {}).person || '', who = this._who != null ? this._who : cfgWho;
        if (who) {
          var r0 = rows.filter(function (r) { return (r.p.id || 'everyone') === who; })[0];
          if (!r0) {
            var pw = ppl.filter(function (p) { return (p.id || 'everyone') === who; })[0];
            r0 = { p: pw || { id: '', name: 'Everyone', color: 'white' }, mine: [], n: 0, dn: 0, left: [] };
          }
          return this._choreList(Kit, k, h, r0, colorOf(r0), t0, chores, !!this._who && this._who !== cfgWho, sz);
        }
        // SMALL (2026-11-29): the week's count, as HomeView's tile -- the done of the week's chores, and who has the most left
        if (sz === 'S') {
          var most = rows.slice().sort(function (a, b) { return (b.n - b.dn) - (a.n - a.dn); })[0];
          return Kit.box(0, 0, k.w, k.h, '', 'pointer-events:none', Kit.tile(k, '<span class="kh num" style="font-size:' + (k.h >= 180 ? 56 : 44) + 'px;color:#64d2ff">' + done + '/' + all +
            '</span>', 'Chores', !all ? 'Nothing this week' : done === all ? 'All done' : most && most.n > most.dn ? most.p.name + ': ' + (most.n - most.dn) + ' left' : 'done today'));
        }
        if (k.w < 300) {
          // TALL (2026-11-29, the owner: "There is no tall chores card?"): a person a block -- their picture, name and count on one
          // line, their chores' keys under it, as many to a row as the column holds
          var per = Math.max(1, Math.floor((k.w - 2 * k.X + 8) / 48)), y = 70;
          rows.forEach(function (r) {
            var lines = Math.max(1, Math.ceil(r.mine.length / per)), bh = 40 + (r.mine.length ? lines * 48 : 0) + 10;
            if (y + Math.min(bh, 40 + 48) > k.h - k.E) return;
            var c = colorOf(r);
            o += '<button type="button" class="hit" data-notap data-who="' + esc(r.p.id || 'everyone') + '" aria-label="' + esc(r.p.name + '’s chores') + '" style="' +
              Kit.st(k.X - 6, y - 2, k.w - 2 * k.X + 12, 40) + 'border-radius:12px"></button>';
            o += Kit.box(k.X, y + 2, 32, 32, '', 'pointer-events:none', pic(r, 32));
            o += Kit.tx(k.X + 40, y + 7, k.w - 2 * k.X - 40 - 34, 'kt', esc(r.p.name), 'font-size:17px;pointer-events:none');
            o += Kit.tx(k.w - k.X - 34, y + 7, 34, 'kb', r.n ? r.dn + '/' + r.n : '', 'text-align:right;font-size:15px;pointer-events:none');
            r.mine.forEach(function (e, i) {
              var ky = y + 40 + Math.floor(i / per) * 48;
              if (ky + 40 <= k.h - k.E) o += key(e, c, k.X + (i % per) * 48, ky);
            });
            y += bh; shown++;
          });
        } else {
          // (Wide: 54 px rows, two under its heading -- 72 left room for one)
          var RH = sz === 'W' ? 54 : 72, AV = sz === 'W' ? 36 : 44, TY = sz === 'W' ? 4 : 12, y0 = 70, fit = Math.max(1, Math.floor((k.h - k.E - y0) / RH));
          rows.slice(0, fit).forEach(function (r, j) {
            var y1 = y0 + j * RH, c = colorOf(r), keys = r.mine.slice(0, Math.max(0, Math.floor((k.w - k.X - 200) / 44)));
            o += '<button type="button" class="hit" data-notap data-who="' + esc(r.p.id || 'everyone') + '" aria-label="' + esc(r.p.name + '’s chores') + '" style="' +
              Kit.st(k.X - 6, y1 + 2, k.w - 2 * k.X - keys.length * 44, RH - 4) + 'border-radius:12px"></button>';
            o += Kit.box(k.X, y1 + (RH - AV) / 2, AV, AV, '', 'pointer-events:none', pic(r, AV));
            o += Kit.tx(k.X + AV + 12, y1 + TY, k.w - k.X - AV - 12 - keys.length * 44 - 12, 'kt', esc(r.p.name), 'pointer-events:none');
            o += Kit.tx(k.X + AV + 12, y1 + TY + 24, k.w - k.X - AV - 12 - keys.length * 44 - 12, 'kb',
              esc(r.n ? r.dn + ' of ' + r.n + ' done' + (r.left.length ? ' · ' + r.left[0].summary : '') : 'Nothing this week'), 'pointer-events:none');
            keys.forEach(function (e, i) { o += key(e, c, k.w - k.X - (keys.length - i) * 44 + 4, y1 + (RH - 40) / 2); });
            if (j < Math.min(rows.length, fit) - 1) o += Kit.box(k.X + AV + 12, y1 + RH - 0.5, k.w - 2 * k.X - AV - 12, 1, 'sep', 'pointer-events:none');
            shown++;
          });
        }
        var none = rows.length ? '' :
          Kit.tx(k.X, 76, k.w - 2 * k.X, 'kb', 'Mark an event as a Chore on its sheet, or give someone a chores list in Settings → Calendar.', 'white-space:normal;color:' + ink2);
        return this._head(Kit, k, all ? done + ' of ' + all + ' done' + (k.w < 300 ? '' : ' this week') : '', Math.max(0, rows.length - shown)) + o + none;
      }
      // ONE PERSON'S CHORES AS A LIST: their picture, name and count at the top (All, when tapped open from everyone's); a row a chore --
      // its circle (filled in their color with a check when done), its glyph and its name without the chore word ("Chore: Trash" is
      // Trash) -- the ones to do first; then their to-do list's (ticked off on the list itself)
      _choreList(Kit, k, h, r, c, t0, chores, back, sz) {
        var HS = window.hkSettings, o = '', col = 'rgb(' + c.join(',') + ')';
        var items = r.mine.map(function (e) { return { e: e, t: notWho(choreName(e.title), r.p), done: choreIsDone(e), g: HS.eventMark(e.title, e.uid).glyph, due: dueWord(e, t0) }; })
          .concat(r.left.map(function (it) { return { it: it, t: it.summary, done: false, g: '' }; }))
          .sort(function (a, b) { return (a.done ? 1 : 0) - (b.done ? 1 : 0); });
        var dn = items.filter(function (x) { return x.done; }).length;
        if (sz === 'S') {
          return Kit.box(0, 0, k.w, k.h, '', 'pointer-events:none', Kit.tile(k, '<span class="kh num" style="font-size:' + (k.h >= 180 ? 56 : 44) + 'px;color:' + col + '">' + dn + '/' +
            items.length + '</span>', r.p.name, !items.length ? 'Nothing this week' : dn === items.length ? 'All done' : (items.length - dn) + ' to do'));
        }
        var pic = r.p.id ? face(r.p, h, 40) : '<span style="display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;background:' +
          Kit.v('key-strong', 'rgba(255,255,255,.24)') + '">' + Kit.glyph('mdi:home', 22, '#fff', true) + '</span>';
        o += Kit.box(k.X, 16, 40, 40, '', 'pointer-events:none', pic);
        o += Kit.tx(k.X + 50, 16, k.w - 2 * k.X - 50 - (back ? 60 : 0), 'kt', esc(r.p.name), 'pointer-events:none');
        // (a row two lines, legible in a one-column Tall block: the chore at 17, its day under it at 15 -- red when Overdue; as many
        // columns as 180 px go into, Wide's two; what does not fit is counted on the heading's line, not in a row of its own)
        var RH = 58, y0 = 70, cols = Math.max(1, Math.min(3, Math.floor((k.w - 2 * k.X + 16) / 180))), cw = (k.w - 2 * k.X - (cols - 1) * 16) / cols;
        var fit = Math.max(1, Math.floor((k.h - k.E - y0 + 4) / RH)) * cols, cut = Math.min(items.length, fit);
        o += Kit.tx(k.X + 50, 40, k.w - 2 * k.X - 50 - (back ? 60 : 0), 'kb', esc(!items.length ? 'Nothing this week' : cols === 1 && k.w < 300
          ? dn + '/' + items.length + ' done' + (items.length > cut ? ' · +' + (items.length - cut) : '')
          : dn + ' of ' + items.length + ' done' + (items.length > cut ? ' · ' + (items.length - cut) + ' more' : '')), 'font-size:15px;pointer-events:none');
        if (back) o += '<button type="button" class="hit" data-notap data-who="" aria-label="Everyone’s chores" style="' + Kit.st(k.w - k.X - 56, 14, 60, 44) +
          'border-radius:12px;display:flex;align-items:center;justify-content:flex-end"><span class="kb" style="color:' + Kit.v('ink', 'rgba(255,255,255,0.94)') + '">All</span></button>';
        var per = Math.ceil(cut / cols);
        items.slice(0, cut).forEach(function (x, n) {
          var j = n % per, cx = k.X + Math.floor(n / per) * (cw + 16), y = y0 + j * RH, data = x.e ? 'data-chore="' + chores.indexOf(x.e) + '"' : x.done ? '' : 'data-todo="' + esc(x.it.uid) +
            '" data-list="' + esc(r.p.chores || '') + '"';
          o += '<button type="button" class="hit" data-notap ' + data + ' aria-pressed="' + x.done + '" aria-label="' + esc(x.t + (x.done ? ', done' : '')) + '" style="' +
            Kit.st(cx - 6, y + 2, cw + 12, RH - 4) + 'border-radius:12px"></button>';
          o += Kit.box(cx, y + (RH - 26) / 2, 26, 26, 'fc', 'pointer-events:none;border-radius:50%;box-sizing:border-box;' +
            (x.done ? 'background:' + col : 'border:2px solid ' + col), x.done ? Kit.glyph('mdi:check', 18, '#fff', true) : '');
          var tx = cx + 38;
          if (x.g) { o += Kit.box(tx, y + (RH - 22) / 2, 22, 22, 'fc', 'pointer-events:none', Kit.glyph(x.g, 22, col, true)); tx += 30; }
          o += Kit.tx(tx, y + 7, cx + cw - tx, 'kt', esc(x.t), 'font-size:17px;pointer-events:none;' + (x.done ? 'opacity:.5;text-decoration:line-through' : ''));
          if (x.due) o += Kit.tx(tx, y + 31, cx + cw - tx, 'kb', esc(x.due.t), 'font-size:15px;pointer-events:none;color:' +
            (x.due.late ? Kit.v('fail', '#ff453a') : Kit.v('ink-2', 'rgba(255,255,255,0.68)')) + (x.done ? ';opacity:.5' : ''));
          if (j < per - 1 && n < cut - 1) o += Kit.box(cx + 38, y + RH - 0.5, cw - 38, 1, 'sep', 'pointer-events:none');
        });
        if (!items.length) o += Kit.tx(k.X, y0 + 6, k.w - 2 * k.X, 'kb', 'Nothing to do this week.', 'white-space:normal;pointer-events:none');
        return o;
      }
      // a chore ticked off, or back on, for its own day (its complete-by)
      _tick(i) {
        var e = (this._shown || [])[i], HS = window.hkSettings, h = this.client, self = this;
        if (!e || !HS || !h) return;
        var day = ymdOf(dueOf(e)), was = HS.choreDone(e.title, e.uid, day);
        // (through the page's action port, as the event sheet's color: writer, hk-calendar-data.js)
        Promise.resolve(writer(h).callWS({ type: 'hk_frontend/calendar/mark', key: HS.eventKey(e.title, e.uid), day: day, done: !was })).then(function () { self.redraw(); },
          function (err) { console.warn('[hk-family] the chore', err); });
      }
    }

    // what the shell and the later parts use of this one
    K.HkFamilyCard = HkFamilyCard; K.mealOf = mealOf; K.notWho = notWho;
  };
})();
