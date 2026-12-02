// Run by tests/test_page_reads.py with node: what each page read, kept across loads (web/shim/page-reads.js), over a
// fake localStorage. Prints one JSON object of what was observed.
const { pageMemory, fingerprint, MAX_PAGES, MAX_IDS } = await import(process.argv[2]);

class Store {
  constructor(full) { this.m = new Map(); this.full = !!full; this.writes = 0; }
  get length() { return this.m.size; }
  key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { if (this.full) throw new Error('QuotaExceededError'); this.writes++; this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
}
const view = (cards) => ({ path: 'energy', title: 'Energy', cards });
const out = {};

// kept, and found again by a new load (a new memory over the same storage) for the same page as built again
{
  const st = new Store();
  const a = pageMemory(st, 'kitchen');
  out.putFirst = a.put('energy', view([{ type: 'x', entity: 'sensor.a' }]), new Set(['sensor.b', 'sensor.a']));
  out.putSame = a.put('energy', view([{ type: 'x', entity: 'sensor.a' }]), ['sensor.a', 'sensor.b']);
  out.writesAfterSame = st.writes;
  const b = pageMemory(st, 'kitchen');
  const got = b.get('energy', view([{ type: 'x', entity: 'sensor.a' }]));
  out.gotAgain = got ? [...got].sort() : null;
  // the page built differently: nothing
  out.otherConfig = b.get('energy', view([{ type: 'x', entity: 'sensor.c' }]));
  // another screen, another page: nothing
  out.otherScreen = pageMemory(st, 'loft').get('energy', view([{ type: 'x', entity: 'sensor.a' }]));
  out.otherPage = b.get('power', view([{ type: 'x', entity: 'sensor.a' }]));
  // what it read changed: written again
  out.putChanged = b.put('energy', view([{ type: 'x', entity: 'sensor.a' }]), ['sensor.a']);
  out.gotChanged = [...pageMemory(st, 'kitchen').get('energy', view([{ type: 'x', entity: 'sensor.a' }]))];
  // nothing read by a page that read something (its cards not drawn yet): what it read stays
  out.putEmptyOverReads = b.put('energy', view([{ type: 'x', entity: 'sensor.a' }]), []);
  out.gotAfterEmpty = [...pageMemory(st, 'kitchen').get('energy', view([{ type: 'x', entity: 'sensor.a' }]))];
}
// nothing kept: no reads, a walk of the house, a storage that throws, junk in the storage
{
  const st = new Store();
  const m = pageMemory(st, 'kitchen');
  // (a page that reads no state is kept as one: its first visit needs nothing from the house)
  out.putEmpty = m.put('energy', view([]), []);
  out.gotEmpty = m.get('energy', view([])) && m.get('energy', view([])).size;
  out.putWalk = m.put('energy', view([]), Array.from({ length: MAX_IDS + 1 }, (_, i) => 'sensor.s' + i));
  out.putNoView = m.put('energy', null, ['sensor.a']);
  out.fullPut = pageMemory(new Store(true), 'kitchen').put('energy', view([]), ['sensor.a']);
  st.setItem('mantel.reads.kitchen/energy', '{not json');
  out.junk = m.get('energy', view([]));
  st.setItem('mantel.reads.kitchen/energy', JSON.stringify({ v: 99, f: fingerprint(view([])), ids: ['sensor.a'] }));
  out.otherVersion = m.get('energy', view([]));
}
// at most MAX_PAGES pages across every screen: the least recently kept let go, others' keys left alone
{
  const st = new Store();
  st.setItem('hk.other', 'x');
  let t = 0;
  const m = pageMemory(st, 'kitchen', () => ++t);
  for (let i = 0; i < MAX_PAGES + 5; i++) m.put('p' + i, { path: 'p' + i }, ['light.a']);
  const ours = [...st.m.keys()].filter((k) => k.startsWith('mantel.reads.'));
  out.pagesKept = ours.length;
  out.oldestGone = !st.m.has('mantel.reads.kitchen/p0') && !st.m.has('mantel.reads.kitchen/p4');
  out.newestKept = st.m.has('mantel.reads.kitchen/p' + (MAX_PAGES + 4)) && st.m.has('mantel.reads.kitchen/p5');
  out.othersKept = st.m.has('hk.other');
}
// the fingerprint: the same config the same, any change another
out.printSame = fingerprint({ a: 1, b: [1, 2] }) === fingerprint({ a: 1, b: [1, 2] });
out.printDiffers = fingerprint({ a: 1, b: [1, 2] }) !== fingerprint({ a: 1, b: [2, 1] });
console.log(JSON.stringify(out));
