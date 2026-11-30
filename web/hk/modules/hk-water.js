// hk-water.js -- THE WATER PAGE'S FIXTURES, FROM FLOWPRINT (phase 38, 2026-11-29; docs/phase38/PLAN.md). The owner, of the mockup:
// "Your mock ups look great!" ... "Yes you can build it!". Flowprint (github.com/jazzphone/flowprint, a Home Assistant integration)
// splits the house's water into uses and fixtures a person names; it publishes what a page draws as its sensors' attributes. Mantel
// decides nothing about fixtures: it finds Flowprint's entities in the registries and draws what they say.
//
//   hkWater.find(client)            { main, fixtures: [ids], other, checks: [ids], review, now } -- Flowprint's entities, from the entity
//                                   registry (platform flowprint) and the device registry (a fixture's device hangs off Flowprint's)
//   hkWater.fixture(client, id)     { id, name, short, room, kind } -- a fixture's own words: its device's name, the room off its front
//   hkWater.KINDS                   each kind's name, glyph and color (content, DESIGN.md rule 4: the chart's stacks and the pills agree)
//   hkWater.liters(client, id)      the factor from liters to the sensor's own unit (its state is in the house's: gal or L)
//   hkWater.amount(v)               a volume as the page writes it: 11.8, 134
//   hkWater.line(client, st)        a fixture pill's second line: "8.0 gal today", "None Today"; hkWater.brief(name) a list's name
//   hkWater.tile(client, id)        a fixture's pill on the generated page
//   hkWater.open(id, client)        its sheet (hk-sheet-water.js); hkWater.review(client) the review sheet; hkWater.now(client)
//                                   Running Now's (Flowprint 0.2.7: what the water running now is, and a pick that labels it)
// @ts-check
(function (global) {
  'use strict';
  if (global.hkWater) return;

  // EACH KIND, as Flowprint names them (engine/fixtures.py KINDS): the pill's glyph and color name, and the chart's stack
  var KINDS = {
    toilet:     { name: 'Toilet',     glyph: 'hk:toilet',          color: 'cyan' },
    shower:     { name: 'Shower',     glyph: 'hk:shower',          color: 'purple' },
    bath:       { name: 'Bath',       glyph: 'hk:bathtub',         color: 'pink' },
    faucet:     { name: 'Faucet',     glyph: 'hk:faucet',          color: 'mint' },
    appliance:  { name: 'Appliance',  glyph: 'hk:washing-machine', color: 'orange' },
    irrigation: { name: 'Irrigation', glyph: 'hk:sprinkler',       color: 'green' },
    small:      { name: 'Small Use',  glyph: 'hk:water',           color: 'yellow' },
    other:      { name: 'Other',      glyph: 'hk:water',           color: 'gray' }
  };
  var ORDER = ['shower', 'bath', 'toilet', 'faucet', 'appliance', 'irrigation', 'small', 'other'];
  function kindOf(k) { return KINDS[k] || KINDS.other; }
  // a kind's color for a chart's stack: the house's chart palette (hk-base-art.js), opaque
  function chartColor(k) {
    var C = global.hkCards, rgb = C && C.PALETTE && C.PALETTE.chart && C.PALETTE.chart[kindOf(k).color];
    return rgb ? 'rgb(' + rgb.join(',') + ')' : '#8e8e93';
  }

  // FLOWPRINT'S ENTITIES, once per set of registries (the strategy and the cards ask often; the registries change rarely)
  var FOUND = typeof WeakMap === 'function' ? new WeakMap() : null;
  function find(client) {
    var ents = client && client.entities, devs = (client && client.devices) || {};
    var none = { main: null, fixtures: [], other: null, checks: [], review: null, now: null };
    if (!ents) return none;
    var got = FOUND ? FOUND.get(ents) : undefined;
    if (got) return got;
    var out = { main: null, fixtures: /** @type {string[]} */ ([]), other: null, checks: /** @type {string[]} */ ([]), review: null, now: null };
    Object.keys(ents).forEach(function (id) {
      var e = ents[id];
      if (!e || e.platform !== 'flowprint' || e.hidden) return;
      var key = e.translation_key || '', dev = e.device_id ? devs[e.device_id] : null;
      if (key === 'water_today') {
        if (dev && dev.via_device_id) out.fixtures.push(id); else out.main = id;
      } else if (key === 'other_water_today') out.other = id;
      else if (key.indexOf('leak_') === 0) out.checks.push(id);
      else if (key === 'to_review') out.review = id;
      else if (key === 'running_now') out.now = id;
    });
    out.fixtures.sort();
    out.checks.sort();
    if (FOUND) FOUND.set(ents, out);
    return out;
  }

  // A FIXTURE'S WORDS: its device's name (what the person called it), the room it says, and that name with the room off its front
  function fixture(client, id) {
    var st = client && client.states && client.states[id], a = (st && st.attributes) || {};
    var e = client && client.entities && client.entities[id], dev = e && e.device_id && client.devices ? client.devices[e.device_id] : null;
    var name = (dev && (dev.name_by_user || dev.name)) || String(a.friendly_name || id).replace(/\s+water today$/i, '');
    var room = a.room || '';
    var short = room && name.toLowerCase().indexOf(room.toLowerCase() + ' ') === 0 ? name.slice(room.length + 1) : name;
    return { id: id, name: name, short: short || name, room: room, kind: a.kind || 'other' };
  }

  // LITERS TO THE PAGE'S UNIT: Flowprint's attributes are liters; its states are in the house's unit (gal, L or m³)
  function liters(client, id) {
    var st = client && client.states && client.states[id], u = st && st.attributes && st.attributes.unit_of_measurement;
    if (u === 'gal') return { k: 1 / 3.785411784, unit: 'gal' };
    if (u === 'm³') return { k: 1 / 1000, unit: 'm³' };
    return { k: 1, unit: 'L' };
  }
  function amount(v) {
    var n = Number(v) || 0;
    return n >= 100 ? String(Math.round(n)) : n.toFixed(1);
  }
  // (the water alone: a pill's second line has room for "3.4 gal today", not the uses too -- they are on the sheet)
  function line(client, st) {
    if (!st || st.state === 'unavailable' || st.state === 'unknown') return 'Unavailable';
    var n = Number(st.attributes && st.attributes.uses_today) || 0;
    if (!n) return 'None Today';
    var u = st.attributes.unit_of_measurement || '';
    return amount(st.state) + (u ? ' ' + u : '') + ' today';
  }
  // A NAME IN A LIST: a bathroom's fixture by its room's first word ("Master Shower", "Guest Toilet")
  function brief(name) { return String(name || '').replace(/\s+bath(room)?(?=\s)/i, '') || String(name || ''); }
  function tile(client, id) {
    var f = fixture(client, id), k = kindOf(f.kind);
    return { type: 'custom:hk-tile-card', entity: id, name: f.short, icon: k.glyph, icon_color: k.color, off_icon_color: k.color,
             secondary: { mode: 'water' }, tap_action: { action: 'water_fixture', entity: id } };
  }

  // WHAT A ROOM HAS THAT FLOWPRINT HASN'T FOUND YET (flowprint.get_fixtures' not_found), one to Teach: its label on the
  // review (a room's own word, Guest Bathroom Sink), the words for "turn on the ... now", and the fixture teaching makes
  // (Flowprint's name for it, Guest Bathroom Faucet). One said by name (a room's other fixture, Flowprint 0.2.16, Kitchen
  // Fridge Dispenser) is that name throughout.
  var FOUND_WORD = { faucet: 'Sink', toilet: 'Toilet', shower: 'Shower', bath: 'Bath' };
  var FIXTURE_WORD = { faucet: 'Faucet', toilet: 'Toilet', shower: 'Shower', bath: 'Bath' };
  function notFound(x) {
    if (x && x.name) return { label: x.name, say: x.name, teach: { name: x.name, kind: x.kind } };
    var word = FOUND_WORD[x.kind] || 'Fixture';
    return { label: x.room + ' ' + word, say: x.room + ' ' + word.toLowerCase(),
             teach: { name: x.room + ' ' + (FIXTURE_WORD[x.kind] || 'Fixture'), kind: x.kind } };
  }

  // THE SHEETS (hk-sheet-water.js), from a pill, the header card or a chip
  function clientOf(client) {
    var C = global.hkCards;
    if (!client && C && typeof C.client === 'function') { try { client = C.client(); } catch (e) { client = null; } }
    return client || null;
  }
  function open(id, client) {
    var D = global.hkDetail;
    client = clientOf(client);
    if (!D || typeof D.open !== 'function' || !id) return false;
    var f = fixture(client, id);
    return !!D.open(null, { name: f.name, icon: kindOf(f.kind).glyph }, { panel: { tag: 'hk-detail-water-fixture', config: { entity: id } } });
  }
  function review(client) {
    var D = global.hkDetail;
    client = clientOf(client);
    if (!D || typeof D.open !== 'function') return false;
    return !!D.open(null, { name: 'Review Fixtures', icon: 'hk:water' }, { panel: { tag: 'hk-detail-water-review', config: {} } });
  }

  function now(client) {
    var D = global.hkDetail;
    client = clientOf(client);
    var id = find(client).now;
    if (!D || typeof D.open !== 'function' || !id) return false;
    return !!D.open(null, { name: 'Running Now', icon: 'hk:water' }, { panel: { tag: 'hk-detail-water-now', config: { entity: id } } });
  }

  global.hkWater = {
    KINDS: KINDS, ORDER: ORDER, kindOf: kindOf, chartColor: chartColor, find: find, fixture: fixture, liters: liters, amount: amount,
    line: line, brief: brief, tile: tile, notFound: notFound, open: open, review: review, now: now
  };
})(globalThis);
