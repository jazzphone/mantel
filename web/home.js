// home.js -- Mantel's bootstrap for an HK dashboard: every page of it, with HK's own card code and
// no Lovelace.
//
//   /<dashboard>/<view>   e.g. /dashboard-kitchen/home, /dashboard-kitchen/lights
//                         (/home goes to the default screen's Home)
//
// What Lovelace does (hui-root, hui-view, hui-card) is HK's view host (web/hk/shell/hk-view-host.js):
// it draws the view the address names from the strategy's output, makes each card, hands it the
// client through the host adapter's bridge, follows client updates and swaps views on HK's own
// navigation. This file only connects Mantel's pieces: the hub, the host snapshot and its client,
// the host shell, and the narrowing of the hub subscription to what the pages seen so far read.
// first: the page's address prefix (HA App mode, Ingress; '' everywhere else) -- shim/base.js
import { mantelUrl, hkV } from './shim/base.js';
import './client/hk-client.js';
import './client/hk-card-state.js';
import './client/hk-host-shell.js';
import './shim/mantel-shell.js';
import './cards/hk-metric.js';
import './shim/mantel-client.js';
import './shim/mantel-native.js';     // the iPhone and iPad app's hooks (nothing without its bridge)
import './shim/ha-elements.js';
import '/hk/elements/hk-elements.js';
import '/hk/modules/hk-np-strip.js';    // the music players' controls strip (2026-11-09)
import '/hk/modules/hk-roller.js';      // the timer wheels (2026-11-09)
import '/hk/modules/hk-vacuum-art.js';  // the vacuum drawn (2026-11-09)
import '/hk/modules/hk-laundry.js';  // laundry read and drawn (phase 22)
import '/hk/modules/hk-dishwasher.js';  // the dishwasher read and drawn (phase 39)
import '/hk/modules/hk-tv.js';  // a room's TV and its player, read (phase 23)
import '/hk/modules/hk-water.js';  // Flowprint's fixtures, found and drawn (phase 38)
import '/hk/modules/hk-kit.js';  // the parts the New cards are built from (phase 34)
import { Host, toast } from './shim/mantel-host.js';
import { Hub } from './shim/hub.js';
import { startAgain, started } from './shim/boot-retry.js';
import { pageHealth } from './shim/page-health.js';
import { pageMemory } from './shim/page-reads.js';    // what each page read, kept across loads (narrowing)
import { loadRegistry, followRegistry } from './shim/registry-sync.js';   // the registries follow the house   // how this page is doing, told to Mantel's log and its Performance page
import '/hk/shell/hk-view-host.js';
// HK's own toast layer: Mantel draws no toast of its own (hkShell.hostToast() is false)
import '/hk/shell/hk-overlays.js';

// THE APP WAITS FOR THE SCREEN, NOT THE FILE (2026-11-08): the iPhone and iPad app showed this page as soon as its file
// had loaded, before the house's states had come, so a slow open showed tiles with no names that did nothing. This page
// says it will tell the app when its first screen is drawn (`mantelNative.drawn`, below); until then the app keeps the
// last screen's still up. (Read by HouseWebView.swift as the file finishes loading; a page without it is shown then.)
window.__mantelWillDraw = true;
const T0 = performance.now();
const marks = { module_start: Math.round(T0) };   // ms since navigation start; the others are ms after it
const mark = (n) => { marks[n] = Math.round(performance.now() - T0); };
window.__mantelMarks = marks;
window.__mantelHub = null;

const seg = location.pathname.split('/')[1];

