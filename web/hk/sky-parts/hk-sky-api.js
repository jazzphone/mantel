// hk-sky-api.js - watching, the focus pause and what moves.
//
// PART OF THE LIVE SKY (hk-sky.js). Not a card and not run on its own: it registers one
// function, which hk-sky.js calls with the shared kit K once every part has loaded (the
// order is its PARTS list). What this file uses from the shell or from an earlier file it takes
// from K at the top; what the shell or a later file uses of it, it hands back at the bottom.
// @ts-check
(function () {
  'use strict';
  (window.hkSkyParts = window.hkSkyParts || {})['hk-sky-api'] = function (K) {
    var ST = K.ST;

    function watch() {
      if (ST.watching) return;
      ST.watching = true;
      document.addEventListener('visibilitychange', applyHidden);
    }
    // ASLEEP = the tablet's screensaver switch is on, OR HK Frontend's own
    // screensaver is showing (hk-saver.js) -- a screen with no switch (no
    // Tablet Room) still pauses behind its photos.
    //
    // THE SCREEN'S OWN PHOTO SWITCH IS HK-SAVER'S TO READ (2026-10-09). When the
    // sleep entity is the switch hk-saver follows, the sky is asleep only while
    // the photos are actually showing. The house's sleep turns that switch on
    // and puts the kiosk's Black screensaver up; the photos are not shown under
    // the black (hk-saver), yet the sky went .hidden there -- its layers let go
    // -- and took them all back as the wake turned the switch off: the bottom
    // of the scenery vanished for three frames, every scripted wake
    // (screen-recorded on the Loft: a direct wake that left the switch on never
    // did it; turning the switch off made it every time).
    function sleeping() {
      var S = window.hkSaver, running = !!(S && S.running && S.running());
      var c = S && S.config && S.config();
      if (c && c.entity && c.entity === ST.sleepEntity) return running;
      return ST.asleep || running;
    }
    var FOCUS_DEVICE = (function () {
      try { return !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches); } catch (e) { return false; }
    })();
    function focusPause() {
      var S = window.hkSettings, look = null;
      try { look = S && S.skyLook ? S.skyLook() : null; } catch (e) { look = null; }
      return !look || look.focusPause !== false;
    }
    function focusCheck() {
      var u = FOCUS_DEVICE && focusPause() && typeof document.hasFocus === 'function' && !document.hasFocus();
      if (u === ST.unfocused) return;
      ST.unfocused = u;
      applyHidden();
    }
    // WHAT MOVES ACROSS THE SCENE, by the animation that carries it: what
    // flies, falls, bursts, wanders, flashes -- bats, the witch and the
    // sleigh, geese, falling leaves and petals, flakes, fireworks and
    // confetti, meteors, lightning, fireflies, the glints. A still picture of
    // the sky (hk-skyshot.js, the Pre-rendered blur) leaves these out: frozen,
    // each would be a smudge where nothing is a moment later. What drifts
    // slowly stays in (the clouds, the fog's wisps, the aurora), and so do the
    // rain and snow decks (hk-fall): blurred, a veil, which they are live too.
    // Names here are prefixes (the flights' are made per speed: near-flock-x…).
    var MOVERS = ['hk-spfly', 'hk-spfall', 'hk-xfall', 'hk-spburst', 'near-swirl', 'hk-bolt', 'near-confetti',
                  'hk-meteor', 'near-glow', 'near-glint', 'hk-ffwander', 'hk-witchfly', 'hk-sleigh', 'hk-batfly',
                  'near-flock', 'hk-leaffall', 'hk-leaftumble', 'near-petal', 'near-geese',
                  // a motion theme's meteors (2026-10-31, hk-wallpapers.js)
                  'hk-wt-meteor'];
    // WHAT DRIFTS ACROSS THE SKY while staying in its picture: the clouds, the fog's wisps, the moon's mist, the
    // aurora -- and a moving wallpaper (hk-wall-*, a motion theme's hk-wt-* layers; its meteors are MOVERS), the only
    // drift a wallpaper's `static` page has (2026-11-07: the glass kept its first picture 30 s). A pre-rendered blur
    // (hk-glass.js) paints its picture again every couple of seconds while any of these runs -- the pills over a cloud
    // lag it otherwise (the user, 2026-10-11). Not what loops in place, nor a wallpaper's loop quicker than 4 s (a
    // candle's flicker, a twinkle, the rain and snow decks): a picture at a random moment of it would make glass pulse.
    var DRIFTS = ['hk-rc', 'hk-drift', 'hk-fwisp', 'near-wisp', 'near-aurora'], WALLS = ['hk-wall-', 'hk-wt-sway', 'hk-wt-loop', 'hk-wt-tile'];
    function drifting() {
      var el = ST.mounted && ST.mounted.isConnected ? ST.mounted : null;
      // (paused -- not on screen, the window not in focus, the kiosk's black -- is not drifting: nothing to follow)
      if (!el || !el.getAnimations || /(^|\s)(noanim|hidden|held)(\s|$)/.test(el.className)) return false;
      var still = /(^|\s)static(\s|$)/.test(el.className), list, j, d;
      try { list = el.getAnimations({ subtree: true }); } catch (e) { return false; }
      for (var i = 0; i < list.length; i++) {
        var an = list[i], nm = String(an.animationName || '');
        // (a drawn wallpaper's own motion is paused and stepped by a timer: hk-sky-static.js wallStep)
        if (!nm || (an.playState !== 'running' && !(an.playState === 'paused' && nm === 'hk-wall-p' && ST.wallSteps))) continue;
        try { d = +an.effect.getTiming().duration || 0; } catch (e) { d = 0; }
        for (j = 0; j < WALLS.length; j++) if (nm.indexOf(WALLS[j]) === 0 && d >= 4000) return true;
        for (j = 0; !still && j < DRIFTS.length; j++) if (nm.indexOf(DRIFTS[j]) === 0) return true;
      }
      return false;
    }
    function moves(cs) {
      var names = String(cs && cs.animationName || '').split(',');
      for (var i = 0; i < names.length; i++) {
        var nm = names[i].trim();
        for (var j = 0; j < MOVERS.length; j++) if (nm.indexOf(MOVERS[j]) === 0) return true;
      }
      return false;
    }
    // ...and whether they are still on their way: wanted, but the manifest or
    // the ceiling's art not in yet
    function cloudsPending(el) {
      var l = el && el.querySelector ? el.querySelector('.rcl') : null;
      if (!l || !l._rcOn || ST.RC_FAILED) return false;
      if (!ST.RC_MAN) return true;
      var cvs = l.querySelectorAll('canvas');
      for (var i = 0; i < cvs.length; i++) if (cvs[i].__src && !cvs[i].__drawn) return true;
      return false;
    }
    // COVERED (2026-11-22, the owner: the Pages screen "should stop the animations when it blurs the background"): a page
    // that lays a blur over the whole sky (the Pages screen, resolve's `covered`) holds the sky, as the kiosk's black does
    // -- its layers kept, so a page out from under it moves again on its next frame. A sky moving under a blur re-blurs
    // the whole window every frame for a picture nobody can make out. The sky's alone: the cards are not asleep.
    function applyHidden() {
      var hid = document.hidden || sleeping(), still = ST.ksDark || ST.unfocused || ST.covered, z = sleeping() || ST.ksDark || ST.unfocused;
      if (ST.mounted) {
        ST.mounted.classList.toggle('hidden', hid);
        ST.mounted.classList.toggle('held', !hid && still);
      }
      // ...and tell the cards, which pause their own animations behind the
      // screensaver and the kiosk's black too (hk-base.js, hk-asleep). Only on
      // a change.
      if (!!window.__hkAsleep !== z) {
        window.__hkAsleep = z;
        try { window.dispatchEvent(new Event('hk-asleep')); } catch (e) { /* no window events: nothing to tell */ }
      }
      clockKick();
    }

    // ------------------------------------------------------------------------------------------- THE SKY'S ONE CLOCK
    // A FRAME ONLY WHEN THE PICTURE HAS MOVED (2026-12-09, measured in Chromium over Sky Lab's scenes): Chromium draws
    // and composes the whole page again every frame while any animation runs, ~70 a second, and on a wall tablet each
    // of those frames costs the same whatever moved (~85 ms of CPU on the slowest, Slow-tablets.md). A cloud crosses
    // at ~5 px a second, so 55 of every 60 of those frames moved nothing a person could see. Here every animation in a
    // sky (the page's, and each screensaver or card scene, clockWatch) stays where CSS put it but at playbackRate 0 --
    // still 'running' to everything that asks (drifting, Show Me Now, the screensaver's re-aim, hk-skyshot, the fades
    // hk-sky-static waits for), still paused by the sky's own rules (.held, .hidden, .static's clouds), drawing no
    // frame -- and its time is set from this clock, from its own start, when it has moved about a pixel (TICK_PX) or its
    // opacity a step a person sees (OP_STEP, coarser on a small sprite). Its keyframes say when (clockDue): a pixel's
    // worth of the segment it is in, or the segment's end if nothing in it changes (a twinkle waiting, a bird out of
    // sight). Steps fall on a shared beat (TICK ms, each animation's pace a power of two of it: clockPace), so the many
    // land in one frame. Measured, frames a second (Chromium, 1280 x 800): a partly cloudy day 70 -> 10, a clear night
    // 70 -> 10, overcast 72 -> 5, fog 72 -> 10; snow, a fall day, Christmas, a summer night and the Fourth 70 -> 16-20.
    // ANYTHING QUICKER THAN FAST_PX a step (the rain, a flock or a bat crossing in sight) would be seen to jump: the
    // whole sky then runs as before, every frame (the frames are made anyway), and is looked at again every RELOOK ms.
    // CHROMIUM ONLY: WebKit (iPads, HomeViews) goes on ticking an animation at playbackRate 0 (Playwright's, 2026-12-09:
    // the same CPU as running), and pausing it takes it from the sky's own CSS rules -- there it stays as it was.
    // Not on a page whose sky the tablet app draws (hk-sky-handover.js reads each animation's rate: K.handing), not a
    // Flat ground's falling things (hk-sky-surprises-more.js fxStep's), not a drawn wallpaper's number (wallStep's).
    var CLOCK_ON = (function () {
      try { var ua = String(navigator.userAgent || ''); return /\b(Headless)?Chrome\/\d/.test(ua) && !/\b(CriOS|EdgiOS|FxiOS)\//.test(ua); }
      catch (e) { return false; }
    })();
    var TICK = 50, TOP = 5, TICK_PX = 1, FAST_PX = 4, OP_STEP = 0.02, RELOOK = 500;
    var clk = { roots: /** @type {any[]} */ ([]), timer: 0, live: false, looked: 0, ticks: 0, steps: 0 };
    var CLK_META = { offset: 1, computedOffset: 1, easing: 1, composite: 1 };
    // a sky to keep time for besides the page's own (ST.mounted, always): the screensaver's and a card's scenes
    function clockWatch(root) {
      if (!CLOCK_ON || !root) return;
      var have = clk.roots.some(function (r) { return (r.deref ? r.deref() : r) === root; });
      if (!have) clk.roots.push(typeof WeakRef === 'function' ? new WeakRef(root) : root);
      clockKick();
    }
    function clockKick() {
      if (CLOCK_ON && !clk.timer) clk.timer = setTimeout(clockTick, 0);
    }
    // each sky's root, and whether it is the page's handed to the tablet app
    function clockRoots() {
      var out = [], page = ST.mounted, handing = !!(K.handing && K.handing());
      clk.roots = clk.roots.filter(function (r) { return !!(r.deref ? r.deref() : r); });
      var all = clk.roots.map(function (r) { return r.deref ? r.deref() : r; });
      if (page && all.indexOf(page) < 0) all.push(page);
      all.forEach(function (r) {
        if (!r.isConnected) return;
        if (r === page && handing) { clockLetGo(r); return; }
        if (!r._hkClockEar) {
          // a new animation is told the moment it starts, not at the next step
          r._hkClockEar = true;
          r.addEventListener('animationstart', clockKick);
          r.addEventListener('transitionrun', clockKick);
        }
        out.push(r);
      });
      return out;
    }
    // back to the browser, at the time the clock had reached
    function clockLetGo(root) {
      var now = performance.now();
      (root.getAnimations ? root.getAnimations({ subtree: true }) : []).forEach(function (an) {
        var a = /** @type {any} */ (an);
        if (a._hkClk === undefined) return;
        if (a.playbackRate === 0 && a.playState === 'running') a.currentTime = now - a._hkClk;
        a.playbackRate = 1;
        a._hkClk = undefined;
      });
    }
    // where a transform puts a box's corners (around its center, as CSS turns and scales it)
    function clockAffine(str, w, h) {
      var m = [1, 0, 0, 1, 0, 0], ops = K.transformOps ? K.transformOps(str, w, h) : null;
      if (!ops) return null;
      ops.forEach(function (o) {
        var n = o[0] === 't' ? [1, 0, 0, 1, o[1], o[2]] : o[0] === 's' ? [o[1], 0, 0, o[2], 0, 0]
          : o[0] === 'r' ? [Math.cos(o[1] * Math.PI / 180), Math.sin(o[1] * Math.PI / 180), -Math.sin(o[1] * Math.PI / 180), Math.cos(o[1] * Math.PI / 180), 0, 0]
          : o[0] === 'm' ? o.slice(1, 7) : null;
        if (!n) return;
        m = [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
             m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
      });
      return m;
    }
    // the farthest any corner of a w x h box moves from one transform to another, in px
    function clockFar(a, b, w, h) {
      var d = 0, pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2]];
      pts.forEach(function (p) {
        var ax = a[0] * p[0] + a[2] * p[1] + a[4], ay = a[1] * p[0] + a[3] * p[1] + a[5];
        var bx = b[0] * p[0] + b[2] * p[1] + b[4], by = b[1] * p[0] + b[3] * p[1] + b[5];
        d = Math.max(d, Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)));
      });
      return d;
    }
    // AN ANIMATION'S TRACKS, read from its keyframes (Chromium gives them with var() worked out): for each property, its
    // segments and how much each changes -- 'tr' px a corner moves, 'op' opacity steps, 'x' anything else (never stepped).
    // Kept a few seconds: a repaint can set new values for the same animation (a cloud's --x0).
    function clockPlan(a, box, now) {
      var x = /** @type {any} */ (a);
      if (x._hkPlan && now - x._hkPlan.at < 5000) return x._hkPlan;
      var kf = a.effect ? /** @type {KeyframeEffect} */ (a.effect).getKeyframes() : [], props = {}, tracks = [];
      var w = box.w, h = box.h, scr = (window.innerWidth || 1280) * (window.innerHeight || 800);
      // a step worth drawing in opacity: OP_STEP on a big layer, coarser on a small sprite (a star's twinkle in 4)
      var op = Math.min(0.25, OP_STEP * Math.max(1, Math.sqrt(scr / Math.max(1, w * h)) / 4));
      kf.forEach(function (k) { for (var q in k) if (!CLK_META[q]) props[q] = 1; });
      Object.keys(props).forEach(function (prop) {
        var pts = kf.filter(function (k) { return prop in k; }).map(function (k) {
          return { o: Number(k.computedOffset), v: /** @type {any} */ (k)[prop], e: String(k.easing || 'linear') };
        });
        if (!pts.length) return;
        if (pts[0].o > 0) pts.unshift({ o: 0, v: pts[0].v, e: 'linear' });
        if (pts[pts.length - 1].o < 1) pts.push({ o: 1, v: pts[pts.length - 1].v, e: 'linear' });
        var kind = prop === 'transform' ? 'tr' : prop === 'opacity' ? 'op' : 'x', segs = [];
        for (var i = 0; i < pts.length - 1; i++) {
          var p0 = pts[i], p1 = pts[i + 1], units = 0, sm = /steps\((\d+)/.exec(p0.e);
          if (p0.v !== p1.v) {
            if (kind === 'tr') {
              var m0 = clockAffine(p0.v, w, h), m1 = clockAffine(p1.v, w, h);
              units = m0 && m1 ? clockFar(m0, m1, w, h) / TICK_PX : Infinity;
            } else if (kind === 'op') units = Math.abs(parseFloat(p1.v) - parseFloat(p0.v)) / op;
            else units = Infinity;
          }
          // (an easing's steepest part is about twice its mean; steps() change only at their steps)
          segs.push({ o0: p0.o, o1: p1.o, units: units, steps: sm ? Number(sm[1]) : 0, f: p0.e === 'linear' || sm ? 1 : 2,
                      none: kind === 'op' && parseFloat(p0.v) === 0 && parseFloat(p1.v) === 0 });
        }
        tracks.push({ kind: kind, segs: segs });
      });
      x._hkPlan = { at: now, tracks: tracks };
      return x._hkPlan;
    }
    // WHEN IT NEXT NEEDS A STEP: {every: ms between steps at its pace now, left: ms until that pace changes (a segment's
    // end, its delay's), fast: too quick to step}
    function clockDue(a, box, now) {
      var fx = /** @type {KeyframeEffect} */ (a.effect), t = fx.getComputedTiming(), tm = fx.getTiming(), d = Number(t.duration) || 0;
      if (t.progress === null || t.progress === undefined) {
        var lt = Number(t.localTime) || 0, dl = Number(tm.delay) || 0;
        return { every: Infinity, left: lt < dl ? dl - lt : Infinity, fast: false };
      }
      if (!(d > 0)) return { every: Infinity, left: Infinity, fast: false };
      var prog = Number(t.progress), it = Number(t.currentIteration) || 0, dir = tm.direction || 'normal';
      var back = dir === 'reverse' || (dir === 'alternate' && it % 2 === 1) || (dir === 'alternate-reverse' && it % 2 === 0);
      var every = Infinity, left = Infinity, fast = false, unseen = -1;
      clockPlan(a, box, now).tracks.forEach(function (tr) {
        var segs = tr.segs, s = segs[segs.length - 1];
        for (var i = 0; i < segs.length; i++) {
          var c = segs[i];
          if (prog < c.o0 || prog > c.o1 || (prog === c.o1 && !back && i < segs.length - 1) || (prog === c.o0 && back && i > 0)) continue;
          s = c; break;
        }
        var l = Math.max(1, (back ? prog - s.o0 : s.o1 - prog) * d), span = (s.o1 - s.o0) * d;
        left = Math.min(left, l);
        if (s.none) unseen = l;                 // out of sight until then: what moves meanwhile shows nothing
        if (!s.units) return;
        if (s.units === Infinity) { fast = true; every = 0; return; }
        var e = s.steps ? span / s.steps : span / (s.units * s.f);
        every = Math.min(every, e);
        if (tr.kind === 'tr' && e * FAST_PX < TICK) fast = true;
      });
      if (unseen >= 0) return { every: Infinity, left: unseen, fast: false };
      return { every: every, left: left, fast: fast };
    }
    // ...as a tick of the shared beat: its pace a power of two of TICK (rounded), no later than its pace changes
    function clockPace(w, n) {
      var L = w.every === Infinity ? TOP : Math.max(0, Math.min(TOP, Math.round(Math.log(Math.max(1, w.every) / TICK) / Math.LN2)));
      var k = 1 << L, next = (Math.floor(n / k) + 1) * k;
      if (w.left !== Infinity) next = Math.min(next, n + Math.max(1, Math.ceil(w.left / TICK)));
      return next;
    }
    function clockBox(a) {
      var el = /** @type {any} */ (a.effect && /** @type {KeyframeEffect} */ (a.effect).target);
      if (!el) return { w: 0, h: 0 };
      if (!el._hkClkBox) el._hkClkBox = { w: el.offsetWidth || 0, h: el.offsetHeight || 0 };
      return el._hkClkBox;
    }
    function clockTick() {
      clk.timer = 0;
      clk.ticks++;
      var now = performance.now(), n = Math.round(now / TICK), mine = /** @type {any[]} */ ([]), held = false, i, a;
      clockRoots().forEach(function (root) {
        var list = /** @type {any[]} */ ([]);
        try { list = root.getAnimations({ subtree: true }); } catch (e) { list = []; }
        list.forEach(function (an) {
          if (an._hkClk === undefined) {
            // someone else's: paused, its own pace, Flat's falling things, a drawn wallpaper's number
            if (an._hkSkip || an.playState !== 'running' || an.playbackRate !== 1 || an._hkFx !== undefined) return;
            var tg = an.effect && an.effect.target;
            if (an.animationName === 'hk-wall-p' || (root._hkFlat && tg && tg.closest && tg.closest('.seasonal-effects'))) { an._hkSkip = true; return; }
            an._hkClk = now - (Number(an.currentTime) || 0); an._hkNext = n; an._hkSet = null; an._hkFast = false;
          }
          mine.push(an);
        });
      });
      var run = mine.filter(function (x) {
        if (x.playState === 'running') {
          if (x._hkHeld) { x._hkHeld = false; x._hkClk = now - (Number(x.currentTime) || 0); x._hkNext = n; }
          return true;
        }
        // held by the sky's own rules (.held, .hidden, .static): it goes on from where it stands
        if (x.playState === 'paused') { x._hkClk = now - (Number(x.currentTime) || 0); x._hkHeld = true; held = true; }
        return false;
      });
      if (clk.live) {
        if (now - clk.looked >= RELOOK) {
          clk.looked = now;
          run.forEach(function (x) { x._hkFast = x.playbackRate !== 0 ? clockDue(x, clockBox(x), now).fast : false; });
        }
        if (run.some(function (x) { return x._hkFast; })) {
          run.forEach(function (x) { x._hkClk = now - (Number(x.currentTime) || 0); if (x.playbackRate !== 1) x.playbackRate = 1; });
          clk.timer = setTimeout(clockTick, RELOOK);
          return;
        }
        clk.live = false;
        run.forEach(function (x) { x._hkClk = now - (Number(x.currentTime) || 0); x._hkNext = n; x._hkSet = null; });
      }
      var next = Infinity;
      for (i = 0; i < run.length; i++) {
        a = run[i];
        // moved by someone else (Show Me Now's crossings): it goes on from there
        if (a._hkSet !== null && Math.abs((Number(a.currentTime) || 0) - a._hkSet) > 1) a._hkClk = now - (Number(a.currentTime) || 0);
        if (a._hkNext <= n) {
          var tt = now - a._hkClk, end = Number(a.effect.getComputedTiming().endTime);
          if (isFinite(end) && tt >= end) {
            // its end: the browser's again, so it ends as it always did (animationend: the next realistic cloud)
            a.playbackRate = 1; a.currentTime = end; a._hkClk = undefined; a._hkSkip = true;
            continue;
          }
          if (a.playbackRate !== 0) a.playbackRate = 0;
          a.currentTime = tt; a._hkSet = tt;
          clk.steps++;
          var w = clockDue(a, clockBox(a), now);
          a._hkFast = w.fast;
          a._hkNext = clockPace(w, n);
        }
        next = Math.min(next, a._hkNext);
      }
      if (run.some(function (x) { return x._hkFast; })) {
        clk.live = true; clk.looked = now;
        run.forEach(function (x) { if (x._hkClk !== undefined) { x.currentTime = now - x._hkClk; x.playbackRate = 1; } });
        clk.timer = setTimeout(clockTick, RELOOK);
        return;
      }
      if (next !== Infinity) { clk.timer = setTimeout(clockTick, Math.max(1, next * TICK - performance.now())); return; }
      // ALL OF IT HELD (behind the screensaver, a page with no weather): no timer at rest -- each goes back to the browser,
      // held where it stands, and is taken again when the sky is told it moves (applyHidden, a scene's pause and update,
      // a repaint, an animation starting)
      if (held) mine.forEach(function (x) { if (x.playState === 'paused') { x.playbackRate = 1; x._hkClk = undefined; x._hkHeld = false; } });
    }
    // a dev switch (hkSky._clock(false)), to measure a sky without it: each animation back to the browser
    function clockSet(on) {
      CLOCK_ON = !!on;
      if (!on) { clockRoots().forEach(clockLetGo); clearTimeout(clk.timer); clk.timer = 0; clk.live = false; } else clockKick();
      return CLOCK_ON;
    }
    function clockInfo() {
      return { on: CLOCK_ON, live: clk.live, roots: clockRoots().length, ticks: clk.ticks, steps: clk.steps, running: !!clk.timer };
    }

    // what the shell and the later parts use of this one
    K.applyHidden = applyHidden; K.clockInfo = clockInfo; K.clockKick = clockKick; K.clockLetGo = clockLetGo;
    K.clockSet = clockSet; K.clockWatch = clockWatch; K.cloudsPending = cloudsPending; K.drifting = drifting;
    K.FOCUS_DEVICE = FOCUS_DEVICE; K.focusCheck = focusCheck; K.moves = moves; K.sleeping = sleeping; K.watch = watch;
    // (the clock's reading of keyframes, for tests/test_sky_clock.py)
    K._clock = { plan: clockPlan, due: clockDue, pace: clockPace, far: clockFar, affine: clockAffine, TICK: TICK };
  };
})();
