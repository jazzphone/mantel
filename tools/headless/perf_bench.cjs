'use strict';
// THE PERFORMANCE PASS'S MEASURES (2026-12-01), perf_matrix.py's browser half: one scenario against one perf_house.py, one JSON
// line out. By hand, never a CI step: each number is a time, and only a matched before and after on one machine says anything.
//
//   node tools/headless/perf_bench.cjs '{"origin", "cookie", "ctl", "screen": "perf-busy", "engine": "chromium"|"webkit",
//                                        "cpu": 4, "scenario": "start"|"idle"|"load"|"swipe"|"taps"|"soak"|"profile", "runs": 1}'
//
//   start    a cold load (a fresh context: nothing cached) and a warm one (the same context again): navigation to Home's
//            `rendered` mark, long tasks, the first tap (the next tab, 300 ms after the first draw) to its page's hk-view-ready,
//            requests and bytes, script and task time (Chromium)
//   idle     10 s at rest after the page has settled: main-thread work and frames drawn (Chromium's trace), the hub's messages
//   load     live updates from perf_house.py's /load (steady or burst) for 12 s: work, long tasks, how many cards were told,
//            and one shown state's freshness: the server's change to the page's store, and to two frames later
//   swipe    flicks, slow drags, a reversal, a page never visited, four flicks 170 ms apart: per gesture its long animation
//            frames, frame gaps (a requestAnimationFrame probe, only while the gesture is measured), when it landed
//   taps     every tab, twice (first visits, then warmed): the same per tap, the input's own Event Timing, and what the hub sent
//            (`reload`: every page visited first, then the page loaded again: a tablet's first visits after a reload)
//   soak     a long session compressed: tabs, swipes, frozen and resumed, a dropped socket, the screensaver, with steady
//            updates; the heap after a collection, nodes and listeners, cycle by cycle
//   profile  a CPU profile of one of the above (`what`) into `out`
//
// Chromium's finger is CDP touch input (the browser's own touch handling); WebKit's is synthetic pointer events, which say
// nothing of a real iPad. Chromium's CPU throttling slows the page's main thread, not the GPU: what a tablet's GPU does, and
// how a real finger feels, only the tablet says (Slow-tablets.md, "Measuring, and what fooled us").
const pw = require(process.env.PLAYWRIGHT_PATH + '/index.js');
const http = require('http');

const spec = JSON.parse(process.argv[2]);
const SIZES = { chromium: { width: 1280, height: 800, dpr: 1.5 }, webkit: { width: 1180, height: 820, dpr: 2 } };

const INIT = `(() => {
  const P = window.__perf = { lt: [], loaf: [], ev: [], ready: [], landed: [], paint: {} };
  const obs = (type, f, more) => { try { new PerformanceObserver((l) => l.getEntries().forEach(f)).observe(Object.assign({ type, buffered: true }, more || {})); } catch (e) {} };
  obs('longtask', (e) => P.lt.push([e.startTime, e.duration]));
  obs('long-animation-frame', (e) => P.loaf.push([e.startTime, e.duration, e.blockingDuration, e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0,
     (e.scripts || []).reduce((a, s) => a + s.duration, 0),
      (e.scripts || []).map((s) => [Math.round(s.duration), (s.sourceFunctionName || '') + '@' + (s.sourceURL || '').split('/').pop().split('?')[0] + ':' + s.invoker].join(' ')).slice(0, 4)]));
  obs('event', (e) => P.ev.push([e.name, e.startTime, e.duration, e.processingStart - e.startTime, e.processingEnd - e.processingStart]), { durationThreshold: 16 });
  obs('paint', (e) => { P.paint[e.name] = e.startTime; });
  addEventListener('hk-view-ready', () => P.ready.push(performance.now()));
  addEventListener('hk-swipe-landed', () => P.landed.push(performance.now()));
})();`;

function post(url, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = JSON.stringify(body || {});
    const req = http.request({ hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: body === undefined ? 'GET' : 'POST',
      agent: false, headers: body === undefined ? {} : { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } }, (res) => {
      let s = ''; res.on('data', (c) => { s += c; }); res.on('end', () => { try { resolve(JSON.parse(s)); } catch (e) { resolve(s); } });
    });
    req.on('error', reject);
    if (body !== undefined) req.write(data);
    req.end();
  });
}
const get = (url) => post(url, undefined);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (xs, p) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p / 100 * s.length))]; };
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);

