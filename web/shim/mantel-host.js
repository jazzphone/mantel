// mantel-host.js (was hass-shim.js) -- a `hass`-shaped snapshot for HK's cards, built from Mantel Server instead of Home Assistant.
//
// The hub client (hub.js) feeds it: states and diffs from the state hub, the registries as HA's
// frontend holds them, HK's captured feeds (fixtures) and live reads through the server's ReadProxy.
// Everything the Home page touches on `hass` is here; docs/proof1/APPROACH.md lists it.
//
// RULES
//  * A NEW hass object after every change (cards compare `hass` by identity in `set hass`).
//  * callService and every write REFUSE: nothing is sent, a toast says so. Shared code acts through
//    HKClient's action port, which refuses before it reaches this object (mantel-client.js); these
//    stay as the backstop for card families that still hold the snapshot.
//  * `document.querySelector('home-assistant' | 'hui-root' | ...)` returns a stub object (never an
//    element), so HK's lookups work without any HA element existing in the page.

export function iso(ts) { return ts == null ? null : new Date(ts * 1000).toISOString(); }

export function stateObj(entityId, s) {
  return {
    entity_id: entityId, state: String(s.s), attributes: s.a || {},
    last_changed: iso(s.lc), last_updated: iso(s.lu), context: { id: '', parent_id: null, user_id: null },
  };
}

// A wall tablet's screens (see SCREENS in Host): the ids of the two switches the adapter keeps for it
export const SCREEN_SETTLE_MS = 400;
const TABLET_ID =/^[a-z0-9_]{1,40}$/;
const SCREEN_ENTITY = /^switch\.mantel_([a-z0-9_]{1,40})_(?:black_screen|photo_screensaver)$/;
export function screenEntity(tid, kind) { return `switch.mantel_${tid}_${kind === 'black' ? 'black_screen' : 'photo_screensaver'}`; }
function screenState(id, on, attributes) {
  const now = new Date().toISOString();
  return { entity_id: id, state: on ? 'on' : 'off', attributes: Object.assign({}, attributes),
           last_changed: now, last_updated: now, context: { id: '', parent_id: null, user_id: null } };
}

// THE POWER PAGE'S PICTURE THROUGH HA'S SIDEBAR (2026-10-19): its folder comes in the settings feed (the
// Energy plan's power.art, '/hk/power-house/'), data that ingress.py's rewrite of HK's files never sees, so
// under the Ingress prefix the page asked Home Assistant's own /hk/ for art.json and the layers (drawn only
// where HK in HA happened to have that folder). Moved under the prefix here (base.js's window.__mantelBase).
const HK_ROOT = /^\/hk\//;
export function withArtBase(p, base = (typeof window !== 'undefined' && window.__mantelBase) || '') {
  const power = p && typeof p === 'object' && p.energy && typeof p.energy === 'object' ? p.energy.power : null;
  const art = power && typeof power === 'object' ? power.art : null;
  // (a pattern, not a '/hk/' string: ingress.py moves those under the prefix in the files it serves)
  if (!base || typeof art !== 'string' || !HK_ROOT.test(art)) return p;
  return Object.assign({}, p, { energy: Object.assign({}, p.energy, { power: Object.assign({}, power, { art: base + art }) }) });
}

// THE PLAYLISTS' COVERS THROUGH HA'S SIDEBAR (2026-11-01): a pill's `image` in the music feed (hk_music/subscribe) is
// Mantel's /ma image path, as Browse's pictures are; under the Ingress prefix the prefix goes in front here. Anything
// else (a web address, which the art route fetches) is as it came.
const MA_IMAGE = /^\/ma\/imageproxy[?/]/;
export function withMusicBase(p, base = (typeof window !== 'undefined' && window.__mantelBase) || '') {
  if (!base || !p || !Array.isArray(p.playlists)) return p;
  const moved = (x) => (x && typeof x.image === 'string' && MA_IMAGE.test(x.image) ? Object.assign({}, x, { image: base + x.image }) : x);
  return Object.assign({}, p, { playlists: p.playlists.map((pl) => {
    const one = moved(pl);
    return one && Array.isArray(one.options) ? Object.assign({}, one, { options: one.options.map(moved) }) : one;
  }) });
}

// Writes are never sent. Reads go to the server, which has its own allowlist.
const WRITE_WORDS = /(^|\/|_)(set|save|remove|delete|add|update|create|call_service|order|favorite|touch|black|seen|mute|test|sign|queue|play|transfer|talk|offer|candidate)(_|\/|$)/;