const json = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
const hub = new Hub();
window.__mantelHub = hub;
// Commands: only a server whose operator turned the gateway on sends `capabilities` (commands: true);
// clients made after that carry actions (mantel-client.js). Until then, and on every other server,
// the action port refuses with commands_disabled and nothing is sent.
window.hkMantelClient.useCommands(hub);
let hostForCaps = null;
hub.onCapabilities = () => { if (hostForCaps) hostForCaps._publish(); };
// ONE failed request at the start (a 503 while Mantel restarts, a socket dropped as it opened) left the page blank
// for good, a wall tablet too: it starts again from the top, a little later each time (shim/boot-retry.js).
const RETRY_KEY = 'mantel_boot_retry';
let boot;
try {
  boot = await Promise.all([
    loadRegistry(mantelUrl('/api/registry')), json(mantelUrl('/api/me')), json(mantelUrl('/api/fixtures')),
    // the card list asked for with the page (shim/early-cards.js); asked for again here if that did not answer
    (window.__mantelCardList || Promise.reject()).catch(() => json(mantelUrl('/api/hk-cards'))), hub.connect(),
    // Music Assistant / go2rtc under Mantel's own address, when this server serves them (media_proxy.py)
    json(mantelUrl('/api/services')).catch(() => ({})),
  ]);
} catch (e) {
  await startAgain(RETRY_KEY, e);                 // this start goes no further
}
started(RETRY_KEY);
const [{ registry, digest: registryDigest }, user, fixtures, cardList, , services] = boot;
// {core, lazy} (mantel_server/hk_cards.py): the core files are imported below, the lazy ones on first use
const cards = cardList.core || [];
const health = pageHealth(hub, 'home', marks);
window.hkMantelShell.setServices(services);
window.hkMantelShell.setRole(user.role);
window.hkMantelShell.setHaAddress(user.ha_address);
window.hkMantelShell.setRoom(user.room);
window.hkMantelShell.setAtTablet(user.at_tablet === true);      // hkShell.atTablet: no Edit mode at a wall tablet
mark('inputs');

const [config, themes] = await Promise.all([
  hub.read({ type: 'get_config' }).catch(() => ({})),
  hub.read({ type: 'frontend/get_themes' }).catch(() => ({ themes: {}, default_theme: 'default' })),
]);
const host = new Host({
  hub, registry, fixtures, user: { id: user.ha_user_id, name: user.name, is_owner: user.role === 'owner',
                                  is_admin: user.role === 'owner' || user.role === 'admin', credentials: [], mfa_modules: [] },
  config, themes,
});
host.installLookups();
// an area renamed in Home Assistant reaches this page without a reload (before the first subscribe: the snapshot
// says which registry this page may see)
const registryFollowed = followRegistry(hub, host, mantelUrl('/api/registry'), registryDigest);
// (the registry this page holds, as the server names it: what is kept across loads keys on it -- the Home sheet's)
window.__mantelRegistryDigest = () => registryFollowed.digest;
hostForCaps = host;
if (hub.commandsEnabled()) host._publish();     // capabilities came before the host: new clients now act
window.hkMantelShell.install(host);
window.__mantel = host;

// every snapshot (the first, and each after a change of subscription) settles whoever waits for one
let snapshotWaiters = [];
let narrowed = false;                  // (narrowing: below) declared here, read by every snapshot
const houseIds = new Set();            // every entity id of the house, from each whole-house snapshot
const needed = new Set();              // the states the narrowed subscription keeps (narrowing: below)
const pinned = new Set();              // ...whatever page is up: a pop-up's, a notification's
let missTimer = 0;
let memory = null, rememberT = 0;      // what each page read, kept across loads (narrowing: arrive, rememberSoon)
// KEEP ONE MORE STATE: added to what the narrowed subscription keeps, and, once the page has narrowed,
// the hub asked again (batched). Before that the whole house is here, and narrowing keeps `needed`.
// (`pin`: for good -- nothing on a page reads it until it is wanted. One a card asked for and missed is kept for
// as long as what reads it is on the screen: wanted(), below.)
function keep(id, pin) {
  if (typeof id !== 'string' || !houseIds.has(id)) return;
  if (pin) pinned.add(id);
  if (needed.has(id)) return;
  needed.add(id);
  if (!narrowed) return;
  window.__mantelNarrow = needed.size;
  rememberSoon();
  clearTimeout(missTimer);
  missTimer = setTimeout(() => { if (narrowed) hub.subscribe([...needed], [], false); }, 150);
}
// A NOTIFICATION'S SHEET (hk-notify.js): a tap on the banner opens its accessory's sheet -- for what a
// camera sees, the camera's, live -- or its camera's from the picture. Often nothing on the pages seen
// reads that entity (the alarm, a doorbell's camera, a door on another page), so the narrowed page has
// no state for it: the sheet could not open, nor HK's generic one, and the tap only took the banner
// away (2026-10-19). Kept as the notification arrives, so its state is here well before the tap.
window.addEventListener('hk-house-event', (e) => {
  const n = e && e.detail;
  if (n && n.type === 'notification') [n.sheet, n.entity, n.camera].forEach((id) => keep(id, true));
});
const nextSnapshot = () => new Promise((res) => snapshotWaiters.push(res));
// (a narrowed page's next set comes as only what changed -- `delta`: hub.js subscribe)
hub.onSnapshot = (m) => { if (!narrowed) for (const id of Object.keys(m.entities || {})) houseIds.add(id);
  if (m.delta) host.applyDelta(m.entities, m.removed); else host.applySnapshot(m.entities); const w = snapshotWaiters; snapshotWaiters = [];
  w.forEach((f) => f()); };