async function open(browser, { reuse } = {}) {
  const sz = SIZES[spec.engine];
  const ctx = reuse || await browser.newContext({ viewport: { width: sz.width, height: sz.height }, deviceScaleFactor: sz.dpr, hasTouch: true,
    isMobile: false, reducedMotion: spec.reduce ? 'reduce' : 'no-preference', colorScheme: 'dark', timezoneId: 'America/Chicago' });
  if (!reuse) {
    await ctx.addCookies([{ name: 'mantel_session', value: spec.cookie, url: spec.origin }]);
    await ctx.addInitScript(INIT);
  }
  const page = await ctx.newPage();
  const net = { requests: 0, bytes: 0, errors: [] };
  page.on('request', () => { net.requests++; });
  page.on('pageerror', (e) => net.errors.push(String(e.message || e).slice(0, 200)));
  let cdp = null;
  if (spec.engine === 'chromium') {
    cdp = await ctx.newCDPSession(page);
    await cdp.send('Performance.enable');
    await cdp.send('Network.enable');
    cdp.on('Network.loadingFinished', (e) => { net.bytes += e.encodedDataLength || 0; });
    if (spec.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: spec.cpu });
  }
  return { ctx, page, cdp, net };
}

async function metrics(cdp) {
  if (!cdp) return null;
  const m = await cdp.send('Performance.getMetrics');
  return Object.fromEntries(m.metrics.map((x) => [x.name, x.value]));
}
function delta(a, b) {
  if (!a || !b) return null;
  const k = ['TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration', 'LayoutCount', 'RecalcStyleCount'];
  const o = {};
  for (const x of k) o[x] = x.endsWith('Duration') ? Math.round((b[x] - a[x]) * 1000) : b[x] - a[x];
  return o;
}

async function waitRendered(page, ms = 60000) {
  await page.waitForFunction(() => window.__mantelMarks && window.__mantelMarks.rendered !== undefined, null, { timeout: ms, polling: 20 });
}

// a finger on the glass (Chromium: CDP touch, the browser's own touch handling; WebKit: Playwright's touchscreen)
async function touchPath(page, cdp, pts, stepMs) {
  if (cdp) {
    const t = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1], id: 1 }] : [] });
    await t('touchStart', pts[0]);
    for (let i = 1; i < pts.length; i++) { await sleep(stepMs); await t('touchMove', pts[i]); }
    await t('touchEnd', null);
  } else {
    // synthetic pointer events at the element under the point (as the repo's WebKit checks do)
    await page.evaluate(async ({ pts, stepMs }) => {
      const at = (p) => { let el = document.elementFromPoint(p[0], p[1]); while (el && el.shadowRoot) { const inner = el.shadowRoot.elementFromPoint(p[0], p[1]); if (!inner || inner === el) break;
        el = inner; } return el || document.body; };
      const target = at(pts[0]);
      const ev = (type, p) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: p[0],
        clientY: p[1], buttons: type === 'pointerup' ? 0 : 1 }));
      ev('pointerdown', pts[0]);
      for (let i = 1; i < pts.length; i++) { await new Promise((r) => setTimeout(r, stepMs)); ev('pointermove', pts[i]); }
      ev('pointerup', pts[pts.length - 1]);
    }, { pts, stepMs });
  }
}
async function tap(page, cdp, x, y) {
  if (cdp) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 2 }] });
    await sleep(60);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else await page.touchscreen.tap(x, y);
}

const TABS = `(() => {
  const deep = (r, s) => [...r.querySelectorAll('*')].flatMap((e) => [...(e.matches(s) ? [e] : []), ...(e.shadowRoot ? deep(e.shadowRoot, s) : [])]);
  return deep(document, 'button.tab').filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; })
    .map((b) => { const r = b.getBoundingClientRect(); return { t: b.dataset.t, label: (b.textContent || '').trim(), x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
})()`;
const HERE = '(() => location.pathname)()';