// CAMERA LIVE VIEW (docs/phase3/CONNECTORS.md "Camera flow"): the camera card's WebRTC signaling goes
// to Mantel's camera connector exactly as the card sends it to HA -- the client config and its
// candidates as reads (hub.read), the offer as a read subscription (hub.readSubscribe). The server
// decides each with the camera live-view rules (RBAC, the door) and owns the session checks. These
// are viewing, never commands, so they are answered before the WRITE_WORDS backstop below.
export const CAMERA_READS = new Set(['camera/webrtc/get_client_config', 'camera/webrtc/candidate']);
export const CAMERA_SUBSCRIPTIONS = new Set(['camera/webrtc/offer']);
// MUSIC (interim, until Phase 4 moves the engine): the queue is a read whose name carries a write word.
// The server's allowlist forwards only hk_music/subscribe, /queue and /settings/library (readproxy.py);
// hk_music/queue_play and every other hk_music/* write still meet WRITE_WORDS here.
export const NAMED_READS = new Set(['hk_music/queue']);
// HK's per-person user data that Mantel keeps itself (user_data.KEYS; mantel-client.js USER_DATA_KEYS)
export const USER_DATA_KEYS = new Set(['hk_music_focus', 'favorites', 'intercom']);
// NOTIFICATION SNAPSHOTS (hk-notify.js): HK asks hk_notify/snap/sign {snaps: [id]} for paths an <img> can
// load. A read (its name carries "sign"): the server answers with Mantel's own route for each picture of
// a camera the person may see (/api/notify/snap/<id>, no HA token), and the page's prefix goes in front
// here, as it does for every address Mantel gives a page (HA App mode serves Mantel under Ingress).
export const SNAP_SIGN = 'hk_notify/snap/sign';
const DIFF_FALLBACK_MS = 250;      // a hidden page draws no frames: the hub's diffs are applied by this timer then
// the hub's diffs wait while a finger is down or a page swipe moves (Host.applyDiff): this long at most, looked at
// again this often
const HOLD_MS = 1200, HOLD_STEP_MS = 80;
// a walk of the house: more ids than this (and than half the house) read for the first time in one go (Host._scanned)
const SCAN_MIN = 1000;
// A CARD IS TOLD ONLY WHEN SOMETHING IT READ HAS CHANGED (Host.track / quiet, mantel-client.js entry) -- but every
// card looks again at least this often while the house is saying anything: what a card shows that no state says (the
// time, a module's own feed) was picked up at the next update, whatever it was, and still is, this late at most
const SWEEP_MS = 15000;
// what is read outside any card is kept this long after it was last read (Host.ambientIds)
const AMBIENT_MS = 15 * 60 * 1000, AMBIENT_REVS = 20;
// A FINGER ON THE GLASS, or a page a swipe is moving (hk-pageswipe.js moving()). Fingers are counted as they come down
// and lift; one whose lift never came (a pointer lost with its element) stops counting FINGER_MS after it came down.
const FINGER_MS = 4000;
let fingers = 0, fingerAt = 0;
if (typeof window !== 'undefined' && window.addEventListener) {
  const down = () => { fingers += 1; fingerAt = Date.now(); };
  const up = () => { fingers = Math.max(0, fingers - 1); };
  const o = { capture: true, passive: true };
  window.addEventListener('pointerdown', down, o);
  window.addEventListener('pointerup', up, o);
  window.addEventListener('pointercancel', up, o);
}
function held() {
  if (fingers > 0 && Date.now() - fingerAt > FINGER_MS) fingers = 0;
  if (fingers > 0) return true;
  const P = typeof window !== 'undefined' ? window.hkPageSwipe : null;
  try { return !!(P && P.moving && P.moving()); } catch (e) { return false; }
}
export const ART_SIGN = 'hk_frontend/art/sign';
// ALBUM ART SCALED BY MANTEL (2026-10-29; connectors/media_art.py, hk_core/art): a remote cover (Apple's CDN,
// Music Assistant's image proxy) is fetched by the server and scaled to the tile's size bucket, so a tablet
// without internet shows it and no tile downloads a multi-megabyte cover to draw 150 px. The page makes the
// address itself -- the session authorises the fetch, nothing is signed: the base64url of the cover's address,
// the next bucket up (hk_core/art/resize.py SIZES), under the page's prefix.
export const ART_SIZES = [150, 300, 600, 1000];
export function artBucket(size) {
  const n = Math.floor(Number(size));
  if (!Number.isFinite(n) || n <= 0) return 300;
  return ART_SIZES.find((s) => s >= n) || ART_SIZES[ART_SIZES.length - 1];
}
export function artPath(url, size, base = '') {
  const bytes = new TextEncoder().encode(url);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const e = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${base || ''}/api/media/art?e=${e}&s=${artBucket(size)}`;
}
export function artSigned(urls, size, base = '') {
  const signed = {};
  for (const u of Array.isArray(urls) ? urls.slice(0, 200) : []) {
    if (typeof u === 'string' && u.length < 2048 && /^https?:\/\//i.test(u)) signed[u] = artPath(u, size, base);
  }
  return { signed };
}
const SNAP_PATH = /^\/api\/notify\/snap\/[0-9a-f]{32}$/;     // notify_snaps.PATH, nothing else
// THE SCREENSAVER'S PHOTOS (hk-saver.js load): media_source/resolve_media is answered by Mantel itself
// (connectors/media_photos.py) with its own short-lived photo route, never HA's signed address; the page's
// prefix goes in front here. Anything else in the answer is dropped.
export const PHOTO_RESOLVE = 'media_source/resolve_media';
const PHOTO_PATH = /^\/api\/photo\/[0-9a-f]{32}$/;          // media_photos.PATH, nothing else
export function prefixPhoto(result, base) {
  const url = result && typeof result.url === 'string' && PHOTO_PATH.test(result.url) ? (base || '') + result.url : null;
  if (!url) throw Object.assign(new Error('not a photo'), { code: 'not_found' });
  return { url, mime_type: typeof result.mime_type === 'string' ? result.mime_type : 'image/jpeg' };
}
export function prefixSigned(result, base) {
  const signed = result && typeof result.signed === 'object' && result.signed ? result.signed : {};
  const out = {};
  for (const [id, path] of Object.entries(signed)) {
    if (typeof path === 'string' && SNAP_PATH.test(path)) out[id] = (base || '') + path;
  }
  return { signed: out };
}
// CALENDARS: HK's calendar card reads events with callApi('GET', 'calendars/<entity>?start=&end='),
// Mantel's one REST read (read_api, RBAC `view` of the calendar). Any other REST call stays refused.
// (Camera stills need nothing here: the server already gives each camera state an entity_picture on
// Mantel's own still route, under the page's prefix, and never HA's token.)
const CALENDAR_PATH = /^\/?(?:api\/)?calendars\/calendar\.[a-z0-9_]+\?/;
export function calendarPath(method, path) {
  if (String(method || '').toUpperCase() !== 'GET' || typeof path !== 'string' || !CALENDAR_PATH.test(path)) return null;
  return path.replace(/^\/?(?:api\/)?/, '');
}

// THE HOUSE TIMELINE (hk-timeline.js, docs/phase19/HOUSE-TIMELINE.md): the page reads Mantel's own REST, GET /api/timeline
// (the rows) and /api/timeline/summary, through callApi like the calendar's. Both are answered by the server per
// viewer (the Timeline feature, each row's own rules), with the session's cookie: a plain same-origin read, no Home
// Assistant in it. Only these two paths and only the query words the server takes; anything else stays refused.
const TIMELINE_PATH = /^\/?(?:api\/)?(timeline(?:\/summary)?)(\?[A-Za-z0-9_=&%.,:+~*-]{0,600})?$/;
export function timelinePath(method, path) {
  if (String(method || '').toUpperCase() !== 'GET' || typeof path !== 'string') return null;
  const m = TIMELINE_PATH.exec(path);
  return m ? '/api/' + m[1] + (m[2] || '') : null;
}
// a picture's address is Mantel's own route (timeline/api.py PIC_PATH); the page's prefix goes in front of it here, as
// it does for every address Mantel gives a page (HA App mode serves Mantel under Ingress). Anything else in a row's
// pictures is dropped.
const TIMELINE_PIC = /^\/api\/timeline\/pic\/[0-9a-f]{32}$/;
export function withTimelineBase(p, base = (typeof window !== 'undefined' && window.__mantelBase) || '') {
  if (!p || typeof p !== 'object') return p;
  const fix = (e) => {
    if (!e || typeof e !== 'object' || !Array.isArray(e.pics)) return e;
    return Object.assign({}, e, { pics: e.pics.filter((x) => x && typeof x.url === 'string' && TIMELINE_PIC.test(x.url))
      .map((x) => Object.assign({}, x, { url: (base || '') + x.url })) });
  };
  if (Array.isArray(p.events)) return Object.assign({}, p, { events: p.events.map(fix) });
  return p;
}

// HISTORY: a detail sheet's Hour and Day charts (hk-stats.js history()) read HA's REST history,
// GET history/period/<start>?filter_entity_id=<ids>[&end_time=][&minimal_response][&no_attributes]. Mantel
// has no REST history: it is asked as the WebSocket read history/history_during_period (readproxy.py, RBAC
// `history` on each id) and the answer is given back in the REST shape ([[{entity_id, state,
// last_changed, last_updated}, ...]], one list per id that has rows). Any other history path stays refused.
const HISTORY_PATH = /^\/?(?:api\/)?history\/period\/([^/?]+)\?(.*)$/;
const ENTITY_ID = /^[a-z_]+\.[a-z0-9_]+$/;
export function historyRequest(method, path) {
  if (String(method || '').toUpperCase() !== 'GET' || typeof path !== 'string') return null;
  const m = HISTORY_PATH.exec(path);
  if (!m) return null;
  let start;
  try { start = decodeURIComponent(m[1]); } catch (e) { return null; }
  if (!Number.isFinite(Date.parse(start))) return null;
  const q = new URLSearchParams(m[2]);
  const ids = String(q.get('filter_entity_id') || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!ids.length || ids.length > 50 || !ids.every((id) => ENTITY_ID.test(id))) return null;
  for (const k of q.keys()) {
    if (!['filter_entity_id', 'end_time', 'minimal_response', 'no_attributes', 'significant_changes_only'].includes(k)) return null;
  }
  const msg = { type: 'history/history_during_period', start_time: start, entity_ids: ids,
                minimal_response: q.has('minimal_response'), no_attributes: q.has('no_attributes'),
                // as HA's REST view: on unless the query says 0
                significant_changes_only: q.get('significant_changes_only') !== '0' };
  const end = q.get('end_time');
  if (end !== null) {
    if (!Number.isFinite(Date.parse(end))) return null;
    msg.end_time = end;
  }
  return msg;
}
// the WebSocket answer ({id: [{s, a?, lu, lc?}, ...]}) in the REST shape HK reads
export function historyAsRest(ids, res) {
  const iso = (sec) => (typeof sec === 'number' && Number.isFinite(sec) ? new Date(sec * 1000).toISOString() : null);
  const out = [];
  for (const id of ids) {
    const rows = res && Array.isArray(res[id]) ? res[id] : [];
    if (!rows.length) continue;
    out.push(rows.map((r) => {
      const row = { entity_id: id, state: r.s !== undefined ? r.s : r.state,
                    last_changed: iso(r.lc !== undefined ? r.lc : r.lu) || r.last_changed || null,
                    last_updated: iso(r.lu) || r.last_updated || null };
      if (r.a) row.attributes = r.a;
      return row;
    }));
  }
  return out;
}

// Mantel's refusals ("Commands are disabled") are said in HK's own toast layer once it has loaded
// (web/hk/shell/hk-overlays.js), like every toast of HK's; this box is only the fallback before it.
export function toast(text) {
  if (typeof window !== 'undefined' && window.hkOverlays) { window.hkOverlays.toast({ message: text, duration: 2600 }); return; }
  let box = document.getElementById('mantel-toast');
  if (!box) {
    box = document.createElement('div');
    box.id = 'mantel-toast';
    box.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483000;' +
      'background:rgba(30,30,32,.94);color:#fff;font:600 14px -apple-system,system-ui,sans-serif;padding:10px 18px;' +
      'border-radius:14px;box-shadow:0 6px 24px rgba(0,0,0,.4);pointer-events:none;transition:opacity .25s';
    document.body.appendChild(box);
  }
  box.textContent = text;
  box.style.opacity = '1';
  clearTimeout(box._t);
  box._t = setTimeout(() => { box.style.opacity = '0'; }, 2600);
}

// The house's language with its country's region when the language has none ('en' + GB = en-GB), as the
// formatters (hkLocale.tag in client/hk-client.js) read it; a tag this browser does not know stays as it was.
function regionalTag(config) {
  const lang = String((config && config.language) || 'en').replace(/_/g, '-');
  const cc = String((config && config.country) || '').toUpperCase();
  if (lang.includes('-') || !/^[A-Z]{2}$/.test(cc)) return lang;
  try { return Intl.DateTimeFormat.supportedLocalesOf([lang + '-' + cc]).length ? lang + '-' + cc : lang; } catch (e) { return lang; }
}

// WHAT A REFUSED OR FAILED COMMAND SAYS (the gateway's error codes, gateway.py; the hub's own `unavailable`)
const DENIED_TEXT = {
  alarm_pin_not_set: 'No Alarm PIN is set in Mantel yet (Mantel Settings, Alarm PIN)',
  unavailable: 'Couldn’t reach Mantel. Try again in a moment.',
  unauthenticated: 'You’re signed out. Reload to sign in again.',
  step_up_required: 'Sign in again to do that.',
  audit_unavailable: 'Not sent: Mantel couldn’t write it to the Audit Log.',
};
const DENIED_ROLES = ['forbidden', 'read_only', 'not_allowed', undefined];
export function deniedText(code) {
  if (DENIED_TEXT[code]) return DENIED_TEXT[code];
  return DENIED_ROLES.indexOf(code) >= 0 ? 'Not allowed' : 'That didn’t work. Try again.';
}

export class Host {
  constructor({ hub, registry, fixtures, user, config, themes }) {
    this.hub = hub;
    this.fixtures = fixtures;               // {message type: captured payload}
    this.refused = [];                      // what the page tried to write (shown by tests and /dev tools)
    this.calls = new Map();                 // message type -> times asked (the measured surface)
    this.reads = new Set();                 // entity ids read through hass.states after the build
    this.recording = false;
    // EVERY id read through hass.states with a state, at any time: the Side Pane, the menu, the tab bar and the
    // screensaver draw outside the page's cards, so the recorded pass missed what they read -- narrowing dropped
    // it, their next read missed and asked again, and their data went away and came back (the owner,
    // 2026-10-30: "lots of the data seems to just disappear and come back"). home.js keeps these too.
    this.seen = new Set();
    this._burst = null;                     // what one piece of work has read for the first time (_begin)
    // WHAT CHANGED, AND WHEN (2026-11-14: each update was every card on the screen working out what it shows again,
    // ~55 ms of the Kitchen's tablet, for the one card that showed the sensor). Every publish has a number (`_rev`);
    // each state remembers the publish that last changed it (`_revOf`), and `_allRev` is the last publish that may
    // have changed anything (a registry, a state come or gone, the screens' overlay -- or SWEEP_MS since the last).
    // A card's reads are taken down while it works (`_readers`: the sets of the cards at work, the innermost last).
    this._rev = 0;
    this._revOf = new Map();
    this._allRev = 0;
    this._fullAt = 0;
    // A STATE COME OR GONE (2026-12-05, the Kitchen tablet: each page change asks for its page's states, and the
    // snapshot that brought them was "anything may have changed" -- every card on the screen and beside it told again,
    // 300-750 ms of a tap that opened a page). An id come or gone is changed at that publish, as one whose state moved:
    // a card that read it, or asked for it and didn't get it, is told. Only a card that looked over the whole house
    // (a walk, hkShell.unrecorded, Object.keys of the states: `walks` on its reads) finds something else in any of
    // them, so it looks again at the last publish that changed which states there are (`_shapeRev`).
    this._shapeRev = 0;
    this._last = [];                        // the ids the newest publish changed (the common question: quiet since the one before?)
    this._readers = [];
    // (NO ownKeys TRAP: Object.keys of the states inside a card -- the chips list the scenes at every telling -- made every
    // such look check its whole answer, 106 ms of a start at 4x CPU, ~45 % more blocking, 2026-12-05. A look over the
    // whole house is known by what it reads (a scan, _scanned) or says (hkShell.unrecorded); one that only lists ids
    // finds a state come at the next sweep, SWEEP_MS)
    this._statesHandler = null;
    this._outside = 0;                      // cards at work that are in no page (track)
    // WHAT IS READ OUTSIDE ANY CARD, and the publish it was last read at (ambientIds): a screen keeps these while
    // they are being read, whatever page is up, and lets them go once nothing has asked for a good while
    this.ambient = new Map();
    this._revTimes = [];                    // [publish, when], a minute apart: how long ago a publish was
    this._house = 0;                        // the most states the house has shown at once (a walk is half of it: _scanOver)
    this.building = false;                  // the strategy's whole-house pass: its reads are no surface's
    // a read of an id the current (narrowed) subscription does not carry: home.js asks the hub for it
    // (onMiss), so a card that reads something later than the recorded pass still gets its state
    this.onMiss = null;
    this._states = {};
    // Mantel's own screens (see "SCREENS" below): states HK reads as it reads a tablet's switches in HA
    this._overlay = {};                     // entity id -> state object
    this._merged = this._states;            // what hass.states shows: the hub's states plus the overlay
    this._tablets = new Set();              // wall tablets the settings feed named
    this._screensReady = false;             // the events feed answered: the defaults (off) are true
    const self = this;
    const listeners = new Map();
    // A kiosk app's watchdog reads this as HA's own connection (Kiosk Satellite: `connected` and
    // `socket.readyState === 1`, a `ping`, then `reconnect(true)` or `socket.close()`, and a page reload
    // after 15 minutes "down"; the wall tablets reloaded every 15 or 16 minutes, 2026-10-22). So it tells
    // the truth about Mantel's own socket: up while the hub's is, its ping is the server's, and a nudge
    // cycles the hub's socket, which reconnects by itself.
    const open = () => !!(self.hub && self.hub._open && self.hub._open());
    // (the hub's cycle: handled as closed at once, so a half-open socket whose close never completes is replaced
    // too; the hub's own liveness check, hub.js "A TABLET THAT SLEPT", uses the same one)
    const cycle = () => {
      if (self.hub && self.hub.cycle) { self.hub.cycle(); return; }
      try { if (self.hub && self.hub.ws) self.hub.ws.close(); } catch (e) { /* reconnecting anyway */ }
    };
    this.connection = {
      subscribeMessage: (cb, msg) => self._subscribe(cb, msg),
      sendMessagePromise: (msg) => (msg && msg.type === 'ping'
        ? (self.hub && self.hub.ping ? self.hub.ping() : Promise.reject(new Error('not connected'))).then(() => ({ type: 'pong' }))
        : self._call(msg)),
      addEventListener: (n, fn) => { (listeners.get(n) || listeners.set(n, new Set()).get(n)).add(fn); },
      removeEventListener: (n, fn) => { const l = listeners.get(n); if (l) l.delete(fn); },
      get connected() { return open(); },
      socket: { get readyState() { return open() ? 1 : 3; }, close: cycle },
      reconnect: cycle,
      haVersion: 'mantel',
    };
    const raw = {
      states: {}, entities: registry.entities, devices: registry.devices, areas: registry.areas,
      floors: registry.floors, config, themes, user,
      // what HA's own client holds, from the house's configuration (language, country, time zone): Mantel has
      // no per-person locale, so every format follows the language (and the country's region) and the clock
      // and zone are the house's ('server': HA's own word for it)
      language: config.language || 'en',
      locale: { language: regionalTag(config), number_format: 'language', time_format: 'language',
                date_format: 'language', time_zone: 'server', first_weekday: 'language' },
      selectedLanguage: null, selectedTheme: null, panelUrl: 'home', panels: {}, services: {},
      connected: true, suspendWhenHidden: false, kioskMode: false, dockedSidebar: 'auto',
      auth: { data: { hassUrl: location.origin + (window.__mantelBase || '') } },
      connection: this.connection,
      callService: (domain, service) => self._refuse(`${domain}.${service}`),
      callWS: (msg) => self._call(msg),
      callApi: (method, path) => self._api(method, path),
      fetchWithAuth: (path) => Promise.reject(new Error('not available: ' + path)),
      // under the page's prefix (shim/base.js): what the page asks for is Mantel's, never HA's own site
      hassUrl: (path = '') => location.origin + (window.__mantelBase || '') + path,
      localize: (key) => key,
      formatEntityState: (s) => (s ? s.state + (s.attributes.unit_of_measurement ? ' ' + s.attributes.unit_of_measurement : '') : ''),
      // as HA's own fallbacks: a list joined, a key's words with the first one capitalised (the
      // generic sheet's lines, Phase 2 P2.5)
      formatEntityAttributeValue: (s, a) => {
        const v = s && s.attributes[a];
        return Array.isArray(v) ? v.join(', ') : String(v ?? '');
      },
      formatEntityAttributeName: (s, a) => String(a).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()),
    };
    this._raw = raw;
    // The client's action port refuses every command itself and sends nothing (mantel-client.js);
    // what was refused is noted and shown the same way as a refusal here.
    window.addEventListener('hk-command-refused', (e) => {
      this.refused.push((e.detail && e.detail.what) || 'command');
      if (this.refused.length > 50) this.refused.splice(0, this.refused.length - 50);
      toast('Commands are disabled in Mantel (read-only)');
    });
    // With the gateway on (P3.3): a command the server's roles refused (no PIN is ever asked: decision 25), or one that
    // failed -- each in its own words (every one said "Not allowed", a dropped connection too: the third audit pass,
    // 2026-11-01). Both lists keep the last 50.
    this.denied = [];
    window.addEventListener('hk-command-denied', (e) => {
      const d = e.detail || {};
      this.denied.push({ what: d.what, reason: d.reason });
      if (this.denied.length > 50) this.denied.splice(0, this.denied.length - 50);
      toast(deniedText(d.code));
    });
    if (typeof window.hkMantelClient.useScreens === 'function') {
      window.hkMantelClient.useScreens({
        owns: (id) => this._owns(id), set: (id, on) => this._setScreen(id, on),
        // which tablet and which of its two switches an id is ({tablet, kind: 'black'|'photos'}), or null
        which: (id) => {
          const m = SCREEN_ENTITY.exec(String(id));
          return m && this._tablets.has(m[1]) ? { tablet: m[1], kind: /_black_screen$/.test(id) ? 'black' : 'photos' } : null;
        },
        reported: (tid, black) => this._setScreen(screenEntity(tid, 'black'), black),
      });
    }
    this._diffs = [];                       // the hub's diffs waiting for the next frame (applyDiff)
    this._armed = 0;
    this._gen = 0;
    this._diffTimer = 0;
    this.access = new Map();                // hass field -> times read (only with ?trace=1)
    this.trace = new URLSearchParams(location.search).get('trace') === '1';
    this._wrapStates();
  }

  // A LOOK OVER THE WHOLE HOUSE IN ONE GO IS NO SCREEN'S NEED, WHOEVER FORGOT TO SAY SO (2026-11-14). A card that walks
  // every entity -- for the battery of a lock's device, the washer among the sensors -- reads each one's state, and each
  // read is "this screen shows it": the narrowed page kept the whole house again, and a wall tablet took every update
  // of 4,500 entities for a list of five. Each such walk was found on a tablet and marked (hkShell.unrecorded: Laundry,
  // the weather's air quality, a chip row, a room tile, Security's device care); this is for the next one. The ids one
  // piece of work reads for the first time (from one task's start to its end: a walk is one loop) are counted, and
  // past half the house (SCAN_MIN at least: a small house's page may well show most of it) it was a walk: what it
  // read is not kept (onScan gives back the ones it asked for), and the console says where it came from, once.
  _begin() {
    const b = this._burst = { reads: [], seen: [], miss: [], scan: false };
    queueMicrotask(() => { if (this._burst === b) this._burst = null; });
    return b;
  }
  _scanOver() { return Math.max(SCAN_MIN, this._house / 2); }
  _scanned(b) {
    b.scan = true;
    for (const k of b.reads) this.reads.delete(k);
    for (const k of b.seen) this.seen.delete(k);
    // (...nor any card's, nor "read outside any card": what the walk read up to here was taken down as both -- the
    // first 2,283 states of a walk, kept by the Kitchen's screen from the first page it had not seen, 2026-11-14)
    for (const list of [b.reads, b.seen, b.miss]) {
      for (const k of list) {
        this.ambient.delete(k);
        for (const set of this._readers) set.delete(k);
      }
    }
    this.walked();
    if (b.miss.length && this.onScan) this.onScan(b.miss);
    if (!this._scanSaid) {
      this._scanSaid = true;
      const n = b.reads.length + b.seen.length + b.miss.length;
      try {
        console.warn('[mantel] a walk of the whole house read ' + n + ' states in one go: not kept for this screen ' +
                     '(hkShell.unrecorded says so on purpose)', new Error('the walk').stack);
      } catch (e) { /* no console */ }
    }
  }

  // THE CARD AT WORK: fn runs with its reads of the states taken down in `set` (mantel-client.js entry)
  // (`outside`: a card that is in no page -- a sheet's, a pop-up's: its reads are also "read outside any card", which
  // a screen keeps whatever page is up: ambientIds)
  track(set, fn, outside) {
    this._readers.push(set);
    if (outside) this._outside += 1;
    try { return fn(); } finally { this._readers.pop(); if (outside) this._outside -= 1; }
  }
  // the publish a snapshot (the object a card is handed) is of
  revOf(snapshot) { return snapshot && typeof snapshot.__rev === 'number' ? snapshot.__rev : -1; }
  // NOTHING IN `set` HAS CHANGED since the publish `since`: the card that read it has nothing new to show. Never
  // while the page's reads are being recorded for narrowing (home.js: every card is to look again), nor since a
  // publish that may have changed anything (_allRev).
  quiet(set, since) {
    if (this.recording || since < 0 || since < this._allRev) return false;
    if (since >= this._rev) return true;
    if (set.walks && since < this._shapeRev) return false;
    // (the shorter of the two looked through: since states come and go by name, a narrowing's publish lists thousands --
    // every id it let go -- and each card on the screen went through all of them, 2026-12-05)
    if (since === this._rev - 1 && this._last.length <= set.size) {
      for (const id of this._last) if (set.has(id)) return false;
      return true;
    }
    const at = this._revOf;
    for (const id of set) { const r = at.get(id); if (r !== undefined && r > since) return false; }
    return true;
  }
  // the newest publish's number: what a reader outside any card keeps, to ask quiet() later (the Side Pane's tick)
  revNow() { return this._rev; }
  // a publish that may have changed anything: every card looks again
  _full() { this._allRev = this._rev; this._fullAt = Date.now(); }
  // the cards at work looked over the whole house: what states there are is something they read
  walked() { for (const set of this._readers) set.walks = true; }
  // THE STATES READ OUTSIDE ANY CARD, LATELY: within the last AMBIENT_REVS publishes, or the last AMBIENT_MS. Both
  // must have passed before one is let go: a quiet house publishes little in a quarter of an hour, a busy one a
  // hundred times a minute, and what reads on a timer of its own (the sky, a screensaver's slide) is neither's.
  // (what a card in no page has read, found out a moment after it was told: mantel-client.js told)
  outside(ids) { for (const k of ids) this.ambient.set(k, this._rev); }
  ambientIds() {
    const now = Date.now(), t = this._revTimes;
    let old = -1;
    for (let i = 0; i < t.length && t[i][1] <= now - AMBIENT_MS; i++) old = t[i][0];
    while (t.length > 1 && t[1][1] <= now - AMBIENT_MS) t.shift();
    const cut = Math.min(old, this._rev - AMBIENT_REVS), out = [];
    for (const [id, rev] of this.ambient) { if (rev >= cut) out.push(id); else this.ambient.delete(id); }
    return out;
  }

  get client() { return window.hkHostClient.from(this.hass); }
  // the current snapshot (the object the adapter makes clients from), by its neutral name
  get snapshot() { return this.hass; }

  _wrapStates() {
    const self = this;
    // while recording, reading a state by id notes the id (what a screen really needs from the hub)
    this._statesHandler = {
      get(t, k) {
        if (typeof k === 'string' && !self.building) {
          const b = self._burst || self._begin();
          if (b.scan) return t[k];
          if (self.recording) { if (!self.reads.has(k)) { self.reads.add(k); b.reads.push(k); } }
          // (not in a whole-house pass -- the strategy's, or hkShell.unrecorded's: a room tile's sort of the house asks
          // for every entity in the registry, and each one the narrowed page lacked came back as a miss, so the Loft's
          // screen kept all 4,602 again, 2026-11-13)
          else if (self.onMiss && !(k in t) && k.indexOf('.') > 0) { b.miss.push(k); self.onMiss(k); }
          if (k in t && !self.seen.has(k)) { self.seen.add(k); b.seen.push(k); }
          if (b.reads.length + b.seen.length + b.miss.length > self._scanOver()) self._scanned(b);
        }
        // (the card at work reads it: what it shows depends on it -- one it asked for and didn't get, too)
        // (...and each card around it that is telling it: a block made and told before it is in its grid)
        if (typeof k === 'string' && !self.building && !(self._burst && self._burst.scan)) {
          const r = self._readers;
          if (r.length) for (let i = r.length - 1; i >= 0; i--) r[i].add(k);
          // (...or no card's: the Side Pane, the tab bar, the screensaver, a card's own timer -- when it last was;
          // and a card's that is in no page)
          if (!r.length || self._outside) self.ambient.set(k, self._rev);
        }
        return t[k];
      },
      // (whether there is one: read as the state itself is -- a card that asked is told when it comes or goes)
      has(t, k) {
        if (typeof k === 'string' && !self.building && !(self._burst && self._burst.scan)) {
          const r = self._readers;
          for (let i = r.length - 1; i >= 0; i--) r[i].add(k);
        }
        return k in t;
      },
    };
    this._raw.states = new Proxy(this._merged, this._statesHandler);
    this._raw.__rev = this._rev;
    this.hass = this.trace ? this._traced(this._raw, '') : this._raw;
    window.hkMantelClient.setCurrent(this.hass);
  }

  // ?trace=1: note every hass field (and connection/config/user/locale/themes member) the page reads,
  // which is the measured HKClient surface (docs/proof1/APPROACH.md)
  _traced(obj, prefix) {
    const self = this;
    return new Proxy(obj, {
      get(t, k) {
        const v = t[k];
        if (typeof k !== 'string' || k === 'states') return v;
        const path = prefix + k;
        self.access.set(path, (self.access.get(path) || 0) + 1);
        if (!prefix && ['connection', 'config', 'user', 'locale', 'themes'].includes(k) && v && typeof v === 'object') {
          return self._traced(v, k + '.');
        }
        return v;
      },
    });
  }

  // -- state feed (from the hub) ----------------------------------------------------------------
  applySnapshot(entities) {
    // a snapshot is the whole house as of now: a diff still waiting for its frame is older than it, and would undo it
    this._diffs.length = 0;
    this._disarm();
    const next = {}, was = this._states || {}, rev = ++this._rev, last = [];
    let n = 0, same = true;
    for (const [id, s] of Object.entries(entities)) {
      const o = next[id] = stateObj(id, s), w = was[id];
      n += 1;
      // (the same states again -- a subscription changed, a socket back -- change only what differs)
      if (!w || w.last_updated !== o.last_updated || w.state !== o.state) { this._revOf.set(id, rev); last.push(id); }
      if (!w) same = false;
    }
    for (const id in was) if (!(id in next)) { same = false; this._revOf.set(id, rev); last.push(id); }
    if (n > this._house) this._house = n;
    this._states = next;
    this._last = last;
    if (!same) this._shapeRev = rev;
    this._publish(true);
  }

  // A NARROWED SET'S CHANGE, AS ONLY WHAT CHANGED (hub.js subscribe `delta`): the states added and the ids let go, laid
  // over what is here -- the rest is as it was, and its diffs keep coming. What waits for its frame is applied first: it
  // is older than this.
  applyDelta(entities, removed) {
    this.flushDiffs();
    const next = Object.assign({}, this._states), rev = ++this._rev, last = [];
    let shape = false;
    for (const [id, s] of Object.entries(entities || {})) {
      const o = stateObj(id, s), w = next[id];
      next[id] = o;
      if (!w) shape = true;
      if (!w || w.last_updated !== o.last_updated || w.state !== o.state) { this._revOf.set(id, rev); last.push(id); }
    }
    for (const id of removed || []) if (id in next) { delete next[id]; this._revOf.set(id, rev); last.push(id); shape = true; }
    this._states = next;
    this._last = last;
    if (shape) this._shapeRev = rev;
    this._publish(true);
  }

  // UPDATES BATCHED PER FRAME (2026-10-29). Each diff from the hub used to be applied and published at once: a house
  // with a power meter and a few busy sensors sends several a second, and every one rebuilt the states object and
  // told every card, so a wall tablet repainted for each. Diffs now wait for the next animation frame and are applied
  // together, in the order they came, in ONE new states object and one publish. A hidden page draws no frames, so
  // a timer is set beside the frame request and whichever comes first applies them: the state of a tablet whose
  // screen is off (or a tab in the background) does not stall, and is not left to pile up. applySnapshot drops what
  // waits (it is older), and flushDiffs() applies it now (tests, and anything that must read the newest).
  // ...AND NOT UNDER A FINGER (2026-11-14, the Kitchen's tablet): one publish is every card on the screen looking at
  // the house again, 20-75 ms of the page's one thread there (50-135 with the whole house), and one that landed in a
  // swipe or on a press was frames not drawn. While a finger is on the glass or a page is on its way home (held()),
  // what came waits, HOLD_MS at most from the first of it: a slider held for a minute still sees the house.
  applyDiff(m) {
    this._diffs.push(m);
    if (this._armed) return;
    const gen = this._armed = ++this._gen, since = Date.now();
    const go = () => {
      if (this._armed !== gen) return;
      if (held() && Date.now() - since < HOLD_MS) {
        clearTimeout(this._diffTimer);
        this._diffTimer = setTimeout(go, HOLD_STEP_MS);
        return;
      }
      this.flushDiffs();
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go);
    this._diffTimer = setTimeout(go, typeof requestAnimationFrame === 'function' ? DIFF_FALLBACK_MS : 0);
  }

  _disarm() {
    this._armed = 0;
    if (this._diffTimer) clearTimeout(this._diffTimer);
    this._diffTimer = 0;
  }

  flushDiffs() {
    this._disarm();
    if (!this._diffs.length) return;
    const next = Object.assign({}, this._states), rev = ++this._rev, last = [];
    let shape = false;
    for (const m of this._diffs.splice(0)) {
      this._applyOne(next, m);
      for (const id in (m.changes || {})) { this._revOf.set(id, rev); last.push(id); }
      // (a state come or gone: changed, and what walks the house finds something else)
      for (const id of m.removed || []) { this._revOf.set(id, rev); last.push(id); shape = true; }
      for (const id in (m.added || {})) { this._revOf.set(id, rev); last.push(id); shape = true; }
    }
    this._states = next;
    this._last = last;
    if (shape) this._shapeRev = rev;
    if (Date.now() - this._fullAt >= SWEEP_MS) this._full();
    this._publish(true);
  }

  _applyOne(next, m) {
    for (const [id, s] of Object.entries(m.added || {})) next[id] = stateObj(id, s);
    for (const id of m.removed || []) delete next[id];
    for (const [id, ch] of Object.entries(m.changes || {})) {
      const cur = next[id];
      if (!cur) continue;
      const p = ch['+'] || {}, mi = ch['-'] || {};
      const a = Object.assign({}, cur.attributes, p.a || {});
      for (const k of mi.a || []) delete a[k];
      next[id] = {
        entity_id: id, state: 's' in p ? String(p.s) : cur.state, attributes: a,
        last_changed: p.lc != null ? iso(p.lc) : cur.last_changed,
        last_updated: p.lu != null ? iso(p.lu) : cur.last_updated, context: cur.context,
      };
    }
  }

  // the registries changed in Home Assistant (registry-sync.js): HK reads them from the new hass
  applyRegistry(reg) {
    if (!reg) return;
    Object.assign(this._raw, { entities: reg.entities || {}, devices: reg.devices || {}, areas: reg.areas || {},
                               floors: reg.floors || {} });
    this._publish();
  }

  // (`known`: the caller has said what this publish changed -- _revOf, _full; any other may have changed anything)
  _publish(known) {
    if (!known) { this._rev += 1; this._last = []; this._full(); }
    { const t = this._revTimes, now = Date.now(); if (!t.length || now - t[t.length - 1][1] >= 60000) t.push([this._rev, now]); }
    this._merged = Object.keys(this._overlay).length ? Object.assign({}, this._states, this._overlay) : this._states;
    this._raw = Object.assign({}, this._raw);
    this._wrapStates();
    this.listeners && this.listeners.forEach((fn) => fn(this.hass));
    if (this.onSnapshot) this.onSnapshot(this.hass);
  }

  // -- messages ---------------------------------------------------------------------------------
  _count(type) { this.calls.set(type, (this.calls.get(type) || 0) + 1); }

  _refuse(what) {
    this.refused.push(what);
    toast('Commands are disabled in Mantel (read-only)');
    return Promise.reject(Object.assign(new Error('commands disabled'), { code: 'commands_disabled' }));
  }

  _api(method, path) {
    const hist = historyRequest(method, path);
    if (hist) {
      this._count('history/history_during_period');
      return this.hub.read(hist).then((res) => historyAsRest(hist.entity_ids, res));
    }
    const tl = timelinePath(method, path);
    if (tl) return this._timeline(tl);
    const rel = calendarPath(method, path);
    if (rel === null) return this._refuse(`api ${method} ${path}`);
    this._count('read_api calendars');
    return this.hub.readApi('GET', rel);
  }

  // the Timeline's two reads: the server's answer as JSON, its refusal as an error carrying the server's code
  // ({error: 'forbidden'}) and status, so the page can say why
  _timeline(path) {
    this._count('timeline');
    const base = (typeof window !== 'undefined' && window.__mantelBase) || '';
    return fetch(base + path, { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } })
      .then((r) => r.json().catch(() => ({})).then((body) => {
        if (!r.ok) throw Object.assign(new Error('timeline ' + r.status), { status: r.status, code: (body && body.error) || 'failed' });
        return withTimelineBase(body, base);
      }));
  }

  _call(msg) {
    this._count(msg.type);
    if (CAMERA_READS.has(msg.type) || NAMED_READS.has(msg.type)) return this.hub.read(msg);
    if (msg.type === SNAP_SIGN) {
      const base = (typeof window !== 'undefined' && window.__mantelBase) || '';
      return this.hub.read(msg).then((r) => prefixSigned(r, base));
    }
    if (msg.type === PHOTO_RESOLVE) {
      const base = (typeof window !== 'undefined' && window.__mantelBase) || '';
      return this.hub.read(msg).then((r) => prefixPhoto(r, base));
    }
    // ARTWORK SIGNING (hk-base.js artSign): in HA, HK asks for a signed proxy path for remote now-playing art.
    // Answered here, on the page, and never refused as a write for the "sign" in its name ("Commands are
    // disabled" on the Music page with commands on or off: the house, 2026-10-18). Until 2026-10-29 it was
    // "nothing signed" (HK used the art's own address, which a tablet without internet can't reach); now each
    // address is Mantel's own art route with the size bucket, and the server fetches and scales it.
    if (msg.type === ART_SIGN) {
      const base = (typeof window !== 'undefined' && window.__mantelBase) || '';
      return Promise.resolve(artSigned(msg.urls, msg.size, base));
    }
    if (WRITE_WORDS.test(msg.type)) return this._refuse(msg.type);
    if (this.fixtures[msg.type] !== undefined) return Promise.resolve(this.fixtures[msg.type]);
    return this.hub.read(msg);
  }

  _subscribe(cb, msg) {
    this._count(msg.type);
    // The house's events (notifications, pop-ups, and Mantel's own `screen` frames) come from the
    // feature host's feed under the same message type (features.py). The user-data feed stays stood in:
    // it is per HA user and Mantel has no HA user for the viewer.
    if (msg.type === 'hk_frontend/events/subscribe') {
      return this.hub.readSubscribe(msg, (ev) => {
        if (ev && ev.type === 'screen') this._screen(ev); else cb(ev);
      }).then((unsub) => {
        // the server's frames for a screen that is already black follow its answer closely: "off" is
        // only taken to be true once they have had a moment to arrive (until then HK reads "not known")
        setTimeout(() => { this._screensReady = true; this._seedScreens(); }, SCREEN_SETTLE_MS);
        return unsub;
      });
    }
    // the settings feed names no HA switch for a tablet on Mantel: the screens' own are named here
    if (msg.type === 'hk_frontend/settings/subscribe') { const raw = cb; cb = (p) => raw(withArtBase(this._withScreens(p))); }
    if (msg.type === 'hk_music/subscribe') { const raw = cb; cb = (p) => raw(withMusicBase(p)); }
    // the Timeline's live rows: their pictures under the page's prefix, as the reads' are
    if (msg.type === 'timeline/subscribe') { const raw = cb; cb = (p) => raw(withTimelineBase(p)); }
    // HK's per-person user data (the Music page's speaker) is Mantel's own, per person or tablet (user_data.py):
    // the value first, then every change. Any other key, or a server without it, stays the stand-in (no value).
    if (msg.type === 'frontend/subscribe_user_data') {
      const none = () => { queueMicrotask(() => cb({ value: null })); return () => {}; };
      if (!USER_DATA_KEYS.has(msg.key)) return Promise.resolve(none());
      return this.hub.readSubscribe(msg, cb).catch(() => none());
    }
    if (CAMERA_SUBSCRIPTIONS.has(msg.type)) return this.hub.readSubscribe(msg, cb);
    if (WRITE_WORDS.test(msg.type)) return this._refuse(msg.type);
    if (this.fixtures[msg.type] !== undefined) {
      const payload = this.fixtures[msg.type];
      queueMicrotask(() => cb(payload));
      return Promise.resolve(() => {});
    }
    return this.hub.readSubscribe(msg, cb);
  }

  // -- SCREENS ----------------------------------------------------------------------------------
  // In Home Assistant a wall tablet's black screen and photo screensaver are two switches of the
  // hk_frontend integration; HK's page reads their states (hk-saver.js) and reports back with
  // hk_frontend/screensaver/touch|black. Mantel has no such entities, so the host adapter keeps the
  // same two states for each tablet itself, under ids of its own (switch.mantel_<tablet>_black_screen,
  // ..._photo_screensaver), fills them into the settings feed where Home Assistant would, and sets them
  // from the feature host's `screen` frames {tablet, black|photos}. HK's code is untouched: it sees
  // a switch go on or off. The page's reports go out in mantel-client.js (screen_report).
  _owns(id) {
    const m = SCREEN_ENTITY.exec(String(id));
    return !!m && this._tablets.has(m[1]);
  }

  _setScreen(id, on) {
    const m = SCREEN_ENTITY.exec(String(id));
    if (!m || !this._tablets.has(m[1])) return;
    const cur = this._overlay[id];
    if (cur && cur.state === (on ? 'on' : 'off')) return;
    this._overlay[id] = screenState(id, on, cur ? cur.attributes : {});
    this._publish();
  }

  // a `screen` frame: {tablet, black, brightness?} or {tablet, photos}
  _screen(ev) {
    const tid = ev.tablet;
    if (typeof tid !== 'string' || !TABLET_ID.test(tid)) return;
    this._tablets.add(tid);
    if (typeof ev.black === 'boolean') {
      const id = screenEntity(tid, 'black');
      const attrs = typeof ev.brightness === 'number' ? { brightness: ev.brightness } : {};
      // whether the page's black was heard (Mantel's own copy): a page already black says so again (hk-saver)
      if (typeof ev.confirmed === 'boolean') attrs.confirmed = ev.confirmed;
      this._overlay[id] = screenState(id, ev.black, attrs);
    }
    if (typeof ev.photos === 'boolean') {
      const id = screenEntity(tid, 'photos');
      this._overlay[id] = screenState(id, ev.photos, {});
    }
    this._publish();
  }

  // every known tablet reads "off" for both, once the feed has had its say (until then: not known)
  _seedScreens() {
    if (!this._screensReady) return;
    let added = false;
    for (const tid of this._tablets) {
      for (const kind of ['black', 'photos']) {
        const id = screenEntity(tid, kind);
        if (!this._overlay[id]) { this._overlay[id] = screenState(id, false, {}); added = true; }
      }
    }
    if (added) this._publish();
  }

  // the settings feed with each tablet's two switches named (where the server named none)
  _withScreens(p) {
    if (!p || typeof p !== 'object' || !p.tablet_items || typeof p.tablet_items !== 'object') return p;
    const items = {};
    for (const [tid, t] of Object.entries(p.tablet_items)) {
      if (!t || typeof t !== 'object' || !TABLET_ID.test(tid)) { items[tid] = t; continue; }
      this._tablets.add(tid);
      items[tid] = Object.assign({}, t, {
        screensaver_switch: t.screensaver_switch || screenEntity(tid, 'photos'),
        black_switch: t.black_switch || screenEntity(tid, 'black'),
      });
    }
    this._seedScreens();
    return Object.assign({}, p, { tablet_items: items });
  }

  // -- the stubs HK's DOM lookups land on -------------------------------------------------------
  installLookups() {
    const self = this;
    const stub = {
      get hass() { return self.hass; },
      localName: 'home-assistant', isMantelStub: true,
      // No HA shell exists. A fake shadow root makes current shell modules
      // attempt to mount menus into a non-DOM object; defer those modules instead.
      shadowRoot: null,
      querySelector: () => null, querySelectorAll: () => [],
      addEventListener() {}, removeEventListener() {},
    };
    const SELECTORS = /^(home-assistant|home-assistant-main|hui-root|ha-panel-lovelace)$/;
    const qs = Document.prototype.querySelector;
    this.lookups = new Map();               // selector -> times HK looked for it (answered by the stub)
    Document.prototype.querySelector = function (sel) {
      const key = String(sel).trim();
      if (!SELECTORS.test(key)) return qs.call(this, sel);
      self.lookups.set(key, (self.lookups.get(key) || 0) + 1);
      return stub;
    };
    this.stub = stub;
  }
}
