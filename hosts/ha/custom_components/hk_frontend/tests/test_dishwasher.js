// THE DISHWASHER (phase 39, docs/phase39/DISHWASHER.md): what hkDishwasher reads off Mantel Server's sensor.hk_dishwasher, the watts and the
// leak sensor -- each state's words, the time left from the usual run, Wash then Dry, a leak first, the watts alone where there is no server
// (inside Home Assistant) -- finding it from a circuit's energy sensor, and Laundry's block drawing it (hk-dishwasher-card.js: the same
// block reading hkDishwasher). A fictional house: nothing here names a real one.
if (typeof HK_ROOT === 'undefined') throw new Error('run tests/run dishwasher');
load(HK_ROOT + '/tests/fixed_clock.js');
load(HK_ROOT + '/tests/dom.js');
load(HK_ROOT + '/tests/card_harness.js');
load(HK_ROOT + '/tests/give.js');
window.customCards = [];
window.loadCardHelpers = function () { return new Promise(function () {}); };
globalThis.location.pathname = '/hk-kitchen/0';
globalThis.history = { pushState: function () {} };

var SAVED = [];
window.hkSettings = {
  version: 1,
  get: function (path, fb) { return path === 'features.dishwasher' ? SAVED : fb; },
  tablet: function () { return null; },
  subscribe: function () { return function () {}; }
};
load(HK_ROOT + '/frontend/modules/hk-stats.js');
load(HK_ROOT + '/frontend/cards/hk-base.js');
load(HK_ROOT + '/frontend/modules/hk-kit.js');
load(HK_ROOT + '/frontend/cards/hk-laundry-card.js');
load(HK_ROOT + '/frontend/cards/hk-dishwasher-card.js');
var ok = H.ok, eq = H.eq, D = window.hkDishwasher;

var VARS = { '--hk-cell-w': 196, '--hk-cell-h': 196, '--g-gap': 13 };
globalThis.getComputedStyle = function () {
  return { getPropertyValue: function (k) { return VARS[k] === undefined ? '' : String(VARS[k]); }, getPropertyPriority: function () { return ''; } };
};

var NOW = Date.now(), SEC = Math.floor(NOW / 1000);
var DW = { id: 'dishwasher', name: 'Dishwasher', area: 'kitchen', power: 'sensor.circuit_9_power', energy: 'sensor.dishwasher_energy',
           leak: 'binary_sensor.dishwasher_leak', on: 35, heat: 400 };
var USUAL = { seconds: 4260, minutes: 71, heats: 4, kwh: 0.66 };
// the house: the circuit's watts, its energy sensor (summed from them), the leak sensor; `said` is Mantel Server's word for it
function hassOf(watts, said, leak) {
  var all = {
    'sensor.circuit_9_power': [String(watts), { unit_of_measurement: 'W', device_class: 'power' }],
    'sensor.dishwasher_energy': ['77.9', { unit_of_measurement: 'kWh', device_class: 'energy', source: 'sensor.circuit_9_power' }],
    'binary_sensor.dishwasher_leak': [leak || 'unknown', { device_class: 'moisture' }]
  };
  if (said) all['sensor.hk_dishwasher'] = [said.state || 'off', { dishwashers: { dishwasher: said } }];
  var h = H.house(all).hass();
  h.areas = { kitchen: { area_id: 'kitchen', name: 'Kitchen' } }; h.floors = {}; h.devices = { panel: { id: 'panel', area_id: 'utility' } };
  h.entities = { 'sensor.circuit_9_power': { device_id: 'panel' }, 'sensor.dishwasher_energy': {}, 'binary_sensor.dishwasher_leak': { area_id: 'kitchen' } };
  return h;
}
function running(phase, minutesIn, extra) {
  return Object.assign({ state: 'running', phase: phase, start: SEC - minutesIn * 60, ends: SEC - minutesIn * 60 + USUAL.seconds, usual: USUAL, kwh: 0.31, heats: 2,
                         done: null, last: { start: SEC - 86400, end: SEC - 86400 + 4200, minutes: 70, kwh: 0.62 },
                         runs: [{ start: SEC - 86400, minutes: 70, kwh: 0.62 }], trace: [[50, 'washing'], [940, 'heating'], [55, 'washing']] }, extra || {});
}
function clientOf(h) { return window.hkHostClient.from(h); }
function drawn(size, h) {
  var c = H.make('hk-grid-dishwasher-card');
  c.setAttribute('size', size);
  c.setConfig({ type: 'custom:hk-grid-dishwasher-card' });
  hkGive(c, h);
  c._render();
  return c;
}

