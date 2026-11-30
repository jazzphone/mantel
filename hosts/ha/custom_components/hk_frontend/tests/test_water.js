// FLOWPRINT ON THE WATER PAGE (phase 38, docs/phase38/PLAN.md): hk-water.js finds Flowprint's entities in the registries and
// words a fixture; the strategy puts the fixtures in a section per room (a room's leak sensors join it), Everything Else
// last, and hands the header cards their Flowprint entities; without Flowprint the page is as it was. A fictional house.
if (typeof HK_ROOT === 'undefined') throw new Error('run tests/run water');
load(HK_ROOT + '/tests/dom.js');
load(HK_ROOT + '/frontend/cards/hk-base.js');
load(HK_ROOT + '/frontend/cards/hk-strategy.js');
var pass = 0, fail = 0, W = window.hkWater;
function ok(n, c, d) { if (c) { pass++; print('  PASS  ' + n); } else { fail++; print('  FAIL  ' + n + (d !== undefined ? '   got ' + JSON.stringify(d) : '')); } }
function st(id, s, a) { return { entity_id: id, state: s, attributes: a || {} }; }
var S = {};
function fx(id, room, kind, gal, n) {
  S[id] = st(id, gal, { unit_of_measurement: 'gal', fixture_id: id.split('.')[1], kind: kind, room: room, uses_today: n });
}
fx('sensor.hall_bath_toilet_water_today', 'Hall Bath', 'toilet', '1.6', 1);
fx('sensor.hall_bath_shower_water_today', 'Hall Bath', 'shower', '0', 0);
fx('sensor.kitchen_faucet_water_today', 'Kitchen', 'faucet', '3.2', 5);
fx('sensor.hose_water_today', null, 'irrigation', '0', 0);
S['sensor.flowprint_water_today'] = st('sensor.flowprint_water_today', '4.8', { unit_of_measurement: 'gal', hours: [], fixtures: [] });
S['sensor.other_water_today'] = st('sensor.other_water_today', '0.2', { unit_of_measurement: 'gal', kind: 'other', uses_today: 2 });
S['sensor.flowprint_to_review'] = st('sensor.flowprint_to_review', '1', {});
S['binary_sensor.flowprint_trickle'] = st('binary_sensor.flowprint_trickle', 'off', {});
S['select.flowprint_running_now'] = st('select.flowprint_running_now', 'Nothing running', {});
S['binary_sensor.sink_leak'] = st('binary_sensor.sink_leak', 'unknown', { device_class: 'moisture', friendly_name: 'Kitchen Sink Leak' });
S['binary_sensor.crawl_leak'] = st('binary_sensor.crawl_leak', 'off', { device_class: 'moisture', friendly_name: 'Crawl Space Leak' });
S['weather.home'] = st('weather.home', 'sunny', {});
var FP = function (key, dev) { return { platform: 'flowprint', translation_key: key, device_id: dev }; };
var hass = {
  states: S, themes: { themes: { 'HK Kiosk': {} } },
  areas: { kitchen: { area_id: 'kitchen', name: 'Kitchen' }, hall: { area_id: 'hall', name: 'Hall Bath' }, crawl: { area_id: 'crawl', name: 'Crawl Space' } },
  devices: { fp: { name: 'Flowprint' }, other: { name: 'Other', via_device_id: 'fp' },
             t: { name: 'Hall Bath Toilet', via_device_id: 'fp' }, s: { name: 'Hall Bath Shower', via_device_id: 'fp', name_by_user: 'Hall Bath Shower' },
             k: { name: 'Kitchen Faucet', via_device_id: 'fp' }, h: { name: 'Hose', via_device_id: 'fp' } },
  entities: {
    'sensor.flowprint_water_today': FP('water_today', 'fp'), 'sensor.other_water_today': FP('other_water_today', 'other'),
    'sensor.hall_bath_toilet_water_today': FP('water_today', 't'), 'sensor.hall_bath_shower_water_today': FP('water_today', 's'),
    'sensor.kitchen_faucet_water_today': FP('water_today', 'k'), 'sensor.hose_water_today': FP('water_today', 'h'),
    'sensor.flowprint_to_review': FP('to_review', 'fp'), 'binary_sensor.flowprint_trickle': FP('leak_low_flow', 'fp'),
    'select.flowprint_running_now': FP('running_now', 'fp'),
    'binary_sensor.sink_leak': { area_id: 'kitchen' }, 'binary_sensor.crawl_leak': { area_id: 'crawl' }
  }
};

print('\n=== hkWater ===');
var f = W.find(hass);
ok('Flowprint\'s entities from the registries: the house\'s day, the fixtures under its device, Other, the checks, the review',
   f.main === 'sensor.flowprint_water_today' && f.fixtures.length === 4 && f.other === 'sensor.other_water_today' &&
   f.checks.join() === 'binary_sensor.flowprint_trickle' && f.review === 'sensor.flowprint_to_review' && f.now === 'select.flowprint_running_now', f);
ok('...asked again with the same registries: the same answer, not a second walk', W.find(hass) === f);
ok('a fixture\'s words: its device\'s name, its room, the name without the room',
   JSON.stringify(W.fixture(hass, 'sensor.hall_bath_toilet_water_today')) ===
   JSON.stringify({ id: 'sensor.hall_bath_toilet_water_today', name: 'Hall Bath Toilet', short: 'Toilet', room: 'Hall Bath', kind: 'toilet' }));
