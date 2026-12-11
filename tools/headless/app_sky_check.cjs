// app_sky_check.py's browser half: the sky handed to a stand-in for Mantel for Android's bridge, in Chromium (the app's
// page is Android's WebView). Prints PASS / FAIL lines.
const pw = require(process.env.PLAYWRIGHT_PATH);
const input = JSON.parse(require('fs').readFileSync(0, 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// THE APP'S BRIDGE, stood in: every step answered yes and kept (window.__skyOps)
function bridge() {
  window.__skyOps = [];
  window.mantelNative = Object.freeze({
    platform: 'android', notifications: false, drawn() {},
    status: () => Promise.resolve('{}'), command: () => Promise.resolve('{"ok":true}'),
    sky: (op, data) => { window.__skyOps.push([op, data == null ? null : JSON.parse(JSON.stringify(data))]); return Promise.resolve(true); },
    // PAGES DRAWN BY THE APP (phase 41, hk-appdraw.js): what the page hands over, kept (window.__draw); started on hello,
    // as the app starts it
    pages: (json) => {
      const m = JSON.parse(json);
      (window.__draw = window.__draw || []).push(m);
      if (m.op === 'hello') setTimeout(() => window.hkAppDraw.app('start'), 0);
    },
  });
}
// THE PAGE'S DRAWING, as the app has it: the last model, every picture sent, the last state, what was claimed
function drawn() {
  const d = window.__draw || [], pics = {};
  d.forEach((m) => { Object.assign(pics, (m.model || m).pics || {}); });
  const models = d.filter((m) => m.op === 'model'), m = models.length ? models[models.length - 1].model : null;
  const items = m ? [].concat(...m.pages.map((p) => [].concat(...p.blocks.map((b) => b.items)))) : [];
  const fixed = m ? [].concat(...m.fixed.map((b) => b.items)) : [];
  const missing = items.concat(fixed).filter((it) => it.p && !(it.p in pics)).map((it) => it.p);
  const states = d.filter((x) => x.op === 'state');
  return { hello: d.find((x) => x.op === 'hello') || null, models: models.length, path: m && m.path,
           pages: m ? m.pages.map((p) => ({ rel: p.rel, at: p.at, path: p.path, blocks: p.blocks.length, ok: p.ok, bg: p.bg })) : [],
           texts: items.filter((it) => it.k === 'text').length, boxes: items.filter((it) => it.k === 'box').length,
           pics: items.filter((it) => it.k === 'pic').length, missing, fixed: fixed.length, hl: m ? m.hl : null, sky: m && m.sky,
           physics: m && m.physics, state: states.length ? states[states.length - 1] : null,
           claims: d.filter((x) => x.op === 'claim'), sent: Object.keys(pics), blocksSent: d.filter((x) => x.op === 'block').length, stats: window.hkAppDraw && window.hkAppDraw.stats() };
}

// what the page shows of it now
function state() {
  const deep = (r, sel) => { const out = [...r.querySelectorAll(sel)]; r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) out.push(...deep(e.shadowRoot, sel)); }); return out; };
  const H = window.hkSkyHandover, G = window.hkGlass, pre = G && G._pre && G._pre.state();
  const sky = document.getElementById('hk-sky'), de = document.documentElement;
  const layers = deep(document, '[data-hk-glass-layer]').map((L) => {
    const kids = [...L.children].filter((c) => c.hasAttribute('data-hk-frost'));
    const cs = getComputedStyle(L), k = kids[kids.length - 1], ks = k ? getComputedStyle(k) : null;
    const host = L.getRootNode && L.getRootNode().host;
    return { live: (cs.backdropFilter || cs.webkitBackdropFilter || 'none') !== 'none', frost: kids.length,
             where: (host ? host.tagName.toLowerCase() : 'document') + (L._hkOverlay ? ' (over the page)' : '') + (L._hkNoPic ? ' (out of line)' : ''),
             aside: !!(host && host.__hkAlong && host.__hkAlong.path && host.__hkAlong.path !== location.pathname),
             att: ks ? ks.backgroundAttachment : null, pos: ks ? ks.position : null, tf: k ? k.style.transform : null,
             pic: !!(k && pre && pre.url && ks.backgroundImage.indexOf(pre.url) >= 0) };
  });
  const bar = deep(document, '#hk-tabbar')[0], pill = bar && bar.shadowRoot && bar.shadowRoot.querySelector('.pill');
  const sheet = deep(document, '.hkd.open .sheet')[0];
  const ss = sheet ? getComputedStyle(sheet) : null;
  return {
    status: H ? H.status() : null, ops: (window.__skyOps || []).map((o) => o[0]),
    clipped: !!(sky && sky.classList.contains('hk-sky-app') && getComputedStyle(sky).clipPath !== 'none'),
    see: de.classList.contains('hk-sky-app'), styled: !!document.querySelector('style[data-hk-sky-handover]'),
    frostVar: getComputedStyle(de).getPropertyValue('--hk-frost').trim(), glass: G ? G.stats() : null, url: pre ? pre.url : null,
    layers, bar: pill ? { pic: !!(pre && pre.url && (pill.style.background || '').indexOf(pre.url) >= 0),
                          live: (getComputedStyle(pill).backdropFilter || 'none') !== 'none' } : null,
    sheet: ss ? { live: (ss.backdropFilter || ss.webkitBackdropFilter || 'none') !== 'none',
                  pic: !!(pre && pre.url && ss.backgroundImage.indexOf(pre.url) >= 0), att: ss.backgroundAttachment, tf: ss.transform } : null,
  };
}
const until = async (page, fn, arg, ms) => { try { await page.waitForFunction(fn, arg, { timeout: ms || 30000 }); return true; } catch (e) { return false; } };
const RAIN = { season: '', cond: 'pouring', wet: { kind: 'rain', rate: 1 }, fog: false, wind: 8, moon: 0.4, elev: 25, azim: 180, cover: 0.9,
               animations: true, decorations: false };
const CLEAR = { season: '', cond: 'sunny', wet: { kind: 'none', rate: 0 }, fog: false, wind: 0, moon: 0.4, elev: 40, azim: 180, cover: 0,
                animations: true, decorations: false };