async function settle(page, ms) {
  // the page's own start-up is done (narrowed, neighbors made), then a quiet stretch
  await page.waitForFunction(() => window.__mantelMarks && window.__mantelMarks.narrowed !== undefined, null, { timeout: 30000, polling: 100 }).catch(() => {});
  await page.evaluate(() => { try { window.hkPageSwipe && hkPageSwipe.arm && hkPageSwipe.arm(); window.hkPageSwipe && hkPageSwipe.plan && hkPageSwipe.plan(); } catch (e) {} });
  await sleep(ms);
}

// ---------------------------------------------------------------------------------------------------------------
async function scenarioStart(browser) {
  const out = [];
  const url = spec.origin + '/' + spec.screen + '/home';
  const one = async (o, warm) => {
    const { page, cdp, net } = o;
    if (warm) { net.requests = 0; net.bytes = 0; } await page.goto(url);
    await waitRendered(page);
    const t0 = await page.evaluate(() => performance.now());
    // the first tap: a tab (the next page along) as soon as the page is drawn
    const tabs = await page.evaluate(TABS);
    const target = tabs.find((t) => t.t !== '0' && t.t !== 'more' && !/pages/i.test(t.label)) || tabs[1];
    await sleep(300);
    const tapAt = await page.evaluate(() => performance.now());
    if (target) await tap(page, cdp, target.x, target.y);
    const firstTap = await page.waitForFunction((at) => {
      const P = window.__perf; const r = P.ready.find((x) => x > at);
      return r ? r : null;
    }, tapAt, { timeout: 15000, polling: 10 }).then((h) => h.jsonValue()).catch(() => null);
    await sleep(4000);
    const r = await page.evaluate((at) => {
      const M = window.__mantelMarks, nav = performance.getEntriesByType('navigation')[0];
      const P = window.__perf, rendered = M.module_start + M.rendered;
      const lt = P.lt.filter((x) => x[0] < rendered + 5000);
      const res = performance.getEntriesByType('resource');
      const ev = P.ev.filter((e) => e[1] >= at - 5);
      return { rendered, fcp: P.paint['first-contentful-paint'] || null, dcl: nav && nav.domContentLoadedEventEnd,
               narrowed: M.narrowed != null ? M.module_start + M.narrowed : null,
               lt_n: lt.length, lt_sum: lt.reduce((a, x) => a + x[1], 0), tbt: lt.reduce((a, x) => a + Math.max(0, x[1] - 50), 0),
               lt_max: lt.reduce((a, x) => Math.max(a, x[1]), 0),
               wk_bytes: res.reduce((a, e) => a + (e.transferSize || e.encodedBodySize || 0), 0) + ((nav && (nav.transferSize || nav.encodedBodySize)) || 0),
               tap_ev: ev.length ? Math.max(...ev.map((e) => e[2])) : 0 };
    }, tapAt);
    const m = await metrics(cdp);
    out.push({ warm, ...r, first_tap_ms: firstTap ? r1(firstTap - tapAt) : null, requests: net.requests,
               bytes: cdp ? net.bytes : r.wk_bytes, script_ms: m ? Math.round(m.ScriptDuration * 1000) : null,
               task_ms: m ? Math.round(m.TaskDuration * 1000) : null, heap_mb: m ? r1(m.JSHeapUsedSize / 1048576) : null,
               nodes: m ? m.Nodes : null, errors: net.errors.length });
  };
  for (let i = 0; i < spec.runs; i++) {
    const o = await open(browser);
    await one(o, false);
    await one(o, true);
    await o.ctx.close();
  }
  return out;
}

async function framesOver(browser, page, ms) {
  // compositor frames drawn over `ms` (Chromium trace), without a rAF loop of our own
  if (spec.engine !== 'chromium') { await sleep(ms); return null; }
  await browser.startTracing(page, { categories: ['disabled-by-default-devtools.timeline.frame', 'devtools.timeline'] });
  await sleep(ms);
  const buf = await browser.stopTracing();
  const tr = JSON.parse(buf.toString());
  const ev = tr.traceEvents || tr;
  const drawn = ev.filter((e) => e.name === 'DrawFrame').length;
  const begin = ev.filter((e) => e.name === 'BeginMainThreadFrame' || e.name === 'BeginFrame').length;
  return { draw_fps: r1(drawn / (ms / 1000)), begin_fps: r1(begin / (ms / 1000)) };
}

