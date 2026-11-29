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
        if (n < 0 && lw && new RegExp('(^|[^a-z0-9])' + lw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])').test(low)) { n = i; w = String(x).trim(); }
      });
      var m = w ? new RegExp('^\\s*' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[:\\-–—]\\s*(.+)$', 'i').exec(t) : null;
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
    function ymdOf(d) { return d.getFullYear() + '-' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1) + '-' + (d.getDate() < 10 ? '0' : '') + d.getDate(); }

    class HkFamilyCard extends HkBase {
      static get CSS() { return ':host{display:block;height:100%}'; }
      getCardSize() { return 4; }
      _kind() { var k = (this._config || {}).kind; return KINDS[k] ? k : 'countdowns'; }
      // (every block answers a tap: the Calendar page, Chores too -- its keys keep their own)
      _tapTarget() { return [{ page: 'calendar' }]; }
      constructor() { super(); this._evs = []; this._have = ''; this._n = 0; var self = this; this._landed = function () { self._n++; self.redraw(); }; }
      // the events it reads: the countdowns' days ahead, or the meals calendar's week
      _fetch() {
        var h = this.client, kind = this._kind();
        if (!h) return;
        // (meals: the meals calendar, and every calendar while there are meal words -- a meal is wherever its word is)
        var t0 = day0(new Date()), cd = setting('calendar.countdowns', {}) || {}, mealIds = [setting('calendar.meals', '')].concat((setting('calendar.meal_words', []) || []).length ? calIds(h) : []);
        var ids = kind === 'meals' ? mealIds.filter(function (x, i, a) { return x && a.indexOf(x) === i; }) : calIds(h);
        var to = addDays(t0, kind === 'meals' ? 7 : kind === 'chores' ? 1 : cd.days || 120);
        var want = ids.join(',') + '|' + (+t0) + '|' + (+to) + '|' + store.ver + '|' + Math.floor(Date.now() / 3600000);
        if (!ids.length || want === this._have) return;
        this._have = want;
        var self = this;
        load(h, ids, t0, to).then(function (got) { if (self._have !== want) return; self._evs = got.evs; self._n++; self.redraw(); });
      }
      _sigOf() {
        var h = this.client;
        if (!h || !this._config) return null;
        var kind = this._kind(), ppl = people(), extra = '';
        if (kind === 'chores') extra = ppl.map(function (p) { var s = p.chores && h.states[p.chores]; return p.id + '=' + (s ? s.state + '/' + s.last_updated : '') +
          (p.person && h.states[p.person] ? '/' + ((h.states[p.person].attributes || {}).entity_picture || '') : ''); }).join(',');
        return kind + '|' + this._cellSize() + '|' + this._n + '|' + extra + '|' + JSON.stringify([setting('calendar.countdowns', null), setting('calendar.meals', ''),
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
        var items = list.map(function (x, n) {
          // (today's: the word, not a 0)
          var fig = x.d === 0 ? '<span class="kt" style="color:#30d158;width:56px;text-align:right;display:block">Today</span>'
            : '<span class="kh num" style="font-size:30px;color:#30d158;width:56px;text-align:right;display:block">' + x.d + '</span>';
          return { lead: fig, lw: 56, lh: 32, t: x.e.title,
                   b: when(x), label: x.e.title + ', ' + x.d + (x.d === 1 ? ' day' : ' days') + ', ' + when(x), data: { ev: n } };
        });
        // (Wide: two columns of 54 px rows, as the Calendar block's)
        var rows = this._cellSize() === 'W' ? Kit.rows(k, 0, k.w, 70, k.h - k.E, 2, items, 54) : Kit.rows(k, 0, k.w, 70, k.h - k.E, k.w >= 600 ? 2 : 1, items);
        var none = items.length ? '' : Kit.tx(k.X, 76, k.w - 2 * k.X, 'kb', esc(words.length ? 'Nothing ahead with ' + (cd.words || []).slice(0, 3).join(', ') + ' in its title.' :
          'Choose countdown words in Settings → Calendar.'), 'white-space:normal');
        return this._head(Kit, k, items.length ? items.length + ' ahead' : '', rows.more) + rows.html + none;
      }
      // MEALS: today's first (Breakfast, Lunch, Dinner by their words), then each coming day's
      _meals(Kit, k) {
        var t0 = day0(new Date()), id = setting('calendar.meals', ''), words = setting('calendar.meal_words', []) || [], out = [], self = this;
        for (var i = 0; i < 7; i++) {
          var day = [];
          onDay(self._evs, addDays(t0, i)).forEach(function (e) {
            if (out.some(function (x) { return x.e === e; }) || day.some(function (x) { return x.e === e; })) return;
            var m = mealOf(e.title, words);
            if (e.cal !== id && m.n < 0) return;
            day.push({ e: e, i: i, n: m.n < 0 ? 99 : m.n, t: m.what, b: (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DOW_LONG[addDays(t0, i).getDay()]) + (m.meal ? ' · ' + m.meal : '') });
          });
          // (a day's meals in the words' order -- Breakfast, Lunch, Dinner -- then by time)
          out = out.concat(day.sort(function (a, b) { return a.n - b.n || a.e.start - b.e.start; }));
        }
        this._shown = out.map(function (x) { return x.e; });
        var items = out.map(function (x, n) {
          return { lead: '<span style="display:block;width:10px;height:10px;border-radius:50%;background:' + (x.i === 0 ? '#ff9f0a' : 'rgba(255,255,255,0.32)') + '"></span>', lw: 10, lh: 10,
                   t: x.t, b: x.b, quiet: x.i > 0, label: x.t + ', ' + x.b, data: { ev: n } };
        });
        var rows = Kit.rows(k, 0, k.w, 70, k.h - k.E, k.w >= 600 ? 2 : 1, items);
        var none = items.length ? '' : Kit.tx(k.X, 76, k.w - 2 * k.X, 'kb', esc(id || words.length ? 'No meals planned this week. Add one as “Dinner: Tacos”.' :
          'Add meal words or a meals calendar in Settings → Calendar.'), 'white-space:normal');
        return this._head(Kit, k, out.filter(function (x) { return x.i === 0; }).length ? 'Today’s planned' : '', rows.more) + rows.html + none;
      }
      // CHORES (2026-11-29, the owner: "add calendar events and mark them as chores...add glyphs"): a row a person -- their
      // picture, their name and how much is done -- and today's chores as glyph keys at the right: the calendar's events marked
      // Chore (calendar.event_marks) that are theirs (keywords, calendars; Everyone's on a row of its own), a tap ticks one off
      // for today (hk_frontend/calendar/mark, calendar.chores_done); their to-do list (calendar.people's `chores`) counted in
      _chores(Kit, k, h) {
        var HS = window.hkSettings, T = TD(), self = this, t0 = day0(new Date()), today = ymdOf(t0), all = 0, done = 0;
        var chores = onDay(this._evs, t0).filter(function (e) { return HS && HS.eventMark && HS.eventMark(e.title, e.uid).chore; });
        var ppl = people().concat([{ id: '', name: 'Everyone', color: 'white' }]);
        this._shown = chores;
        var rows = ppl.map(function (p) {
          var mine = chores.filter(function (e) { var w = HS.eventPeople(e.cal, e.title); return p.id ? w.some(function (q) { return q.id === p.id; }) : !w.length; });
          var t = p.chores && T ? T.items(h, p.chores, true, self._landed) : null, got = (t && t.got && t.got.items) || [];
          var dn = mine.filter(function (e) { return HS.choreDone(e.title, e.uid, today); }).length + got.filter(function (it) { return it.done; }).length, n = mine.length + got.length;
          all += n; done += dn;
          return { p: p, mine: mine, n: n, dn: dn, left: got.filter(function (it) { return !it.done; }) };
        }).filter(function (r) { return r.n > 0 || (r.p.id && r.p.chores); });
        var RH = 72, y0 = 70, fit = Math.max(1, Math.floor((k.h - k.E - y0) / RH)), o = '', ink2 = Kit.v('ink-2', 'rgba(255,255,255,0.68)');
        rows.slice(0, fit).forEach(function (r, j) {
          // (Everyone's keys a neutral gray: its white would vanish on a light card)
          var y = y0 + j * RH, c = r.p.id ? pRgb(r.p) : [142, 142, 147], keys = r.mine.slice(0, Math.max(0, Math.floor((k.w - k.X - 200) / 44)));
          var pic = r.p.id ? face(r.p, h, 44) : '<span style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:50%;background:' +
            Kit.v('key-strong', 'rgba(255,255,255,.24)') + '">' + Kit.glyph('mdi:home', 24, '#fff', true) + '</span>';
          o += Kit.box(k.X, y + (RH - 44) / 2, 44, 44, '', 'pointer-events:none', pic);
          o += Kit.tx(k.X + 56, y + 12, k.w - k.X - 56 - keys.length * 44 - 12, 'kt', esc(r.p.name), 'pointer-events:none');
          o += Kit.tx(k.X + 56, y + 36, k.w - k.X - 56 - keys.length * 44 - 12, 'kb', esc(r.n ? r.dn + ' of ' + r.n + ' done' + (r.left.length ? ' · ' + r.left[0].summary : '') : 'Nothing today'),
            'pointer-events:none');
          keys.forEach(function (e, i) {
            var m = HS.eventMark(e.title, e.uid), isDone = HS.choreDone(e.title, e.uid, today), x = k.w - k.X - (keys.length - i) * 44 + 4;
            o += '<button type="button" class="hit" data-notap data-chore="' + chores.indexOf(e) + '" aria-pressed="' + isDone + '" aria-label="' + esc(e.title + (isDone ? ', done' : '')) +
              '" style="' + Kit.st(x, y + (RH - 40) / 2, 40, 40) + 'border-radius:12px;display:flex;align-items:center;justify-content:center;background:' +
              (isDone ? 'rgb(' + c.join(',') + ')' : 'rgba(' + c.join(',') + ',0.18)') + ';color:#fff">' +
              // (to do: the glyph in the person's color on its tint; done: white on the color -- each reads on a light card and on glass)
              (m.glyph ? Kit.glyph(m.glyph, 22, isDone ? '#fff' : 'rgb(' + c.join(',') + ')', true)
                : '<span class="kb" style="font-weight:700;color:' + (isDone ? '#fff' : 'rgb(' + c.join(',') + ')') + '">' + esc(e.title.charAt(0)) + '</span>') +
              (isDone ? '<span style="position:absolute;right:-3px;top:-3px;width:16px;height:16px;border-radius:50%;background:#fff;display:flex">' +
                Kit.glyph('mdi:check', 16, 'rgb(' + c.join(',') + ')', true) + '</span>' : '') + '</button>';
          });
          if (j < Math.min(rows.length, fit) - 1) o += Kit.box(k.X + 56, y + RH - 0.5, k.w - 2 * k.X - 56, 1, 'sep', 'pointer-events:none');
        });
        var none = rows.length ? '' : Kit.tx(k.X, 76, k.w - 2 * k.X, 'kb', 'Mark an event as a Chore on its sheet, or give someone a chores list in Settings → Calendar.',
          'white-space:normal;color:' + ink2);
        return this._head(Kit, k, all ? done + ' of ' + all + ' done today' : '', Math.max(0, rows.length - fit)) + o + none;
      }
      // a chore ticked off, or back on, for today
      _tick(i) {
        var e = (this._shown || [])[i], HS = window.hkSettings, h = this.client, self = this;
        if (!e || !HS || !h) return;
        var day = ymdOf(day0(new Date())), was = HS.choreDone(e.title, e.uid, day);
        // (through the page's action port, as the event sheet's color: writer, hk-calendar-data.js)
        Promise.resolve(writer(h).callWS({ type: 'hk_frontend/calendar/mark', key: HS.eventKey(e.title, e.uid), day: day, done: !was })).then(function () { self.redraw(); },
          function (err) { console.warn('[hk-family] the chore', err); });
      }
    }

    // what the shell and the later parts use of this one
    K.HkFamilyCard = HkFamilyCard; K.mealOf = mealOf;
  };
})();