const first = nextSnapshot();
// ...and every entity that joins the house while the whole house is subscribed (a diff's `added`): it is the
// house's as much as a snapshot's, and a card that reads it after the page narrowed must be able to ask again
// (2026-10-29: sensors added after the last snapshot were never kept, and their cards stayed at nothing)
hub.onDiff = (m) => { if (!narrowed) for (const id of Object.keys(m.added || {})) houseIds.add(id); host.applyDiff(m); };
hub.subscribe([], [], true);
await first;
mark('states');

// HA's frontend keeps /<dashboard>/<view>; so does this page (HK reads the first segment).
// (hkV: the build's ?v= on an address put together here, shim/base.js)
// (a file that didn't come is asked for again, twice, at an address of its own: a browser keeps a failed module's
// answer for its address; the third audit pass, 2026-11-01)
// A FILE CUT INTO PARTS (tools/split_js.py: hk-strategy.js, the core cards, ...) is there once its parts have run, a round
// trip after the file: each shell keeps a promise of that in window.__hkSplitReady under its file's name, and imp() waits
// for the one it imported -- only that one: another file's parts (the sky's, the screensaver's) never hold this page up.
// A part that never came is said here and by its loader; the page goes on, as with a file that didn't come.
const partsOf = (u) => {
  // (keyed by its folder and name, `modules/hk-settings`: two shells share a file name -- phase 25)
  const name = u.split('?')[0].split('/').slice(-2).join('/').replace(/\.js$/, '');
  const ready = (window.__hkSplitReady || {})[name];
  return ready ? ready.catch((e) => console.error('[mantel] the parts of', u, 'did not load', e)) : null;
};
const imp = async (u) => {
  for (let n = 0; ; n++) {
    let m;
    try { m = await (n ? import(hkV(u) + (hkV(u).includes('?') ? '&' : '?') + 'retry=' + n) : import(hkV(u))); } catch (e) {
      if (n >= 2) { console.error('[mantel] could not load', u, e); return undefined; }
      await new Promise((r) => setTimeout(r, 1000 * 2 ** n));
      continue;
    }
    await partsOf(u);
    return m;
  }
};
for (const m of ['modules/hk-settings-defaults.js', 'modules/hk-settings.js', 'iconset/hk-icons.js',
                 'modules/tesla-viewport.js', 'modules/hk-tap.js', 'modules/hk-header.js', 'modules/hk-loader.js',
                 'modules/hk-pairs.js', 'cards/hk-strategy.js']) await imp('/hk/' + m);
// ONLY THE CARDS A SCREEN USES (2026-10-29): the other card files are hk-loader.js's to import, the first time
// one of their cards is asked for
if (window.hkNeed) window.hkNeed.arm(cardList.lazy || {});
// A WALL TABLET THAT LISTENS (the Intercom, 17.4): only a device session asks the Intercom's feed on its own, and loads the
// Intercom's code only if the snapshot says this tablet listens. No other page does either (shim/mantel-client.js).
if (user.at_tablet === true) window.hkMantelClient.listenAtDevice(hub);
// THE SCREENSAVER ALONE (?hk_preview=saver, Settings' preview of a screen's screensaver, 2026-10-31): the base of the
// cards only -- the screensaver's corner cards are lazy ones, asked for as it makes them -- no strategy run, no
// view drawn. The screensaver reads this screen's settings itself (hk-saver.js fromSettings) and is shown as soon
// as it is here; Settings hands it each change (hkSaver.preview). A page laid out at the screen's own size, so it
// is drawn exactly as the screen draws it.
const SAVER_ONLY = new URLSearchParams(location.search).get('hk_preview') === 'saver';
if (SAVER_ONLY) cards.splice(0, cards.length, ...cards.filter((c) => c === 'hk-base.js'));
await Promise.all(cards.map((c) => imp('/hk/cards/' + c)));
mark('code');
// shown inside Home Assistant (a Webpage dashboard): its header and sidebar as the screen says, and the way back
// (ha-frame.js; Mantel Link's script listens on Home Assistant's side)
import('./shim/ha-frame.js').then((m) => m.start()).catch((e) => console.error('[mantel] ha-frame', e));