async function scenarioIdle(browser) {
  const out = [];
  for (let i = 0; i < spec.runs; i++) {
    const o = await open(browser);
    await o.page.goto(spec.origin + '/' + spec.screen + '/home');
    await waitRendered(o.page);
    await settle(o.page, 8000);
    const before = await metrics(o.cdp);
    const hub0 = await o.page.evaluate(() => { const H = window.__mantelHub; return H ? [H.msgs, H.bytes] : [0, 0]; });
    const fr = await framesOver(browser, o.page, spec.ms || 10000);
    const after = await metrics(o.cdp);
    const hub1 = await o.page.evaluate(() => { const H = window.__mantelHub; return H ? [H.msgs, H.bytes] : [0, 0]; });
    const narrow = await o.page.evaluate(() => window.__mantelNarrow);
    out.push({ ...delta(before, after), ...(fr || {}), msgs: hub1[0] - hub0[0], kb: r1((hub1[1] - hub0[1]) / 1024), narrow,
               heap_mb: after ? r1(after.JSHeapUsedSize / 1048576) : null, errors: o.net.errors.length });
    await o.ctx.close();
  }
  return out;
}

// live updates: steady and bursts from the server, and freshness of one shown state
async function scenarioLoad(browser) {
  const out = [];
  for (let i = 0; i < spec.runs; i++) {
    const o = await open(browser);
    await o.page.goto(spec.origin + '/' + spec.screen + '/home');
    await waitRendered(o.page);
    await settle(o.page, 6000);
    await o.page.evaluate(() => {
      const H = window.__mantel; window.__fresh = [];
      H.listeners = H.listeners || [];
      H.listeners.push((hass) => { const w = window.__want; if (w && hass.states[w.id] && hass.states[w.id].state === w.s && !w.got) { w.got = performance.now(); w.gotWall = Date.now();
        requestAnimationFrame(() => requestAnimationFrame(() => { w.drawn = Date.now(); window.__fresh.push([w.gotWall - w.sent, w.drawn - w.sent]); })); } });
    });
    await get(spec.ctl + '/stats?reset=1');
    await post(spec.ctl + '/load', { mode: spec.mode || 'steady', rate: spec.rate || 50 });
    const before = await metrics(o.cdp);
    const hub0 = await o.page.evaluate(() => { const H = window.__mantelHub; return [H.msgs, H.bytes, window.__mantelGate.told, window.__mantelGate.quiet]; });
    const lt0 = await o.page.evaluate(() => window.__perf.lt.length);
    const T = spec.ms || 12000, n = spec.marks || 12;
    for (let k = 0; k < n; k++) {
      const s = k % 2 ? 'heat' : 'cool';
      const sent = Date.now();
      await o.page.evaluate(({ s, sent }) => { window.__want = { id: 'climate.main_floor', s, sent }; }, { s, sent });
      await post(spec.ctl + '/mark', { entity: 'climate.main_floor', state: s });
      await sleep(T / n * (0.5 + Math.random()));     // (jittered: marks at a fixed beat can lock to a timer's own beat)
    }
    const after = await metrics(o.cdp);
    await post(spec.ctl + '/load', { mode: 'off' });
    const st = await get(spec.ctl + '/stats');
    const r = await o.page.evaluate((lt0) => { const H = window.__mantelHub; const lt = window.__perf.lt.slice(lt0);
      return { hub: [H.msgs, H.bytes, window.__mantelGate.told, window.__mantelGate.quiet], fresh: window.__fresh, lt_n: lt.length, lt_max: lt.reduce((a, x) => Math.max(a, x[1]), 0),
               lt_sum: lt.reduce((a, x) => a + x[1], 0), narrow: window.__mantelNarrow }; }, lt0);
    const fr = r.fresh;
    out.push({ ...delta(before, after), msgs: r.hub[0] - hub0[0], kb: r1((r.hub[1] - hub0[1]) / 1024), told: r.hub[2] - hub0[2], quiet: r.hub[3] - hub0[3],
               lt_n: r.lt_n, lt_max: r1(r.lt_max), lt_sum: r1(r.lt_sum), narrow: r.narrow,
               fresh_store_p50: pct(fr.map((x) => x[0]), 50), fresh_store_max: pct(fr.map((x) => x[0]), 100),
               fresh_drawn_p50: pct(fr.map((x) => x[1]), 50), fresh_drawn_max: pct(fr.map((x) => x[1]), 100), fresh_n: fr.length, fresh: fr,
               server: st, errors: o.net.errors.length });
    await o.ctx.close();
  }
  return out;
}