(async () => {
  const browser = await pw.chromium.launch({ headless: true });
  let fails = 0;
  const say = (ok, what, got) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + what + (got === undefined ? '' : '  ' + JSON.stringify(got))); };
  try {
    for (const size of input.sizes) {
      const [width, height] = size.split('x').map(Number);
      const open = async (tablet, withBridge, screen) => {
        const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, deviceScaleFactor: 1 });
        await ctx.addCookies([{ name: 'mantel_session', value: input.cookie, url: input.origin }]);
        await ctx.route('**/*', (r) => new URL(r.request().url()).origin === input.origin ? r.continue() : r.abort());
        if (withBridge) await ctx.addInitScript(bridge);
        // (the readers, in the page from the start: its CSP refuses a string to evaluate, so a wait on one never waited)
        await ctx.addInitScript({ content: 'window.__state = ' + state + ';\nwindow.__drawn = ' + drawn + ';' });
        const page = await ctx.newPage();
        // (a picture that takes a while: loaded after its block was read)
        const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
        await page.route('**/mz-slow-picture.png', (r) => setTimeout(() => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }), 4000));
        // (another site's picture, as a map's tile server serves one: readable when asked for so)
        await page.route('https://tile.openstreetmap.org/mz-check/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG, headers: { 'access-control-allow-origin': '*' } }));
        const errors = []; page.on('pageerror', (e) => { if (!/^ResizeObserver loop/.test(e.message)) errors.push(e.message); });
        await page.goto(input.origin + '/' + (screen || input.screen) + '/home?hk_tablet=' + tablet);
        await page.waitForFunction(() => window.__mantelReady === true && !!window.hkSky && !!window.hkGlass, null, { timeout: 30000 });
        await require('./grid_ready.cjs')(page);
        return { ctx, page, errors };
      };
      const shot = async (page, name) => { if (input.shots) await page.screenshot({ path: input.shots + '/' + name + '-' + size + '.png' }); };

      // ---- the Loft: Sky Drawn by the App on
      {
        const { ctx, page, errors } = await open('loft', true);
        const tag = size + ' loft';
        say(await page.evaluate(() => !!(window.hkSettings.tablet() || {}).app_sky), tag + ': the page knows its tablet\'s setting');
        await page.evaluate((s) => { window.hkSky._pin(s); }, RAIN);
        await sleep(1500);
        await page.evaluate(() => window.hkSkyHandover.again(true));
        const played = await until(page, () => window.hkSkyHandover.status().state === 'playing', null, 40000);
        // (the glass and the tab bar take the frost picture a few frames after it plays: waited for on the page, not a
        // clock -- 800 ms read the bar bare under a full run's load, twice, 2026-11-25)
        await until(page, () => { const s = window.__state(); return !!(s.bar && s.bar.pic && s.layers.length && s.layers.every((L) => L.pic)); }, null, 15000);
        let s = await page.evaluate(() => window.__state());
        say(played && s.status.busy, tag + ': pouring rain is handed over (busy: ' + (s.status && s.status.busy) + ')', s.status);
        const ops = s.ops.join(' ');
        say(/^switch .*begin( sheet)+ play shown$/.test(ops), tag + ': the app is told the setting, then begin, the sheets, play, shown', ops);
        const sw = await page.evaluate(() => window.__skyOps[0]);
        say(sw && sw[0] === 'switch' && sw[1] && sw[1].on === true, tag + ': ...the setting as on', sw);
        const play = await page.evaluate(() => (window.__skyOps.find((o) => o[0] === 'play') || [])[1]);
        say(!!(play && play.scene && play.scene.nodes.length > 1 && play.scene.nodes.some((n) => n.anims.length)), tag + ': the scene has its parts and keyframes',
            play && { nodes: play.scene.nodes.length, rects: Object.keys(play.rects).length });
        say(s.clipped && s.see, tag + ': the page\'s own sky is clipped away, the page see-through');
        // (a page waiting beside this one for a swipe is moved by a transform: its picture fixed and moved back, in line)
        const rests = (L) => (L.aside ? L.pos === 'fixed' && L.att === 'scroll' : L.pos === 'absolute' && L.att === 'fixed');
        say(s.glass.frost && s.layers.length > 0 && s.layers.every((L) => !L.live && L.frost >= 1 && L.pic && rests(L)),
            tag + ': every glass layer wears the frost picture fixed to the screen, no live blur',
            { stats: s.glass, odd: s.layers.filter((L) => L.live || !L.frost || !L.pic || !rests(L)) });
        say(s.bar && s.bar.pic && !s.bar.live, tag + ': the tab bar wears its slice of it', s.bar);
        say(s.frostVar === '1', tag + ': the root says so, for the sheets');
        await shot(page, 'app-sky-rain');
        // A SHEET over it: the picture under its plate, no blur, no opening transform
        await page.evaluate(() => window.hkShell.moreInfo('light.living_room_lamps'));
        await until(page, () => { const deep = (r) => [...r.querySelectorAll('*')].flatMap((e) => [e, ...(e.shadowRoot ? deep(e.shadowRoot) : [])]);
                                  return deep(document).some((e) => e.matches && e.matches('.hkd.open .sheet')); }, null, 10000);
        await sleep(600);
        s = await page.evaluate(() => window.__state());
        say(s.sheet && !s.sheet.live && s.sheet.pic && s.sheet.att === 'fixed' && s.sheet.tf === 'none', tag + ': a sheet wears the picture under its plate, no blur',
            { sheet: s.sheet, state: s.status.state, why: s.status.why, ops: s.ops.slice(-3) });
        await shot(page, 'app-sky-sheet');
        await page.keyboard.press('Escape');
        await sleep(600);
        // A SWIPE: the page moved by a transform keeps the picture in line -- each layer's child fixed, moved back as much
        const swipe = await page.evaluate(() => {
          const deep = (r, sel) => { const out = [...r.querySelectorAll(sel)]; r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) out.push(...deep(e.shadowRoot, sel)); }); return out; };
          const L = deep(document, '[data-hk-glass-layer]')[0], tags = window.hkShell.viewTags.map((t) => t.toUpperCase());
          let v = L; while (v && tags.indexOf(v.tagName) < 0) v = v.parentNode && v.parentNode.host ? v.parentNode.host : v.parentNode;
          if (!v) return null;
          window.hkGlass.along(v, { x: -300, left: 0, top: 0, tr: 'none', path: location.pathname });
          const k = [...L.children].filter((c) => c.hasAttribute('data-hk-frost')).pop();
          const moving = k && { pos: getComputedStyle(k).position, tf: k.style.transform, att: getComputedStyle(k).backgroundAttachment };
          window.hkGlass.along(v, null);
          const k2 = [...L.children].filter((c) => c.hasAttribute('data-hk-frost')).pop();
          return { moving, rest: k2 && { pos: getComputedStyle(k2).position, tf: k2.style.transform, att: getComputedStyle(k2).backgroundAttachment } };
        });
        say(swipe && swipe.moving && swipe.moving.pos === 'fixed' && /translate\(300(\.0)?px/.test(swipe.moving.tf) && swipe.moving.att === 'scroll' &&
            swipe.rest && swipe.rest.pos === 'absolute' && !swipe.rest.tf && swipe.rest.att === 'fixed',
            tag + ': through a swipe the picture stays in line, and is fixed to the screen again after', swipe);
        // SOMETHING ELSE ON THE PAGE MOVES (a washer spinning on the Laundry block): the page makes every frame anyway,
        // and has its sky back; still again, the app has it again
        let before = (await page.evaluate(() => window.__state())).ops.length;
        await page.evaluate(() => {
          const d = document.createElement('div'); d.id = 'spin';
          d.style.cssText = 'position:fixed;left:0;top:0;width:10px;height:10px;background:#fff;opacity:.01';
          document.body.appendChild(d);
          d.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], { duration: 1000, iterations: Infinity });
          window.hkSkyHandover.again();
        });
        const moved = await until(page, () => window.hkSkyHandover.status().state === 'page moves', null, 30000);
        s = await page.evaluate(() => window.__state());
        // (ONE GLASS: the frost picture stays on while the page has the sky back -- all in, 2026-11-13)
        say(moved && s.ops.slice(before).indexOf('stop') >= 0 && !s.clipped && s.glass.frost && s.frostVar === '1',
            tag + ': something else moving on the page: the sky is the page\'s again, the glass still the frost picture',
            { state: s.status.state, moves: s.status.moves, ops: s.ops.slice(before), frost: s.glass.frost });
        await page.evaluate(() => { document.getElementById('spin').remove(); window.hkSkyHandover.again(); });
        const back = await until(page, () => window.hkSkyHandover.status().state === 'playing', null, 40000);
        say(back, tag + ': ...and still again, the app\'s');
        await sleep(800);
        // EVERY SKY: a clear day stays the app's, and a sky with nothing moving in it too
        await page.evaluate((c) => { window.hkSky._pin(c); }, CLEAR);
        await sleep(1500);
        await page.evaluate(() => window.hkSkyHandover.again(true));
        await sleep(6000);
        await until(page, () => window.hkSkyHandover.status().state === 'playing', null, 30000);
        s = await page.evaluate(() => window.__state());
        say(s.status.state === 'playing' && s.clipped && s.glass.frost, tag + ': a clear day is the app\'s too', { state: s.status.state, busy: s.status.busy });
        await shot(page, 'app-sky-clear');
        await page.evaluate((c) => { window.hkSky._pin(Object.assign({}, c, { animations: false, cover: 0, wind: 0 })); }, CLEAR);
        await sleep(1500);
        await page.evaluate(() => window.hkSkyHandover.again(true));
        await until(page, () => { const t = window.hkSkyHandover.status(); return t.state === 'playing' && t.still === true && !t.baking; }, null, 30000);
        s = await page.evaluate(() => window.__state());
        say(s.status.state === 'playing' && s.status.still === true && s.clipped, tag + ': ...and a sky with nothing moving in it', { state: s.status.state, still: s.status.still });
        // THE GUARD: an animation the app can't play (here `translate`) keeps the sky the page's; gone again, the app's
        before = s.ops.length;
        await page.evaluate((c) => {
          window.hkSky._pin(c);
          const st = document.createElement('style'); st.id = 'mz-slide';
          st.textContent = '@keyframes mz-slide{from{translate:0 0}to{translate:60px 0}}' +
            '#mz-slide-el{position:absolute;left:10px;top:10px;width:8px;height:8px;background:#fff;animation:mz-slide 3s linear infinite}';
          document.head.appendChild(st);
          const d = document.createElement('div'); d.id = 'mz-slide-el'; window.hkSky.element().appendChild(d);
          window.hkSkyHandover.again(true);
        }, CLEAR);
        const kept = await until(page, () => window.hkSkyHandover.status().state === 'page keeps', null, 30000);
        s = await page.evaluate(() => window.__state());
        say(kept && /translate/.test(s.status.cannot || '') && s.ops.slice(before).indexOf('stop') >= 0 && !s.clipped && s.glass.frost,
            tag + ': an animation the app can\'t play keeps the sky the page\'s (the glass still the frost picture)',
            { state: s.status.state, cannot: s.status.cannot, ops: s.ops.slice(before) });
        await page.evaluate(() => { document.getElementById('mz-slide-el').remove(); document.getElementById('mz-slide').remove(); window.hkSkyHandover.again(true); });
        // (a hand-over waits for quiet and spacing, then bakes: under a full run's load, longer than 40 s at a phone's size)
        say(await until(page, () => window.hkSkyHandover.status().state === 'playing', null, 75000), tag + ': ...and without it, the app\'s again');
        say(!errors.length, tag + ': no page errors', errors.slice(0, 3));
        await ctx.close();
      }
      // ---- a drawn wallpaper (Pinwheel, Motion Fast) on the Loft: the app's too, moving by its transform (no number)
      {
        const { ctx, page, errors } = await open('loft', true, input.wall);
        const tag = size + ' wallpaper';
        await sleep(1500);
        await page.evaluate(() => window.hkSkyHandover.again(true));
        const got = await until(page, () => window.hkSkyHandover.status().state === 'playing', null, 40000);
        const w = await page.evaluate(() => {
          const el = window.hkSky.element(), play = (window.__skyOps.filter((o) => o[0] === 'play').pop() || [])[1];
          const turns = !!(play && play.scene.nodes.some((n) => n.anims.some((a) => (a.t || []).some((k) => k.v.some((op) => op[0] === 'r')))));
          return { wm: el.getAttribute('data-wm'), wpv: el.hasAttribute('data-wpv'), turns, st: window.hkSkyHandover.status() };
        });
        say(got && w.wm === 'fast' && !w.wpv && w.turns, tag + ': a moving wallpaper is the app\'s, turning by its transform', w);
        say(!errors.length, tag + ': no page errors', errors.slice(0, 3));
        await ctx.close();
      }
      // ---- PAGES DRAWN BY THE APP (phase 41, hk-appdraw.js), on a Flat screen as the Kitchen's: each page its own ground
      {
        const { ctx, page, errors } = await open('loft', true, input.flat);
        const tag = size + ' pages';
        await until(page, () => { const d = window.__drawn(); return d.models > 0 && d.state && d.state.rest && d.pages.length > 1 && d.pages[0].blocks > 0 &&
                                         !d.missing.length && d.state.swipe[1] === ''; }, null, 30000);
        // (once the drawing is quiet: a whole drawing still to come takes a change with it)
        const quiet = () => until(page, () => { const n = window.__draw.length, t = performance.now();
          if (window.__qn !== n || window.hkAppDraw._.restWhy()) { window.__qn = n; window.__qt = t; return false; } return t - window.__qt > 700; }, null, 10000);
        let d = await page.evaluate(() => window.__drawn());
        say(d.hello && d.hello.v === 2 && d.hello.font === '/hk/fonts/SF-Pro.ttf', tag + ': the page says hello to the app, with its font', d.hello);
        say(d.pages.some((p) => p.rel === 0 && p.blocks > 2) && d.pages.some((p) => p.rel === 1 && p.path && p.blocks > 0) && d.texts > 5 && d.boxes > 2,
            tag + ': its drawing: the page shown and the page beside it, in blocks of boxes and text', { pages: d.pages, texts: d.texts, boxes: d.boxes, pics: d.pics });
        say(!d.missing.length, tag + ': ...every picture it draws sent', d.missing.slice(0, 5));
        // (each line's baseline where the page lays it: inside its box, a little below the middle -- the app drew it a
        // pixel off from its own metrics)
        const bases = await page.evaluate(() => {
          const m = window.__draw.filter((x) => x.op === 'model').pop().model, t = [];
          m.pages.forEach((p) => p.blocks.forEach((b) => b.items.forEach((i) => { if (i.k === 'text') t.push(i); })));
          const bad = t.filter((i) => !(i.by > i.y + i.h * 0.5 && i.by < i.y + i.h)).map((i) => [i.t, i.y, i.h, i.by]);
          return { texts: t.length, bad: bad.length, eg: bad.slice(0, 3) };
        });
        say(bases.texts > 5 && !bases.bad, tag + ': ...each line with its baseline', bases);
        say(d.fixed > 0 && d.hl && d.hl.to && d.hl.to[1], tag + ': ...the tab bar over them, its highlight and where it goes', d.hl);
        const here = d.pages.find((p) => p.rel === 0), next = d.pages.find((p) => p.rel === 1);
        say(here && next && here.bg && next.bg && here.bg !== next.bg && d.sky === here.bg && d.sent.indexOf(next.bg) >= 0,
            tag + ': ...each page\'s own ground, pictured, the one beside it to fade into', { here: here && here.bg, next: next && next.bg, sky: d.sky });
        say(d.physics && d.physics.START === 10 && d.physics.OMEGA === 0.028 && d.physics.TURN === 0.2, tag + ': ...and the swipe\'s numbers', d.physics);
        say(d.state && d.state.swipe && d.state.swipe[1] === '' && next.ok === '', tag + ': the page beside it is one the app can swipe to', d.state);
        // a picture let go (its page was in no drawing for a while, the app let it go too) is sent again with its block: a
        // block kept from before drew the Pages screen's tiles without their glyphs
        const letGo = await page.evaluate(() => {
          const m = window.__draw.filter((x) => x.op === 'model').pop().model, p = m.pages.find((q) => q.rel === 1);
          const it = p && [].concat(...p.blocks.filter((b) => !window.hkAppDraw._.rest(b.id)).map((b) => b.items)).find((i) => i.p);
          if (!it) return null;
          window.hkAppDraw._.forget(it.p);
          window.__draw.forEach((x) => { const ps = (x.model || x).pics; if (ps) delete ps[it.p]; });
          window.__goneMark = window.__draw.filter((x) => x.op === 'model').length;
          window.hkAppDraw._.again();
          return it.p;
        });
        const again = letGo && await until(page, () => window.__draw.filter((x) => x.op === 'model').length > window.__goneMark, null, 10000);
        d = await page.evaluate(() => window.__drawn());
        say(letGo && again && !d.missing.length, tag + ': ...a picture let go is sent again with its block', { letGo, again, missing: d.missing.slice(0, 3) });
        // a swipe: where the page would begin it, the app is asked, and the page moves nothing; landed, the page goes there
        const home = await page.evaluate(() => location.pathname);
        // (each block of the page beside, where it is drawn: it lands there -- the page parks it further out, and the
        // app's swipe stopped short by that gap, then jumped; 2026-12-11)
        const xsOf = (rel) => { const m = window.__draw.filter((x) => x.op === 'model').pop().model, p = m.pages.find((q) => q.rel === rel);
                                const o = {}; (p ? p.blocks : []).forEach((b) => { if (b.w > 40 && b.w < 2000) o[b.id] = b.x; }); return o; };
        const besideXs = await page.evaluate(xsOf, 1);
        // (where the page would begin its own swipe: on the page, off anything that keeps its own sideways swipe -- on a
        // phone, Home's middle is a row of its own)
        const x0 = Math.round(width * 0.6);
        const y0 = await page.evaluate(([x, h]) => {
          const st = window.hkPageSwipe._.state().ST, D = window.hkDrag;
          for (const f of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
            const y = Math.round(h * f);
            let el = document.elementFromPoint(x, y);
            while (el && el.shadowRoot) { const inner = el.shadowRoot.elementFromPoint(x, y); if (!inner || inner === el) break; el = inner; }
            const path = []; for (let n = el; n; n = n.parentNode || n.host || null) path.push(n);
            if (st && path.indexOf(st.view) >= 0 && !D.sideways(path, st.view)) return y;
          }
          return Math.round(h * 0.5);
        }, [x0, height]);
        await page.mouse.move(x0, y0);
        await page.mouse.down();
        for (let i = 1; i <= 6; i++) await page.mouse.move(x0 - i * 12, y0);
        d = await page.evaluate(() => window.__drawn());
        const still = await page.evaluate(() => { const P = window.hkPageSwipe._.state(); return !P.G && !P.A; });
        await page.mouse.up();
        const why = await page.evaluate(() => window.hkPageSwipe._.state().why);
        say(d.claims.length === 1 && d.claims[0].dir === 1 && still, tag + ': a swipe is handed to the app, the page moving nothing', { claims: d.claims, still, why, at: [x0, y0] });
        const [landedOk, early] = await page.evaluate((p) => { const r = window.hkAppDraw.app('landed', 1, p); return [r, window.hkAppDraw.claim(99, -1)]; }, next.path);
        say(landedOk === 'ok' && early === false, tag + ': the app lands it; no finger is handed over till the drawing of where it landed is out', { landedOk, early });
        const there = await until(page, (was) => { const d = window.__drawn(); return location.pathname !== was && d.path === location.pathname &&
                                                     d.state && d.state.path === location.pathname; }, home, 15000);
        d = await page.evaluate(() => window.__drawn());
        const left = d.pages.find((p) => p.rel === -1);
        say(there && left && left.at < 0 && left.path === home && !d.stats.landing, tag + ': ...the page goes there, and draws again with the page it left on its left',
            { path: d.path, pages: d.pages, landing: d.stats.landing });
        const hereXs = await page.evaluate(xsOf, 0), same = Object.keys(besideXs).filter((id) => id in hereXs);
        const off = same.filter((id) => Math.abs(besideXs[id] - hereXs[id]) > 1.5).map((id) => [id, besideXs[id], hereXs[id]]);
        say(same.length > 0 && !off.length, tag + ': ...each of its blocks where it was drawn beside', { same: same.length, off: off.slice(0, 4) });
        // (and says so once there and painted: the app shows the page till that drawing is out)
        const said = await page.evaluate((p) => window.__draw.some((m) => m.op === 'landed' && m.path === p), next.path);
        say(said, tag + ': ...and says it is there, painted (landed), before its drawing', { said });
        console.log('INFO ' + tag + ': drawing ' + JSON.stringify({ lastMs: d.stats.lastMs, reused: d.stats.reused, unread: d.stats.unread, flushes: d.stats.flushes }));
        // a run of flicks: the app lands on the page it drew, though the page beside this one is another -- as a tab tap would
        const back = await page.evaluate((h) => window.hkAppDraw.app('landed', 1, h), home);
        const gone = await until(page, (h) => location.pathname === h, home, 15000);
        say(back === 'not that page' && gone, tag + ': a landing on a page that isn\'t beside it goes to the page the app drew', { back, at: await page.evaluate(() => location.pathname) });
        // under the screensaver nothing is drawn (the background changing under it: a whole drawing each time); when it
        // lifts, one drawing, and the page not at rest till it is out
        await until(page, () => { const d = window.__drawn(); return d.state && d.state.rest && d.path === location.pathname; }, null, 15000);
        await quiet();
        // (the screensaver up: blocked() 'saver'. Not __hkAsleep alone: the sky sets that from what it sees, and took it back)
        await page.evaluate(() => { const S = window.hkSaver; window.__mzRun = S.running; S.running = () => true; window.dispatchEvent(new Event('hk-saver')); });
        const saver = await until(page, () => { const d = window.__drawn(); return d.state && d.state.why === 'saver'; }, null, 15000);
        const under = await page.evaluate(() => { window.__drawMark = window.__draw.length; return window.__drawn().models; });
        await page.evaluate(() => { const el = document.getElementById('hk-sky'); el.setAttribute('class', (el.getAttribute('class') || '') + ' mz-under'); });
        const held = await until(page, () => window.hkAppDraw.stats().held, null, 15000);
        const drewUnder = (await page.evaluate(() => window.__drawn().models)) - under;
        await page.evaluate(() => { window.hkSaver.running = window.__mzRun; window.dispatchEvent(new Event('hk-saver')); });
        const lifted = await until(page, () => { const d = window.__drawn(); return d.state && d.state.rest && !window.hkAppDraw.stats().held; }, null, 20000);
        const after = await page.evaluate(() => window.__draw.slice(window.__drawMark).filter((m) => m.op === 'model' || (m.op === 'state' && m.rest)).map((m) => m.op));
        say(saver && held && drewUnder === 0 && lifted && after[0] === 'model', tag + ': under the screensaver nothing is drawn; lifted, one drawing before it rests',
            { saver: !!saver, held: !!held, drewUnder, lifted: !!lifted, after: after.slice(0, 4) });
        // a sky write that ends where it began (the Flat sky's fade set one way and back, every few seconds) is no change;
        // a real one draws again
        const skyBefore = await page.evaluate(() => {
          const el = document.getElementById('hk-sky'), d = el && el.lastElementChild;
          if (!d) return null;
          const was = d.getAttribute('style') || '';
          d.style.outline = '1px solid red'; d.setAttribute('style', was);
          return window.hkAppDraw.stats().why.sky || 0;
        });
        await page.evaluate(() => { const el = document.getElementById('hk-sky'); el.setAttribute('class', (el.getAttribute('class') || '') + ' mz-real'); });
        await until(page, (b) => (window.hkAppDraw.stats().why.sky || 0) > b, skyBefore, 15000);
        const skyAfter = await page.evaluate(() => window.hkAppDraw.stats().why.sky || 0);
        say(skyBefore != null && skyAfter === skyBefore + 1, tag + ': a sky write that ends where it began draws nothing; a real one draws again', { skyBefore, skyAfter });
        // a card empty when the page was drawn (a clock's face mounted after the screensaver lifted) is no block of the
        // app's: read again once it has filled, it comes in a whole drawing (a block alone had nowhere to go in the app)
        await until(page, () => { const m = window.__draw.filter((x) => x.op === 'model').pop().model, p = m.pages.find((q) => q.rel === 0);
          return !!(p && p.blocks.length) && window.hkAppDraw.stats().state && window.hkAppDraw.stats().state.rest; }, null, 15000);
        const card = await page.evaluate(() => {
          const m = window.__draw.filter((x) => x.op === 'model').pop().model, p = m.pages.find((q) => q.rel === 0), b = p && p.blocks[0];
          if (!b) return null;
          const n = window.__draw.filter((x) => x.op === 'model').length, nb = window.hkAppDraw.stats().why['new block'] || 0;
          window.hkAppDraw._.inModel().delete(b.id);
          window.hkAppDraw._.reblock(b.id);
          return { id: b.id, n, nb };
        });
        const whole = card && await until(page, (c) => window.__draw.filter((x) => x.op === 'model').length > c.n &&
          (window.hkAppDraw.stats().why['new block'] || 0) > c.nb, card, 15000);
        say(card && whole, tag + ': a block the app\'s drawing lacks, read again, comes in a whole drawing', { card, whole });
        // a card changed while a long animation runs in it (a timer's progress) is read where it is, not when it ends; one
        // about to end is waited for
        const anim = await page.evaluate(() => {
          const m = window.__draw.filter((x) => x.op === 'model').pop().model, p = m.pages.find((q) => q.rel === 0), b = p && p.blocks[0];
          const A = window.hkAppDraw._, el = b && A.blockEl(b.id);
          if (!el || !el.animate) return null;
          const long = el.animate([{ opacity: 1 }, { opacity: 0.999 }], { duration: 60000 });
          const waitsLong = !!A.settling([b.id]);
          long.cancel();
          const short = el.animate([{ opacity: 1 }, { opacity: 0.999 }], { duration: 400 });
          const waitsShort = !!A.settling([b.id]);
          short.cancel();
          return { waitsLong, waitsShort };
        });
        say(anim && !anim.waitsLong && anim.waitsShort, tag + ': a card in a long animation is read at once; one about to end is waited for', anim);
        // a picture still loading when its block was read: read again once it has (its load is no change to the page)
        const slowPic = await page.evaluate(async () => {
          const m = window.__draw.filter((x) => x.op === 'model').pop().model, p = m.pages.find((q) => q.rel === 0);
          const b = p && p.blocks.find((q) => !window.hkAppDraw._.rest(q.id) && q.w > 60 && q.h > 40);
          const host = b && window.hkAppDraw._.blockEl(b.id);
          const el = host && (host.shadowRoot ? host.shadowRoot.querySelector('div') || host.shadowRoot : host);
          if (!el) return null;
          const img = document.createElement('img');
          img.style.cssText = 'position:absolute;left:4px;top:4px;width:24px;height:24px';
          img.src = '/mz-slow-picture.png';
          el.appendChild(img);
          const loaded = window.hkAppDraw.stats().why.loaded || 0;
          await window.hkAppDraw._.reblock(b.id);         // (read now, while it loads)
          return { id: b.id, loaded };
        });
        // (its block read again on its load: the count, as a whole drawing for another reason, the sky's, may draw it first)
        const gotPic = slowPic && await until(page, (c) => (window.hkAppDraw.stats().why.loaded || 0) > c.loaded, slowPic, 12000);
        say(slowPic && gotPic, tag + ': a picture that loads after its block was read: its block read again', { slowPic, gotPic });
        // a drawing made before the page's swipe knew its pages (as it loads) is made again till it has its page
        const noPage = await page.evaluate(() => {
          const P = window.hkPageSwipe, orig = P.pages, n = window.__draw.length;
          P.pages = () => null;
          window.hkAppDraw._.again();
          return new Promise((done) => {
            const t0 = performance.now();
            const look = () => {
              const m = window.__draw.slice(n).filter((x) => x.op === 'model').pop();
              if (m || performance.now() - t0 > 4000) { P.pages = orig; done({ n, empty: !!m && !m.model.pages.some((q) => q.rel === 0) }); } else setTimeout(look, 30);
            };
            look();
          });
        });
        const pageBack = noPage && noPage.empty && await until(page, (c) => window.__draw.slice(c.n).some((x) => x.op === 'model' && x.model.pages.some((q) => q.rel === 0)) &&
          (window.hkAppDraw.stats().why['no page yet'] || 0) > 0, noPage, 8000);
        say(noPage && noPage.empty && pageBack, tag + ': a drawing without its page is made again', { noPage, pageBack });
        // a flush on another page than the drawing's (a navigation nothing watched) makes a whole drawing
        const other = await page.evaluate(() => {
          const was = location.pathname + location.search, n = window.hkAppDraw.stats().why.path || 0;
          history.replaceState(history.state, '', '/mz-another-page');
          const m = window.__draw.filter((x) => x.op === 'model').pop().model, b = m.pages.find((q) => q.rel === 0).blocks[0];
          const el = window.hkAppDraw._.blockEl(b.id), cv = document.createElement('canvas');
          (el.shadowRoot || el).appendChild(cv);
          window.hkAppDraw.painted(cv);
          return new Promise((done) => setTimeout(() => { const got = (window.hkAppDraw.stats().why.path || 0) > n; history.replaceState(history.state, '', was); cv.remove(); done({ got }); }, 1500));
        });
        say(other && other.got, tag + ': a flush on another page than the drawing\'s makes a whole drawing', other);
        await until(page, () => { const m = window.__draw.filter((x) => x.op === 'model').pop().model;
          return m.path === location.pathname && m.pages.some((q) => q.rel === 0) && !(window.hkAppDraw.stats().state || { why: 'none' }).why; }, null, 10000);
        // a canvas a card paints by script: its painter says so, and its block is read again
        const paint = await page.evaluate(() => {
          const m = window.__draw.filter((x) => x.op === 'model').pop().model, p = m.pages.find((q) => q.rel === 0);
          const b = p && p.blocks.find((q) => !window.hkAppDraw._.rest(q.id) && q.w > 60 && q.h > 40);
          const host = b && window.hkAppDraw._.blockEl(b.id);
          const el = host && (host.shadowRoot ? host.shadowRoot.querySelector('div') || host.shadowRoot : host);
          if (!el) return null;
          const cv = document.createElement('canvas');
          cv.style.cssText = 'position:absolute;left:4px;top:4px;width:24px;height:24px';
          el.appendChild(cv);
          const n = window.hkAppDraw.stats().why.painted || 0;
          cv.getContext('2d').fillRect(0, 0, 10, 10);
          window.hkAppDraw.painted(cv);
          window.hkAppDraw.painted(document.createElement('canvas'));   // (one in no block: nothing)
          return { n };
        });
        const painted = paint && await until(page, (c) => (window.hkAppDraw.stats().why.painted || 0) === c.n + 1, paint, 8000);
        say(paint && painted, tag + ': a canvas painted by script: its block read again', { paint, painted });
        // a block empty when drawn, filled where nothing watches: read again a moment on, in a whole drawing
        const late = await page.evaluate(() => {
          const m = window.__draw.filter((x) => x.op === 'model').pop().model, p = m.pages.find((q) => q.rel === 0);
          const b = p && p.blocks.find((q) => !window.hkAppDraw._.rest(q.id) && q.items.length);
          if (!b) return null;
          window.hkAppDraw._.inModel().delete(b.id);
          const w = window.hkAppDraw.stats().why, n = w['empty again'] || 0, nb = w['new block'] || 0;
          window.hkAppDraw._.emptyAgain();
          return { n, nb };
        });
        // (read, filled, it comes in a whole drawing: the case of a block the app's drawing lacks, above. A read of that
        // card for another reason may find it first: 'new block')
        const lateIn = late && await until(page, (c) => { const w = window.hkAppDraw.stats().why; return (w['empty again'] || 0) > c.n || (w['new block'] || 0) > c.nb; }, late, 8000);
        say(late && lateIn, tag + ': a block empty when drawn is read again a moment on', { late, lateIn });
        // a card that changes is read again alone, and sent as that block (the app had only whole drawings: a Set copied
        // with [].slice.call is empty)
        await quiet();
        const alone = await page.evaluate(async () => {
          const A = window.hkAppDraw, m = window.__draw.filter((x) => x.op === 'model').pop().model, p = m.pages.find((q) => q.rel === 0);
          const b = p && p.blocks.find((q) => !A._.rest(q.id) && q.w > 60 && q.h > 40);
          const host = b && A._.blockEl(b.id), root = host && host.shadowRoot;
          if (!root) return null;
          const n = window.__draw.filter((x) => x.op === 'block' && x.block.id === b.id).length;
          const sp = document.createElement('span');
          sp.textContent = 'mz alone';
          sp.style.cssText = 'position:absolute;left:8px;top:8px;color:#fff';
          root.appendChild(sp);
          return { id: b.id, n, sp: true };
        });
        const sentAlone = alone && await until(page, (c) => window.__draw.filter((x) => x.op === 'block' && x.block.id === c.id).length > c.n, alone, 8000);
        await page.evaluate((c) => { const h = c && window.hkAppDraw._.blockEl(c.id); const sp = h && [...h.shadowRoot.querySelectorAll('span')].find((e) => e.textContent === 'mz alone');
          if (sp) sp.remove(); }, alone);
        say(alone && sentAlone, tag + ': a card that changes is read again alone and sent as its block', { alone, sentAlone });
        // under a pixel: a card's divider is drawn (0.95 px in a card at 0.95), a screen reader's text is not (a 1 px box,
        // CSS clip: the washer card's "1 of 2")
        const thin = await page.evaluate(async () => {
          const A = window.hkAppDraw, m = window.__draw.filter((x) => x.op === 'model').pop().model, p = m.pages.find((q) => q.rel === 0);
          const b = p && p.blocks.find((q) => !A._.rest(q.id) && q.w > 60 && q.h > 40);
          const host = b && A._.blockEl(b.id), root = host && host.shadowRoot;
          if (!root) return null;
          const line = document.createElement('div');
          line.style.cssText = 'position:absolute;left:12px;top:30px;width:0.5px;height:23px;background:rgb(1,2,3)';
          const say = document.createElement('div');
          say.textContent = 'mz say';
          say.style.cssText = 'position:absolute;left:8px;top:8px;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
          root.appendChild(line); root.appendChild(say);
          const out = await A._.extract();
          line.remove(); say.remove();
          const items = [].concat(...out.pages.map((q) => q.blocks)).filter((q) => q.id === b.id).flatMap((q) => q.items);
          return { id: b.id, line: items.some((i) => i.k === 'box' && i.h > 20 && i.h < 26 && i.w < 1 && /^#010203/.test(i.fill || '')),
                   say: items.some((i) => i.t === 'mz say') };
        });
        say(thin && thin.line && !thin.say, tag + ': under a pixel: a divider drawn, a screen reader\'s text not', thin);
        // a notification's banner (on the body, in no drawing): the page shown, and swiped by itself, till it has gone
        const note = await page.evaluate(() => {
          const N = window.hkNotify;
          if (!N) return null;
          N.show({ title: 'mz note', message: 'a check', test: true, icon: 'hk:bell' });
          return { up: N.up() };
        });
        const noteShown = note && note.up && await until(page, () => { const d = window.__drawn(); return d.state && d.state.why === 'notice' &&
                                                                     window.hkPageSwipe.plain(1) === 'notice'; }, null, 8000);
        await page.evaluate(() => window.hkNotify.clear());
        const noteGone = noteShown && await until(page, () => { const d = window.__drawn(); return !window.hkNotify.up() && d.state && d.state.why !== 'notice'; }, null, 8000);
        say(noteShown && noteGone, tag + ': a notification\'s banner: the page shown and swiped by itself till it has gone', { note, noteShown, noteGone });
        // ...one on the page beside too, in that page's coordinates, as a whole drawing has it (it came a page's width off)
        await quiet();
        const beside = await page.evaluate(async () => {
          const A = window.hkAppDraw, m = window.__draw.filter((x) => x.op === 'model').pop().model, p = m.pages.find((q) => q.rel === 1);
          const b = p && p.blocks.find((q) => !A._.rest(q.id) && q.w > 60 && q.h > 40 && q.items.some((i) => i.k === 'box'));
          const host = b && A._.blockEl(b.id), root = host && host.shadowRoot;
          if (!root) return null;
          const n = window.__draw.length;
          const sp = document.createElement('span');
          sp.textContent = 'mz beside';
          sp.style.cssText = 'position:absolute;left:8px;top:8px;color:#fff';
          root.appendChild(sp);
          const t0 = performance.now();
          let got = null;
          while (!got && performance.now() - t0 < 6000) {
            await new Promise((r) => setTimeout(r, 100));
            got = window.__draw.slice(n).filter((x) => x.op === 'block' && x.block.id === b.id).pop() || null;
          }
          sp.remove();
          const box0 = b.items.find((i) => i.k === 'box'), box1 = got && got.block.items.find((i) => i.k === 'box');
          return { id: b.id, at: p.at, was: box0 && box0.x, now: box1 && box1.x };
        });
        say(beside && beside.now != null && Math.abs(beside.now - beside.was) < 2, tag + ': ...and one on the page beside in its page\'s coordinates', beside);
        // a class on a tab (the page landed on) changes the color its icon inherits: the icon's block is read again, not kept
        const tabCls = await page.evaluate(() => {
          const A = window.hkAppDraw, bar = document.getElementById('hk-tabbar'), r = bar && bar.shadowRoot, tab = r && r.querySelector('.tab');
          if (!tab) return null;
          const m = window.__draw.filter((x) => x.op === 'model').pop().model;
          const inTab = m.fixed.filter((b) => { const e = A._.blockEl(b.id); for (let n = e; n; n = n.parentNode || n.host) if (n === tab) return true; return false; });
          if (!inTab.length) return { none: true };
          const st = document.createElement('style'); st.id = 'mz-red'; st.textContent = '.tab.mz-red{color:rgb(255,0,0)!important;transition:none!important}';
          r.appendChild(st);
          tab.classList.add('mz-red');
          return { gen: m.gen, ids: inTab.map((b) => b.id), pics: inTab.map((b) => JSON.stringify(b.items.map((i) => i.p || ''))) };
        });
        const recolored = tabCls && tabCls.ids && await until(page, (c) => {
          const m = window.__draw.filter((x) => x.op === 'model').pop().model;
          const blocks = window.__draw.filter((x) => x.op === 'block' && c.ids.indexOf(x.block.id) >= 0).map((x) => x.block);
          const now = (m.gen > c.gen ? m.fixed.filter((b) => c.ids.indexOf(b.id) >= 0) : []).concat(blocks);
          return now.some((b) => c.pics.indexOf(JSON.stringify(b.items.map((i) => i.p || ''))) < 0);
        }, tabCls, 8000);
        await page.evaluate(() => { const r = document.getElementById('hk-tabbar').shadowRoot; r.querySelector('.tab').classList.remove('mz-red'); const st = r.getElementById('mz-red');
          if (st) st.remove(); });
        say(tabCls && tabCls.ids && recolored, tag + ': a class on a tab: the icon inside it drawn again in the color it now inherits', { tabCls, recolored });
        // another site's picture the page may not read (the radar's street map): loaded again asking that site, and sent
        const foreign = await page.evaluate(async () => {
          const m = window.__draw.filter((x) => x.op === 'model').pop().model, p = m.pages.find((q) => q.rel === 0);
          const b = p && p.blocks.find((q) => !window.hkAppDraw._.rest(q.id) && q.w > 60 && q.h > 40);
          const host = b && window.hkAppDraw._.blockEl(b.id);
          const root = host && (host.shadowRoot || host);
          const el = root && [...root.querySelectorAll('div')].find((d) => d.getBoundingClientRect().width > 40 && d.getBoundingClientRect().height > 30);
          if (!el) return null;
          const pos0 = el.style.position;
          if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
          const img = document.createElement('img');
          img.style.cssText = 'position:absolute;left:6px;top:6px;width:23px;height:21px';
          await new Promise((ok) => { img.onload = img.onerror = ok; img.src = 'https://tile.openstreetmap.org/mz-check/5/8/11.png'; el.appendChild(img); });
          const m2 = await window.hkAppDraw._.extract();
          const it = [].concat(...m2.pages.map((q) => [].concat(...q.blocks.map((bb) => bb.items)))).find((q) => q.k === 'pic' && q.w === 23 && q.h === 21);
          img.remove(); el.style.position = pos0;
          return { loaded: img.naturalWidth > 0, item: !!it, sent: !!(it && (m2.pics || {})[it.p]) };
        });
        say(foreign && foreign.loaded && foreign.sent, tag + ': another site\'s picture the page may not read is loaded again, readable, and sent', foreign);
        // a whole drawing read while the bar's tab colors fade (a page landed): the bar read again when the fade ends
        const fade = await page.evaluate(() => {
          const bar = document.getElementById('hk-tabbar'), r = bar && (bar.shadowRoot || bar), tab = r && r.querySelector('.tab');
          if (!tab) return null;
          const n = window.hkAppDraw.stats().why.settled || 0;
          tab.animate([{ color: 'rgb(255, 0, 0)' }, { color: 'rgb(0, 0, 255)' }], { duration: 400 });
          window.hkAppDraw._.afterSettle();       // (what a whole drawing does once read)
          return { n };
        });
        const faded = fade && await until(page, (c) => (window.hkAppDraw.stats().why.settled || 0) > c.n, fade, 8000);
        say(fade && faded, tag + ': what fades as a whole drawing is read is read again when it ends', { fade, faded });
        // a card moving by script (the radar playing): the page shown while it moves, its block read when it stops
        await quiet();
        const mover = await page.evaluate(async () => {
          // (at rest first: the sky's own change, a moment before, says so before a mover would)
          for (let i = 0; i < 30 && window.hkAppDraw._.restWhy(); i++) await new Promise((r) => setTimeout(r, 100));
          const m = window.__draw.filter((x) => x.op === 'model').pop().model, p = m.pages.find((q) => q.rel === 0);
          const b = p && p.blocks.find((q) => !window.hkAppDraw._.rest(q.id) && q.w > 60 && q.h > 40);
          const host = b && window.hkAppDraw._.blockEl(b.id);
          const el = host && (host.shadowRoot ? host.shadowRoot.querySelector('div') || host.shadowRoot : host);
          if (!el || el.nodeType !== 1) return null;
          const A = window.hkAppDraw, n = A.stats().why['stopped moving'] || 0;
          A.moving(el, true);
          const during = A._.restWhy();
          A.moving(el, false);
          return { during, n };
        });
        const stopped = mover && await until(page, (c) => (window.hkAppDraw.stats().why['stopped moving'] || 0) > c.n && !/^moving/.test(window.hkAppDraw._.restWhy()), mover, 8000);
        say(mover && /^moving/.test(mover.during) && stopped, tag + ': a card moving by script: not at rest while it moves, read when it stops', { mover, stopped });
        // the screensaver's copy of the Side Pane (still there in its fade as it lifts) is no part of the page's drawing
        const saverPane = await page.evaluate(async () => {
          const SP = window.hkSidePane, kind = SP && SP.ORDER && SP.ORDER.find((k) => SP.section(k, 'less', { w: 300, h: 200 }));
          if (!kind) return null;
          const el = SP.section(kind, 'less', { w: 300, h: 200 });
          el.style.cssText = 'position:fixed;left:40px;top:120px;width:300px;height:200px;z-index:5';
          document.body.appendChild(el);
          el.setAttribute('mode', 'saver');
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const drawn = ((el.shadowRoot && el.shadowRoot.textContent) || '').trim().length;
          const m = await window.hkAppDraw._.extract();
          const inside = m.pages.find((q) => q.rel === 0).blocks.filter((b) => b.x >= 30 && b.y >= 110 && b.x + b.w <= 350 && b.y + b.h <= 330 && !b.rest);
          el.remove();
          return { kind, drawn, inside: inside.length };
        });
        say(saverPane && saverPane.drawn > 0 && saverPane.inside === 0, tag + ': the screensaver\'s Side Pane is not drawn with the page', saverPane);
        // a text in a scaled card: the size it shows at, and its own (the font's optical size is taken from that, as Chrome's)
        const scaled = await page.evaluate(async () => {
          const P = window.hkPageSwipe, st = P && P.pages ? P.pages() : null;
          if (!st || !st.el) return null;
          const box = document.createElement('div');
          box.style.cssText = 'position:absolute;left:40px;top:140px;transform:scale(0.95);transform-origin:0 0;font-size:22px;font-weight:700;color:#fff';
          box.textContent = 'Scaled date 11';
          (st.el.shadowRoot || st.el).appendChild(box);
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const m = await window.hkAppDraw._.extract();
          box.remove();
          let it = null;
          m.pages.find((q) => q.rel === 0).blocks.forEach((b) => b.items.forEach((i) => { if (i.t === 'Scaled date 11') it = i; }));
          return it && { size: it.size, os: it.os };
        });
        say(scaled && Math.abs(scaled.size - 20.9) < 0.2 && scaled.os === 22, tag + ': a scaled text: the size it shows at and its own', scaled);
        // a drawing with no page in it (made as the page loaded) is never one to show
        const empty = await page.evaluate(() => {
          const A = window.hkAppDraw._, last = window.__draw.filter((x) => x.op === 'model').pop().model;
          return { empty: A.drawn({ path: location.pathname, pages: [] }), last: A.drawn(last) };
        });
        say(!empty.empty && empty.last, tag + ': a drawing without its page is not at rest', empty);
        await shot(page, 'app-pages');
        say(!errors.length, tag + ': no page errors', errors.slice(0, 3));
        await ctx.close();
      }
      // ---- the Den: Sky Drawn by the App off -- nothing handed over, the app told so
      {
        const { ctx, page, errors } = await open('den', true);
        const tag = size + ' den';
        await page.evaluate((s) => { window.hkSky._pin(s); }, RAIN);
        await sleep(1500);
        await page.evaluate(() => window.hkSkyHandover.again(true));
        await sleep(4000);
        const s = await page.evaluate(() => window.__state());
        say(s.status.state === 'off' && s.ops.join(' ') === 'switch' && !s.clipped && !s.glass.frost, tag + ': setting off: nothing handed over, the app told so',
            { state: s.status.state, ops: s.ops });
        const sw = await page.evaluate(() => window.__skyOps[0]);
        say(sw && sw[1] && sw[1].on === false, tag + ': ...as off', sw);
        say(!errors.length, tag + ': no page errors', errors.slice(0, 3));
        await ctx.close();
      }
      // ---- a browser: no bridge, nothing of it runs
      {
        const { ctx, page, errors } = await open('loft', false);
        const tag = size + ' browser';
        await page.evaluate((s) => { window.hkSky._pin(s); }, RAIN);
        await sleep(2500);
        const s = await page.evaluate(() => window.__state());
        say(s.status.state === 'off' && !s.styled && !s.clipped && !s.glass.frost, tag + ': no bridge: nothing of it runs', s.status);
        say(!errors.length, tag + ': no page errors', errors.slice(0, 3));
        await ctx.close();
      }
    }
  } catch (e) {
    fails++;
    console.log('FAIL ' + (e && e.stack || e));
  } finally {
    await browser.close();
  }
  process.exitCode = fails ? 1 : 0;
})();
