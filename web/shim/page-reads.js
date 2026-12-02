// @ts-check
// page-reads.js -- what each page of a screen read, kept across loads (home.js narrowing).
//
// A WALL TABLET'S FIRST TAP ON EACH PAGE AFTER EVERY LOAD WIDENED THE FEED TO THE WHOLE HOUSE (2026-12-01, the Kitchen's
// tablet: a 1.38 MB snapshot of ~6,400 entities, ~320 ms of its main thread in the hub's onmessage, then a 150-190 KB
// narrowed snapshot a few seconds later), so the page's reads could be recorded. A page reads the same states load after
// load as long as it is the same page, so what it read is kept here, under its screen and address, with a fingerprint of
// the page's config: a page the strategy builds differently (a setting, a camera added to the house) remembers nothing
// and widens as before. What a page reads that it did not before is a miss, kept as any miss is (home.js keep).
//
//   const mem = pageMemory(localStorage, 'dashboard-kitchen');
//   mem.get('energy', view)          // a Set of entity ids (empty: the page reads none), or null (nothing kept for it as it is now)
//   mem.put('energy', view, ids)     // kept (written only when it changed)
//
// One storage key per page (`mantel.reads.<screen>/<path>`), read only when the page is first shown; at most MAX_PAGES
// pages across every screen, the longest unused let go. A storage that throws (full, private mode, none) keeps nothing.

const PREFIX = 'mantel.reads.';
const VERSION = 1;
export const MAX_PAGES = 64;            // pages kept across every screen on this device
export const MAX_IDS = 3000;            // a page that read more was walking the house: not kept

// FNV-1a over the page's config as JSON, kept per config object (the strategy builds a new one when it builds again)
const prints = new WeakMap();
export function fingerprint(view) {
  if (!view || typeof view !== 'object') return '';
  let f = prints.get(view);
  if (f !== undefined) return f;
  let s;
  try { s = JSON.stringify(view); } catch (e) { s = ''; }
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  f = s ? (h >>> 0).toString(36) + '.' + s.length.toString(36) : '';
  prints.set(view, f);
  return f;
}

export function pageMemory(storage, screen, now = () => Date.now()) {
  const key = (path) => PREFIX + screen + '/' + path;
  const last = new Map();               // key -> the ids last written or read, joined (nothing written when unchanged)
  const read = (k) => {
    try {
      const v = JSON.parse(storage.getItem(k) || 'null');
      return v && v.v === VERSION && typeof v.f === 'string' && Array.isArray(v.ids) ? v : null;
    } catch (e) { return null; }
  };
  // (the least recently used pages past MAX_PAGES let go: looked at only when a page is kept for the first time)
  const prune = () => {
    try {
      const ours = [];
      for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k && k.indexOf(PREFIX) === 0) ours.push(k); }
      if (ours.length <= MAX_PAGES) return;
      const at = ours.map((k) => [k, (read(k) || { at: 0 }).at || 0]).sort((a, b) => a[1] - b[1]);
      for (const [k] of at.slice(0, ours.length - MAX_PAGES)) { storage.removeItem(k); last.delete(k); }
    } catch (e) { /* nothing kept is fine */ }
  };
  return {
    get(path, view) {
      if (!screen || path == null) return null;
      const k = key(path), v = read(k), f = fingerprint(view);
      if (!v || !f || v.f !== f) return null;
      last.set(k, f + '|' + v.ids.join(','));
      return new Set(v.ids.filter((id) => typeof id === 'string'));
    },
    put(path, view, ids) {
      if (!screen || path == null) return false;
      const f = fingerprint(view), list = [...ids].filter((id) => typeof id === 'string').sort();
      if (!f || list.length > MAX_IDS) return false;
      const k = key(path), sig = f + '|' + list.join(',');
      if (last.get(k) === sig) return false;
      // (nothing read, where the same page had read something: its cards' code not here yet, not a page that reads nothing)
      if (!list.length) { const was = read(k); if (was && was.f === f && was.ids.length) return false; }
      const fresh = !last.has(k) && storage.getItem(k) == null;
      try { storage.setItem(k, JSON.stringify({ v: VERSION, f, at: now(), ids: list })); } catch (e) { return false; }
      last.set(k, sig);
      if (fresh) prune();
      return true;
    },
  };
}