H.run('THE DISHWASHER', [
function () {
  H.section('a house with no dishwasher: looked for once a snapshot, and again in the next (2026-12-01, the performance pass)');
  SAVED = [];
  var walks = 0, h = H.house({ 'sensor.kitchen_temperature': ['70', { device_class: 'temperature' }] }).hass();
  h.areas = {}; h.floors = {}; h.devices = {}; h.entities = {};
  var plain = h.states;
  h.states = new Proxy(plain, { ownKeys: function (o) { walks++; return Reflect.ownKeys(o); } });
  var c = clientOf(h);
  eq('none found', D.machines(c), []);
  D.machines(c); D.machines(c);
  eq('...the house walked once for three looks at the same snapshot', walks, 1);
  var next = hassOf(0);
  next.entities = h.entities; next.devices = h.devices;
  eq('...the next snapshot, with its sensors come: found, the registry unchanged', D.machines(clientOf(next)).map(function (d) { return d.power; }),
     ['sensor.circuit_9_power']);
},
function () {
  H.section('found with nothing saved: the watts its energy sensor is summed from, the energy sensor, the leak sensor and its room');
  SAVED = [];
  var got = D.found(clientOf(hassOf(0)));
  eq('one dishwasher, its parts', got.map(function (d) { return [d.id, d.power, d.energy, d.leak, d.area]; }),
     [['dishwasher', 'sensor.circuit_9_power', 'sensor.dishwasher_energy', 'binary_sensor.dishwasher_leak', 'kitchen']]);
  SAVED = [DW];
  eq('a saved one wins', D.machines(clientOf(hassOf(0))).map(function (d) { return d.id; }), ['dishwasher']);
},
function () {
  H.section('what it says, from Mantel Server\'s sensor: the phase, about how long, when it should be done, Wash then Dry');
  SAVED = [DW];
  var o = D.look(clientOf(hassOf(52, running('washing', 10))), DW, NOW);
  eq('washing: its words', [o.state, o.title, o.sub, o.short], ['washing', 'Washing', 'About 1 hr 1 min left', '1 hr 1 min']);
  ok('...done around its usual end', /^Done around \d+:\d\d [AP]M$/.test(o.endsWords), o.endsWords);
  eq('...Wash now, Dry next', o.steps.map(function (s) { return s.key + (s.now ? '*' : s.done ? '+' : ''); }), ['wash*', 'dry']);
  var heat = D.look(clientOf(hassOf(940, running('heating', 30))), DW, NOW);
  eq('heating: said in the title, still the Wash step', [heat.title, heat.steps[0].now], ['Heating', true]);
  var dry = D.look(clientOf(hassOf(55, running('drying', 66))), DW, NOW);
  eq('drying, past its last heat: Dry now, a short time left', [dry.title, dry.short, dry.steps.map(function (s) { return s.key + (s.now ? '*' : s.done ? '+' : ''); })],
     ['Drying', '5 min left', ['wash+', 'dry*']]);
  var late = D.look(clientOf(hassOf(55, running('drying', 75))), DW, NOW);
  eq('past its usual length: finishing up', [late.sub, late.endsWords], ['Finishing up', '']);
  var learning = D.look(clientOf(hassOf(52, running('washing', 12, { usual: null, ends: null }))), DW, NOW);
  eq('no usual run yet: how long it has run', [learning.sub, learning.left], ['Running · 12 min', null]);
},
function () {
  H.section('Done held by the server, paused, a leak first, and inside Home Assistant (no server) the watts alone');
  SAVED = [DW];
  var done = clientOf(hassOf(0, { state: 'off', phase: null, done: { since: SEC - 1200 }, usual: USUAL, runs: [], last: { start: SEC - 5400, end: SEC - 1200, minutes: 70, kwh: 0.6 } }));
  var o = D.look(done, DW, NOW);
  eq('Done: held, Clear its key', [o.state, o.title, o.sub, D.keys(done, o)], ['done', 'Done', 'Finished 20 min ago', [{ k: 'clear', name: 'Clear' }]]);
  var p = D.look(clientOf(hassOf(0, running('washing', 20, { state: 'paused' }))), DW, NOW);
  eq('paused: the door, it seems', [p.state, p.title, p.sub], ['paused', 'Paused', 'Door open?']);
  var wet = D.look(clientOf(hassOf(52, running('washing', 10), 'on')), DW, NOW);
  eq('a leak ahead of everything, still known to run', [wet.state, wet.title, wet.runs], ['leak', 'Water Leak', true]);
  eq('the leak sensor\'s "unknown" is dry', D.look(clientOf(hassOf(0, null, 'unknown')), DW, NOW).state, 'off');
  var bare = D.look(clientOf(hassOf(52)), DW, NOW);
  eq('no server: Running from the watts, no time', [bare.state, bare.title, bare.sub, bare.left, bare.steps], ['washing', 'Running', '52 W', null, null]);
  eq('...under Running Above: Off', D.look(clientOf(hassOf(20)), DW, NOW).state, 'off');
  eq('the readings: the watts, this run, the usual run', D.facts(clientOf(hassOf(940, running('heating', 30))), D.look(clientOf(hassOf(940, running('heating', 30))), DW, NOW))
    .map(function (r) { return r.b + ' ' + r.t; }), ['Power 940 W', 'This Run 0.31 kWh', 'Usual Run 71 min']);
},
function () {
  H.section('Laundry\'s block, reading the dishwasher: its drawing, its words, no Pause or Stop, its readings');
  SAVED = [DW];
  var w = drawn('W', hassOf(940, running('heating', 30)))._kitHtml;
  ok('Wide: the dishwasher drawn, heating', /<svg class="hkdw s-heating/.test(w) && /Heating/.test(w) && !/hkla/.test(w), w.slice(0, 400));
  ok('...no Pause, no Stop', !/data-k="(pause|stop)"/.test(w));
  var xl = drawn('XL', hassOf(940, running('heating', 30)))._kitHtml;
  ok('Extra Large: the readings that fit -- the watts, then this run\'s energy', /940 W Power 0\.31 kWh This Run/.test(xl.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')),
    xl.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
  var none = (SAVED = [], drawn('S', H.house({}).hass()))._kitHtml;
  ok('none: the block names itself and where to set it up', /Dishwasher/.test(none) && /No dishwasher yet/.test(none) && /Accessories/.test(none), none);
},
function () {
  H.section('Clear: the script on Mantel, mantel.clear_done inside Home Assistant (Mantel Link mirrors the sensor there)');
  eq('on Mantel (no mantel.* actions): its script', D.clearCall({ services: {} }, 'dishwasher'),
    ['script', 'dishwasher_done_clear', { machine: 'dishwasher' }]);
  eq('...a client with no list at all: the same', D.clearCall({}, 'dishwasher')[0], 'script');
  var ha = { services: { mantel: { clear_done: {} } } };
  eq('inside Home Assistant: Mantel Link\'s action', D.clearCall(ha, 'dishwasher'),
    ['mantel', 'clear_done', { kind: 'dishwasher', machine: 'dishwasher' }]);
  eq('Laundry\'s the same way, its own kind', window.hkLaundry.clearCall(ha, 'sensor.washer'),
    ['mantel', 'clear_done', { kind: 'laundry', machine: 'sensor.washer' }]);
  eq('...and its script on Mantel', window.hkLaundry.clearCall({ services: {} }, 'sensor.washer'),
    ['script', 'laundry_done_clear', { machine: 'sensor.washer' }]);
}
]);
