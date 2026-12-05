// hk-dishwasher.js -- THE DISHWASHER, READ AND DRAWN (phase 39, 2026-11-30; docs/phase39/DISHWASHER.md). The owner: a Dishwasher that
// works like Laundry, "Would love a glyph created for this as well!", set up "under Dishwasher in the accessories settings menu".
//
// A house's dishwasher often has only a power monitor on its circuit, so Mantel Server reads what it is doing from the watts
// (hk_core/power_runs.py) and says it in its own sensor.hk_dishwasher (`dishwashers` {id: {state, phase, start, ends, left, usual,
// kwh, done, last, runs, trace}}). This module turns that, the leak sensor and the watts into what the screens draw. It has the
// interface of hkLaundry's (hk-laundry.js), so Laundry's block and sheet draw a dishwasher too (hk-dishwasher-card.js and
// hk-sheet-dishwasher.js are theirs, reading from here: `SRC`):
//
//   hkDishwasher.machines(client)       the house's dishwashers: Accessories -> Dishwasher's list (features.dishwasher), else found()
//   hkDishwasher.found(client)          the one found: a dishwasher's watts (hk_core/dishwasher.py `found`, the same rules)
//   hkDishwasher.look(client, d)        what it is doing: { state, title, sub, short, left, ends, pct, steps, held, ... } as hkLaundry's
//   hkDishwasher.ids(client, d)         every entity look() reads (Mantel's sensor, the watts, the leak sensor)
//   hkDishwasher.art(state, kind, o)    THE DRAWING: a dishwasher of Mantel's own in the house glyphs' style; .CSS its styles
//   hkDishwasher.glyph()                the house glyph for a tile or a chip (hk:dishwasher, still)
//
// HK Frontend inside Home Assistant has no server: there a dishwasher reads Running or Off from its watts, with no phase, Done or time.
// @ts-check
(function (global) {
  'use strict';
  if (global.hkDishwasher) return;

  var SENSOR = 'sensor.hk_dishwasher';      // the house server's own (features/dishwasher.py); absent inside Home Assistant alone
  var CLEAR = 'dishwasher_done_clear';      // script.dishwasher_done_clear {machine}: the Clear key, through the gateway
  var ON = 35, HEAT = 400;                  // W: hk_core/power_runs.py ON and HEAT
  var STATES = ['off', 'washing', 'filling', 'heating', 'drying', 'paused', 'done', 'leak', 'offline'];
  var RUNNING = ['washing', 'filling', 'heating', 'drying', 'paused'];
  var NAMES = { off: 'Off', washing: 'Washing', filling: 'Filling', heating: 'Heating', drying: 'Drying', paused: 'Paused', done: 'Done', leak: 'Water Leak',
                offline: 'Unavailable' };
  var ROLES = ['power', 'energy', 'leak'];
  // THE STEPS AND THEIR COLORS (the plan: wash blue, heat warm, dry mint; a fill the light blue of the washer's rinse): the washes,
  // fills and heats alternate through a run, so the track is Wash then Dry, and Filling or Heating is said in the title; the trace
  // colors each minute by what it was doing
  var STEP_COLORS = { wash: '#0a84ff', fill: '#64d2ff', heat: '#ffb15c', dry: '#63e6e2' };
  var STEP_OF = { washing: 'wash', filling: 'fill', heating: 'heat', drying: 'dry' };
  var KIND_NAMES = { dishwasher: 'Dishwasher' };
  var DISH = /dish_?washer|dishwash/;

  function tidy(v) { return String(v == null ? '' : v).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''); }
  function stOf(client, id) { return id && client && client.states ? client.states[id] || null : null; }
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : null; }
  function runs(state) { return RUNNING.indexOf(state) >= 0; }
  function setting(path, fb) { var HS = global.hkSettings; try { return HS ? HS.get(path, fb) : fb; } catch (e) { return fb; } }
  function attrs(st) { return (st && st.attributes) || {}; }

  // ------------------------------------------------------------ FINDING IT (hk_core/dishwasher.py `found`, the same rules)
  function textOf(client, id) {
    var e = client && client.entities && client.entities[id], st = stOf(client, id);
    return tidy(id.split('.')[1] + ' ' + ((e && e.name) || attrs(st).friendly_name || ''));
  }
  function areaOfId(client, id) {
    var e = id && client && client.entities ? client.entities[id] : null, devs = (client && client.devices) || {};
    return e ? e.area_id || (e.device_id && devs[e.device_id] && devs[e.device_id].area_id) || null : null;
  }
  // (each sensor's words tidied once for the name they come from: finding walks every sensor in the house, and tidying is two
  // regular expressions an entity -- most of the work, for a house with no dishwasher in it, at every look)
  var NAMED = {};
  function dishNamed(client, id) {
    var e = client && client.entities && client.entities[id], src = (e && e.name) || attrs(stOf(client, id)).friendly_name || '';
    var k = NAMED[id];
    if (!k || k[0] !== src) k = NAMED[id] = [src, DISH.test(textOf(client, id))];
    return k[1];
  }
  function found(client) {
    var states = (client && client.states) || {}, ents = (client && client.entities) || {};
    var named = Object.keys(states).filter(function (id) {
      return /^(sensor|binary_sensor)\./.test(id) && dishNamed(client, id) && !(ents[id] && ents[id].disabled_by);
    }).sort();
    var power = named.filter(function (id) { return id.indexOf('sensor.') === 0 && attrs(states[id]).device_class === 'power'; })[0] || null, energy = null;
    for (var i = 0; i < named.length; i++) {
      var a = attrs(states[named[i]]), src = a.source;
      if (named[i].indexOf('sensor.') !== 0 || a.device_class !== 'energy' || typeof src !== 'string' || src.indexOf('sensor.') !== 0) continue;
      var sc = attrs(states[src]).device_class;
      if (!power && (sc === undefined || sc === 'power')) power = src;            // (its source may come in a later batch than it)
      if (src === power) { energy = named[i]; break; }
    }
    if (!power) return [];
    if (!energy) {
      var dev = ents[power] && ents[power].device_id;
      energy = named.filter(function (id) { return id.indexOf('sensor.') === 0 && attrs(states[id]).device_class === 'energy' && dev && ents[id] && ents[id].device_id === dev; })[0] || null;
    }
    var leak = named.filter(function (id) {
      return id.indexOf('binary_sensor.') === 0 && (/^(moisture|water)$/.test(attrs(states[id]).device_class || '') || /leak|water/.test(id));
    })[0] || null;
    return [{ id: 'dishwasher', name: 'Dishwasher', area: areaOfId(client, leak) || areaOfId(client, energy) || areaOfId(client, power),
              power: power, energy: energy, leak: leak, on: ON, heat: HEAT }];
  }
  // (found once per registry: the generated pages ask for every tile, and finding walks every entity -- hkShell.unrecorded keeps it
  // from making a screen keep the whole house)
  var memo = { ents: null, devs: null, states: null, list: null };
  function machines(client, saved) {
    if (saved === undefined) saved = setting('features.dishwasher', null);
    if (Array.isArray(saved) && saved.length) return saved.filter(function (d) { return d && d.id; });
    var ents = client && client.entities, devs = client && client.devices, states = client && client.states;
    if (memo.list && memo.list.length && memo.ents === ents && memo.devs === devs && ents) return memo.list;
    // (none found is kept too, for the snapshot it was looked for in: a house with no dishwasher was walked again at every
    // look -- every tile the generated pages asked for, 2026-12-01 -- while a later batch of states may still bring one)
    if (memo.list && !memo.list.length && memo.ents === ents && memo.devs === devs && memo.states === states && ents && states) return memo.list;
    var shell = global.hkShell, list = shell && typeof shell.unrecorded === 'function'
      ? shell.unrecorded(function () { return found(client); }, true) || [] : found(client);   // (kept, above: no walk of a card's)
    memo = { ents: ents, devs: devs, states: states, list: list };
    return list;
  }
  function areaOf(client, d) { return d.area || areaOfId(client, d.leak) || areaOfId(client, d.power); }
  function byId(client, id) { return machines(client).filter(function (d) { return d.id === id; })[0] || null; }

  // ------------------------------------------------------------ WHAT IT IS DOING
  function wet(st) { return !!st && /^(on|wet|true|detected|leak)$/.test(tidy(st.state)); }
  function ours(client, d) {
    var row = attrs(stOf(client, SENSOR)).dishwashers;
    row = row && row[d.id];
    return row && typeof row === 'object' ? row : null;
  }
  function stateOf(client, d) {
    if (wet(stOf(client, d.leak))) return 'leak';
    var o = ours(client, d);
    if (o) {
      if (o.done && o.state !== 'running' && o.state !== 'paused') return 'done';
      if (o.state === 'running') return STEP_OF[o.phase] ? o.phase : 'washing';
      if (o.state === 'paused' || o.state === 'offline' || o.state === 'off') return o.state;
    }
    var pw = stOf(client, d.power);
    if (!pw) return 'offline';
    var w = num(pw.state);
    if (w === null) return tidy(pw.state) === 'unavailable' ? 'offline' : 'off';
    return w >= (Number(d.on) || ON) ? 'washing' : 'off';
  }
  function clock(ms) {
    var t = new Date(ms), h = t.getHours(), mi = t.getMinutes();
    return ((h % 12) || 12) + ':' + (mi < 10 ? '0' : '') + mi + ' ' + (h < 12 ? 'AM' : 'PM');
  }
  function mins(s) { return Math.max(1, Math.round(s / 60)); }
  // HOW LONG, as Laundry says it: "24 min", "1 hr 24 min", "2 hr"
  function dur(s) { var m = mins(s), h = Math.floor(m / 60); return h ? h + ' hr' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min'; }
  function ago(ms, now) {
    var min = Math.max(0, Math.round((now - ms) / 60000));
    if (min < 1) return 'just now';
    if (min < 60) return min + ' min ago';
    return Math.floor(min / 60) + ' hr ago';
  }
  function kwhWords(k) { return k == null ? '' : (k < 10 ? (Math.round(k * 100) / 100).toFixed(2) : String(Math.round(k))) + ' kWh'; }
  function look(client, d, now) {
    now = now || Date.now();
    var state = stateOf(client, d), sv = ours(client, d), pw = stOf(client, d.power), lk = stOf(client, d.leak);
    stOf(client, d.energy);                                    // (read when told, so the screen keeps it: ids)
    var leak = wet(lk), held = sv && sv.done ? { since: Number(sv.done.since) || 0, words: 'Done' } : null;
    var start = sv && sv.start ? sv.start * 1000 : null, usual = sv && sv.usual ? sv.usual : null;
    var going = state !== 'off' && state !== 'done' && state !== 'offline' && state !== 'leak' ? state : (leak && sv && sv.state === 'running' ? sv.phase || 'washing' : state);
    var left = runs(going) && usual && start ? Math.max(0, usual.seconds - (now - start) / 1000) : null;
    var o = {
      id: d.id, name: d.name || 'Dishwasher', kind: 'dishwasher', state: state, machine: going, src: 'power',
      left: left, ends: runs(going) && usual && start ? start + usual.seconds * 1000 : null, start: start,
      pct: runs(going) && usual && start ? Math.max(0, Math.min(100, (now - start) / 10 / usual.seconds)) : null,
      leak: leak, held: held, runs: runs(going), usual: usual, kwh: sv ? sv.kwh : null, last: sv ? sv.last : null, list: sv ? sv.runs || [] : [],
      watts: pw ? num(pw.state) : null, door: null, remote: null, server: !!sv,
      title: NAMES[state] || 'Off', sub: '', short: '', steps: null, step: null, endsWords: ''
    };
    if (state === 'leak') { o.sub = 'Water under the dishwasher'; o.short = 'Leak'; }
    else if (state === 'offline') { o.sub = 'Not answering'; o.short = 'Unavailable'; }
    else if (state === 'done') { o.sub = held ? 'Finished ' + ago(held.since * 1000, now) : 'Ready to unload'; o.short = 'Done'; }
    else if (state === 'paused') { o.sub = 'Door open?'; o.short = 'Paused'; }
    else if (state === 'off') { o.sub = ''; o.short = 'Off'; }
    else if (!sv) { o.sub = o.watts != null ? Math.round(o.watts) + ' W' : 'Running'; o.short = 'Running'; o.title = 'Running'; }
    else if (left != null) {
      // (past its usual length: "Finishing up"; a short line drops "left" past an hour, as Laundry's)
      o.sub = left < 60 ? 'Finishing up' : 'About ' + dur(left) + ' left';
      o.short = left < 60 ? 'Finishing' : left >= 3570 ? dur(left) : dur(left) + ' left';
    } else { o.sub = start ? 'Running · ' + dur((now - start) / 1000) : 'Running'; o.short = o.title; }
    if (o.ends && left != null && left >= 60) o.endsWords = 'Done around ' + clock(o.ends);
    // THE STEPS: Wash, then Dry (the washes and heats alternate; the title says Heating)
    if (sv && (runs(going) || state === 'done')) {
      var fin = state === 'done', at = going === 'drying' ? 1 : 0;
      o.step = fin ? null : at ? 'dry' : 'wash';
      o.steps = [{ key: 'wash', name: 'Wash', color: STEP_COLORS.wash, done: fin || at > 0, now: !fin && at === 0 },
                 { key: 'dry', name: 'Dry', color: STEP_COLORS.dry, done: fin, now: !fin && at === 1 }];
    }
    return o;
  }
  // (its energy sensor too: the dishwasher is found through it -- the sensor summed from the circuit's watts -- and a screen keeps only
  // what its cards read, so a screen that never read it would find no dishwasher; hk-laundry.js "A CIRCUIT FOUND, KEPT")
  function ids(client, d) {
    var out = [d.power, d.leak, d.energy].filter(Boolean);
    if (client && client.states && client.states[SENSOR]) out.push(SENSOR);
    return out;
  }
  // nothing to pause or stop from here: the watts say what it does, nothing takes a command
  function controls() { return { pause: null, resume: null, stop: null, why: null }; }
  function keys(client, o) { return o && o.held && o.state === 'done' ? [{ k: 'clear', name: 'Clear' }] : []; }
  // THE READINGS (Extra Large, the sheet): a leak first, the watts while it runs, this run's energy, the usual run
  function facts(client, o) {
    var out = [], d = o ? byId(client, o.id) : null;
    if (!o || !d) return out;
    if (d.leak && o.leak) out.push({ t: 'Wet', b: 'Leak Sensor', red: true });
    if (o.watts != null && o.runs) out.push({ t: Math.round(o.watts).toLocaleString('en-US') + ' W', b: 'Power' });
    if (o.runs && o.kwh != null) out.push({ t: kwhWords(o.kwh), b: 'This Run' });
    else if (o.last && o.last.kwh != null) out.push({ t: kwhWords(o.last.kwh), b: 'Last Run' });
    if (o.usual) out.push({ t: o.usual.minutes + ' min', b: 'Usual Run' });
    return out;
  }
  function settingsOf() { return ''; }
  // THIS RUN'S POWER, from the server's minutes ([[watts, phase], ...]): the shape hkLaundry.trace answers, so the block draws it the
  // same way -- each minute its watts, in its phase's color; null with nothing to draw
  function trace(client, d, o, card, now) {
    var sv = ours(client, d), tr = sv && sv.trace;
    if (!sv || !Array.isArray(tr) || !tr.length) return null;
    now = now || Date.now();
    var running = sv.state === 'running' || sv.state === 'paused', start = (running ? sv.start : sv.last && sv.last.start) * 1000;
    if (!isFinite(start)) return null;
    var bins = [], peak = 0;
    tr.forEach(function (b, i) {
      var w = Number(b[0]) || 0;
      peak = Math.max(peak, w);
      bins.push({ t0: start + i * 60000, t1: start + (i + 1) * 60000, w: w, k: STEP_OF[b[1]] || 'wash' });
    });
    var pw = stOf(client, d.power), live = running ? num(pw && pw.state) || 0 : 0, end = bins[bins.length - 1].t1;
    var at = running ? Math.max(now, end) : end;
    var kwh = running ? sv.kwh : sv.last && sv.last.kwh;
    return { start: start, end: running && o && o.ends ? Math.max(o.ends, at) : at, now: at, bins: bins, kwh: kwh != null ? kwh : 0, peak: peak, watts: live };
  }

  // ------------------------------------------------------------ THE DRAWING (a dishwasher of Mantel's own, the house glyphs' style)
  // The same frame as the washer's (140 x 150, the machine 92 x 114 at 24, 24; cropped 94 : 132 for the flipped blocks), so a block
  // lays either out the same. Its door cut away to the racks: cups above, plates below, the spray arm between them. Washing: the arm
  // turns and water sprays. Heating: the element at the foot glows and warm lines rise over it. Drying: steam drifts from its top. A badge
  // at its upper right as the washer's: white for Paused, mint for Done, red for a leak. Still where motion is off (Motion, Animations,
  // Reduce Motion). The tiles and chips use the house glyph (hk:dishwasher), still, as every other tile does.
  var uid = 0;
  function stillNow() {
    try { var S = global.hkSettings; return !!(S && S.skyLook && S.skyLook().animations === false); } catch (e) { return false; }
  }
  function art(state, kind, o) {
    o = o || {};
    var s = STATES.indexOf(state) >= 0 ? state : 'off', id = 'hkdw' + (++uid);
    var v = '<svg class="hkdw s-' + s + (stillNow() ? ' still' : '') + '" viewBox="' + (o.crop ? '23 9 94 132" style="aspect-ratio:94/132' : '0 0 140 150') +
      '" role="img" aria-label="' + String(o.label || NAMES[s] || '').replace(/[&<>"]/g, '') + '">';
    v += '<defs><clipPath id="' + id + '"><rect x="35" y="57" width="70" height="72" rx="9"/></clipPath></defs>';
    if (s === 'leak') v += '<ellipse class="pud" cx="64" cy="142" rx="58" ry="6.5"/>';
    v += '<ellipse class="sh" cx="70" cy="141" rx="50" ry="4.5"/>';
    if (s === 'heating') v += '<g class="heat"><path d="M52 12c-3 3 3 6 0 9"/><path d="M70 10c-3 3 3 6 0 9"/><path d="M88 12c-3 3 3 6 0 9"/></g>';
    if (s === 'drying') v += '<g class="steam"><path d="M54 21c-4-3 4-6 0-10"/><path d="M70 19c-4-3 4-6 0-10"/><path d="M86 21c-4-3 4-6 0-10"/></g>';
    v += '<g class="mach"><rect class="bd" x="24" y="24" width="92" height="114" rx="17"/>';
    // the control strip: its display, a button; the door's handle under it
    v += '<rect class="cut" x="34" y="31" width="40" height="10" rx="5"/><circle class="cut" cx="98" cy="36" r="4.6"/>';
    if (runs(s) || s === 'done') v += '<circle class="led" cx="84" cy="36" r="2.2"/>';
    v += '<rect class="cut" x="24" y="47" width="92" height="2.6"/><rect class="hd" x="52" y="51.5" width="36" height="3.2" rx="1.6"/>';
    // the tub, cut away
    v += '<rect class="gl' + (/^(off|offline)$/.test(s) ? ' dim' : '') + '" x="35" y="57" width="70" height="72" rx="9"/><g clip-path="url(#' + id + ')">';
    if (s === 'heating') v += '<rect class="warm" x="35" y="57" width="70" height="72"/>';
    if (s === 'done') v += '<rect class="mintg" x="35" y="57" width="70" height="72"/>';
    // the upper rack: cups and glasses, upside down
    v += '<path class="rk" d="M38 82h64M42 82v-3M54 82v-3M66 82v-3M78 82v-3M90 82v-3M98 82v-3"/>' +
      '<rect class="c2" x="42" y="66" width="9" height="13" rx="2.5"/><rect class="c1" x="55" y="68" width="10" height="11" rx="3"/>' +
      '<rect class="c3" x="69" y="65" width="8" height="14" rx="2.5"/><rect class="c2" x="81" y="68" width="11" height="11" rx="3"/>';
    // the spray arm between the racks: it turns (seen from the front, it narrows and widens)
    v += '<g class="arm"><rect class="am" x="44" y="91.5" width="52" height="3.4" rx="1.7"/></g><circle class="am" cx="70" cy="93.2" r="3.2"/>';
    if (s === 'washing') v += '<g class="spray"><circle cx="50" cy="88" r="1.3"/><circle cx="61" cy="86" r="1.1"/><circle cx="79" cy="86" r="1.1"/>' +
      '<circle cx="90" cy="88" r="1.3"/><circle cx="56" cy="99" r="1.1"/><circle cx="84" cy="99" r="1.1"/></g>';
    // the lower rack: plates standing, a bowl
    v += '<path class="rk" d="M38 122h64M42 122v-4M50 122v-4M58 122v-4M66 122v-4M74 122v-4M82 122v-4M98 122v-4"/>' +
      '<ellipse class="c1" cx="46" cy="109" rx="3" ry="12"/><ellipse class="c2" cx="54" cy="109" rx="3" ry="12"/><ellipse class="c3" cx="62" cy="109" rx="3" ry="12"/>' +
      '<ellipse class="c2" cx="70" cy="110" rx="3" ry="11"/><path class="c1" d="M78 108h20a10 10 0 0 1-20 0Z"/>';
    if (s === 'filling') v += '<g class="fill"><rect class="wt" x="35" y="108" width="70" height="23"/></g>';
    if (s === 'heating') v += '<path class="el" d="M40 126h60"/>';
    v += '</g><path class="gli" d="M40 64v14"/></g>';
    if (s === 'paused') v += '<g class="bdg"><circle class="w" cx="114" cy="26" r="15"/><rect class="k" x="107.5" y="19" width="4.2" height="14" rx="2"/>' +
      '<rect class="k" x="116.3" y="19" width="4.2" height="14" rx="2"/></g>';
    if (s === 'done') v += '<g class="bdg"><circle class="m" cx="114" cy="26" r="15"/><path class="ks" d="M107.5 26l4.5 4.6 8.5-9.2"/></g>';
    if (s === 'leak') v += '<g class="bdg"><circle class="r" cx="114" cy="26" r="16"/><path class="wk" d="M114 16.5C110.2 21.7 106.8 25.8 106.8 29.4a7.2 7.2 0 0 0 ' +
      '14.4 0C121.2 25.8 117.8 21.7 114 16.5Z"/></g>';
    return v + '</svg>';
  }
  var built = '';
  function css() {
    if (built) return built;
    var C = global.hkCards || {}, A = C.ACCENTS || {};
    var MINT = A.mint || '#63e6e2', RED = A.red || '#ff453a', WATER = '#64d2ff', WARM = '#ffb15c';
    return (built = [
      '.hkdw{display:block;width:100%;height:auto;aspect-ratio:140/150;overflow:visible;flex:none}',
      '.hkdw .sh{fill:rgba(0,0,0,.28)}.hkdw .bd{fill:#f2f2f7}.hkdw .cut{fill:#1a1c22}.hkdw .gl{fill:#14161c}.hkdw .gl.dim{fill:#20232b}',
      '.hkdw .hd{fill:#c7c7cc}.hkdw .led{fill:' + MINT + '}.hkdw.s-heating .led{fill:' + WARM + '}',
      '.hkdw .rk{fill:none;stroke:#4a505e;stroke-width:1.6;stroke-linecap:round}',
      '.hkdw .c1{fill:#9aa3b5}.hkdw .c2{fill:#c9cdd6}.hkdw .c3{fill:#6c7486}.hkdw .am{fill:#d8dbe2}',
      '.hkdw .spray circle{fill:' + WATER + '}',
      '.hkdw .wt{fill:' + WATER + ';opacity:.42}.hkdw .fill{transform-origin:70px 131px;transform-box:view-box}',
      '.hkdw .warm{fill:' + WARM + ';opacity:.14}.hkdw .mintg{fill:' + MINT + ';opacity:.14}',
      '.hkdw .el{fill:none;stroke:' + WARM + ';stroke-width:2.6;stroke-linecap:round}',
      '.hkdw .gli{fill:none;stroke:rgba(255,255,255,.16);stroke-width:2.4;stroke-linecap:round}',
      '.hkdw .heat path{fill:none;stroke:' + WARM + ';stroke-width:2.6;stroke-linecap:round;opacity:.85}',
      '.hkdw .steam path{fill:none;stroke:rgba(255,255,255,.6);stroke-width:2.6;stroke-linecap:round}',
      '.hkdw .pud{fill:' + WATER + ';opacity:.5}',
      '.hkdw .bdg .w{fill:#fff}.hkdw .bdg .k{fill:#1c1c1e}.hkdw .bdg .m{fill:' + MINT + '}.hkdw .bdg .r{fill:' + RED + '}.hkdw .bdg .wk{fill:#fff}',
      '.hkdw .bdg .ks{fill:none;stroke:#1c1c1e;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}',
      '.hkdw.s-offline{opacity:.42}',
      '.hkdw .arm{transform-origin:70px 93px;transform-box:view-box}',
      '@media (prefers-reduced-motion:no-preference){',
      '  .hkdw.s-washing .arm{animation:hkdw-arm 1.1s linear infinite}',
      '  .hkdw.s-heating .arm,.hkdw.s-drying .arm{animation:hkdw-arm 3.2s linear infinite}',
      '  .hkdw .spray circle{animation:hkdw-spray 1.1s ease-out infinite}',
      '  .hkdw .spray circle:nth-child(2n){animation-delay:.35s}.hkdw .spray circle:nth-child(3n){animation-delay:.7s}',
      '  .hkdw .el{animation:hkdw-glow 2.4s ease-in-out infinite alternate}',
      '  .hkdw .fill{animation:hkdw-fill 3s ease-in-out infinite alternate}',
      '  .hkdw.s-filling .arm{animation:hkdw-arm 3.2s linear infinite}',
      '  .hkdw .heat path{animation:hkdw-heat 2.4s ease-out infinite}',
      '  .hkdw .heat path:nth-child(2){animation-delay:.8s}.hkdw .heat path:nth-child(3){animation-delay:1.6s}',
      '  .hkdw .steam path{animation:hkdw-steam 3.2s ease-out infinite}',
      '  .hkdw .steam path:nth-child(2){animation-delay:1.05s}.hkdw .steam path:nth-child(3){animation-delay:2.1s}',
      '  .hkdw.s-leak .bdg{transform-box:fill-box;transform-origin:center;animation:hkdw-pulse 1.8s ease-in-out infinite}',
      '}',
      // the screen's Animations off (Sky / Background): still, in a card (hk-base.js marks it hk-still) or drawn still (a sheet)
      ':host([hk-still]) .hkdw,:host([hk-still]) .hkdw *{animation:none!important}',
      '.hkdw.still,.hkdw.still *{animation:none!important}',
      '@keyframes hkdw-arm{0%{transform:scaleX(1)}25%{transform:scaleX(.08)}50%{transform:scaleX(-1)}75%{transform:scaleX(-.08)}100%{transform:scaleX(1)}}',
      '@keyframes hkdw-spray{0%{transform:translateY(3px);opacity:0}25%{opacity:1}100%{transform:translateY(-7px);opacity:0}}',
      '@keyframes hkdw-glow{from{opacity:.55}to{opacity:1}}',
      '@keyframes hkdw-fill{from{transform:scaleY(.35)}to{transform:scaleY(1)}}',
      '@keyframes hkdw-heat{0%{transform:translateY(4px);opacity:0}30%{opacity:.9}100%{transform:translateY(-8px);opacity:0}}',
      '@keyframes hkdw-steam{0%{transform:translateY(5px);opacity:0}35%{opacity:.8}100%{transform:translateY(-9px);opacity:0}}',
      '@keyframes hkdw-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.1)}}'
    ].join(''));
  }
  function display() { return ''; }
  function glyph() { return 'hk:dishwasher'; }

  // ------------------------------------------------------------ WHERE IT SHOWS
  function rank(o) { return o.state === 'leak' ? 0 : o.state === 'done' ? 1 : o.runs ? 2 : 3; }
  function lookAll(client, now) { return machines(client).map(function (d) { return look(client, d, now); }); }
  function first(list) {
    return list.slice().sort(function (a, b) { return rank(a) - rank(b) || (a.left == null ? 1e9 : a.left) - (b.left == null ? 1e9 : b.left); })[0] || null;
  }
  function shown(list, size) {
    if (!list || !list.length) return [];
    var top = first(list);
    if (size === 'S') return [top];
    return list.length > 2 ? [top].concat(list.filter(function (o) { return o !== top; }).sort(function (a, b) { return rank(a) - rank(b); }).slice(0, 1)) : list.slice();
  }
  // THE GENERATED PAGES (hk-strategy-house.js): its watts stand for it in its room; its tile is a tall tile with the house glyph, still,
  // "Washing · 35 min", lit while it runs or is Done; a tap its sheet
  function placed(client) {
    var out = { by: {}, area: {} };
    if (!client || !client.states) return out;
    try {
      machines(client).forEach(function (d) { if (d.power && client.states[d.power]) { out.by[d.power] = d; out.area[d.power] = areaOf(client, d); } });
    } catch (e) { /* none, no tiles */ }
    return out;
  }
  function tile(d, name) {
    return { type: 'custom:hk-tall-card', name: (d && d.name) || name, machine: d && d.id, icon: glyph(), icon_color: 'blue',
             label_mode: 'dishwasher', tap_action: { action: 'dishwasher', machine: d && d.id } };
  }
  // THE SHEET (hk-sheet-dishwasher.js), from anywhere: the block, the room's tile, the chip
  function open(id, client) {
    var C = global.hkCards, D = global.hkDetail;
    if (!client && C && typeof C.client === 'function') { try { client = C.client(); } catch (e) { client = null; } }
    var list = machines(client || null), d = list.filter(function (x) { return x.id === id; })[0] || list[0];
    if (!D || typeof D.open !== 'function' || !d) return false;
    return !!D.open(null, { name: d.name, icon: glyph() }, { panel: { tag: 'hk-detail-dishwasher', config: { machine: d.id } } });
  }

  // THE CLEAR KEY'S CALL [domain, service, data]: hkLaundry.clearCall's, as a dishwasher -- the script on Mantel,
  // mantel.clear_done inside Home Assistant (Mantel Link mirrors sensor.hk_dishwasher there; the script is Mantel's alone)
  function clearCall(client, id) { return global.hkLaundry.clearCall(client, id, 'dishwasher', CLEAR); }
  global.hkDishwasher = {
    shown: shown, keys: keys, facts: facts, settingsOf: settingsOf, trace: trace,
    STATES: STATES, RUNNING: RUNNING, ROLES: ROLES, NAMES: NAMES, KIND_NAMES: KIND_NAMES, STEP_COLORS: STEP_COLORS, STEP_OF: STEP_OF,
    HELD: SENSOR, SENSOR: SENSOR, CLEAR: CLEAR, clearCall: clearCall, ON: ON, HEAT: HEAT, tidy: tidy, found: found, machines: machines, byId: byId, areaOf: areaOf,
    stateOf: stateOf, look: look, lookAll: lookAll, open: open, dur: dur, placed: placed, tile: tile, first: first, rank: rank, ids: ids,
    controls: controls, art: art, display: display, glyph: glyph, kwhWords: kwhWords, clock: clock,
    // (the words Laundry's block and sheet say of their own: what one is called, where it is set up, a run)
    TITLE: 'Dishwasher', NONE: 'No dishwasher yet.', PLACE: 'Accessories → Dishwasher', RUN: 'run',
    get CSS() { return css(); }
  };
})(globalThis);
