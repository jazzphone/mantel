// hk-calendar-page.js - the Calendar page card and its CSS.
//
// PART OF THE CALENDAR CARDS (hk-calendar.js). Not a card and not run on its own: it registers one
// function, which hk-calendar.js calls with the shared kit K once every part has loaded (the
// order is its PARTS list). What this file uses from the shell or from an earlier file it takes
// from K at the top; what the shell or a later file uses of it, it hands back at the bottom.
(function () {
  'use strict';
  (window.hkCalendarParts = window.hkCalendarParts || {})['hk-calendar-page'] = function (K) {
    var addDays = K.addDays, addMonths = K.addMonths, askDelete = K.askDelete, bars = K.bars, C = K.C,
        calIds = K.calIds, calName = K.calName, can = K.can, colorSig = K.colorSig, day0 = K.day0, DAY_MS = K.DAY_MS,
        DOW = K.DOW, DOW_LONG = K.DOW_LONG, dows = K.dows, edge = K.edge, edit_ = K.edit_, esc = K.esc,
        eventStyle = K.eventStyle, evRgb = K.evRgb, failedLine = K.failedLine, FLAT_EVENT_CSS = K.FLAT_EVENT_CSS,
        HkBase = K.HkBase, hourLabel = K.hourLabel, IC = K.IC, lanes = K.lanes, load = K.load, M = K.M, MON = K.MON,
        MON3 = K.MON3, newAt = K.newAt, onDay = K.onDay, ownDay = K.ownDay, parseYmd = K.parseYmd,
        repeatLabel = K.repeatLabel, rgba = K.rgba, sameDay = K.sameDay, setWeekStart = K.setWeekStart, show = K.show,
        soon = K.soon, span = K.span, store = K.store, time = K.time, tshort = K.tshort, weekStart = K.weekStart,
        writable = K.writable, ymd = K.ymd;

    // ------------------------------------------------------------ the page
    // THE RIGHT-HAND COLUMN'S WIDTH: the month's day panel, the day view's
    // column, and the view switch's place above them
    var RCOL = 380;
    // UPRIGHT: the month's share of the page's height (the rest is the chosen day's list)
    var UP_MONTH = 0.64;
    // ...and its sizes, to read across a room: a day's number's row, an all-day bar's lane, an event's line
    var UP = { top: 40, lane: 26, line: 25 };
    // ...the week's day rows (2026-11-29, the owner: "the week tab doesn't really scale well"): an event's line, the gap
    // between two days, a row's padding (the day's hours are the house's, hoursOf)
    var UPW = { line: 38, gap: 8, pad: 14 };
    // THE VIEWS (2026-11-29, the owner's mockups "Mantel Calendar, Reimagined"): [key, its word]; People only once the house
    // has people (Settings -> Calendar -> People). The switch's order: the shortest span first
    var VIEWS = [['day', 'Day'], ['days', '4 Days'], ['people', 'People'], ['week', 'Week'], ['month', 'Month']];
    // the timelines' hours (calendar.hours) and the house's people, each with its color as rgb
    function hoursOf() { var v = window.hkSettings && window.hkSettings.get ? window.hkSettings.get('calendar.hours') : null;
      return Array.isArray(v) && v.length === 2 && v[1] - v[0] >= 6 ? v : [7, 22]; }
    function people() { var HS = window.hkSettings; return HS && HS.calendarPeople ? HS.calendarPeople() : []; }
    function whoOf(e) { var HS = window.hkSettings; return HS && HS.eventPeople ? HS.eventPeople(e.cal, e.title) : []; }
    // AN EVENT'S GLYPH (its own from its sheet, else its keyword's: hkSettings.eventMark), drawn before its title
    function glyphOf(e, px) {
      var HS = window.hkSettings, m = HS && HS.eventMark ? HS.eventMark(e.title, e.uid) : null;
      return m && m.glyph ? '<hk-icon icon="' + esc(m.glyph) + '" style="--mdc-icon-size:' + px + 'px;width:' + px + 'px;height:' + px +
        'px;flex:none;margin-right:5px;vertical-align:-3px"></hk-icon>' : '';
    }
    function pRgb(p) { var hue = (C.PALETTE && C.PALETTE.chart) || {}; return p.color === 'white' ? [235, 235, 240] : hue[p.color] || [255, 159, 10]; }
    // A PERSON'S PICTURE: their Home Assistant person's photo, else their initial on their color (`ring`: overlapping the one before)
    function avatar(p, px, h, ring) {
      var HS = window.hkSettings, pic = HS && HS.personPic ? HS.personPic(p, h && h.states) : '';
      return '<span class="av' + (ring ? ' rg' : '') + '" style="width:' + px + 'px;height:' + px + 'px;font-size:' + Math.round(px * 0.45) + 'px;background:' + rgba(pRgb(p), 1) +
        '" aria-hidden="true">' + (pic ? '<img alt="" src="' + esc(pic) + '">' : esc(p.name.charAt(0).toUpperCase())) + '</span>';
    }
    // the view switch's slide: a touch past and back, as a UIKit spring (the tab bar's)
    var SPRING = 'cubic-bezier(.34,1.24,.42,1)';
    // where a view button sits in its switch (left and width)
    // THE VIEW SWITCH IS HK'S SEGMENTED CONTROL (hk-base.js segCss, segBox,
    // slideSeg), the same as the Energy tabs'
    function segBox(b) { return window.hkCards.segBox(b); }
    function slideSeg(b, from) { return window.hkCards.slideSeg(b, from); }
    // a panel's plate (hkCards.plate): the tall shadow, as every page card
    var GLASS = function () { return window.hkCards.plate('panel'); };
    var PAGE_CSS = function () {
      return [
        ':host{display:block;color:' + window.hkCards.v('ink') + ';-webkit-tap-highlight-color:transparent}',
        // the bar's and the rest's holders (_render): no box of their own
        '.hold{display:contents}',
        'button{appearance:none;font:inherit;color:' + window.hkCards.v('ink') + ';cursor:pointer;margin:0}',
        // (its controls level with Energy's tabs, one page edge from the top:
        // the 54 px row centers its 44 px controls 5 px in -- DESIGN.md "Page edges")
        // THE BAR FLOATS where the page scrolls, as the Energy tabs do (2026-11-08, the owner): a frosted strip once at
        // the top, its 44 px controls 6 px inside it all round (_float)
        '.bar{display:flex;align-items:center;gap:14px;min-height:52px;margin:-4px 0 16px;flex-wrap:wrap;position:sticky;z-index:4;' +
        '  top:max(var(--hk-energy-sticky-top,10px), calc(env(safe-area-inset-top, 0px) + 4px));border-radius:' + C.R.capsule('58px') + ';transition:background-color .25s ease}',
        '.bar.stuck{min-height:44px;padding:6px 6px 6px 18px;background:' + window.hkCards.v('float-plate') + ';',
        '  -webkit-backdrop-filter:var(--hk-float-backdrop,blur(24px) saturate(1.6));backdrop-filter:var(--hk-float-backdrop,blur(24px) saturate(1.6));',
        '  border:1px solid rgba(255,255,255,0.12);box-shadow:0 8px 24px rgba(0,0,0,0.28)}',
        '.ttl{font-size:34px;font-weight:700;letter-spacing:-0.6px;white-space:nowrap}',
        '.ttl span{font-weight:300;opacity:0.8}',
        '.arrows{display:flex;gap:8px}',
        // THE CONTROLS ARE GLASS LIKE THE PANELS (M.glass, not only its color):
        // the marker that cuts them out of the shared blur, so they follow the
        // screen's Glass setting as the calendar under them does
        '.rb{width:44px;height:44px;border-radius:22px;border:' + M.border + ';' + M.glass + ';display:flex;align-items:center;justify-content:center;padding:0}',
        '.pb{height:44px;padding:0 18px;border-radius:22px;border:' + M.border + ';' + M.glass + ';font-size:15px;font-weight:600}',
        '.sp{flex:1}',
        // the view switch and New Event over the right-hand column, the switch
        // starting where that column does (RCOL, the day panel and the day
        // view's column alike)
        '.rgt{width:' + RCOL + 'px;flex:none;display:flex;align-items:center;justify-content:space-between;gap:12px}',
        // HK's segmented control (the choice slides to the new view), its
        // choices a fixed 74 px here
        C.segCss('.seg', { raised: true }),
        '.seg button{width:74px;padding:0}',
        '.new{height:44px;padding:0 18px 0 14px;border-radius:22px;border:0;background:#fff;color:#1c1c1e;font-size:15px;font-weight:600;display:flex;align-items:center;gap:6px;white-space:nowrap;' +
          'flex:none}',
        '.panel{' + GLASS() + ';position:relative;overflow:hidden}',
        '.body{display:flex;gap:20px;align-items:stretch}',
        '.wide .body{height:var(--cal-h,620px)}',
        '.ell{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
        '.warn{margin:0 0 12px;font-size:14px;font-weight:600;color:var(--hk-warn,#ffd60a)}',
        '.empty{padding:18px 0;font-size:15px;color:' + window.hkCards.v('ink-2') + '}',
        // ---- month
        '.mgrid{flex:1;min-width:0;padding:10px 12px 12px;display:flex;flex-direction:column}',
        '.dows{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));height:30px;align-items:center;flex:none}',
        '.dows div{padding-left:8px;font-size:11px;font-weight:600;letter-spacing:0.4px;color:' + window.hkCards.v('ink-2') + '}',
        '.weeks{flex:1;display:flex;flex-direction:column;min-height:0}',
        '.wk{position:relative;flex:1;min-height:0;border-top:1px solid ' + window.hkCards.v('line') + ';display:grid;grid-template-columns:repeat(7,minmax(0,1fr))}',
        '.cell{position:relative;min-width:0;overflow:hidden;border:0;background:transparent;text-align:left;padding:0;display:block}',
        '.cell + .cell{border-left:1px solid ' + window.hkCards.v('line') + '}',
        '.cell.out{opacity:0.45}',
        '.cell.sel{background:' + window.hkCards.v('key') + '}',
        '.num{position:absolute;left:9px;top:8px;font-size:15px;font-weight:600;line-height:20px}',
        '.cell.today .num{left:5px;top:5px;width:26px;height:26px;line-height:26px;border-radius:13px;background:#fff;color:#1c1c1e;font-weight:700;text-align:center}',
        '.chips{position:absolute;left:9px;right:6px;display:flex;flex-direction:column;gap:2px}',
        '.chip{height:17px;line-height:17px;font-size:12px;font-weight:500;display:flex;align-items:center;gap:5px;min-width:0}',
        '.chip i{flex:none;width:7px;height:7px;border-radius:4px}',
        '.chip b{font-weight:700}',
        '.more{height:17px;line-height:17px;font-size:12px;font-weight:600;color:' + window.hkCards.v('ink-2') + '}',
        '.bar1{position:absolute;height:18px;line-height:18px;border-radius:8px;font-size:11px;font-weight:700;padding:0 6px;box-sizing:border-box;',
        '  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border:0;text-align:left;color:' + window.hkCards.v('ink') + '}',
        '.dots{position:absolute;left:0;right:0;bottom:6px;display:flex;justify-content:center;gap:3px}',
        '.dots i{width:6px;height:6px;border-radius:3px}',
        // ---- the day's list (month) and the agenda rows
        '.side{width:' + RCOL + 'px;flex:none;padding:' + window.hkCards.CARD.pad + ';display:flex;flex-direction:column}',
        '.dname{font-size:28px;font-weight:700;letter-spacing:-0.4px}',
        '.dsub{font-size:15px;font-weight:500;color:' + window.hkCards.v('ink-2') + ';margin-top:2px}',
        // (its 10 px under the day's name as padding: the list scrolls right up
        // under the name, in a frame with the sheet's shadows -- BASE_CSS .hk-edge)
        '.list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y pinch-zoom;-webkit-overflow-scrolling:touch;padding-top:10px}',
        '.ad{width:100%;height:30px;margin-top:6px;border-radius:8px;border:0;display:flex;align-items:center;padding:0 12px;gap:8px;font-size:14px;font-weight:600;text-align:left;color:' +
          window.hkCards.v('ink') + '}',
        '.ad i{flex:none;width:8px;height:8px;border-radius:4px}',
        '.ad em{margin-left:auto;font-style:normal;font-weight:500;color:' + window.hkCards.v('ink-2') + ';white-space:nowrap}',
        '.ev{width:100%;display:flex;align-items:flex-start;padding:12px 0;border:0;border-bottom:1px solid ' + window.hkCards.v('line') + ';background:transparent;text-align:left;gap:0}',
        '.ev:last-child{border-bottom:0}',
        '.ev.past{opacity:0.5}',
        '.ev .tm{width:76px;flex:none;font-size:14px;font-weight:600;padding-top:2px}',
        '.ev i{flex:none;width:9px;height:9px;border-radius:5px;margin:7px 10px 0 0}',
        '.ev .tx{min-width:0;flex:1}',
        '.ev .t1{font-size:17px;font-weight:600}',
        '.ev .t2{font-size:14px;color:' + window.hkCards.v('ink-2') + ';margin-top:2px}',
        '.soon{flex:none;height:24px;padding:0 10px;border-radius:12px;background:#fff;color:#1c1c1e;font-size:12px;font-weight:700;display:flex;align-items:center;margin-left:8px}',
        '.addday{height:44px;border-radius:22px;border:1px dashed ' + window.hkCards.v('mark') +
          ';background:transparent;font-size:15px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:6px;margin-top:12px;flex:none}',
        // ---- week and day: the time grid
        '.tg{flex:1;min-width:0;padding:8px 12px 12px;display:flex;flex-direction:column}',
        '.cols{display:grid;flex:none}',
        '.dh{display:flex;align-items:center;justify-content:center;gap:7px;height:46px;border:0;background:transparent;padding:0}',
        '.dh span{font-size:13px;font-weight:600;letter-spacing:0.6px;color:' + window.hkCards.v('ink-2') + '}',
        '.dh b{font-size:17px;font-weight:600}',
        '.dh.today b{width:28px;height:28px;line-height:28px;border-radius:14px;background:#fff;color:#1c1c1e;font-weight:700;text-align:center;font-size:15px}',
        '.alld{position:relative;border-top:1px solid ' + window.hkCards.v('line') + ';flex:none}',
        '.alld .lab{position:absolute;left:0;top:50%;transform:translateY(-50%);width:50px;text-align:right;font-size:11px;font-weight:600;color:' + window.hkCards.v('ink-2') + '}',
        '.tl{position:relative;flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y pinch-zoom;-webkit-overflow-scrolling:touch;border-top:1px solid ' +
          window.hkCards.v('line') + '}',
        '.hrs{position:relative}',
        '.hr{position:absolute;left:56px;right:0;height:0;border-top:1px solid ' + window.hkCards.v('line') + '}',
        '.hr span{position:absolute;left:-56px;top:-8px;width:50px;text-align:right;font-size:11px;font-weight:600;color:' + window.hkCards.v('ink-2') + '}',
        '.days{position:absolute;top:0;bottom:0;right:0;display:grid}',
        '.dcol{position:relative;border-left:1px solid ' + window.hkCards.v('line') + '}',
        '.dcol.today{background:' + window.hkCards.v('key') + '}',
        '.slot{position:absolute;left:0;right:0;border:0;background:transparent;padding:0}',
        '.blk{position:absolute;box-sizing:border-box;overflow:hidden;border-radius:8px;padding:4px 8px 4px 10px;border:0;text-align:left;color:' + window.hkCards.v('ink') + ';line-height:1.25}',
        '.blk .t1{font-size:13px;font-weight:700}',
        '.blk .t2{font-size:12px;font-weight:500;color:rgba(255,255,255,0.8);margin-top:1px}',
        '.blk.past{opacity:0.85}',
        '.blk{box-shadow:inset 3px 0 0 var(--e,transparent)}',
        '.blk.sel{box-shadow:inset 3px 0 0 var(--e,transparent),0 0 0 2px ' + window.hkCards.v('ink') + '}',
        '.dayv .blk{border-radius:8px;padding:4px 12px;line-height:1.25}',
        '.dayv .blk .t1{font-size:15px}',
        '.dayv .blk .t2{font-size:13px;margin-top:2px}',
        '.now{position:absolute;height:2px;background:#ff453a;pointer-events:none}',
        '.now::before{content:"";position:absolute;left:-5px;top:-4px;width:10px;height:10px;border-radius:5px;background:#ff453a}',
        '.nowl{position:absolute;left:0;width:50px;text-align:right;font-size:11px;font-weight:700;color:#ff6961;pointer-events:none}',
        // ---- the day's right column: the month, the event
        '.rcol{width:' + RCOL + 'px;flex:none;display:flex;flex-direction:column;gap:16px;min-height:0}',
        '.mini{padding:16px 18px 14px;flex:none}',
        '.mini .mh{display:flex;align-items:center}',
        '.mini .mh b{font-size:17px;font-weight:700;flex:1}',
        '.mini .mh button{width:36px;height:36px;border:0;background:transparent;padding:0;display:flex;align-items:center;justify-content:center}',
        '.mgr{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));margin-top:6px;row-gap:2px}',
        '.mgr .w{text-align:center;font-size:11px;font-weight:600;color:' + window.hkCards.v('ink-2') + ';height:22px;line-height:22px}',
        '.md{height:38px;border:0;background:transparent;padding:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}',
        '.md b{height:26px;min-width:26px;line-height:26px;font-size:14px;font-weight:600;border-radius:13px;text-align:center}',
        '.md.out b{opacity:0.4}',
        '.md.today b{background:#fff;color:#1c1c1e;font-weight:700}',
        '.md.sel:not(.today) b{background:' + window.hkCards.v('key-strong') + '}',
        '.md i{width:5px;height:5px;border-radius:3px}',
        '.det{padding:18px 20px;flex:none}',
        '.det .c{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:' + window.hkCards.v('ink-2') + '}',
        '.det .c i{width:10px;height:10px;border-radius:5px}',
        '.det h3{font-size:22px;font-weight:700;margin:8px 0 0;letter-spacing:-0.35px;overflow-wrap:anywhere}',
        '.det .ln{display:flex;align-items:flex-start;gap:10px;margin-top:9px;font-size:15px}',
        '.det .ln svg{flex:none;margin-top:2px}',
        '.det .ln span{min-width:0;overflow-wrap:anywhere}',
        '.det .note{color:' + window.hkCards.v('ink-2') + ';white-space:pre-wrap;max-height:84px;overflow:hidden}',
        '.det .acts{display:flex;gap:10px;margin-top:16px}',
        '.det .acts button{flex:1;height:44px;border-radius:22px;font-size:15px;font-weight:600}',
        '.det .ed{border:' + M.border + ';background:' + window.hkCards.v('key') + '}',
        '.det .rm{border:1px solid rgba(255,105,97,0.45);background:rgba(255,69,58,0.18);color:#ffb3ae}',
        '.det .none{font-size:15px;color:' + window.hkCards.v('ink-2') + '}',
        // ---- narrow (a phone): stacked
        '.narrow .ttl{font-size:26px}',
        '.narrow .bar{gap:10px}',
        '.narrow .sp{display:none}',
        '.narrow .arrows{margin-left:auto}',
        '.narrow .pb{order:4}',
        '.narrow .rgt{display:contents}',
        '.narrow .seg{order:5;flex:1}',
        '.narrow .seg button{flex:1;width:auto}',
        '.narrow .new{order:6;width:44px;padding:0;justify-content:center}', // (no words on a phone: a circle, not New Event's padding round a lone + -- 2026-11-10)
        // (floating on a phone: the view switch and the arrows, one row)
        '@media (max-width:' + window.hkCards.BP.phone + 'px){.narrow .bar.stuck .ttl,.narrow .bar.stuck .pb,.narrow .bar.stuck .new{display:none}' +
        '.narrow .bar.stuck{padding:6px;flex-wrap:nowrap}.narrow .bar.stuck .arrows{order:6;margin-left:0}}',
        '.narrow .body{flex-direction:column;gap:14px}',
        '.narrow .mgrid{padding:8px}',
        '.narrow .wk{height:56px;flex:none}',
        '.narrow .num{left:0;right:0;text-align:center}',
        '.narrow .cell.today .num{left:50%;margin-left:-13px}',
        '.narrow .side{width:auto;padding:18px}',
        '.narrow .list{overflow:visible}',
        '.narrow .tg{height:min(620px,calc(var(--hk-vh,100vh) - 220px));flex:none}',
        '.narrow .rcol{width:auto}',
        '.narrow .wl{padding:4px 18px 10px}',
        '.fit .body{height:var(--cal-h,620px)}',
        // UPRIGHT (_upright): the page fits the window, the month UP_MONTH of it with the wide month's cells, the day's list
        // the rest, scrolling in its panel
        '.upright .body{height:var(--cal-h,900px);gap:16px;overflow-y:auto}',
        // THE CONTROLS UNDER THE PANELS (2026-11-28, the owner: "this tablet is vertical and big, so controls at the top are
        // hard to reach"): the bar after the panels, in every view, where a hand reaches
        '.upright{display:flex;flex-direction:column}',
        '.upright .body{order:1}',
        '.upright .bar{order:2;position:static;margin:16px 0 0}',
        '.upright .mgrid{flex:0 0 calc(' + (UP_MONTH * 100) + '% - 8px);padding:10px 12px 12px}',
        '.upright .wk{height:auto;flex:1}',
        '.upright .num{left:9px;right:auto;text-align:left}',
        '.upright .cell.today .num{left:5px;margin-left:0}',
        '.upright .side{flex:1;min-height:0;padding:' + window.hkCards.CARD.pad + '}',
        '.upright .list{overflow-y:auto}',
        // (read across a room, 2026-11-28, the owner: "make sure text is readable from a distance": UP's rows)
        '.upright .dows div{font-size:13px}',
        '.upright .num{top:8px;font-size:22px;line-height:26px}',
        '.upright .cell.today .num{left:5px;top:5px;width:32px;height:32px;line-height:32px;border-radius:50%}',
        '.upright .chips{gap:2px}',
        '.upright .chip{height:23px;line-height:23px;font-size:15px;gap:6px}',
        '.upright .chip i{width:9px;height:9px;border-radius:50%}',
        '.upright .more{height:23px;line-height:23px;font-size:15px}',
        '.upright .bar1{height:24px;line-height:24px;font-size:15px;border-radius:' + C.R.small + 'px}',
        '.upright .dname{font-size:34px}', '.upright .dsub{font-size:17px}',
        '.upright .ad{height:40px;font-size:17px}',
        '.upright .ev{padding:14px 0}', '.upright .ev .tm{width:100px;font-size:17px}',
        '.upright .ev .t1{font-size:22px}', '.upright .ev .t2{font-size:17px}', '.upright .ev i{width:11px;height:11px;border-radius:50%;margin-top:9px}',
        '.upright .soon{height:30px;padding:0 12px;border-radius:' + C.R.capsule('30px') + ';font-size:15px}',
        // (the view switch its own width, not a phone's whole row: the controls together at the right)
        '.upright .seg{flex:none}', '.upright .seg button{flex:none;width:84px}', '.upright .bar .ttl{display:none}',
        // (one row, New Event on it: the switch's buttons share what the arrows, Today and + leave, up to 84 each -- on the
        // wall tablet's ~720 px the + had wrapped to a row of its own under the arrows, 2026-11-29, the owner)
        '.upright .bar{flex-wrap:nowrap}', '.upright .rgt{flex:1 1 auto;min-width:0;justify-content:flex-end}',
        '.upright .seg{flex:1 1 auto;min-width:0;max-width:' + (5 * 84 + 8) + 'px;margin-left:auto}', '.upright .seg button{flex:1 1 0;width:auto;min-width:0}',
        '.upright .arrows{margin-left:0}',
        '.upright .new{flex:none}',
        // (five views: the switch and New Event take what they need beside the right-hand column)
        '.rgt{min-width:' + RCOL + 'px;width:auto}', '.wide .seg button{width:66px}',
        // A PERSON'S PICTURE (avatar()): their photo in a circle, or their initial on their color
        '.av{flex:none;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;overflow:hidden;color:#fff;font-weight:700;text-shadow:none}',
        '.av img{width:100%;height:100%;object-fit:cover;display:block}.av.rg{margin-left:-6px;box-shadow:0 0 0 2px ' + window.hkCards.OVER.solid + '}',
        // THE UPRIGHT HEADER (2026-11-29, the mockups): the page's name and span, the time and the weather; under them a chip for
        // each person -- a tap shows theirs alone -- and the nearest countdown
        '.uhd{display:flex;flex-direction:column;gap:14px;margin:0 0 16px}',
        '.uhd .r1{display:flex;align-items:flex-end;justify-content:space-between;gap:16px}',
        '.uhd .lb{' + C.labelCss('label') + '}.uhd .nm{font-size:34px;font-weight:700;letter-spacing:-0.6px;line-height:40px;white-space:nowrap}',
        '.uhd .ck{font-size:44px;font-weight:600;letter-spacing:-1.5px;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap}',
        '.uhd .ck span{font-size:17px;letter-spacing:0;margin-left:4px;color:' + window.hkCards.v('ink-2') + '}',
        '.uhd .wx{display:flex;align-items:center;gap:6px;font-size:17px;font-weight:600;white-space:nowrap}.uhd .wx i{font-style:normal;font-weight:500;color:' + window.hkCards.v('ink-2') + '}',
        '.uhd .wx svg{width:30px;height:30px}',
        '.uhd .chs{display:flex;flex-wrap:wrap;gap:10px}',
        '.uhd .ch{height:44px;border-radius:22px;border:' + M.border + ';' + M.glass + ';display:flex;align-items:center;gap:8px;padding:0 16px 0 6px;font-size:15px;font-weight:600}',
        '.uhd .ch.all{padding:0 18px}.uhd .ch[aria-pressed="true"]{background:#fff;color:#1c1c1e;text-shadow:none;border-color:transparent}',
        '.uhd .ch em{font-style:normal;font-weight:500;color:' + window.hkCards.v('ink-2') + '}.uhd .ch[aria-pressed="true"] em{color:#767678}',
        '.uhd .cd{height:44px;border-radius:22px;display:flex;align-items:center;gap:8px;padding:0 16px;font-size:15px;font-weight:600;background:rgba(48,209,88,0.22)}',
        '.uhd .cd em{font-style:normal;font-weight:500;color:' + window.hkCards.v('ink-2') + '}',
        // THE WEEK IN COLUMNS (2026-11-29, the mockups' first): the week's days two rows of four, the eighth Next Week; each day its date
        // (today red), how many, its events as cards in their person's color with their pictures, and Add
        // (min-height 0: a flex item, the grid kept the height of its tallest content -- a busy week's cards and Next Week's six
        // events made it 1,267 px in a 911 px page on the Kitchen tablet, and the page scrolled, 2026-11-29. _fitCols fits them.)
        '.wcs{flex:1;min-width:0;min-height:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr));gap:12px}',
        '.wcd{min-height:0;overflow:hidden;box-sizing:border-box;padding:16px 12px 12px;display:flex;flex-direction:column;gap:8px}',
        '.wcd .dh2{display:flex;align-items:center;gap:10px;padding:0 4px;border:0;background:transparent;text-align:left}',
        '.wcd .dn{display:inline-flex;align-items:center;justify-content:center;min-width:52px;height:52px;border-radius:26px;font-size:30px;font-weight:700;letter-spacing:-0.6px;' +
          'font-variant-numeric:tabular-nums;flex:none}',
        '.wcd.today .dn{background:#ff453a;color:#fff;text-shadow:none}',
        '.wcd .dw{display:flex;flex-direction:column;gap:1px;min-width:0}.wcd .dw b{font-size:15px;font-weight:600;color:' + window.hkCards.v('ink-2') + '}.wcd.today .dw b{color:' +
          window.hkCards.v('ink') + '}',
        '.wcd .dw i{font-style:normal;font-size:13px;font-weight:500;color:' + window.hkCards.v('ink-2') + '}',
        '.wce{display:flex;flex-direction:column;gap:3px;padding:10px 10px 10px 12px;border-radius:' + C.R.inner + 'px;border:0;text-align:left;min-width:0;flex:none}',
        '.wce .t{display:flex;align-items:flex-start;gap:6px}.wce .t b{flex:1;min-width:0;font-size:17px;font-weight:600;line-height:21px;overflow:hidden;display:-webkit-box;' +
          '-webkit-line-clamp:2;-webkit-box-orient:vertical}',
        '.wce .t span{display:flex;flex:none}.wce i{font-style:normal;font-size:15px;font-weight:500;color:' + window.hkCards.v('ink-2') + '}.wce.past{opacity:0.5}',
        '.wcd .mo{font-size:15px;font-weight:600;color:' + window.hkCards.v('ink-2') + ';padding:4px;border:0;background:transparent;text-align:left}',
        '.wcd .ad2{margin-top:auto;height:44px;flex:none;border-radius:' + C.R.inner + 'px;border:1px dashed ' + window.hkCards.v('mark') + ';background:transparent;display:flex;align-items:center;' +
          'justify-content:center;gap:6px;font-size:15px;font-weight:600;color:' + window.hkCards.v('ink-2') + '}',
        '.wnx{min-height:0;overflow:hidden;box-sizing:border-box;padding:18px 16px;display:flex;flex-direction:column;gap:12px}',
        '.wnx h3{margin:0;font-size:22px;font-weight:700;letter-spacing:-0.35px}.wnx .sub{font-size:13px;font-weight:500;color:' + window.hkCards.v('ink-2') + ';margin-top:-8px}',
        '.wnx .it{display:flex;gap:10px;align-items:flex-start;border:0;background:transparent;text-align:left;padding:0}.wnx .it u{width:10px;height:10px;border-radius:50%;margin-top:7px;flex:none}',
        '.wnx .it b{display:block;font-size:17px;font-weight:600}.wnx .it i{font-style:normal;font-size:13px;font-weight:500;color:' + window.hkCards.v('ink-2') + '}',
        // THE PEOPLE VIEW (2026-11-29, the mockups' second): a day's timeline a column a person (Everyone's last), each column's head their
        // picture, name and what they are doing; their all-day events under it
        '.pvh{display:grid;gap:0 6px;flex:none;padding-bottom:12px}',
        '.pvh .ph{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0;border:0;background:transparent;padding:0}',
        '.pvh .ph b{font-size:17px;font-weight:600}.pvh .ph i{font-style:normal;font-size:13px;font-weight:500;color:' + window.hkCards.v('ink-2') + ';white-space:nowrap;overflow:hidden;' +
          'text-overflow:ellipsis;max-width:100%}',
        '.pvh .ph[aria-pressed="false"]{opacity:0.45}',
        '.pva{display:grid;gap:0 6px;flex:none;padding:8px 0;border-top:1px solid ' + window.hkCards.v('line') + ';min-height:30px}',
        '.pva .lab{font-size:13px;font-weight:600;color:' + window.hkCards.v('ink-2') + ';align-self:center}',
        '.pva .c{display:flex;flex-direction:column;gap:4px;min-width:0}',
        '.pva .c button{height:30px;border-radius:' + C.R.small + 'px;border:0;padding:0 10px;font-size:15px;font-weight:600;text-align:left;white-space:nowrap;overflow:hidden;' +
          'text-overflow:ellipsis;color:' + window.hkCards.v('ink') + '}',
        // THE UPRIGHT WEEK (2026-11-29): a wall planner -- seven day rows sharing the height, the weekday and a big date at
        // the left, the day's events in two columns at the upright list's sizes (22 / 17), "+N more" where a day is full
        '.wrows{flex:1;min-width:0;display:flex;flex-direction:column;gap:' + UPW.gap + 'px}',
        '.wrow{flex:1;min-height:0;display:flex;padding:' + UPW.pad + 'px 18px ' + UPW.pad + 'px 0}',
        '.wd{flex:none;width:112px;border:0;background:transparent;display:flex;flex-direction:column;align-items:center;gap:4px;padding:0}',
        '.wd span{font-size:15px;font-weight:600;letter-spacing:0.3px;color:' + window.hkCards.v('ink-2') + '}',
        '.wd b{font-size:34px;font-weight:700;letter-spacing:-0.6px;min-width:48px;height:48px;line-height:48px;border-radius:24px;padding:0 4px;' +
          'box-sizing:border-box;text-align:center;font-variant-numeric:tabular-nums}',
        '.wrow.today .wd span{color:' + window.hkCards.v('ink') + '}',
        '.wrow.today .wd b{background:#fff;color:#1c1c1e}',
        '.wev{flex:1;min-width:0;display:grid;grid-auto-flow:column;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:24px;align-content:start;' +
          'padding-left:18px;border-left:1px solid ' + window.hkCards.v('line') + '}',
        '.we{display:flex;align-items:center;gap:10px;height:' + UPW.line + 'px;min-width:0;border:0;background:transparent;padding:0;text-align:left}',
        '.we .tm{flex:none;width:92px;font-size:17px;font-weight:600;color:' + window.hkCards.v('ink-2') + ';font-variant-numeric:tabular-nums}',
        '.we i{flex:none;width:11px;height:11px;border-radius:50%}',
        '.we .t1{min-width:0;font-size:22px;font-weight:600}',
        '.we.past,.wa.past{opacity:0.5}',
        '.wa{align-self:center;height:32px;min-width:0;border-radius:' + C.R.small + 'px;border:0;display:flex;align-items:center;gap:8px;padding:0 12px;font-size:17px;' +
          'font-weight:600;text-align:left;color:' + window.hkCards.v('ink') + '}',
        '.wa i{flex:none;width:9px;height:9px;border-radius:50%}',
        '.wmore,.wnone{display:flex;align-items:center;height:' + UPW.line + 'px;font-size:17px;font-weight:600;color:' + window.hkCards.v('ink-2') + '}',
        '.wnone{font-weight:500}',
        // THE UPRIGHT DAY: the hours fill the page (the phone's 620 px box left a tablet's page two-thirds bare), larger words
        '.upright .tg{height:auto;flex:1}',
        '.upright .hr span,.upright .nowl{font-size:13px;top:-9px}', '.upright .nowl{top:auto}',
        '.upright .tg .blk .t1{font-size:17px}', '.upright .tg .blk .t2{font-size:15px}', '.upright .dh span{font-size:15px}', '.upright .dh b{font-size:22px}',
        '.upright .dh.today b{width:36px;height:36px;line-height:36px;border-radius:50%;font-size:22px}',
        '.blk .bav{position:absolute;right:6px;top:6px;display:flex}.blk .bav+.t1{padding-right:' + 30 + 'px}',
        '.upright .dayv .blk .t1{font-size:22px}', '.upright .dayv .blk .t2{font-size:15px}',
        '.upright .alld .lab{font-size:13px}',
        // (the week's list scrolls in a frame: the sheet's shadows, BASE_CSS .hk-edge)
        '.fit .wlp{flex:1;min-height:0;display:flex;flex-direction:column}',
        '.fit .wl{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y pinch-zoom;-webkit-overflow-scrolling:touch}',
        '.wl .dayh{font-size:13px;font-weight:700;letter-spacing:1.2px;color:' + window.hkCards.v('ink-2') + ';margin-top:16px}',
        '.wl .dayh.today{color:' + window.hkCards.v('ink') + '}'
      ].join('\n');
    };

    class HkCalendarCard extends HkBase {
      static get CSS() { return PAGE_CSS() + FLAT_EVENT_CSS; }
      constructor() {
        super();
        this._view = 'month';
        this._day = day0(new Date());     // the day chosen (and what the view shows)
        this._sel = null;                  // the event chosen (day view)
        this._evs = [];
        this._failed = [];
        this._have = '';                   // the range (and store version) the events are for
        this._n = 0;                       // answers in
        this._w = 0;
        var self = this;
        this._onChanged = function () { self._have = ''; self._fetch(); };
        this._onResize = function () { if (!self._rsz) self._rsz = requestAnimationFrame(function () { self._rsz = 0; self._measure(); }); };
        // on its own shadow root: they live and go with the card
        this._root.addEventListener('click', function (e) { self._click(e); });
        this._root.addEventListener('pointerdown', function (e) { self._swipeStart(e); });
        this._root.addEventListener('pointerup', function (e) { self._swipeEnd(e); });
        // ...and a swipe something else took is not ours: the page swipe's (hk-pageswipe.js says so with a
        // pointercancel as it starts) or the browser's scroll. Unheard, a swipe on the Calendar turned the page and its
        // month both (2026-11-02, the owner, swiping on through the Calendar: November, October, September...)
        this._root.addEventListener('pointercancel', function () { self._sx = null; });
      }
      setConfig(config) {
        var c = Object.assign({}, config || {});
        // (the page's own `view`, else the house's Opens On, calendar.view)
        var HS = window.hkSettings, v = c.view || (HS && HS.get ? HS.get('calendar.view') : '');
        if (VIEWS.some(function (x) { return x[0] === v; })) this._view = v;
        super.setConfig(c);
      }
      getCardSize() { return 12; }
      // OPENED AT A DAY: ?day=2026-10-12 on the page's address (a calendar
      // notification's Go To). Read when the page shows, each new day once.
      _dayFromUrl() {
        var m = /[?&]day=(\d{4}-\d{2}-\d{2})/.exec(location.search || ''), d = m ? parseYmd(m[1]) : null;
        if (!d || m[1] === this._urlDay) return;
        this._urlDay = m[1];
        this._view = 'day';
        this._day = day0(d);
        this._sel = null;
        this._have = '';
        if (this.client) { this._fetch(); this.redraw(); }
      }
      connectedCallback() {
        if (super.connectedCallback) super.connectedCallback();
        var self = this;
        this._dayFromUrl();
        if (!this._onLoc) { this._onLoc = function () { self._dayFromUrl(); }; }
        window.hkShell.onNavigate(this._onLoc);
        window.addEventListener('hk-calendar-changed', this._onChanged);
        window.addEventListener('resize', this._onResize);
        // (a docked bar or the Now Playing pane coming or going changes the room)
        window.addEventListener('hk-dock', this._onResize);
        window.addEventListener('hk-pane', this._onResize);
        // (the bar floating or in its place: any scroller's scroll, once a frame)
        this._onScroll = this._onScroll || function () { self._scrollQ = self._scrollQ || requestAnimationFrame(function () { self._scrollQ = 0; self._float(); }); };
        window.addEventListener('scroll', this._onScroll, { passive: true, capture: true });
        if (typeof ResizeObserver === 'function' && !this._ro) {
          this._ro = new ResizeObserver(function (en) {
            var w = en && en[0] && en[0].contentRect ? en[0].contentRect.width : self.clientWidth;
            if (Math.abs(w - self._w) < 2) return;
            self._w = w;
            self._measure();
            self.redraw();
          });
          this._ro.observe(this);
        }
        // every five minutes the events again (a calendar changed elsewhere)
        this._tick = setInterval(function () { self._have = ''; self._fetch(); }, 300000);
        // DRAWN BEFORE IT WAS PLACED, the page guessed its width (wide) and
        // its height (the 620 px default), and a cold load could show that
        // frame before the ResizeObserver and the measure below put it right
        // (2026-10-20, Safari on Mantel: the panels drew short, then grew).
        // So the width is taken now, the page drawn again for it, and the
        // panels measured, before the first frame -- and again once they are
        // drawn: measured from the body itself.
        // (...but not on a page put beside this one for a swipe, off the stage: it shows no frame there, and measured as it
        // was attached it laid the landing page out once more, 22 ms of the landing at 4x CPU, 2026-11-13. The timer
        // below and the ResizeObserver measure it.)
        var off = false;
        for (var n = this; n && !off; n = n.parentNode || (n.host || null)) off = !!(n.hasAttribute && n.hasAttribute('data-hk-offstage'));
        var w0 = off ? 0 : this.clientWidth || 0;
        if (w0 && Math.abs(w0 - this._w) >= 2) { this._w = w0; if (this.client && this._config) this.redraw(); }
        if (!off) this._measure();
        this._m0 = setTimeout(function () { self._m0 = null; self._measure(); setTimeout(function () { if (self.isConnected) self._measure(); }, 400); }, 0);
      }
      disconnectedCallback() {
        if (super.disconnectedCallback) super.disconnectedCallback();
        window.removeEventListener('hk-calendar-changed', this._onChanged);
        window.hkShell.offNavigate(this._onLoc);
        window.removeEventListener('resize', this._onResize);
        window.removeEventListener('hk-dock', this._onResize);
        window.removeEventListener('hk-pane', this._onResize);
        window.removeEventListener('scroll', this._onScroll, { capture: true }); cancelAnimationFrame(this._scrollQ || 0); this._scrollQ = 0;
        if (this._ro) { this._ro.disconnect(); this._ro = null; }
        if (this._tick) { clearInterval(this._tick); this._tick = null; }
        if (this._m0) { clearTimeout(this._m0); this._m0 = null; }
        this._hkSig = null;
      }
      _wide() { return (this._w || this.clientWidth || 1200) >= 900 && !this._upright(); }
      // UPRIGHT (2026-11-28, the owner, of a 1080 x 1920 wall tablet: "a large calendar on top with the day listed below it"): a
      // tablet held tall -- the window taller than wide, and wider than a phone -- stacks the page as a phone's, the month big:
      // the page fits the window, the month's weeks share most of it with the wide month's titles, the chosen day's list under it
      _upright() {
        var W = window.innerWidth || 0, H = window.innerHeight || 0;
        return (this._w || this.clientWidth || W) > window.hkCards.BP.phone && H > W * 1.15;
      }
      // THE BAR FLOATS once scrolled to its sticky top (hk-energy.js HkEnergyPeriodCard). Its place keeps the height it
      // had (the strip's padding, a phone's one row), so the panels under it don't jump; a new bar floats at once.
      _float() {
        var bar = this._root && this._root.querySelector && this._root.querySelector('.bar'), cs = bar && this.isConnected && getComputedStyle(bar);
        if (!cs || cs.position !== 'sticky') return;
        var top = parseFloat(cs.top) || 0, r = bar.getBoundingClientRect(), was = bar.classList.contains('stuck');
        // (a phone: by the scroll past the bar's place, not where iOS draws the sticky bar -- read a frame late, the bar folded and unfolded every frame, 2026-11-10; 4 px either way)
        var sy = window.scrollY || 0; if (!was && r.top > top + 0.5) this._homeY = r.top + sy;
        var stuck = sy > 0 && this._homeY != null ? sy + top - this._homeY > (was ? -4 : -0.5) : r.top <= top + 0.5 && (sy > 0 || (this._homeTop != null && r.top < this._homeTop - 1));
        if (!was && (this._homeTop == null || r.top > top + 0.5)) this._homeTop = r.top; if (stuck === was) return;
        // (THE PAGE NEVER SHORTER, not for a moment: its spacer set before it folds, taken off after it opens -- a short week ended above where it was scrolled as it folded, iOS put the scroll back,
        // it opened and folded again: the bounce, 2026-11-10)
        if (!stuck) { bar.classList.remove('stuck'); bar.style.marginBottom = ''; return; }
        var h0 = bar.offsetHeight, mb0 = parseFloat(getComputedStyle(bar).marginBottom) || 0;
        bar.style.marginBottom = (mb0 + h0) + 'px'; bar.classList.add('stuck'); bar.style.marginBottom = (mb0 + h0 - bar.offsetHeight) + 'px';
      }
      // THE PAGE'S HEIGHT, on a wide screen: the panels reach the bottom of
      // the window, whatever is above them
      // MEASURED, NOT GUESSED (2026-10-15): it took a 74 px Home Assistant
      // toolbar that a kiosk screen doesn't have and none of the tab bar's
      // room, and the page ran ~190 px past the window -- the page scrolled,
      // not the week. The panels end where what follows them begins: the
      // view's room for a tab bar or a docked bar, the cards' margins (the
      // view's own end, hui-view, and its bottom padding), so the page fits
      // the window exactly and the week's hours scroll in their own panel.
      _measure() {
        if (!this.isConnected || !this.getBoundingClientRect) return;
        var H = window.innerHeight || 800, se = document.scrollingElement, sy = se ? se.scrollTop : (window.scrollY || 0);
        var body = this._root && this._root.querySelector('.wide .body, .fit .body, .upright .body');
        if (!body) {
          var r = this.getBoundingClientRect(), h0 = Math.max(460, Math.round(H - (r.top + sy) - 24));
          if (h0 !== this._h) { this._h = h0; this.style.setProperty('--cal-h', h0 + 'px'); }
          return;
        }
        // (to the end of the VIEW'S CONTENT -- the layout inside hui-view --
        // not hui-view's own: that one is stretched to the window, so measuring
        // to it only ever confirmed the height the panels already had, and a
        // desk opened at the 620 px default stayed there until a resize; 2026-10-16)
        var hv = null, inner = null, n = this, prev = null;
        for (var i = 0; i < 40 && n; i++) {
          if (window.hkShell.is(n, 'view')) { hv = n; inner = prev; break; }
          if (n.nodeType === 1) prev = n;
          n = n.parentNode || n.host;
        }
        var br = body.getBoundingClientRect(), after = 24;
        // THE PAGE'S EDGE BELOW (2026-10-17, DESIGN.md "Page edges"): the
        // panels end one page gutter above the window -- the gutter the view
        // keeps under every page (hk-layout.js gutter), so the view has nothing
        // to correct and the panels never move after they are drawn -- plus
        // whatever room is kept below the page (a tab bar's)
        var G = window.hkLayout && window.hkLayout.gutter ? window.hkLayout.gutter(this) : null;
        if (hv) {
          var vc = hv.parentNode && hv.parentNode.nodeType === 1 ? hv.parentNode : null;
          var pad = vc ? parseFloat(getComputedStyle(vc).paddingBottom) || 0 : 0;
          if (G != null) {
            after = G + pad + (parseFloat(getComputedStyle(hv).paddingBottom) || 0) +
              (inner ? parseFloat(getComputedStyle(inner).paddingBottom) || 0 : 0) + (parseFloat(hv.style.marginBottom) || 0);
          } else {
            var end = (inner || hv).getBoundingClientRect().bottom + (inner ? parseFloat(getComputedStyle(hv).paddingBottom) || 0 : 0);
            after = Math.max(0, end - br.bottom) + pad + (parseFloat(hv.style.marginBottom) || 0);
          }
        }
        var h = Math.max(460, Math.floor(H - (br.top + sy) - after));
        // (upright: the controls ride under the panels -- the room they take comes out of the panels')
        var ub = this._root.querySelector('.upright .bar');
        if (ub) h = Math.max(460, h - ub.offsetHeight - 16);
        if (h !== this._h) { this._h = h; this.style.setProperty('--cal-h', h + 'px'); this._fitCols(); }
      }
      // THE WEEK'S COLUMNS FIT THEIR PANELS (2026-11-29, the owner on the Kitchen tablet: "the calendar page isn't fitting on the
      // tablet vertically anymore. It's stretched!"): a day's cards were counted at 80 px each, and a trip's titles and times run
      // to four lines (~110); Next Week listed six whatever their height. Once drawn, each panel keeps the cards that end above its
      // Add (or its foot) with room for "+N more", and the rest are counted in it -- read all, then write: one layout.
      _fitCols() {
        var wcs = this._root && this._root.querySelector && this._root.querySelector('.wcs'), self = this;
        if (!wcs || !wcs.getBoundingClientRect || typeof getComputedStyle !== 'function') return;
        // ...AND AGAIN WHEN IT IS SEEN (2026-11-29, the owner: "It looks ok sometimes, but then swiping between pages will force the
        // same issue"): drawn again while its page was away (display none) every panel measured 0 and nothing was cut, and a swipe
        // back showed that. The grid is watched: when it comes into view, or changes size, it is fitted then.
        if (window.ResizeObserver && this._fitSeen !== wcs) {
          if (this._fitRo) this._fitRo.disconnect();
          this._fitSeen = wcs;
          this._fitRo = new ResizeObserver(function () {
            if (self._fitQ) return;
            self._fitQ = requestAnimationFrame(function () { self._fitQ = 0; if (self._fitSeen === wcs && wcs.isConnected) self._fitCols(); });
          });
          this._fitRo.observe(wcs);
        }
        var panels = Array.prototype.slice.call(wcs.querySelectorAll('.wcd, .wnx'));
        // (what an earlier fit hid, shown again: the panels may have grown)
        panels.forEach(function (p) { Array.prototype.forEach.call(p.querySelectorAll('[data-cut]'), function (e) { e.removeAttribute('data-cut'); e.style.display = ''; }); });
        var plan = panels.map(function (p) {
          var pr = p.getBoundingClientRect();
          if (!pr.height) return null;
          var nx = p.classList.contains('wnx'), items = Array.prototype.slice.call(p.querySelectorAll(nx ? '.it' : '.wce'));
          var mo = p.querySelector('.mo'), ad = p.querySelector('.ad2'), total = nx ? items.length : +(p.getAttribute('data-n') || items.length);
          // (where Add stands at the panel's foot -- not where it is: cards running past the panel push it down with them, and
          // measured there everything "fit", at Scale 80 % and 90 % on the Kitchen tablet, 2026-11-29)
          var foot = pr.bottom - (parseFloat(getComputedStyle(p).paddingBottom) || 0), ab = ad ? ad.getBoundingClientRect() : null;
          var limit = ab ? Math.min(ab.top, foot - ab.height) - 8 : foot;
          var moH = mo && mo.style.display !== 'none' ? mo.getBoundingClientRect().height + 8 : 31;
          var bottoms = items.map(function (e) { return e.getBoundingClientRect().bottom; }), keep = items.length;
          while (keep > 0 && bottoms[keep - 1] + (!nx && keep < total ? moH : 0) > limit) keep--;
          return { items: items, keep: keep, total: total, mo: nx ? null : mo };
        });
        plan.forEach(function (x) {
          if (!x) return;
          x.items.slice(x.keep).forEach(function (e) { e.setAttribute('data-cut', ''); e.style.display = 'none'; });
          if (x.mo) {
            var left = x.total - x.keep;
            x.mo.style.display = left > 0 ? '' : 'none';
            if (left > 0) x.mo.textContent = '+' + left + ' more';
          }
        });
      }
      // THE DAYS SHOWN: the month's weeks, the week, or the day
      _range() {
        var d = this._day;
        if (this._view === 'month') {
          var first = new Date(d.getFullYear(), d.getMonth(), 1), from = weekStart(first);
          var last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
          var weeks = Math.ceil((Math.round((day0(last) - from) / DAY_MS) + 1) / 7);
          return { from: from, to: addDays(from, weeks * 7), weeks: weeks };
        }
        // (the week and the next: the upright columns' Next Week)
        if (this._view === 'week') { var w = weekStart(d); return { from: w, to: addDays(w, 14) }; }
        if (this._view === 'days') return { from: day0(d), to: addDays(day0(d), 4) };
        // the day, and its month (the little month's dots)
        var m0 = weekStart(new Date(d.getFullYear(), d.getMonth(), 1));
        return { from: m0, to: addDays(m0, 42) };
      }
      _fetch() {
        var h = this.client;
        if (!h) return;
        var r = this._range(), ids = calIds(h);
        // (the words kept off the main calendar, Settings -> Calendar's "Show On Main Calendar": a change reads again)
        var HS = window.hkSettings, off = HS && HS.get ? JSON.stringify(HS.get('calendar.off_main') || []) : '';
        var want = ids.join(',') + '|' + (+r.from) + '|' + (+r.to) + '|' + store.ver + '|' + off;
        if (want === this._have) return;
        this._have = want;
        var self = this;
        this._cdFetch(h, ids);
        load(h, ids, r.from, r.to).then(function (got) {
          if (self._have !== want) return;
          self._evs = got.evs.filter(function (e) { var HS = window.hkSettings; return !HS || !HS.onMain || HS.onMain(e.title); });
          self._failed = got.failed;
          self._n++;
          self.redraw();
        });
      }
      _sigOf() {
        var h = this.client;
        if (!h || !this._config) return null;
        var ids = calIds(h), HS = window.hkSettings;
        var out = ids.map(function (id) { var s = h.states[id]; return id + '=' + (s ? s.last_updated : 'x'); }).join(';');
        var cols = ids.map(function (id) { return HS && HS.calendarColor ? HS.calendarColor(id, h.states) : ''; }).join(',') + colorSig();
        var ppl = people().map(function (p) { var s = p.person && h.states[p.person]; return p.id + (s ? '=' + ((s.attributes || {}).entity_picture || '') : ''); }).join(',');
        var wid = HS && HS.weatherId ? HS.weatherId(h.states) : null, ws = wid && h.states[wid];
        out += '|' + ppl + '|' + (this._who || '') + '|' + (ws ? ws.state + (HS.nowTemp ? HS.nowTemp(h.states, wid) : '') : '') + '|' + (this._cdN || 0);
        return out + '|' + cols + '|' + this._n + '|' + this._view + '|' + (+this._day) + '|' + (this._sel || '') +
          '|' + (this._wide() ? 'W' : this._upright() ? 'U' : 'N') + '|' + Math.floor(Date.now() / 60000);
      }
      _go(view, day) {
        if (view) this._view = view;
        if (day) this._day = day0(day);
        this._sel = null;
        this._fetch();
        this.redraw();
      }
      _step(n) {
        var d = this._day;
        if (this._view === 'month') this._go(null, addMonths(new Date(d.getFullYear(), d.getMonth(), 1), n));
        else this._go(null, addDays(d, this._view === 'week' ? 7 * n : this._view === 'days' ? 4 * n : n));
      }
      _swipeStart(e) {
        if (e.pointerType === 'mouse') return;
        this._sx = e.clientX; this._sy = e.clientY; this._st = Date.now();
      }
      // A SWIPE across the month or the week turns it (a sideways flick, not
      // a scroll of the hours) -- where Swipe Between Pages doesn't take it
      _swipeEnd(e) {
        if (this._sx == null || e.pointerType === 'mouse') return;
        var dx = e.clientX - this._sx, dy = e.clientY - this._sy, dt = Date.now() - this._st;
        this._sx = null;
        if (dt < 700 && Math.abs(dx) > 70 && Math.abs(dy) < 50) { this._swiped = Date.now(); this._step(dx < 0 ? 1 : -1); }
      }
      _find(key) { return this._evs.filter(function (e) { return e.key === key; })[0] || null; }
      _click(e) {
        if (this._swiped && Date.now() - this._swiped < 400) return;
        var b = e.composedPath ? e.composedPath().filter(function (n) { return n.getAttribute && n.getAttribute('data-a'); })[0]
                                : (e.target.closest && e.target.closest('[data-a]'));
        if (!b) return;
        var a = b.getAttribute('data-a'), v = b.getAttribute('data-v'), h = this.client;
        if (a === 'prev') this._step(-1);
        else if (a === 'next') this._step(1);
        else if (a === 'today') this._go(null, new Date());
        else if (a === 'view') this._go(v, this._day);
        else if (a === 'new') newAt(h, this._view === 'month' || this._view === 'day' ? this._day : new Date(), false);
        else if (a === 'addday') newAt(h, this._day, false);
        else if (a === 'addon') newAt(h, parseYmd(v), false);
        else if (a === 'who') { this._who = this._who === v || v === '' ? null : v; this.redraw(); }
        else if (a === 'day') {
          var d = parseYmd(v);
          // a second tap on the chosen day opens it
          if (this._view === 'month' && sameDay(d, this._day)) this._go('day', d);
          else if (this._view === 'month') { this._day = d; if (d.getMonth() !== this._shownMonth) this._fetch(); this.redraw(); }
          else this._go('day', d);
        } else if (a === 'mini') { this._go(null, parseYmd(v)); }
        else if (a === 'minip' || a === 'minin') this._go(null, addMonths(this._day, a === 'minip' ? -1 : 1));
        else if (a === 'slot') {
          if (!writable(h).length) return;
          var p = v.split('T'), sd = parseYmd(p[0]);
          sd.setHours(+p[1], 0, 0, 0);
          newAt(h, sd, false);
        } else if (a === 'ev') {
          var ev = this._find(v);
          if (!ev) return;
          // ONE GESTURE, ONE MEANING (2026-10-16, the user): a tap on an event
          // opens its sheet in every view. The wide day view also marks it in
          // its side list, so the list is on it when the sheet closes.
          if (this._view === 'day' && this._wide()) { this._sel = v; this.redraw(); }
          show(h, ev);
        } else if (a === 'edit') { var e1 = this._find(this._sel); if (e1) edit_(h, e1); }
        else if (a === 'del') { var e2 = this._find(this._sel), self = this; if (e2) askDelete(h, e2, function () { self._sel = null; }); }
      }
      _render() {
        var h = this.client;
        if (!h || !this._config) return;
        setWeekStart(h);
        this._fetch();
        var wide = this._wide();
        // KEEP WHERE THE HOURS WERE SCROLLED (the page is redrawn whole)
        var tl = this._root.querySelector && this._root.querySelector('.tl');
        var keep = tl && tl.getAttribute && tl.getAttribute('data-k') === this._view + (+this._day) ? tl.scrollTop : null;
        var list = this._root.querySelector && this._root.querySelector('.list'), keepL = list ? list.scrollTop : 0;
        var bar = this._bar(h, wide), html = '';
        if (
          !calIds(
          h).length) html +=
          '<div class="panel" style="padding:22px"><div class="empty">No calendars. Add one to Home Assistant (Settings → Devices &amp;' +
          ' Services → Add Integration → Local Calendar) and it shows here.</div></div>';
        else {
          if (this._failed.length) html += '<div class="warn">' + esc(failedLine(h, this._failed)) + '</div>';
          // (a person chosen in the header: their events alone, everywhere the page draws; the rest kept for taps)
          var all = this._evs, who = this._who;
          if (who) this._evs = all.filter(function (e) { var ps = whoOf(e); return who === 'everyone' ? !ps.length : ps.some(function (p) { return p.id === who; }); });
          if (!wide && this._upright()) html += this._head(h);
          html += this._view === 'week' ? this._week(h, wide) : this._view === 'day' ? this._dayView(h, wide) : this._view === 'days' ? this._daysView(h, wide) :
            this._view === 'people' && people().length ? this._peopleView(h, wide) : this._month(h, wide);
          this._evs = all;
        }
        // THE BAR IS WRITTEN ONLY WHEN IT CHANGES (2026-10-10). The page is
        // drawn again when its events arrive -- at once when they were fetched
        // before -- and a bar written again then cut the view switch's slide
        // short: the new button, mid-way, jumped home. So the bar and the rest
        // have holders of their own (display:contents: the layout as before),
        // and the bar's is left alone while its markup is the same.
        // NARROW ON A TABLET (beside the Now Playing pane, an iPad), THE WEEK
        // fits the window too ('fit'): its list scrolls in its panel, under a
        // page that stays put -- a phone's page scrolls as a phone's does
        var fit = !wide && this._view === 'week' && (window.innerWidth || 0) >= 640 && (window.innerHeight || 0) >= 500;
        var up = !wide && this._upright();
        var cls = (wide ? 'wide' : 'narrow') + (fit ? ' fit' : '') + (up ? ' upright' : ''), wrap = this._wrap, fresh = false;
        if (!wrap || wrap.parentNode !== this._root || wrap.className !== cls) {
          fresh = true;
          // (a new layout: its panels measured again once drawn)
          var selfM = this;
          requestAnimationFrame(function () { if (selfM.isConnected) selfM._measure(); });
          this._root.innerHTML = '<div class="' + cls + '"><div class="hold"></div><div class="hold"></div></div>';
          wrap = this._wrap = this._root.children && this._root.children[0];
          if (wrap && wrap.children && wrap.children.length === 2) wrap.__bar = null;
          else wrap = this._wrap = null;
        }
        if (!wrap) {
          // markup that is not parsed (the test shim): the page whole, as before
          this._root.innerHTML = '<div class="' + cls + '">' + bar + html + '</div>';
        } else if (wrap.__bar !== bar) {
          // where the view switch's choice was, for its slide to the new one
          var was = wrap.children[0].querySelector && wrap.children[0].querySelector('.seg button[aria-selected="true"]');
          var segFrom = was ? segBox(was) : null;
          wrap.children[0].innerHTML = bar;
          wrap.__bar = bar;
          var nowSeg = segFrom && wrap.children[0].querySelector('.seg button[aria-selected="true"]');
          if (nowSeg) slideSeg(nowSeg, segFrom);
          this._float();
        }
        // THE BODY TOO (2026-12-02): the signature's minute drew the page each minute, and a body written again made
        // new <img>s of the people's portraits, each fetched again on the Kitchen tablet (783 a day, asleep too)
        if (wrap && (fresh || wrap.__body !== html)) { wrap.children[1].innerHTML = html; wrap.__body = html; }
        // MEASURED BEFORE THE FIRST PAINT (2026-10-20, Safari on Mantel): a
        // new layout's panels were measured a frame later, so on some loads
        // their first frame was the 620 px default and then they grew.
        // THE WARNING LINE COMES LATE: it sits above the panels and arrives
        // with the events' answer, often after the panels were measured --
        // they were pushed down by its height and ran past the window's
        // gutter, on some loads and not others. Measured again in the same
        // frame it comes or goes, so the panels' bottom edge stays put.
        var warned = this._failed.length > 0;
        // (the upright header's height changes with its rows -- people's chips, a countdown -- and the panels under it with it)
        var hdKey = up ? people().length + '|' + ((this._cd || []).length ? 1 : 0) : '';
        if (fresh || warned !== !!this._warned || hdKey !== this._hdKey) { this._warned = warned; this._hdKey = hdKey; this._measure(); }
        this._fitCols();
        var tl2 = this._root.querySelector && this._root.querySelector('.tl');
        if (tl2 && tl2.setAttribute) {
          tl2.setAttribute('data-k', this._view + (+this._day));
          if (keep != null) tl2.scrollTop = keep;
          else tl2.scrollTop = Math.max(0, this._scrollTo * this._px - 12);
        }
        var l2 = this._root.querySelector && this._root.querySelector('.list');
        if (l2 && keepL) l2.scrollTop = keepL;
        // THE LISTS' EDGES: the sheet's shadows, top once scrolled, foot while
        // more lies below (hk-base.js edges; all drawn anew each time)
        if (C.edges) C.edges(this._root);
      }
      _bar(h, wide) {
        var d = this._day, v = this._view, ttl;
        if (v === 'month') ttl = MON[d.getMonth()] + ' <span>' + d.getFullYear() + '</span>';
        else if (v === 'week') {
          var a = weekStart(d), b = addDays(a, 6);
          ttl = MON3[a.getMonth()] + ' ' + a.getDate() + ' – ' + (a.getMonth() === b.getMonth() ? '' : MON3[b.getMonth()] + ' ') + b.getDate() +
            ' <span>' + b.getFullYear() + '</span>';
        } else ttl = (wide ? DOW_LONG[d.getDay()] + ', ' + MON[d.getMonth()] : DOW_LONG[d.getDay()].slice(0, 3) + ', ' + MON3[d.getMonth()]) +
                     ' ' + d.getDate() + ' <span>' + d.getFullYear() + '</span>';
        var prevL = v === 'month' ? 'Previous month' : v === 'week' ? 'Previous week' : 'Previous day';
        var nextL = v === 'month' ? 'Next month' : v === 'week' ? 'Next week' : 'Next day';
        var has = people().length > 0;
        var seg = VIEWS.filter(function (o) { return o[0] !== 'people' || has; }).map(function (o) {
          return '<button role="tab" data-a="view" data-v="' + o[0] + '" aria-selected="' + (o[0] === v) + '">' + o[1] + '</button>';
        }).join('');
        var isToday = v === 'month' ? (d.getMonth() === new Date().getMonth() && d.getFullYear() === new Date().getFullYear())
                    : v === 'week' ? sameDay(weekStart(d), weekStart(new Date())) : sameDay(d, new Date());
        return '<div class="bar"><div class="ttl">' + ttl + '</div>' +
          '<div class="arrows"><button class="rb" data-a="prev" aria-label="' + prevL + '">' + IC.left + '</button>' +
          '<button class="rb" data-a="next" aria-label="' + nextL + '">' + IC.right + '</button></div>' +
          '<button class="pb" data-a="today"' + (isToday ? ' aria-current="date"' : '') + '>Today</button>' +
          '<div class="sp"></div><div class="rgt"><div class="seg" role="tablist" aria-label="View">' + seg + '</div>' +
          (writable(h).length ? '<button class="new" data-a="new" aria-label="New Event">' + IC.plus + (wide ? 'New Event' : '') + '</button>' : '') +
          '</div></div>';
      }
      // ---- the month
      _month(h, wide) {
        var r = this._range(), evs = this._evs, today = new Date(), d = this._day, up = !wide && this._upright();
        this._shownMonth = d.getMonth();
        // (upright: the month's share of the page's height, UP_MONTH, less its padding and the weekdays' row)
        var rowH = wide ? ((this._h || 620) - 20 - 30) / r.weeks : up ? ((this._h || 900) * UP_MONTH - 22 - 30) / r.weeks : 56;
        wide = wide || up;
        var weeks = '';
        for (var w = 0; w < r.weeks; w++) {
          // THE BARS THAT LEAVE A LINE FOR "+N MORE" (2026-11-13, the owner on the Kitchen's 1280 x 720: each row's "+1 more"
          // was cut in half by the next row -- 82 px rows held the date, two bars and no line for it): a bar left out is
          // one of the day's own, counted in "+N more" with the rest
          var from = addDays(r.from, w * 7), bs = bars(evs, from, 7);
          // (upright: read across a room -- the number's row 40, a bar's lane 26, a title's line 25; UP below)
          var T0 = up ? UP.top : 31, LN = up ? UP.lane : 20, LH = up ? UP.line : 19;
          var fitLanes = Math.max(0, Math.floor((rowH - T0 - 2 - LH) / LN));
          var shownLanes = wide ? Math.min(bs.lanes, 2, bs.lanes > fitLanes ? fitLanes : 2) : 0;
          var cells = '';
          for (var c = 0; c < 7; c++) {
            var day = addDays(from, c), cls = 'cell' + (day.getMonth() !== d.getMonth() ? ' out' : '') +
              (sameDay(day, today) ? ' today' : '') + (sameDay(day, d) ? ' sel' : '');
            var mine = onDay(evs, day);
            var inner = '<span class="num">' + day.getDate() + '</span>';
            if (wide) {
              // the day's own (not an all-day bar shown above it)
              var barred = bs.list.filter(function (b) { return b.lane < shownLanes && c >= b.a && c <= b.b; }).map(function (b) { return b.ev; });
              var own = mine.filter(function (e) { return barred.indexOf(e) < 0; });
              var top = T0 + shownLanes * LN + 2, room = Math.max(0, Math.floor((rowH - top - 2) / LH));
              var showN = own.length > room ? Math.max(0, room - 1) : own.length;
              inner += '<span class="chips" style="top:' + top + 'px">' + own.slice(0, showN).map(function (e) {
                var rgb = evRgb(e, h);
                return '<span class="chip"><i style="background:' + rgba(rgb, 1) + '"></i><span class="ell">' +
                  (e.allDay ? '' : '<b>' + tshort(e.start < day0(day) ? day0(day) : e.start) + '</b> ') + esc(e.title) + '</span></span>';
              }).join('') + (own.length > showN ? '<span class="more">+' + (own.length - showN) + ' more</span>' : '') + '</span>';
            } else if (ownDay(evs, day).length) {
              var cs = [];
              ownDay(evs, day).forEach(function (e) { var k = rgba(evRgb(e, h), 1); if (cs.indexOf(k) < 0) cs.push(k); });
              inner += '<span class="dots">' + cs.slice(0, 3).map(function (k) { return '<i style="background:' + k + '"></i>'; }).join('') + '</span>';
            }
            cells += '<button class="' + cls + '" data-a="day" data-v="' + ymd(day) + '" aria-label="' + DOW_LONG[day.getDay()] + ', ' +
              MON[day.getMonth()] + ' ' + day.getDate() + (mine.length ? ', ' + mine.length + (mine.length === 1 ? ' event' : ' events') : '') + '">' + inner + '</button>';
          }
          var barsHtml = bs.list.filter(function (b) { return b.lane < shownLanes; }).map(function (b) {
            var rgb = evRgb(b.ev, h);
            return '<button class="bar1" data-a="ev" data-v="' + esc(b.ev.key) + '" style="top:' + (T0 + b.lane * LN) + 'px;left:calc(' + b.a +
              ' * 100% / 7 + 3px);width:calc(' + (b.b - b.a + 1) + ' * 100% / 7 - 6px);' + eventStyle(rgb, 0.55) + '">' + esc(b.ev.title) + '</button>';
          }).join('');
          weeks += '<div class="wk">' + cells + barsHtml + '</div>';
        }
        var grid = '<div class="panel mgrid"><div class="dows">' + dows(DOW).map(function (x) { return '<div>' + (wide ? x : x.charAt(0)) + '</div>'; }).join('') +
          '</div><div class="weeks">' + weeks + '</div></div>';
        return '<div class="body">' + grid + this._dayList(h, wide && !up) + '</div>';
      }
      // THE CHOSEN DAY'S EVENTS (beside the month)
      _dayList(h, wide) {
        var d = this._day, now = new Date(), evs = onDay(this._evs, d), today = sameDay(d, now);
        var all = evs.filter(function (e) { return e.allDay || (e.start <= day0(d) && e.end >= addDays(day0(d), 1)); });
        var timed = evs.filter(function (e) { return all.indexOf(e) < 0; });
        var next = null;
        if (today) timed.forEach(function (e) { if (!next && soon(e, now)) next = e; });
        var sub = MON[d.getMonth()] + ' ' + d.getDate() + (today ? ' · Today' : sameDay(d, addDays(day0(now), 1)) ? ' · Tomorrow' : '');
        var rows = timed.map(function (e) {
          var rgb = evRgb(e, h), past = e.end <= now;
          var sl = e === next ? soon(e, now) : '';
          return '<button class="ev' + (past ? ' past' : '') + '" data-a="ev" data-v="' + esc(e.key) + '">' +
            '<span class="tm">' + (e.start < day0(d) ? 'Until' : time(e.start)) + '</span><i style="background:' + rgba(rgb, 1) + '"></i>' +
            '<span class="tx"><span class="t1 ell" style="display:block">' + esc(e.title) + '</span>' +
            '<span class="t2 ell" style="display:block">' + esc(span(e) + (e.loc ? ' · ' + e.loc : '')) + '</span></span>' +
            (sl ? '<span class="soon">' + sl + '</span>' : '') + '</button>';
        }).join('');
        var alls = all.map(function (e) {
          var rgb = evRgb(e, h);
          return '<button class="ad" data-a="ev" data-v="' + esc(e.key) + '" style="' + eventStyle(rgb, 0.4) + '"><i style="background:' +
            rgba(rgb, 1) + '"></i><span class="ell">' + esc(e.title) + '</span><em>' + esc(span(e)) + '</em></button>';
        }).join('');
        return '<div class="panel side"><div class="dname">' + DOW_LONG[d.getDay()] + '</div><div class="dsub">' + sub + '</div>' +
          '<div class="hk-edge"><div class="list">' + alls + (rows || (alls ? '' : '<div class="empty">Nothing on this day.</div>')) + '</div></div>' +
          (writable(h).length ? '<button class="addday" data-a="addday">' + IC.plus + ' Add an Event on ' + DOW_LONG[d.getDay()] + '</button>' : '') +
          '</div>';
      }
      // ---- the time grid (week: 7 columns; day: 1)
      _grid(h, days, wide, isDay) {
        var PX = isDay ? 48 : 44, now = new Date(), self = this;
        this._px = PX;
        var n = days.length, gutter = 56, evs = this._evs, ppl = people().length > 0;
        var from = days[0], bs = bars(evs, from, n);
        var allH = Math.max(30, bs.lanes * 26 + 6);
        // (upright, a day or four: an hour's height so the house's hours -- calendar.hours -- fill the panel: its height less its
        // padding, the days' heads and the all-day row)
        var upDay = (isDay || n <= 4) && !wide && this._upright(), HR = hoursOf();
        if (upDay) { PX = Math.max(48, Math.floor(((this._h || 1500) - 22 - allH - (isDay ? 0 : 46)) / (HR[1] - HR[0]))); this._px = PX; }
        var heads = isDay ? '' : '<div class="cols" style="grid-template-columns:' + gutter + 'px repeat(' + n + ',minmax(0,1fr))"><div></div>' +
          days.map(function (d) {
            return '<button class="dh' + (sameDay(d, now) ? ' today' : '') + '" data-a="day" data-v="' + ymd(d) + '" aria-label="' +
              DOW_LONG[d.getDay()] + ', ' + MON[d.getMonth()] + ' ' + d.getDate() + '"><span>' + (wide || (n <= 4 && self._upright()) ? DOW[d.getDay()] : DOW[d.getDay()].charAt(0)) +
              '</span><b>' + d.getDate() + '</b></button>';
          }).join('') + '</div>';
        var alld = '<div class="alld" style="height:' + allH + 'px"><span class="lab">all-day</span>' + bs.list.map(function (b) {
          var rgb = evRgb(b.ev, h);
          return '<button class="bar1" data-a="ev" data-v="' + esc(b.ev.key) + '" style="top:' + (4 + b.lane * 26) + 'px;height:22px;line-height:22px;font-size:12px;left:calc(' +
            gutter + 'px + ' + b.a + ' * (100% - ' + gutter + 'px) / ' + n + ' + 3px);width:calc(' + (b.b - b.a + 1) + ' * (100% - ' + gutter + 'px) / ' + n +
            ' - 6px);' + eventStyle(rgb, 0.55) + '">' + esc(b.ev.title) + (isDay && b.ev.allDay ? '<span style="font-weight:500;margin-left:8px;opacity:0.85">' +
              esc(span(b.ev).replace('All day · ', '').replace('All day', '')) + '</span>' : '') + '</button>';
        }).join('') + '</div>';
        // (the hour's label gives way to the time now, where they would meet)
        var nowAt = days.some(function (d) { return sameDay(d, now); }) ? (now - day0(now)) / 3600000 * PX : -99;
        var hrs = '';
        for (var hr = 1; hr < 24; hr++) {
          hrs += '<div class="hr" style="top:' + (hr * PX) + 'px">' + (Math.abs(hr * PX - nowAt) < 14 ? '' : '<span>' + hourLabel(hr) + '</span>') + '</div>';
        }
        var first = 24;
        var cols = days.map(function (d) {
          var a = day0(d), b = addDays(a, 1), today = sameDay(d, now);
          var items = evs.filter(function (e) { return !e.allDay && (e.end - e.start) < DAY_MS && e.start < b && e.end > a; })
            .map(function (e) { return { ev: e, s: e.start < a ? a : e.start, e: e.end > b ? b : e.end }; });
          var slots = '';
          for (var h2 = 0; h2 < 24; h2++) slots += '<button class="slot" tabindex="-1" aria-hidden="true" data-a="slot" data-v="' + ymd(d) + 'T' + h2 + '" style="top:' + (h2 * PX) + 'px;height:' +
            PX + 'px"></button>';
          var blocks = lanes(items).map(function (it) {
            var top = (it.s - a) / 3600000 * PX, ht = Math.max(18, (it.e - it.s) / 3600000 * PX - 3);
            first = Math.min(first, (it.s - a) / 3600000);
            var rgb = evRgb(it.ev, h), past = it.ev.end <= now, w = 100 / it.cols;
            return '<button class="blk' + (past ? ' past' : '') + (self._sel === it.ev.key ? ' sel' : '') + '" data-a="ev" data-v="' + esc(it.ev.key) + '" style="top:' + (top + 1) +
              'px;height:' + ht + 'px;left:calc(' + (it.col * w) + '% + 3px);width:calc(' + w + '% - 6px);' + eventStyle(rgb, past ? 0.28 : 0.5) + edge(rgb) + '">' +
              (ppl ? '<span class="bav">' + whoOf(it.ev).slice(0, 3).map(function (p, i) { return avatar(p, 22, h, i > 0); }).join('') + '</span>' : '') +
              '<div class="t1 ell">' + glyphOf(it.ev, 15) + esc(it.ev.title) + '</div>' + (ht > 30 ? '<div class="t2 ell">' + esc(span(it.ev) + (isDay && it.ev.loc ? ' · ' + it.ev.loc : '')) +
              '</div>' : '') +
                '</button>';
          }).join('');
          return '<div class="dcol' + (today && !isDay ? ' today' : '') + '">' + slots + blocks + '</div>';
        }).join('');
        var nowIdx = -1;
        days.forEach(function (d, i) { if (sameDay(d, now)) nowIdx = i; });
        var nowTop = (now - day0(now)) / 3600000 * PX;
        var nowLine = nowIdx < 0 ? '' : '<div class="now" style="top:' + nowTop + 'px;left:calc(' + gutter + 'px + ' + nowIdx + ' * (100% - ' + gutter + 'px) / ' + n +
          ');width:calc((100% - ' + gutter + 'px) / ' + n + ')"></div><div class="nowl" style="top:' + (nowTop - 8) + 'px">' + time(now).replace(' AM', '').replace(' PM', '') + '</div>';
        // first look: the hour before now (today shown) or before the first event, else 7 AM
        this._scrollTo = upDay ? Math.max(0, Math.min(HR[0], first < 24 ? Math.floor(first) : HR[0]))
          : Math.max(0, Math.floor(nowIdx >= 0 ? (now - day0(now)) / 3600000 - 2 : first < 24 ? first - 1 : 7));
        // (the hours are a grid under their heading's rule, as iPad Calendar's:
        // no fades at its ends -- the user, 2026-10-17)
        return heads + alld + '<div class="tl"><div class="hrs" style="height:' + (24 * PX) + 'px">' + hrs +
          '<div class="days" style="left:' + gutter + 'px;grid-template-columns:repeat(' + n + ',minmax(0,1fr))">' + cols + '</div>' + nowLine + '</div></div>';
      }
      _week(h, wide) {
        var a = weekStart(this._day), days = [];
        for (var i = 0; i < 7; i++) days.push(addDays(a, i));
        if (!wide && this._upright()) {
          var HS = window.hkSettings, style = HS && HS.get ? HS.get('calendar.week_style') : 'columns';
          return '<div class="body">' + (style === 'rows' ? this._weekRows(h, days) : this._weekCols(h, days)) + '</div>';
        }
        if (!wide) return '<div class="body">' + this._weekList(h, days) + '</div>';
        return '<div class="body"><div class="panel tg">' + this._grid(h, days, wide, false) + '</div></div>';
      }
      // A WEEK ON A PHONE: day by day, as a list
      _weekList(h, days) {
        var now = new Date(), self = this;
        var out = days.map(function (d) {
          var evs = onDay(self._evs, d);
          return '<div class="dayh' + (sameDay(d, now) ? ' today' : '') + '">' + DOW_LONG[d.getDay()].toUpperCase() + ' · ' + MON3[d.getMonth()].toUpperCase() + ' ' + d.getDate() + '</div>' +
            (evs.length ? evs.map(function (e) {
              var rgb = evRgb(e, h);
              return '<button class="ev' + (e.end <= now ? ' past' : '') + '" data-a="ev" data-v="' + esc(e.key) + '"><span class="tm">' +
                (e.allDay ? 'All day' : time(e.start < day0(d) ? day0(d) : e.start)) + '</span><i style="background:' + rgba(rgb, 1) + '"></i><span class="tx">' +
                '<span class="t1 ell" style="display:block">' + esc(e.title) + '</span>' + (e.loc ? '<span class="t2 ell" style="display:block">' + esc(e.loc) + '</span>' : '') + '</span></button>';
            }).join('') : '<div class="empty" style="padding:8px 0">Nothing.</div>');
        }).join('');
        return '<div class="panel wlp"><div class="hk-edge"><div class="wl">' + out + '</div></div></div>';
      }
      // A WEEK ON AN UPRIGHT TABLET: seven day rows (the .wrows CSS above); a day's events as many as its row holds, in two
      // columns read down, the rest counted -- all-day first, as the day's list has them
      _weekRows(h, days) {
        var now = new Date(), self = this;
        var rowH = ((this._h || 1500) - 6 * UPW.gap) / 7, lines = Math.max(1, Math.floor((rowH - 2 * UPW.pad) / UPW.line)), cap = 2 * lines;
        return '<div class="wrows">' + days.map(function (d, i) {
          var a = day0(d), b = addDays(a, 1), evs = onDay(self._evs, d), today = sameDay(d, now);
          var whole = function (e) { return e.allDay || (e.start <= a && e.end >= b); };
          evs = evs.filter(whole).concat(evs.filter(function (e) { return !whole(e); }));
          var shown = evs.length > cap ? cap - 1 : evs.length;
          var items = evs.slice(0, shown).map(function (e) {
            var rgb = evRgb(e, h), past = e.end <= now ? ' past' : '';
            if (whole(e)) {
              return '<button class="wa' + past + '" data-a="ev" data-v="' + esc(e.key) + '" style="' + eventStyle(rgb, 0.4) + '"><i style="background:' + rgba(rgb, 1) +
                '"></i><span class="ell">' + esc(e.title) + '</span></button>';
            }
            return '<button class="we' + past + '" data-a="ev" data-v="' + esc(e.key) + '"><span class="tm">' + (e.start < a ? 'Until ' + time(e.end) : time(e.start)) +
              '</span><i style="background:' + rgba(rgb, 1) + '"></i><span class="t1 ell">' + esc(e.title) + '</span></button>';
          }).join('') + (evs.length > shown ? '<span class="wmore">+' + (evs.length - shown) + ' more</span>' : '');
          // (the month beside the weekday on the week's first day and a month's first)
          var lab = DOW[d.getDay()] + (i === 0 || d.getDate() === 1 ? ' · ' + MON3[d.getMonth()].toUpperCase() : '');
          return '<div class="panel wrow' + (today ? ' today' : '') + '"><button class="wd" data-a="day" data-v="' + ymd(d) + '" aria-label="' + DOW_LONG[d.getDay()] + ', ' +
            MON[d.getMonth()] + ' ' + d.getDate() + (evs.length ? ', ' + evs.length + (evs.length === 1 ? ' event' : ' events') : '') + '"><span>' + lab + '</span><b>' +
            d.getDate() + '</b></button><div class="wev" style="grid-template-rows:repeat(' + lines + ',' + UPW.line + 'px)">' +
            (items || '<span class="wnone">Nothing scheduled</span>') + '</div></div>';
        }).join('') + '</div>';
      }
      // THE UPRIGHT HEADER (2026-11-29, the mockups): what the page shows and its span, the time and the weather (the house's:
      // hkSettings.weatherId / nowTemp, the header's glyph); a chip for each person -- a tap shows theirs alone, again all -- and
      // the nearest countdown
      _head(h) {
        var HS = window.hkSettings, HH = window.hkHeader, now = new Date(), v = this._view, d = this._day, self = this, nm, lab;
        if (v === 'month') { nm = MON[d.getMonth()] + ' ' + d.getFullYear(); lab = d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear() ? 'THIS MONTH' : 'MONTH'; }
        else if (v === 'week' || v === 'days') {
          var a = v === 'week' ? weekStart(d) : day0(d), b = addDays(a, v === 'week' ? 6 : 3);
          nm = MON3[a.getMonth()] + ' ' + a.getDate() + ' – ' + (a.getMonth() === b.getMonth() ? '' : MON3[b.getMonth()] + ' ') + b.getDate();
          lab = v === 'days' ? (sameDay(a, now) ? 'NEXT FOUR DAYS' : 'FOUR DAYS') : sameDay(a, weekStart(now)) ? 'THIS WEEK' : 'WEEK';
        } else { nm = DOW_LONG[d.getDay()] + ', ' + MON[d.getMonth()] + ' ' + d.getDate(); lab = sameDay(d, now) ? 'TODAY' : sameDay(d, addDays(day0(now), 1)) ? 'TOMORROW' : 'DAY'; }
        var t = time(now).split(' '), wid = HS && HS.weatherId ? HS.weatherId(h.states) : null, w = wid && h.states[wid], wx = '';
        if (w) {
          var tmp = HS.nowTemp ? HS.nowTemp(h.states, wid) : null, night = !!(HH && HH.isNight && HH.isNight(h.states));
          wx = '<div class="wx">' + (HH && HH.wxSvg ? HH.wxSvg(w.state, 30, { night: night }) : '') + (tmp != null ? '<span>' + Math.round(tmp) + '°</span>' : '') +
            '<i>' + esc(HH && HH.conditionName ? HH.conditionName(w.state) : w.state) + '</i></div>';
        }
        var ps = people(), r = this._range(), chips = '';
        if (ps.length) {
          var inRange = this._evs.filter(function (e) { return e.end > r.from && e.start < r.to; });
          chips = '<button class="ch all" data-a="who" data-v="" aria-pressed="' + !this._who + '">Everyone</button>' + ps.map(function (p) {
            var n = inRange.filter(function (e) { return whoOf(e).some(function (q) { return q.id === p.id; }); }).length;
            return '<button class="ch" data-a="who" data-v="' + esc(p.id) + '" aria-pressed="' + (self._who === p.id) + '">' + avatar(p, 32, h) + esc(p.name) + '<em>' + n + '</em></button>';
          }).join('');
        }
        var cd = (this._cd || [])[0];
        if (cd) chips += '<div class="cd">' + esc(cd.title) + '<em>' + (cd.days === 0 ? 'Today' : cd.days === 1 ? 'Tomorrow' : cd.days + ' days') + '</em></div>';
        return '<div class="uhd"><div class="r1"><div><div class="lb">' + lab + '</div><div class="nm">' + esc(nm) + '</div></div>' +
          '<div style="display:flex;align-items:center;gap:20px"><div class="ck">' + esc(t[0]) + (t[1] ? '<span>' + esc(t[1]) + '</span>' : '') + '</div>' + wx + '</div></div>' +
          (chips ? '<div class="chs">' + chips + '</div>' : '') + '</div>';
      }
      // THE COUNTDOWNS (calendar.countdowns): events up to `days` ahead whose titles have one of its words, nearest first -- read
      // with the page's events, again once an hour
      _cdFetch(h, ids) {
        var HS = window.hkSettings, cfg = HS && HS.get ? HS.get('calendar.countdowns') : null, words = (cfg && cfg.words) || [], self = this;
        // (the words kept off the main calendar keep their events out of its strip too: the owner's "Chores - Pack for ... Trip", a
        // chore with a countdown word, stood over the week with Chores off the main calendar, 2026-11-29)
        var off = HS && HS.get ? JSON.stringify(HS.get('calendar.off_main') || []) : '';
        var key = ids.join(',') + '|' + JSON.stringify(cfg) + '|' + Math.floor(Date.now() / 3600000) + '|' + store.ver + '|' + off;
        // (read only where it is shown: the upright header)
        if (!words.length || key === this._cdKey || this._wide() || !this._upright()) return;
        this._cdKey = key;
        var t0 = day0(new Date());
        load(h, ids, t0, addDays(t0, (cfg && cfg.days) || 120)).then(function (got) {
          if (self._cdKey !== key) return;
          var seen = {};
          self._cd = got.evs.filter(function (e) {
            if (HS && HS.onMain && !HS.onMain(e.title)) return false;
            var t = String(e.title || '').toLowerCase();
            return words.some(function (w) { var x = String(w).toLowerCase(); return x && t.indexOf(x) >= 0; });
          }).filter(function (e) { var k = e.uid || e.title; if (seen[k]) return false; seen[k] = 1; return true; })
            .map(function (e) { return { title: e.title, days: Math.round((day0(e.start) - t0) / DAY_MS), ev: e }; })
            .filter(function (c) { return c.days >= 0; }).sort(function (a, b) { return a.days - b.days; });
          self._cdN = (self._cdN || 0) + 1;
          self.redraw();
        });
      }
      // THE WEEK IN COLUMNS (the CSS's .wcs): the days two rows of four, the eighth Next Week; as many cards as a day's column holds,
      // the rest counted ("+2 more", which opens the day) -- drawn as many as its smallest cards (56 px) would fill, and _fitCols
      // keeps those that do fit, once they are drawn
      _weekCols(h, days) {
        var now = new Date(), self = this, rowH = ((this._h || 1500) - 12) / 2, cap = Math.max(1, Math.floor((rowH - 28 - 52 - 8 - 52 - 8) / 56));
        var cells = days.map(function (d) {
          var evs = onDay(self._evs, d), today = sameDay(d, now), a = day0(d), b = addDays(a, 1), n = evs.length > cap ? cap - 1 : evs.length;
          var cards = evs.slice(0, n).map(function (e) {
            var who = whoOf(e), rgb = evRgb(e, h), whole = e.allDay || (e.start <= a && e.end >= b);
            return '<button class="wce' + (e.end <= now ? ' past' : '') + '" data-a="ev" data-v="' + esc(e.key) + '" style="background:' + rgba(rgb, 0.30) + '"><span class="t"><b>' + glyphOf(e, 17) +
              esc(e.title) + '</b><span>' + who.slice(0, 3).map(function (p, i) { return avatar(p, 26, h, i > 0); }).join('') + '</span></span><i>' +
              esc(whole ? 'All day' : e.start < a ? 'Until ' + time(e.end) : span(e)) + '</i></button>';
          }).join('');
          var lbl = DOW_LONG[d.getDay()] + ', ' + MON[d.getMonth()] + ' ' + d.getDate();
          return '<div class="panel wcd' + (today ? ' today' : '') + '" data-n="' + evs.length + '"><button class="dh2" data-a="day" data-v="' + ymd(d) + '" aria-label="' + esc(lbl) +
            '"><span class="dn">' + d.getDate() +
            '</span><span class="dw"><b>' + DOW[d.getDay()] + '</b><i>' + (evs.length ? evs.length + (evs.length === 1 ? ' event' : ' events') : 'Nothing yet') + '</i></span></button>' + cards +
            (evs.length ? '<button class="mo" data-a="day" data-v="' + ymd(d) + '"' + (evs.length > n ? '' : ' style="display:none"') + '>+' + (evs.length - n) + ' more</button>' : '') +
            (writable(h).length ? '<button class="ad2" data-a="addon" data-v="' + ymd(d) + '" aria-label="Add an event on ' + esc(lbl) + '">' + IC.plus + ' Add</button>' : '') + '</div>';
        }).join('');
        // the week after: its first events, each with its day
        var nx = addDays(days[0], 7), nxEnd = addDays(nx, 7), later = this._evs.filter(function (e) { return e.start >= nx && e.start < nxEnd; })
          .sort(function (x, y) { return x.start - y.start; });
        var items = later.slice(0, 6).map(function (e) {
          return '<button class="it" data-a="ev" data-v="' + esc(e.key) + '"><u style="background:' + rgba(evRgb(e, h), 1) + '"></u><span><b>' + esc(e.title) + '</b><i>' +
            esc(DOW_LONG[e.start.getDay()].slice(0, 3) + ' ' + e.start.getDate() + ' · ' + (e.allDay ? 'All day' : time(e.start))) + '</i></span></button>';
        }).join('');
        var b2 = addDays(nx, 6);
        return '<div class="wcs">' + cells + '<div class="panel wnx"><h3>Next Week</h3><div class="sub">' + esc(MON3[nx.getMonth()] + ' ' + nx.getDate() + ' – ' +
          (nx.getMonth() === b2.getMonth() ? '' : MON3[b2.getMonth()] + ' ') + b2.getDate() + ' · ' + later.length + (later.length === 1 ? ' event' : ' events')) + '</div>' +
          (items || '<div class="empty" style="padding:0">Nothing yet.</div>') + '</div></div>';
      }
      // FOUR DAYS (2026-11-29, the mockups' third): the time grid from the chosen day on, four columns
      _daysView(h, wide) {
        var days = [];
        for (var i = 0; i < 4; i++) days.push(addDays(this._day, i));
        return '<div class="body"><div class="panel tg">' + this._grid(h, days, wide, false) + '</div></div>';
      }
      // THE PEOPLE VIEW (the CSS's .pvh): the chosen day, a column a person and Everyone's last; the hours the house's (hoursOf),
      // filling the page upright
      _peopleView(h, wide) {
        var d = this._day, a = day0(d), b = addDays(a, 1), now = new Date(), self = this, HR = hoursOf();
        var cols = people().map(function (p) { return { p: p, keep: function (e) { return whoOf(e).some(function (q) { return q.id === p.id; }); } }; });
        cols.push({ p: { id: 'everyone', name: 'Everyone' }, keep: function (e) { return !whoOf(e).length; } });
        var tpl = 'grid-template-columns:56px repeat(' + cols.length + ',minmax(0,1fr))', mine = onDay(this._evs, d);
        var whole = function (e) { return e.allDay || (e.start <= a && e.end >= b) || (e.end - e.start) >= DAY_MS; };
        var heads = cols.map(function (c) {
          var evs = mine.filter(c.keep).filter(function (e) { return !whole(e); }), cur = evs.filter(function (e) { return e.start <= now && e.end > now; })[0];
          var nxt = evs.filter(function (e) { return e.start > now; })[0], mins = nxt ? Math.round((nxt.start - now) / 60000) : 0, st;
          if (!sameDay(d, now)) st = evs.length ? evs.length + (evs.length === 1 ? ' event' : ' events') : 'Free';
          else st = cur ? cur.title + ' now' : nxt ? (mins < 60 ? nxt.title + ' in ' + mins + ' min' : nxt.title + ' at ' + time(nxt.start)) : 'Free the rest of today';
          var pic = c.p.id === 'everyone' ? '<span class="av" style="width:72px;height:72px;background:' + window.hkCards.v('key-strong') + '" aria-hidden="true">' + IC.home + '</span>'
            : avatar(c.p, 72, h);
          return '<button class="ph" data-a="who" data-v="' + esc(c.p.id) + '" aria-pressed="' + (!self._who || self._who === c.p.id) + '">' + pic + '<b>' + esc(c.p.name) + '</b><i>' +
            esc(st) + '</i></button>';
        }).join('');
        var alls = cols.map(function (c) {
          return '<div class="c">' + mine.filter(c.keep).filter(whole).map(function (e) {
            return '<button data-a="ev" data-v="' + esc(e.key) + '" style="' + eventStyle(evRgb(e, h), 0.55) + '">' + esc(e.title) + '</button>';
          }).join('') + '</div>';
        }).join('');
        var headH = 120, allH = 46, PX = !wide && this._upright() ? Math.max(48, Math.floor(((this._h || 1500) - 22 - headH - allH) / (HR[1] - HR[0]))) : 52;
        this._px = PX;
        var hrs = '', nowAt = sameDay(d, now) ? (now - a) / 3600000 * PX : -99;
        for (var hr = 1; hr < 24; hr++) hrs += '<div class="hr" style="top:' + (hr * PX) + 'px">' + (Math.abs(hr * PX - nowAt) < 14 ? '' : '<span>' + hourLabel(hr) + '</span>') + '</div>';
        var first = 24;
        var body = cols.map(function (c) {
          var items = mine.filter(c.keep).filter(function (e) { return !whole(e); }).map(function (e) { return { ev: e, s: e.start < a ? a : e.start, e: e.end > b ? b : e.end }; });
          return '<div class="dcol">' + lanes(items).map(function (it) {
            var top = (it.s - a) / 3600000 * PX, ht = Math.max(18, (it.e - it.s) / 3600000 * PX - 3), rgb = evRgb(it.ev, h), past = it.ev.end <= now, w = 100 / it.cols;
            first = Math.min(first, (it.s - a) / 3600000);
            return '<button class="blk' + (past ? ' past' : '') + '" data-a="ev" data-v="' + esc(it.ev.key) + '" style="top:' + (top + 1) + 'px;height:' + ht + 'px;left:calc(' + (it.col * w) +
              '% + 3px);width:calc(' + w + '% - 6px);' + eventStyle(rgb, past ? 0.28 : 0.5) + edge(rgb) + '"><div class="t1 ell">' + glyphOf(it.ev, 15) + esc(it.ev.title) + '</div>' +
              (ht > 30 ? '<div class="t2 ell">' + esc(span(it.ev)) + '</div>' : '') + '</button>';
          }).join('') + '</div>';
        }).join('');
        this._scrollTo = Math.max(0, Math.min(HR[0], first < 24 ? Math.floor(first) : HR[0]));
        var nowLine = nowAt < 0 ? '' : '<div class="now" style="top:' + nowAt + 'px;left:56px;right:0"></div><div class="nowl" style="top:' + (nowAt - 8) + 'px">' +
          time(now).replace(' AM', '').replace(' PM', '') + '</div>';
        return '<div class="body"><div class="panel tg dayv pv"><div class="pvh" style="' + tpl + '"><div></div>' + heads + '</div><div class="pva" style="' + tpl + '">' +
          '<span class="lab">all-day</span>' +
          alls + '</div><div class="tl"><div class="hrs" style="height:' + (24 * PX) + 'px">' + hrs + '<div class="days" style="left:56px;grid-template-columns:repeat(' + cols.length +
          ',minmax(0,1fr))">' + body + '</div>' + nowLine + '</div></div></div></div>';
      }
      _dayView(h, wide) {
        var d = this._day;
        var grid = '<div class="panel tg dayv">' + this._grid(h, [d], wide, true) + '</div>';
        if (!wide) return '<div class="body">' + grid + '</div>';
        return '<div class="body">' + grid + '<div class="rcol">' + this._mini(h) + this._detail(h) + '</div></div>';
      }
      // THE LITTLE MONTH beside the day: any day in a tap, a dot where there
      // are events
      _mini(h) {
        var d = this._day, from = weekStart(new Date(d.getFullYear(), d.getMonth(), 1)), now = new Date(), evs = this._evs;
        var cells = dows(['S', 'M', 'T', 'W', 'T', 'F', 'S']).map(function (x) { return '<div class="w">' + x + '</div>'; }).join('');
        var last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
        var n = Math.ceil((Math.round((day0(last) - from) / DAY_MS) + 1) / 7) * 7;
        for (var i = 0; i < n; i++) {
          var x = addDays(from, i), mine = ownDay(evs, x);
          var dot = mine.length ? rgba(evRgb(mine[0], h), 1) : 'transparent';
          cells += '<button class="md' + (x.getMonth() !== d.getMonth() ? ' out' : '') + (sameDay(x, now) ? ' today' : '') + (sameDay(x, d) ? ' sel' : '') +
            '" data-a="mini" data-v="' + ymd(x) + '" aria-label="' + MON[x.getMonth()] + ' ' + x.getDate() + '"><b>' + x.getDate() + '</b><i style="background:' + dot + '"></i></button>';
        }
        return '<div class="panel mini"><div class="mh"><b>' + MON[d.getMonth()] + ' ' + d.getFullYear() + '</b>' +
          '<button data-a="minip" aria-label="Previous month">' + IC.left + '</button><button data-a="minin" aria-label="Next month">' + IC.right + '</button></div>' +
          '<div class="mgr">' + cells + '</div></div>';
      }
      // THE CHOSEN EVENT (day view): tap one in the hours
      _detail(h) {
        var now = new Date(), d = this._day, ev = this._sel ? this._find(this._sel) : null;
        if (!ev) {
          // nothing chosen: the next one today, else the day's first
          var evs = onDay(this._evs, d);
          ev = evs.filter(function (e) { return !e.allDay && e.end > now; })[0] || evs.filter(function (e) { return !e.allDay; })[0] || null;
          if (ev) this._sel = ev.key;
        }
        if (!ev) {
          var anyAll = onDay(this._evs, d).length > 0;
          return '<div class="panel det"><div class="none">' + (anyAll ? 'Only all-day events on this day.' : 'Nothing on this day.') +
            (writable(h).length ? ' Tap an hour to add an event.' : '') + '</div></div>';
        }
        var rgb = evRgb(ev, h), sl = soon(ev, now);
        var when = (sameDay(ev.start, now) ? 'Today, ' : DOW_LONG[ev.start.getDay()] + ', ') + span(ev);
        var ed = can(h, ev.cal, 'update') && ev.uid, rm = can(h, ev.cal, 'delete') && ev.uid;
        return '<div class="panel det"><div class="c"><i style="background:' + rgba(rgb, 1) + '"></i>' + esc(calName(h, ev.cal)) +
          (sl ? '<span class="soon" style="margin-left:auto">' + sl + '</span>' : '') + '</div>' +
          '<h3>' + esc(ev.title) + '</h3>' +
          '<div class="ln">' + IC.clock + '<span>' + esc(when) + '</span></div>' +
          (ev.rrule ? '<div class="ln">' + IC.repeat + '<span>' + esc(repeatLabel(ev.rrule)) + '</span></div>' : '') +
          (ev.loc ? '<div class="ln">' + IC.pin + '<span>' + esc(ev.loc) + '</span></div>' : '') +
          (ev.desc ? '<div class="ln" style="color:' + window.hkCards.v('ink-2') + '">' + IC.notes + '<span class="note">' + esc(ev.desc) + '</span></div>' : '') +
          (ed || rm ? '<div class="acts">' + (ed ? '<button class="ed" data-a="edit">Edit</button>' : '') + (rm ? '<button class="rm" data-a="del">Delete</button>' : '') + '</div>' : '') +
          '</div>';
      }
    }

    // what the shell and the later parts use of this one
    K.HkCalendarCard = HkCalendarCard;
  };
})();