// swipes and tab taps: per gesture, the long frames and the landing
async function gestureWindow(page, fn) {
  const t0 = await page.evaluate(() => { window.__gaps = []; let last = performance.now(); window.__gapOn = true;
    const f = (t) => { if (!window.__gapOn) return; window.__gaps.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); return performance.now(); });
  await fn(t0);
  await sleep(spec.after || 900);
  return page.evaluate((t0) => {
    window.__gapOn = false;
    const P = window.__perf, loaf = P.loaf.filter((x) => x[0] >= t0), gaps = window.__gaps.slice(1);
    const ev = P.ev.filter((e) => e[1] >= t0);
    return { loaf_n: loaf.length, loaf_max: loaf.reduce((a, x) => Math.max(a, x[1]), 0), loaf_block: loaf.reduce((a, x) => a + (x[2] || 0), 0),
             loaf_top: loaf.sort((a, b) => b[1] - a[1]).slice(0, 2).map((x) => [Math.round(x[1]), Math.round(x[4]), x[5]]),
             gap_max: gaps.length ? Math.max(...gaps) : 0, frames: gaps.length, missed: gaps.filter((g) => g > 25).length,
             landed: P.landed.filter((x) => x >= t0).map((x) => x - t0), ready: P.ready.filter((x) => x >= t0).map((x) => x - t0),
             ev_max: ev.length ? Math.max(...ev.map((e) => e[2])) : 0, ev: ev.map((e) => [e[0], Math.round(e[2])]).slice(0, 6) };
  }, t0);
}

async function scenarioSwipe(browser) {
  const out = [];
  const sz = SIZES[spec.engine];
  // (in the page's own empty space: under Home's blocks, above the tab bar, left of a Side Pane)
  const y = Math.round(sz.height * 0.8);
  const flick = (dir) => { const pts = []; const x0 = dir < 0 ? sz.width * 0.6 : sz.width * 0.25; for (let i = 0; i <= 6; i++) pts.push([x0 + dir * i * 50, y + i]); return pts; };
  const drag = (dir) => { const pts = []; const x0 = dir < 0 ? sz.width * 0.62 : sz.width * 0.12; for (let i = 0; i <= 30; i++) pts.push([x0 + dir * i * 15, y]); return pts; };
  const reverse = () => { const pts = []; const x0 = sz.width * 0.6; for (let i = 0; i <= 12; i++) pts.push([x0 - i * 20, y]); for (let i = 1; i <= 8; i++) pts.push([x0 - 240 + i * 30, y]);
    return pts; };
  for (let i = 0; i < spec.runs; i++) {
    const o = await open(browser);
    await o.page.goto(spec.origin + '/' + spec.screen + '/home');
    await waitRendered(o.page);
    await settle(o.page, 5000);
    const seq = [['flick-to-next', flick(-1), 14], ['flick-back-home', flick(1), 14], ['drag-to-next', drag(-1), 20], ['drag-back', drag(1), 20],
                 ['reverse', reverse(), 16], ['flick-next', flick(-1), 14], ['flick-next-cold', flick(-1), 14], ['flick-back', flick(1), 14], ['flick-back-home2', flick(1), 14]];
    const rows = [];
    for (const [name, pts, step] of seq) {
      const from = await o.page.evaluate(HERE);
      const g = await gestureWindow(o.page, async () => { await touchPath(o.page, o.cdp, pts, step); });
      const to = await o.page.evaluate(HERE);
      rows.push({ name, from, to, ...g });
      await sleep(600);
    }
    // rapid flicks: four in a row, 170 ms apart, then back
    const rapid = await gestureWindow(o.page, async () => { for (let k = 0; k < 4; k++) { const t0 = Date.now(); await touchPath(o.page, o.cdp, flick(-1), 10);
      await sleep(Math.max(0, 170 - (Date.now() - t0))); } await sleep(800); });
    rows.push({ name: 'rapid-4', to: await o.page.evaluate(HERE), ...rapid });
    out.push({ rows, errors: o.net.errors.length });
    await o.ctx.close();
  }
  return out;
}