// THE HOUSE'S POP-UPS (hk-detail.js, `popup` through the same event): asked for on whatever page is up, the
// sheet opens at once and needs the state of what it shows -- a doorbell's camera, the alarm, the accessories
// of a group (those without a state are left out of the sheet), a card's entities. Nothing on the pages seen
// need read them, so the narrowed page held none of it (a camera pop-up opened nothing, 2026-10-19). Unlike a
// notification, nothing arrives ahead of it to keep them on: every one a pop-up names is kept from the start
// (any string of a pop-up that is an entity of the house: its entity, entities, cards), and again when the
// pop-ups change.
function keepPopups() {
  const S = window.hkSettings;
  const walk = (v) => {
    if (typeof v === 'string') keep(v, true);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  if (S) walk([S.get('popups', null) || [], S.get('security.alarm', null)]);
}
keepPopups();
if (window.hkSettings && window.hkSettings.onChange) window.hkSettings.onChange(keepPopups);
if (!(window.hkCards && window.hkCards.TILE)) {
  await new Promise((res) => window.addEventListener('hk-cards-ready', res, { once: true }));
}

if (SAVER_ONLY) {
  window.hkMantelShell.saverOnly();
  // (hk-saver.js sets hkSaver once its parts, web/hk/saver/, have run: a beat after the file itself)
  for (let i = 0; i < 100 && !(window.hkSaver && window.hkSaver.preview); i++) await new Promise((res) => setTimeout(res, 100));
  if (window.hkSaver && window.hkSaver.preview) window.hkSaver.preview(true);
  window.__mantelReady = true;
  await new Promise(() => {});                    // nothing more: no view on this page
}
// (the strategy reads the whole house to decide what to draw: none of it is a surface's own read, Host.seen)
const build = async () => { host.building = true; try { return await window.hkStrategy.generate({}, host.client); } finally { host.building = false; } };
const cfg = await build();
mark('strategy');
// the page about to be drawn: every card file it names asked for now, nested cards' too, together (the view host
// would ask for each as it makes its card, and a container's children only once the container has drawn)
{
  const views = cfg.views || [], at = location.pathname.split('/')[2] || '';
  const first = views.find((v) => v && v.path === at) || views[0];
  if (first && window.hkNeed) window.hkNeed.config(first);
}

// NARROWING: after a page is first drawn, note which states the screen really reads and narrow the hub
// subscription to those: the page shown and the pages beside it (wanted(), below; a page left is asked for
// again before it is shown: ensure). The strategy needed the whole house to decide what to draw, the cards do
// not. A page not seen yet widens the subscription again first, so it is drawn with the whole house; one asked
// for and missed is added (onMiss).
const narrowing = new URLSearchParams(location.search).get('narrow') !== '0';
let narrowTimer = 0, narrowPending = false;
// SELF-HEALING: every entity id the house has (from each whole-house snapshot). A card that reads one
// after the page narrowed -- a timer, a later render, a path the recorded pass missed -- adds it, and the
// hub is asked again (batched), so the card never stays "unknown" (seen on the Vacuums page, 2026-10-18).
host.onMiss = (id) => { if (narrowed) keep(id); };
// (...but not a walk of the whole house: what it asked for is given back -- mantel-host.js _scanned)
host.onScan = (ids) => { for (const id of ids) needed.delete(id); window.__mantelNarrow = needed.size; };
// ...AND NARROWED AGAIN, WHOEVER WIDENED IT (2026-11-14, the Kitchen's tablet: the whole house, 4,566 states and two
// updates a second, each 50-135 ms of every card's work, long after the page had narrowed to 300). Only a page's
// first showing narrowed again (onView, warmed) -- and a widening may end in none: the idle return's address
// (`/<screen>/0`, a view by its number) read as a page not seen, a tap overtaken by the next one, a page that
// could not be built. So every widening is followed up: WIDE_MS on, a page still wide with no narrowing on its way
// narrows to what the screen has read.
const WIDE_MS = 8000;
let wideTimer = 0;
async function widen() {
  if (!narrowed) return;
  narrowed = false;
  narrowPending = false;
  clearTimeout(narrowTimer);
  host.recording = false;
  const got = nextSnapshot();
  hub.subscribe([], [], true);
  clearTimeout(wideTimer);
  wideTimer = setTimeout(() => { if (!narrowed && !narrowPending) narrowSoon(window.__mantelView); }, WIDE_MS);
  await got;
}
// (`view`: the page's config. Its cards whose code a page loads on first use (hk-loader.js hkNeed) are waited for
// first: a card not defined yet reads nothing in the recorded pass, and the page narrowed to none of its states
// (2026-10-29, a Cameras page opened straight away)
let narrowRun = 0;
async function narrowSoon(view) {
  if (!narrowing) return;
  clearTimeout(narrowTimer);
  narrowPending = true;
  const run = ++narrowRun;
  if (window.hkNeed && view) await window.hkNeed.config(view).catch(() => {});
  if (run !== narrowRun) return;
  const pass = () => requestAnimationFrame(() => {
    // (every card on the page drawn again is no job for under a finger, or for a page on its way home)
    if (window.hkPageSwipe && window.hkPageSwipe.moving && window.hkPageSwipe.moving()) { narrowTimer = setTimeout(pass, 400); return; }
    host.reads.clear();
    host.recording = true;
    viewHost.refresh();                          // one more pass over every card on the page, recorded:
    // ...drawn, not only offered the client: a card's gate passes on an unchanged client, and one whose signature
    // reads no state (Energy's) then read nothing here, so its sensors were left out (hk-base.js redrawAll)
    if (window.hkCards && window.hkCards.redrawAll) window.hkCards.redrawAll();
    narrowTimer = setTimeout(() => {
      host.recording = false;
      // (what the pages on the screen read, and what is read outside any card -- the Side Pane, the menu, the tab
      // bar, the screensaver: wanted(); and the pass's own, for a card the host does not follow)
      const w = wanted();
      for (const k of host.reads) if (host._states[k]) w.add(k);
      // (already narrowed to just these -- a page whose states were kept from before: nothing to ask the hub)
      const same = narrowed && sameAs(w);
      needed.clear();
      for (const k of w) needed.add(k);
      window.__mantelNarrow = needed.size;
      narrowed = true;
      narrowPending = false;
      if (!same) hub.subscribe([...needed], [], false);     // snapshot arrives again, then only these entities' diffs
      mark('narrowed');
      rememberSoon();
    }, 1500);
  });
  narrowTimer = setTimeout(pass, 1500);
}

// THE PAGES ON THE SCREEN, NOT EVERY PAGE THERE HAS BEEN (2026-11-14, the owner: "if a user flips through pages
// quickly, they are penalized for doing that because things build up?"). A narrowed screen kept every state any page
// it had shown ever read: after Energy and Power, Home took every update of their sensors for as long as the page
// was up. What it keeps now is what is on the screen: the states read by the page shown and the pages a swipe keeps
// beside it (the host takes down what each card reads: mantel-client.js entry), what is read outside any card and
// has been lately (the Side Pane, the tab bar, the screensaver: Host.ambientIds), and what is pinned (a pop-up's, a
// notification's). Looked at again a moment after each page change, and the hub asked only when it differs.
// A page left is remembered by what it read (pageIds): shown again, its states are asked for first (ensure), so it
// never draws from what it knew an hour ago.
// ...BUT NOT LET GO AT ONCE, AND THE FIRST PAGE NEVER (the same day, the owner: "going back and forth between the
// pages and the home page... the content from the previous page carries over to the home screen. It does update a
// moment later"). Let go 1.5 s after it was left, a page tapped back to waited for the hub to send its states again
// -- 0.3 s on the Loft's tablet, and 2 s (ensure's limit) with the tablet busy, after which Home drew with none --
// while the address had changed at the tap: Home's sky, Side Pane and tab bar over the Calendar's cards. So a page
// keeps its states PAGE_KEEP_MS after it was last on the screen, and the screen's first page -- where the idle return
// and the Home tab go -- for as long as the screen is up. Flipping through every page still ends with only what is
// on the screen, a few minutes later.
const PAGE_KEEP_MS = 3 * 60 * 1000;
const pageIds = new Map();             // a page's path -> the states its view and cards read
const pageAt = new Map();              // a page's path -> when it was last on the screen (shown, or kept beside the one shown)
function readsOf(e) {
  const ids = new Set();
  for (const el of [e.el].concat(e.cards || [])) if (el && el.__hkReads) for (const id of el.__hkReads) ids.add(id);
  return ids;
}
function wanted() {
  const w = new Set(pinned), now = Date.now();
  for (const id of host.ambientIds()) w.add(id);
  for (const e of viewHost.entries()) {
    const ids = readsOf(e);
    if (ids.size) pageIds.set(e.path, ids);
    if (e.shown || e.held) pageAt.set(e.path, now);
    const at = pageAt.get(e.path);
    if (e.shown || e.held || e.index === 0 || (at !== undefined && now - at < PAGE_KEEP_MS)) for (const id of ids) w.add(id);
  }
  for (const id of w) if (!houseIds.has(id)) w.delete(id);
  return w;
}
let renarrowT = 0;
function renarrowSoon(ms) {
  if (!narrowing) return;
  clearTimeout(renarrowT);
  renarrowT = setTimeout(renarrow, ms === undefined ? 1500 : ms);
}
function sameAs(w) {
  if (w.size !== needed.size) return false;
  for (const id of w) if (!needed.has(id)) return false;
  return true;
}
function renarrow() {
  if (!narrowed || narrowPending) return;
  // (not under a finger, or with a page on its way home: the hub's answer is every card looking again)
  if (window.hkPageSwipe && window.hkPageSwipe.moving && window.hkPageSwipe.moving()) { renarrowSoon(600); return; }
  const w = wanted();
  if (sameAs(w)) return;
  rememberSoon();
  needed.clear();
  for (const id of w) needed.add(id);
  window.__mantelNarrow = needed.size;
  hub.subscribe([...needed], [], false);
}
// A PAGE SEEN BEFORE, ABOUT TO BE SHOWN OR MADE READY: the states it read, if the screen has let them go
async function ensure(path) {
  if (!narrowed) return;
  const ids = pageIds.get(path);
  if (!ids) return;
  let asked = false;
  for (const id of ids) if (!needed.has(id) && houseIds.has(id)) { needed.add(id); asked = true; }
  if (!asked) return;
  window.__mantelNarrow = needed.size;
  const got = nextSnapshot();
  hub.subscribe([...needed], [], false);
  await Promise.race([got, new Promise((res) => setTimeout(res, ENSURE_MS))]);
}
// (as long as a page shown again waits for its states: the old page stands under the new page's sky meanwhile)
const ENSURE_MS = 800;
// A PAGE NOT SEEN SINCE THIS LOAD, SEEN BEFORE IT (2026-12-01, the Kitchen's tablet: the first tap on each page after every
// load widened the feed -- a 1.38 MB snapshot of ~6,400 states, ~320 ms of the tablet's main thread, and every update of
// the whole house until the page narrowed again). What each page read is kept across loads (shim/page-reads.js, under
// the page's config: a page built differently remembers nothing), and a page it remembers is asked for as a page seen
// in this load is (ensure): its states added to what the screen keeps, no widening. Narrowed again after from what its
// cards then read (renarrow; a page with nothing remembered is recorded as before, narrowSoon), and what a card reads
// that it did not before is a miss, kept as any miss is (onMiss -> keep). `?reads=0` remembers nothing.
if (narrowing && new URLSearchParams(location.search).get('reads') !== '0') {
  try { memory = pageMemory(window.localStorage, seg); } catch (e) { /* no storage: every first visit widens */ }
}
const fromMemory = new WeakSet();      // the page configs whose first visit came from what was kept
function arrive(view, path) {
  const kept = narrowed && memory && view ? memory.get(path, view) : null;
  // (an entity it read gone from the house: the page is not what it was -- the whole house, as before. One that read
  // nothing needs nothing)
  if (!kept || [...kept].some((id) => !houseIds.has(id))) return widen();
  fromMemory.add(view);
  if (!pageIds.has(path)) pageIds.set(path, kept);
  pageAt.set(path, Date.now());
  window.__mantelRemembered = (window.__mantelRemembered || 0) + 1;
  return ensure(path);
}
// ...and a page first drawn from them, narrowed again once its cards' code is here and they have read (as narrowSoon
// waits, without its recorded pass: what each card read is taken down as it is told)
function settled(view) {
  const go = () => { renarrowSoon(); rememberSoon(); };
  if (window.hkNeed && view) window.hkNeed.config(view).then(go, go); else go();
}
// KEPT: what the pages held read (a moment after a narrowing; written only when it changed)
function rememberSoon() {
  if (!memory) return;
  clearTimeout(rememberT);
  rememberT = setTimeout(() => {
    for (const e of viewHost.entries()) {
      if (!e.view) continue;
      const ids = readsOf(e);
      for (const id of ids) if (!houseIds.has(id)) ids.delete(id);
      memory.put(e.path, e.view, ids);
    }
  }, 2500);
}
// THE WHOLE HOUSE, ASKED FOR (hkShell.wholeHouse: the Home sheet decides what to draw from every room's accessories,
// and from a narrowed screen's states it drew 19 cards of the house's 28 -- 2026-11-14). Widened as for a page not
// seen yet, and narrowed again a moment later to what is then on the screen: what the sheet's cards read is read
// outside any page, and kept while it is (mantel-client.js told).
// (true, no promise, while the whole house is here already: before the first narrowing, or with one on its way)
// ...OR ONLY THESE (`ids`: what it drew the last time it had the whole house): the whole house is 4,566 states read
// and every card looking again, over a second of the Kitchen's tablet -- asked for once, not at every opening.
window.__mantelWholeHouse = (ids) => {
  if (!narrowed) return true;
  if (!Array.isArray(ids) || !ids.length) {
    return widen().then(() => { if (!narrowPending) narrowSoon(window.__mantelView); return true; });
  }
  let asked = false;
  for (const id of ids) if (houseIds.has(id) && !needed.has(id)) { needed.add(id); asked = true; }
  if (!asked) return true;
  window.__mantelNarrow = needed.size;
  const got = nextSnapshot();
  hub.subscribe([...needed], [], false);
  return Promise.race([got, new Promise((res) => setTimeout(res, 2000))]).then(() => true);
};
window.addEventListener('hk-swipe-landed', () => renarrowSoon());
// (what is read outside any card is let go a quarter of an hour after it was last read, a page left PAGE_KEEP_MS
// after: looked at now and then -- a look is a walk of the pages' sets, and the hub is asked only when they differ)
setInterval(() => renarrowSoon(), 60 * 1000);

const viewHost = window.hkViewHost.create({
  container: document.getElementById('view'),
  config: cfg,
  client: host.client,
  base: '/' + seg,
  willShow: (view, firstVisit, path) => (firstVisit ? arrive(view, path) : ensure(path).then(() => renarrowSoon())),
  // (a page made ready beside this one, for a swipe, was widened for: narrowed again with its states in. A narrowing already
  // on its way takes them too, and isn't put off: the pass reads what every card on the screen has read so far. One made
  // ready from what was kept was not widened for: narrowed to what its cards read)
  warmed: (view) => { if (fromMemory.has(view)) settled(view); else if (!narrowPending) narrowSoon(view); },
});
window.__mantelViewHost = viewHost;
// A PAGE NOT SEEN YET, ONCE THE PAGE HAS NARROWED: the house's states first, then the address. The view host
// waits for them anyway (willShow -> widen), but the address changed at the tap, and everything that reads it
// -- each page's own Highlight Color and its Flat ground -- took the next page's while this one was still up:
// on a slow link, every update from the house redrew Home's cards in Energy's green and its ground went green
// before Energy appeared (seen on an iPhone). So the address waits too, and the page, its color and
// its ground change together. The last tap wins; a page already seen, or nothing narrowed, goes at once.
{
  const S = window.hkShell, go = S.navigate;
  let latest = 0;
  S.navigate = function (path, init, opts) {
    const parts = String(path || '').split(/[?#]/)[0].split('/');
    // (the page the address means, as the view host finds it: a view's number -- the idle return's `/0` -- or no
    // view at all is Home, seen long ago)
    const unseen = narrowed && parts[1] === seg && !viewHost.hasSeen(parts[2] || '');
    const mine = ++latest;
    if (!unseen) return go.call(S, path, init, opts);
    // (...its states: what it read before this load, or the whole house)
    const page = viewHost.page(parts[2] || '');
    (page ? arrive(page.view, page.path) : widen()).then(() => { if (mine === latest) go.call(S, path, init, opts); });
    return null;
  };
}
// the host shell knows the view host: the sky and the tab bar find the view, the menu the config
window.hkMantelShell.attach(viewHost);
viewHost.onView((el, view, config, info) => {
  window.__mantelView = view;
  if (info.first && fromMemory.has(view)) settled(view);
  else if (info.first) narrowSoon(view);
  else renarrowSoon();
});
await viewHost.start();
mark('rendered');

// A SETTINGS CHANGE THE STRATEGY SAYS NEEDS A NEW BUILD (hk-strategy.js refresh(): `config-refresh` from the
// panel, which is this page's body): the dashboard is generated again and the page shown drawn again from it,
// in place -- as HK Frontend's panel does (hk-ha-panel.js). A save made here (Edit mode's Done, a sheet's gear)
// shows at once; another device's waits until nobody is using the page (the strategy decides when). Changes
// close together are built once, the last one last.
{
  let building = null, again = false;
  // THE WHOLE HOUSE FIRST (2026-11-15, the owner: "all the cameras don't load on the cameras page after awhile ... a blank
  // page with 1 camera"): the strategy decides what each page shows from the states it is given, and after the screen
  // has narrowed those are only what its cards read -- built again then, the Cameras page listed the cameras some other
  // card reads (the Kitchen: 9 cameras, then 1), and every page that lists the house's things the same. Widened as for
  // a page not seen yet (WIDE_MS at most), built, and narrowed again to what is then on the screen.
  const rebuild = () => {
    if (building) { again = true; return; }
    building = (async () => {
      await Promise.race([widen(), new Promise((res) => setTimeout(res, WIDE_MS))]);
      const next = await build();
      await viewHost.reconfigure(next);
      if (!narrowed && !narrowPending) narrowSoon(window.__mantelView);
    })().catch((e) => console.error('[home] could not build the screen again', e)).then(() => {
      building = null;
      if (again) { again = false; rebuild(); }
    });
  };
  document.addEventListener('config-refresh', (ev) => { ev.stopPropagation(); rebuild(); });
}
health.drawn();                 // the first screen is on the glass: its time goes to Mantel's Performance page
// ...and the iPhone and iPad app shows it now (THE APP WAITS FOR THE SCREEN, above): after the frame it is painted in
// (a timer too, in case a page the app still hides gets no frames)
if (window.mantelNative && typeof window.mantelNative.drawn === 'function') {
  let told = false;
  const tell = () => { if (!told) { told = true; window.mantelNative.drawn(); } };
  requestAnimationFrame(() => requestAnimationFrame(tell));
  setTimeout(tell, 300);
}
// THE HOUSE'S POP-UPS' CARDS, once the first screen is up: they open over any page at any moment (a doorbell's
// camera, live: hk-sheet-security.js makes an hk-doorbell-card) and should not wait for their code then
setTimeout(() => {
  const S = window.hkSettings, N = window.hkNeed;
  if (!S || !N) return;
  const popups = S.get('popups', null) || [];
  N.config(popups);
  if (popups.some((p) => p && p.kind === 'camera')) N('hk-doorbell-card');
}, 4000);

// the house's changes reach the view host as client updates (hkHostClient.current()); the smoke and
// /dev tools hook here to see each new snapshot
host.onSnapshot = (s) => { if (window.__mantelOnSnapshot) window.__mantelOnSnapshot(s); };
window.__mantelReady = true;