ok('a pill\'s second line: "3.2 gal today", "None Today", "Unavailable"',
   W.line(hass, S['sensor.kitchen_faucet_water_today']) === '3.2 gal today' && W.line(hass, S['sensor.hose_water_today']) === 'None Today' &&
   W.line(hass, st('sensor.x', 'unavailable')) === 'Unavailable');
ok('liters to the sensor\'s unit', Math.abs(W.liters(hass, 'sensor.flowprint_water_today').k * 3.785411784 - 1) < 1e-9 &&
   W.liters(hass, 'sensor.nothing').unit === 'L');
var t = W.tile(hass, 'sensor.hall_bath_shower_water_today');
ok('a fixture\'s pill: its kind\'s glyph and color, the water line, its tap opens its sheet',
   t.icon === 'hk:shower' && t.icon_color === 'purple' && t.secondary.mode === 'water' && t.tap_action.action === 'water_fixture', t);
ok('a list\'s name: a bathroom fixture by its room\'s first word', W.brief('Master Bathroom Shower') === 'Master Shower' && W.brief('Guest Bath Toilet') === 'Guest Toilet' &&
   W.brief('Kitchen Faucet') === 'Kitchen Faucet');
ok('an unknown kind is Other', W.kindOf('rain').name === 'Other');

window.hkStrategy.generate({ music: false }, hass).then(function (g) {
  // NOT FOUND YET: a room's kind in its own word, taught by Flowprint's; a room's other fixture by its name (0.2.16)
  var sink = W.notFound({ room: 'Hall Bath', kind: 'faucet', count: 1 }), disp = W.notFound({ room: 'Kitchen', kind: 'small', count: 1, name: 'Kitchen Fridge Dispenser' });
  ok('not found yet: a sink is the room\'s Sink, taught as its Faucet', sink.label === 'Hall Bath Sink' && sink.say === 'Hall Bath sink' &&
     sink.teach.name === 'Hall Bath Faucet' && sink.teach.kind === 'faucet', sink);
  ok('...a room\'s other fixture is its own name, taught by it', disp.label === 'Kitchen Fridge Dispenser' && disp.say === 'Kitchen Fridge Dispenser' &&
     disp.teach.name === 'Kitchen Fridge Dispenser' && disp.teach.kind === 'small', disp);
  print('\n=== the Water page with Flowprint ===');
  var w = g.views.filter(function (v) { return v.path === 'water'; })[0], j = JSON.stringify(w || {});
  var secs = (w ? w.cards : []).filter(function (c) { return c.type === 'grid' && c.cards && c.cards[0] && c.cards[0].type === 'custom:hk-heading-card'; });
  var names = secs.map(function (c) { return c.cards[0].name; });
  var tiles = function (name) { var c = secs.filter(function (x) { return x.cards[0].name === name; })[0]; return c ? c.cards[1].cards : []; };
  ok('the page, its day card handed Flowprint\'s day, review and Running now', !!w &&
     j.indexOf('"flowprint":"sensor.flowprint_water_today","review":"sensor.flowprint_to_review","now":"select.flowprint_running_now"') > 0, j.slice(0, 500));
  ok('a section per fixture room, Everything Else last; a room of leak sensors alone keeps its own', names.join('|') === 'Hall Bath|Kitchen|Crawl Space|Everything Else', names);
  ok('...a room\'s fixtures by their short names, the room off them', tiles('Hall Bath').map(function (x) { return x.name; }).join() === 'Shower,Toilet', tiles('Hall Bath'));
  ok('...a room\'s leak sensors join its fixtures\' section (one Kitchen)',
     tiles('Kitchen').map(function (x) { return x.entity; }).join() === 'sensor.kitchen_faucet_water_today,binary_sensor.sink_leak', tiles('Kitchen'));
  ok('...Everything Else: a fixture with no room by its whole name, then Other',
     tiles('Everything Else').map(function (x) { return x.name; }).join() === 'Hose,Other', tiles('Everything Else'));
  // WITHOUT FLOWPRINT: as it was
  var plain = { states: {}, themes: hass.themes, areas: hass.areas, devices: {}, entities: {} };
  ['binary_sensor.sink_leak', 'binary_sensor.crawl_leak', 'weather.home'].forEach(function (id) { plain.states[id] = S[id]; plain.entities[id] = hass.entities[id] || {}; });
  return window.hkStrategy.generate({ music: false }, plain);
}).then(function (g2) {
  var w2 = g2.views.filter(function (v) { return v.path === 'water'; })[0], j2 = JSON.stringify(w2 || {});
  ok('without Flowprint: no fixtures, no Everything Else, the day card handed nothing new',
     !!w2 && j2.indexOf('Everything Else') < 0 && j2.indexOf('"flowprint"') < 0 && j2.indexOf('water_fixture') < 0, j2.slice(0, 300));
}).then(function () {
  print(fail ? '\nFAIL ' + fail + ' WATER TESTS (' + pass + ' passed)' : '\nALL ' + pass + ' WATER TESTS PASS');
  if (fail) throw new Error('water tests failed');
}, function (e) { print('ERROR ' + (e && e.stack || e)); throw e; });