async function scenarioTaps(browser) {
  const out = [];
  for (let i = 0; i < spec.runs; i++) {
    const o = await open(browser);
    await o.page.goto(spec.origin + '/' + spec.screen + '/home');
    await waitRendered(o.page);
    await settle(o.page, 5000);
    const tabs = (await o.page.evaluate(TABS)).filter((t) => t.t !== 'more');
    const each = async (fn) => { for (const t0 of [...tabs.slice(1), tabs[0]]) { const t = (await o.page.evaluate(TABS)).find((x) => x.label === t0.label) || t0; await fn(t); } };
    // (`reload`: every page visited and left to narrow, then the page loaded again in the same browser -- the first visits
    // measured are a tablet's after a reload, with whatever the page kept from before)
    if (spec.reload) {
      await each(async (t) => { await tap(o.page, o.cdp, t.x, t.y); await sleep(4500); });
      await o.page.reload();
      await waitRendered(o.page);
      await settle(o.page, 5000);
    }
    const hub = () => o.page.evaluate(() => { const H = window.__mantelHub; return H ? [H.msgs, H.bytes] : [0, 0]; });
    const rows = [];
    for (const pass of [1, 2]) {           // first visits (cold views), then again (warmed)
      // (read where the tab is now: the bar moves with the Side Pane)
      await each(async (t) => {
        const h0 = await hub();
        const g = await gestureWindow(o.page, async () => { await tap(o.page, o.cdp, t.x, t.y); });
        const h1 = await hub();
        rows.push({ pass, tab: t.label, to: await o.page.evaluate(HERE), hub_msgs: h1[0] - h0[0], hub_kb: Math.round((h1[1] - h0[1]) / 1024), ...g });
        await sleep(400);
      });
    }
    out.push({ rows, errors: o.net.errors.length });
    await o.ctx.close();
  }
  return out;
}

// a long session, compressed: navigation, idle, hidden and shown, a dropped socket, live updates throughout
async function scenarioSoak(browser) {
  const o = await open(browser);
  await o.page.goto(spec.origin + '/' + spec.screen + '/home');
  await waitRendered(o.page);
  await settle(o.page, 5000);
  await post(spec.ctl + '/load', { mode: 'steady', rate: spec.rate || 20 });
  const tabs = (await o.page.evaluate(TABS)).filter((t) => t.t !== 'more');
  const samples = [];
  const sample = async (cycle) => {
    if (o.cdp) { await o.cdp.send('HeapProfiler.enable'); await o.cdp.send('HeapProfiler.collectGarbage'); }
    const m = await metrics(o.cdp);
    const p = await o.page.evaluate(() => { let n = 0; const walk = (r) => { for (const e of r.querySelectorAll('*')) { n++; if (e.shadowRoot) walk(e.shadowRoot); } }; walk(document);
      return { dom: n, narrow: window.__mantelNarrow, imgs: document.images.length }; });
    samples.push({ cycle, t: Date.now(), heap_mb: m ? r1(m.JSHeapUsedSize / 1048576) : null, nodes: m ? m.Nodes : null, listeners: m ? m.JSEventListeners : null,
                   docs: m ? m.Documents : null, frames: m ? m.Frames : null, layout_objects: m ? m.LayoutObjects : null, ...p });
  };
  await sample(0);
  const cycles = spec.cycles || 20;
  for (let c = 1; c <= cycles; c++) {
    for (const t0 of [...tabs.slice(1), tabs[0]]) { const t = (await o.page.evaluate(TABS)).find((x) => x.label === t0.label) || t0; await tap(o.page, o.cdp, t.x, t.y); await sleep(700); }
    const sz = SIZES[spec.engine], y = sz.height * 0.8;
    await touchPath(o.page, o.cdp, [[760, y], [710, y], [640, y], [560, y], [460, y], [360, y]], 14); await sleep(900);
    await touchPath(o.page, o.cdp, [[300, y], [350, y], [420, y], [500, y], [600, y], [700, y]], 14); await sleep(900);
    if (c % 3 === 0 && o.cdp) {     // hidden and shown again (a screen going to sleep and waking)
      await o.cdp.send('Page.setWebLifecycleState', { state: 'frozen' }); await sleep(1500);
      await o.cdp.send('Page.setWebLifecycleState', { state: 'active' }); await sleep(1000);
    }
    if (c % 4 === 0) { await o.page.evaluate(() => window.__mantelHub && window.__mantelHub.cycle()); await sleep(3500); }   // a dropped socket
    if (c % 5 === 0) { await o.page.evaluate(() => { try { window.hkSaver && hkSaver.start && hkSaver.start(); } catch (e) {} }); await sleep(3000);
                       await tap(o.page, o.cdp, 640, 400); await sleep(1500); }
    await sleep(spec.idle || 2000);
    await sample(c);
  }
  await post(spec.ctl + '/load', { mode: 'off' });
  const here = await o.page.evaluate(HERE);
  await o.ctx.close();
  return { samples, here, errors: o.net.errors.slice(0, 5) };
}

// a CPU profile over one scenario step (for finding where the time goes)
async function scenarioProfile(browser) {
  const o = await open(browser);
  const what = spec.what || 'load';
  if (what !== 'start') {
    await o.page.goto(spec.origin + '/' + spec.screen + '/home');
    await waitRendered(o.page);
    await settle(o.page, 6000);
  }
  await o.cdp.send('Profiler.enable');
  await o.cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  if (what === 'start') {
    await o.cdp.send('Profiler.start');
    await o.page.goto(spec.origin + '/' + spec.screen + '/home');
    await waitRendered(o.page);
    await sleep(spec.ms || 6000);
  } else if (what === 'idle') {
    await o.cdp.send('Profiler.start'); await sleep(spec.ms || 10000);
  } else if (what === 'load') {
    await post(spec.ctl + '/load', { mode: spec.mode || 'steady', rate: spec.rate || 50 });
    await o.cdp.send('Profiler.start'); await sleep(spec.ms || 10000);
    await post(spec.ctl + '/load', { mode: 'off' });
  } else if (what === 'swipe') {
    const sz = SIZES[spec.engine], y = sz.height * 0.8;
    await o.cdp.send('Profiler.start');
    for (let k = 0; k < 3; k++) {
      await touchPath(o.page, o.cdp, [[760, y], [710, y], [640, y], [560, y], [460, y], [360, y]], 14); await sleep(1200);
      await touchPath(o.page, o.cdp, [[300, y], [350, y], [420, y], [500, y], [600, y], [700, y]], 14); await sleep(1200);
    }
  } else if (what === 'taps') {
    const tabs = (await o.page.evaluate(TABS)).filter((t) => t.t !== 'more');
    await o.cdp.send('Profiler.start');
    for (const t0 of [...tabs.slice(1), tabs[0]]) { const t = (await o.page.evaluate(TABS)).find((x) => x.label === t0.label) || t0; await tap(o.page, o.cdp, t.x, t.y); await sleep(900); }
  }
  const { profile } = await o.cdp.send('Profiler.stop');
  require('fs').writeFileSync(spec.out, JSON.stringify(profile));
  await o.ctx.close();
  return { saved: spec.out };
}

(async () => {
  const browser = await pw[spec.engine].launch(spec.engine === 'chromium' ? { args: ['--enable-features=LongAnimationFrameTiming'] } : {});
  let res;
  try {
    res = await ({ start: scenarioStart, idle: scenarioIdle, load: scenarioLoad, swipe: scenarioSwipe, taps: scenarioTaps, soak: scenarioSoak,
                   profile: scenarioProfile })[spec.scenario](browser);
  } finally { await browser.close(); }
  process.stdout.write(JSON.stringify(res) + '\n');
})().catch((e) => { console.error(e); process.exit(1); });
