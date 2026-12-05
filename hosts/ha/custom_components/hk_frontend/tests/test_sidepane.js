// THE SIDE PANE (modules/hk-sidepane.js, 2026-10-30; docs/phase11/
// HOMEVIEW-LOOK.md "Phase A2"): the fit that never scrolls (sizes step down
// from the bottom, then "+N more"), When There's Something, the doorbell
// taking the top while it rings, where the pane goes on each screen, the
// room it publishes, and every section drawn at each of its four sizes from
// a fictional house.
if (typeof HK_ROOT === 'undefined') throw new Error('run tests/run sidepane');
load(HK_ROOT + '/tests/dom.js');
window.customCards = [];
window.loadCardHelpers = function () { return new Promise(function () {}); };
load(HK_ROOT + '/frontend/cards/hk-base.js');
load(HK_ROOT + '/frontend/modules/hk-sidepane.js');

var pass = 0, fail = 0;
function ok(n, c, d) { if (c) { pass++; print('  PASS  ' + n); } else { fail++; print('  FAIL  ' + n + (d !== undefined ? '   got ' + JSON.stringify(d) : '')); } }
function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

var P = window.hkSidePane, X = P._;
ok('the module is there, its fourteen sections in order', !!P && P.ORDER.length === 14 && P.ORDER[12] === 'status' && P.ORDER[13] === 'tv' &&
   P.ORDER.every(function (k) { return !!P.KINDS[k]; }));
ok('four sizes and three widths', eq(P.SIZES, ['tiny', 'less', 'more', 'full']) && eq(P.WIDTHS, { narrow: 360, standard: 400, wide: 480 }));

// ------------------------------------------------------------ the fit
// a pane 600 px tall; each kind's height at each size; 12 between; a foot of 20
var H = { tiny: 46, less: 110, more: 220, full: 300 }, GAP = 12, FOOT = 20;
function overFor(room) {
  return function (sizes, n) {
    var t = 0;
    for (var i = 0; i < n; i++) t += H[sizes[i]] + (i ? GAP : 0);
    if (n < sizes.length) t += GAP + FOOT;
    return t > room;
  };
}
var three = [{ kind: 'weather' }, { kind: 'calendar' }, { kind: 'now_playing', size: 'less' }];
var f = X.fit(three, overFor(1000));
ok('the fit: sections keep their Size while they fit', eq(f.sizes, ['more', 'more', 'less']) && f.dropped === 0, f);
f = X.fit(three, overFor(520));
ok('...when they don\'t, sizes step down from the bottom: the last first, as far as Tiny',
   eq(f.sizes, ['more', 'more', 'tiny']) && f.dropped === 0, f);
f = X.fit(three, overFor(400));
ok('...then the one above it', eq(f.sizes, ['more', 'less', 'tiny']) && f.dropped === 0, f);
f = X.fit([{ kind: 'weather' }, { kind: 'clock', size: 'full' }], overFor(400));
ok('...Full steps down through More to Less', eq(f.sizes, ['more', 'less']), f);
var eight = ['clock', 'weather', 'calendar', 'now_playing', 'security', 'timers', 'climate', 'todo'].map(function (k) { return { kind: k }; });
f = X.fit(eight, overFor(300));
ok('...then the last sections are left out, and the foot says how many', f.n < 8 && f.dropped === 8 - f.n && f.sizes.every(function (s) { return s === 'tiny'; }), f);
var used = 0; for (var i = 0; i < f.n; i++) used += H.tiny + (i ? GAP : 0);
ok('...with the "+N more" foot inside the pane', f.n === 4 && used + GAP + FOOT <= 300, [f.n, used]);
ok('...an empty pane needs no fitting', eq(X.fit([], overFor(10)), { sizes: [], n: 0, dropped: 0 }));
ok('...a size it doesn\'t know is More', eq(X.fit([{ kind: 'weather', size: 'huge' }], overFor(1000)).sizes, ['more']));

// ------------------------------------------------------------ When There's Something
var list = [{ kind: 'weather' }, { kind: 'now_playing', when: 'active' }, { kind: 'timers', when: 'active' }, { kind: 'nope' }];
ok('When There\'s Something: shown while it has something', eq(X.shown(list, function (s) { return s.kind === 'timers'; }).map(function (s) { return s.kind; }), ['weather', 'timers']));
ok('...Always shows whatever it has; a kind it doesn\'t know is left out', eq(X.shown(list, function () { return false; }).map(function (s) { return s.kind; }), ['weather']));
ok('...a pane whose sections are all quiet steps aside', X.shown([{ kind: 'now_playing', when: 'active' }], function () { return false; }).length === 0);
ok('...never more than eight', X.shown(eight.concat(eight), function () { return true; }).length === 8);

// ------------------------------------------------------------ its tick, when it has something new (2026-12-05)
// (the Kitchen tablet at rest: the pane synced each second, 1.2 s of every two minutes, for a drawing that changes when a
// state it reads changes or its half minute turns. Mantel's host takes down what it reads; the tick asks it.)
(function () {
  var rev = 3, revOf = {}, shellWas = window.hkShell;
  ok('before it has synced with a shell that says what it read, every tick syncs, as before', X.due() === true);
  // (the shell as Mantel has it: what it read as it synced -- one state here -- and whether any of it changed since)
  window.hkShell = Object.assign(Object.create(shellWas || null), { watched: function (fn) {
    var at = rev, out = fn();
    return { out: out, still: function () { return !((revOf['sensor.porch'] || 0) > at); } };
  } });
  X.sync();
  var half = Math.floor(Date.now() / 30000) === Math.floor((Date.now() + 50) / 30000);
  ok('with it: synced a moment ago, nothing it read has changed -- the tick waits', !half || X.due() === false);
  revOf['sensor.battery_power'] = ++rev;
  ok('...a state it never read moved: still waits', !half || X.due() === false);
  revOf['sensor.porch'] = ++rev;
  ok('...one it read moved: it syncs', X.due() === true);
  window.hkShell = shellWas;
  X.sync();
  ok('...and synced where the host says nothing of it (Home Assistant): every time', X.due() === true);
})();

// the house, for has() and the sections
var NOW = Date.now();
var states = {
  'weather.home': { state: 'sunny', attributes: { friendly_name: 'Home', temperature: 54 }, last_updated: 'a' },
  'sun.sun': { state: 'above_horizon', attributes: { next_setting: new Date(NOW + 3600000).toISOString() } },
  'media_player.kitchen': { state: 'playing', attributes: { friendly_name: 'Kitchen', media_title: 'Late Light', media_artist: 'The Harbor Quartet' } },
  'sensor.running_quick_timers': { state: '1', attributes: { running: [{ name: 'Pasta', finishes_at: new Date(NOW + 252000).toISOString(), duration_s: 600 }] } },
  'alarm_control_panel.house': { state: 'armed_home', attributes: { friendly_name: 'House', changed_by: 'Alex' }, last_changed: new Date(NOW - 60000).toISOString() },
  'lock.front_door': { state: 'locked', attributes: { friendly_name: 'Front Door' } },
  'lock.back_door': { state: 'unlocked', attributes: { friendly_name: 'Back Door' } },
  'binary_sensor.patio_door': { state: 'off', attributes: { friendly_name: 'Patio Door' } },
  'camera.front_door': { state: 'idle', attributes: { friendly_name: 'Front Door', entity_picture: '/api/camera_proxy/camera.front_door?token=t' }, last_updated: new Date(NOW - 8000).toISOString() },
  'sensor.house_power': { state: '1400', attributes: { unit_of_measurement: 'W' } },
  'climate.living_room': { state: 'heat', attributes: { friendly_name: 'Living Room', current_temperature: 68, temperature: 69, hvac_action: 'heating' } },
  'person.alex': { state: 'home', attributes: { friendly_name: 'Alex' } },
  'person.jo': { state: 'Work', attributes: { friendly_name: 'Jo' } },
  'todo.groceries': { state: '4', attributes: { friendly_name: 'Groceries' }, last_updated: 'b' }
};
var calls = [], reads = [];
var client = { states: states, subscriptions: null,
  callWS: function (m) { reads.push(m); return Promise.resolve({ entity_id: m.entity_id, left: 4,
    items: [{ uid: '1', summary: 'Milk', done: false }, { uid: '2', summary: 'Eggs', done: false }, { uid: '3', summary: 'Coffee beans', done: false }] }); },
  actions: { callService: function (d, s, data, target) { calls.push([d, s, data, target]); return Promise.resolve(); } } };
window.hkHostClient = window.hkHostClient || {};
window.hkCards.client = function () { return client; };
var SET = { 'security.alarm': 'alarm_control_panel.house', 'features.power': 'sensor.house_power', 'weather.entity': 'weather.home',
            kinds: { locks: ['lock.front_door', 'lock.back_door'], doors: ['binary_sensor.patio_door'], windows: [], garage: [] },
            popups: [{ hash: 'doorbell', kind: 'camera', entity: 'camera.front_door' }, { hash: 'alarm', kind: 'alarm' }] };
window.hkSettings = { get: function (k, fb) { return SET[k] !== undefined ? SET[k] : fb; } };
window.hkMusic = { contexts: function () { return [{ key: 'media_player.kitchen', playing: states['media_player.kitchen'].state === 'playing', members: [] }]; },
                   resolve: function () { return null; } };

ok('has: music playing', X.has(client, { kind: 'now_playing' }) === true);
states['media_player.kitchen'].state = 'paused';
ok('...paused, within Hide After a Pause', X.has(client, { kind: 'now_playing' }) === true);
states['media_player.kitchen'].state = 'off';
ok('...stopped, still the grace', X.has(client, { kind: 'now_playing' }) === true);
// A GROUP IN THE GRACE (2026-12-01): with no answer from the music for a moment, the one last seen is its whole group, so the
// volume let go then sets every room (it set the leader's alone: media_card_check under load, [0.3, 0.83])
(function () {
  var was = window.hkMusic, st = states['media_player.kitchen'].state;
  states['media_player.kitchen'].state = 'playing';
  window.hkMusic = { contexts: function () { return [{ key: 'media_player.kitchen', playing: true, members: ['media_player.kitchen', 'media_player.office'] }]; },
                     resolve: function () { return null; } };
  X.has(client, { kind: 'now_playing' });
  window.hkMusic = { contexts: function () { return []; }, resolve: function () { return null; } };
  var m = X.musicOf(client);
  ok('...a group with no answer for a moment: still its whole group', !!m && m.members.join() === 'media_player.kitchen,media_player.office', m && m.members);
  window.hkMusic = was; states['media_player.kitchen'].state = st;
})();
var npg = window.hkCards.menu.npGrace;
window.hkCards.menu.npGrace = function () { return 0; };
ok('...the grace over, nothing', X.has(client, { kind: 'now_playing' }) === false);
window.hkCards.menu.npGrace = npg;
states['media_player.kitchen'].state = 'playing';
ok('has: a timer running', X.has(client, { kind: 'timers' }) === true);
// ONE WALK A SNAPSHOT (2026-12-01, the performance pass): what a walk of a snapshot found is kept with it, and a new
// snapshot -- states are a new object whenever they change -- is walked again
var away = { 'person.alex': { state: 'not_home', attributes: {} } };
ok('who\'s home, from a snapshot: nobody', X.has({ states: away }, { kind: 'people' }) === false);
ok('...the next snapshot, with someone new at home: found', X.has({ states: Object.assign({}, away, { 'person.sam': { state: 'home', attributes: {} } }) }, { kind: 'people' }) === true);
ok('...the first still says what it said', X.has({ states: away }, { kind: 'people' }) === false);
ok('a paused quick timer, picked out of the house before it is sorted: still a timer',
   X.has({ states: { 'timer.quick_pasta': { state: 'paused', attributes: { friendly_name: 'Pasta', remaining: '0:04:00' } }, 'zz.other': { state: 'x' } } }, { kind: 'timers' }) === true);
ok('has: the alarm armed', X.has(client, { kind: 'security' }) === true);
states['alarm_control_panel.house'].state = 'disarmed';
ok('...disarmed and every door shut: nothing', X.has(client, { kind: 'security' }) === false);
states['binary_sensor.patio_door'].state = 'on';
ok('...a door open is something', X.has(client, { kind: 'security' }) === true);
states['binary_sensor.patio_door'].state = 'off'; states['alarm_control_panel.house'].state = 'armed_home';
ok('has: a to-do list with items left', X.has(client, { kind: 'todo', entity: 'todo.groceries' }) === true);
ok('has: the weather always has something', X.has(client, { kind: 'weather' }) === true);

// ------------------------------------------------------------ where it goes
ok('place: a phone never', X.place(390, 844, {}).kind === 'none' && X.place(382, 678, {}).kind === 'none');
ok('...a landscape tablet: its Width, down the side', eq(X.place(1180, 820, { width: 'standard' }), { kind: 'side', w: 400 }) &&
   X.place(1180, 820, { width: 'narrow' }).w === 360 && X.place(1180, 820, { width: 'wide' }).w === 480);
ok('...beside a Home Grid too, its Width: Narrow, Standard, Wide (the grid fits in what is left)',
   [X.place(1180, 820, { width: 'narrow', gridW: 736 }).w, X.place(1180, 820, { width: 'standard', gridW: 736 }).w,
    X.place(1180, 820, { width: 'wide', gridW: 736 }).w].join() === '360,400,480');
ok('...with no page minimum beside a grid, a docked menu off the room first', X.place(1180, 820, { width: 'wide', menu: 260, gridW: 476 }).w === 480);
ok('...a page that is no grid keeps 560 beside the pane', X.place(1180, 820, { width: 'wide', menu: 100 }).kind === 'side' &&
   X.place(1180, 820, { width: 'wide', menu: 200 }).kind === 'none');
ok('...too little left beside it for the page: no pane', X.place(900, 700, { width: 'wide' }).kind === 'none');
ok('...a tablet held upright: a band under the page, 276 tall', eq(X.place(820, 1180, {}), { kind: 'band', h: 276, at: 'bottom' }));
ok('...the iPhone Duo open, 198', eq(X.place(669, 951, {}), { kind: 'band', h: 198, at: 'bottom' }));
ok('...a 720 x 1280 wall tablet, narrow but tall: the whole band (2026-11-29)', eq(X.place(720, 1280, {}), { kind: 'band', h: 276, at: 'bottom' }) &&
   eq(X.place(744, 1133, {}), { kind: 'band', h: 198, at: 'bottom' }));
ok('...Where -> Place Top: the band across the top (2026-11-28)', eq(X.place(1080, 1920, { band: 'top' }), { kind: 'band', h: 276, at: 'top' }) &&
   X.place(1280, 800, { band: 'top', width: 'standard' }).kind === 'side');
ok('On the Dashboard: Off, Home Only, Every Page', !X.wants('off', true) && X.wants('home', true) && !X.wants('home', false) && X.wants('all', false));
var spx = { dashboard: { show: 'home', sections: [{ kind: 'weather' }] }, saver: { show: 'same', sections: [{ kind: 'clock' }] } };
ok('In the Screensaver: the Dashboard\'s sections', eq(X.saverList(spx), [{ kind: 'weather' }]));
spx.saver.show = 'own';
ok('...its own', eq(X.saverList(spx), [{ kind: 'clock' }]));
spx.saver.show = 'off';
ok('...or none', eq(X.saverList(spx), []));

// ------------------------------------------------------------ the doorbell
window.hkPopupOpen = 1; location.hash = '#doorbell';
ok('the doorbell: its camera pop-up open is a ring, its camera at the top', X.ringing() === 'camera.front_door');
location.hash = '#alarm';
ok('...another pop-up is not', X.ringing() === null);
location.hash = '#doorbell'; window.hkPopupOpen = 0;
ok('...the pop-up gone, the ring is over', X.ringing() === null);
location.hash = '';

// ------------------------------------------------------------ the room it takes
var de = document.createElement('html');
de.toggleAttribute = function (k, on) { if (on) this.setAttribute(k, ''); else this.removeAttribute(k); };
if (!de.removeAttribute) de.removeAttribute = function (k) { delete this.attrs[k]; };
document.documentElement = de;
var heard = 0; window.addEventListener('hk-pane', function () { heard++; });
X.publish('right', 444, 0);
ok('publish: its width on its side of <html>, and the word', de.style.getPropertyValue('--hk-pane-r') === '444px' && !de.style.getPropertyValue('--hk-pane-l') &&
   de.getAttribute('hk-pane') === 'right' && heard === 1);
X.publish('right', 444, 0);
ok('...the same again says nothing', heard === 1);
X.publish('left', 400, 0);
ok('...a left pane', de.style.getPropertyValue('--hk-pane-l') === '400px' && !de.style.getPropertyValue('--hk-pane-r') && de.getAttribute('hk-pane') === 'left');
X.publish(null, 0, 276);
var SPp = window.hkSidePane.published;
ok('...a band: its height for the page\'s foot, published -- and no custom property on <html> (every element would be styled again: 2026-12-04)',
   SPp().b === 276 && SPp().t === 0 && !de.style.getPropertyValue('--hk-pane-b') && !de.style.getPropertyValue('--hk-pane-l') &&
   !de.style.getPropertyValue('--hk-pane-r') && de.getAttribute('hk-pane') === 'band' && heard === 3);
X.publish(null, 0, 276, true);
ok('...a band at the top: its height for the page\'s top, not its foot', SPp().t === 276 && SPp().b === 0 && !de.style.getPropertyValue('--hk-pane-t') &&
   de.getAttribute('hk-pane') === 'band' && de.hasAttribute('hk-pane-top') && heard === 4);
X.publish(null, 0, 0);
ok('...gone: nothing left on <html>', SPp().b === 0 && SPp().t === 0 && !de.hasAttribute('hk-pane') &&
   !de.hasAttribute('hk-pane-top') && heard === 5);
var flags = 0; window.addEventListener('hk-popup-flags', function () { flags++; });
X.musicFlag(true);
ok('Now Playing in the pane: the docked bar is told (hk-pane-music)', de.hasAttribute('hk-pane-music') && flags === 1);
X.musicFlag(true); X.musicFlag(false);
ok('...once each way', !de.hasAttribute('hk-pane-music') && flags === 2);

// ------------------------------------------------------------ every section, every size
var ctx = { redraw: function () {}, calendar: function () {}, evColor: function () { return '#ff9f0a'; }, forecast: function () { return []; },
            still: function (id) { return ctx.stills[id] || ''; }, stills: {}, slot: function (k) { return '<div class="slot" data-slot="' + k + '"></div>'; } };
X.CAL.evs = [{ cal: 'calendar.family', title: 'Pumpkin carving', allDay: false, start: new Date(NOW + 1800000), end: new Date(NOW + 5400000) },
             { cal: 'calendar.home', title: 'Bins out', allDay: false, start: new Date(NOW + 7200000), end: new Date(NOW + 9000000) }];
X.CAL.at = NOW;
var bad = [];
P.ORDER.forEach(function (k) {
  P.SIZES.forEach(function (s) {
    var html = '';
    try { html = X.SEC[k](s, { kind: k }, client, ctx); } catch (e) { bad.push(k + '/' + s + ': ' + e); return; }
    if (html.indexOf('data-k="' + k + '"') < 0 || html.indexOf('data-size="' + s + '"') < 0) bad.push(k + '/' + s);
  });
});
ok('every section draws at every size, saying its kind and size', bad.length === 0, bad);
// SHOW ON MAIN CALENDAR (2026-11-29, the owner: "the Side Pane calendar doesn't seem to follow the ... remove from main calendar rules"):
// the pane is a main calendar, so a word kept off it keeps its events out of the pane
window.hkSettings.onMain = function (t) { return !/Bins/.test(t); };
ok('a word off the main calendar: its events not in the pane', (function () { var h = X.SEC.calendar('more', { kind: 'calendar' }, client, ctx);
  return h.indexOf('Pumpkin carving') > 0 && h.indexOf('Bins out') < 0; })());
delete window.hkSettings.onMain;
// A SLOT THAT SWITCHES (2026-11-28, the owner: "maybe I want Now Playing for Music, but switch to a camera when there is motion")
(function () {
  var st = Object.assign({}, client.states), c2 = Object.assign({}, client, { states: st }), has = function (s) { return X.has(c2, s); };
  st['binary_sensor.front_motion'] = { entity_id: 'binary_sensor.front_motion', state: 'off', attributes: { friendly_name: 'Front Motion' } };
  var np = { kind: 'now_playing', size: 'less', place: 'bottom', swap: [{ kind: 'camera', entity: 'camera.front_door', size: 'more',
             show: { entity: 'binary_sensor.front_motion', op: 'is', value: 'on' } }, { kind: 'timers' }, { kind: 'clock' }] };
  var swap = function (s) { return X.swapped(s, c2, X.has); };
  var sr = st['sensor.running_quick_timers'];
  st['sensor.running_quick_timers'] = { state: '0', attributes: { running: [] } };
  ok('Switch To: while no rule holds, the section itself', eq(X.shown([np], has, swap), [np]));
  st['binary_sensor.front_motion'] = Object.assign({}, st['binary_sensor.front_motion'], { state: 'on' });
  var got = X.shown([np], has, swap)[0];
  ok('...motion: the camera in its place, at its own Size, at the slot\'s place', got.kind === 'camera' && got.entity === 'camera.front_door' && got.size === 'more' &&
     got.place === 'bottom' && got.swapped === true, got);
  st['binary_sensor.front_motion'] = Object.assign({}, st['binary_sensor.front_motion'], { state: 'off' });
  st['sensor.running_quick_timers'] = sr;
  got = X.shown([np], has, swap)[0];
  ok('...with no rule, while it has something: a timer running brings the Timers, at the slot\'s Size', got.kind === 'timers' && got.size === 'less', got);
  st['sensor.running_quick_timers'] = { state: '0', attributes: { running: [] } };
  ok('...a kind that always has something (the Clock) never switches in without a rule', X.shown([np], has, swap)[0].kind === 'now_playing');
  var quiet = { kind: 'now_playing', when: 'active', swap: [{ kind: 'camera', show: { entity: 'binary_sensor.front_motion', op: 'is', value: 'on' } }] };
  var mp = states['media_player.kitchen'].state, npg2 = window.hkCards.menu.npGrace;
  states['media_player.kitchen'].state = 'off'; window.hkCards.menu.npGrace = function () { return 0; };
  ok('...a slot shown When There\'s Something stays away while it has nothing and no rule holds', X.shown([quiet], has, swap).length === 0);
  st['binary_sensor.front_motion'] = Object.assign({}, st['binary_sensor.front_motion'], { state: 'on' });
  ok('...and shows what it switched to while one does', X.shown([quiet], has, swap).length === 1 && X.shown([quiet], has, swap)[0].kind === 'camera');
  states['media_player.kitchen'].state = mp; window.hkCards.menu.npGrace = npg2;
  st['sensor.running_quick_timers'] = sr;
})();
// A TV (2026-11-28): the set hk-tv.js reads, what's on, its keys and apps; a tap opens the TV sheet
(function () {
  var was = window.hkTv, sent = [];
  var set = { id: 'media_player.den_tv', tv: 'media_player.den_tv', player: 'media_player.den_apple_tv', room: 'Den', name: 'Den TV' };
  var look = { on: true, tvOn: true, playerOn: true, onPlayer: true, title: 'The Great Bake', sub: 'StreamCo', playing: true, volume: { mode: 'step' }, arrows: 'player' };
  window.hkTv = { setFor: function (c, k) { return !k || k === 'tablet_room' || k === set.tv ? set : null; }, look: function () { return look; },
                  apps: function () { return [{ name: 'StreamCo', icon: '/app/streamco.png', now: true }, { name: 'Photos', glyph: 'mdi:image' }]; },
                  isOn: function () { return look.on; }, playPause: function () { return [['media_player', 'media_play_pause', { entity_id: set.player }]]; },
                  power: function () { return [['media_player', 'turn_off', { entity_id: set.player }]]; },
                  volume: function (c, s, how) { return [['media_player', 'volume_' + how, { entity_id: set.tv }]]; },
                  press: function (c, s, to, k) { return [['remote', 'send_command', { entity_id: 'remote.den', command: k }]]; },
                  open: function (c, s, n) { return [['media_player', 'select_source', { entity_id: set.player, source: n }]]; } };
  var tiny = X.SEC.tv('tiny', { kind: 'tv' }, client, ctx), less = X.SEC.tv('less', { kind: 'tv' }, client, ctx), more = X.SEC.tv('more', { kind: 'tv' }, client, ctx);
  ok('TV: Tiny says what\'s on and the room', /The Great Bake/.test(tiny) && /Den/.test(tiny) && tiny.indexOf('data-size="tiny"') > 0, tiny);
  ok('...Less: the open app\'s icon, the room over what\'s on, play / pause', /class="tvh ico"><img alt="" src="\/app\/streamco\.png"/.test(less) &&
     /<i>Den<\/i><b>The Great Bake<\/b>/.test(less) && /data-tv="pp" aria-label="Pause"/.test(less) && less.indexOf('class="tvk"') < 0, less);
  ok('...More: the remote\'s keys (the volume where it steps) and the apps', /data-tv="back"/.test(more) && /data-tv="vol\+"/.test(more) && /data-tv="remote"/.test(more) &&
     /data-app="StreamCo"/.test(more) && /class="gl" data-act="tv" data-tv="app" data-app="Photos"/.test(more), more);
  ok('...has something while it is on', X.has(client, { kind: 'tv' }) === true);
  look.on = false; look.tvOn = false; look.playerOn = false; look.onPlayer = false; look.title = 'Off';
  ok('...off: has nothing; Less offers its power', X.has(client, { kind: 'tv' }) === false && /data-tv="power" aria-label="Turn On Den"/.test(X.SEC.tv('less', { kind: 'tv' }, client, ctx)));
  window.hkTv = null;
  ok('...no hk-tv.js on the page: No TV', /No TV/.test(X.SEC.tv('less', { kind: 'tv' }, client, ctx)));
  window.hkTv = was; void sent;
})();
// A STATUS (2026-11-06, the owner's Mail chip as a section): its entity, glyph, color, name and label; shown only while
// its rule holds (the Screensaver's Shows When: is / is not / above / below, an unreadable entity never)
(function () {
  var st = Object.assign({}, client.states), c2 = Object.assign({}, client, { states: st });
  st['sensor.mailbox_status'] = { entity_id: 'sensor.mailbox_status', state: 'No Mail', attributes: { friendly_name: 'Mailbox Status', icon: 'mdi:mailbox' } };
  st['sensor.porch_battery'] = { entity_id: 'sensor.porch_battery', state: '18', attributes: { friendly_name: 'Porch Battery', unit_of_measurement: '%' } };
  var mail = { kind: 'status', id: 'm1', entity: 'sensor.mailbox_status', icon: 'hk:mailbox-up', color: 'blue', name: 'Mail', label: 'Likely Delivered',
               show: { entity: 'sensor.mailbox_status', op: 'is', value: 'Mail Likely Delivered' } };
  var list = [{ kind: 'weather' }, mail], has = function (s) { return X.has(c2, s); };
  ok('Status: hidden while its rule doesn\'t hold -- whatever its Show', eq(X.shown(list, has), [{ kind: 'weather' }]) &&
     eq(X.shown([Object.assign({ when: 'always' }, mail)], has), []));
  st['sensor.mailbox_status'] = Object.assign({}, st['sensor.mailbox_status'], { state: 'Mail Likely Delivered' });
  ok('...shown once it does', eq(X.shown(list, has), list));
  var tiny = X.SEC.status('tiny', mail, c2, ctx), less = X.SEC.status('less', mail, c2, ctx), more = X.SEC.status('more', mail, c2, ctx);
  var blue = window.hkCards.PALETTE.icon.blue;
  ok('...Tiny: its glyph in its color, the name and the label on one line', tiny.indexOf('data-size="tiny"') > 0 && tiny.indexOf('icon="hk:mailbox-up"') > 0 &&
     tiny.indexOf('color:' + blue) > 0 && />Mail<\/span><span class="v2">Likely Delivered</.test(tiny), tiny);
  ok('...Less: the name over the label, beside the glyph', /<b>Mail<\/b><i>Likely Delivered<\/i>/.test(less) && less.indexOf('data-size="less"') > 0, less);
  ok('...More: the name its heading, the label large', /class="h2"><span>Mail<\/span>/.test(more) && /class="tx">Likely Delivered</.test(more), more);
  ok('...a tap opens its entity\'s sheet (the row names it)', /data-ent="sensor\.mailbox_status"/.test(less));
  var bare = X.SEC.status('less', { kind: 'status', entity: 'sensor.porch_battery' }, c2, ctx);
  ok('...no name, label or glyph of its own: the entity\'s name, its state and unit, its glyph or the default', /<b>Porch Battery<\/b><i>18 %<\/i>/.test(bare) &&
     bare.indexOf('icon="mdi:information-outline"') > 0 && X.SEC.status('tiny', { kind: 'status', entity: 'sensor.mailbox_status' }, c2, ctx).indexOf('icon="mdi:mailbox"') > 0, bare);
  ok('...no color: the text\'s', bare.indexOf('style="color:') < 0);
  ok('...a name with markup is words', X.SEC.status('tiny', { kind: 'status', entity: 'sensor.porch_battery', name: '<b>x' }, c2, ctx).indexOf('&lt;b&gt;x') > 0);
  var M = X.met, S = st;
  ok('the rule: is, in any case; is not', M({ entity: 'sensor.mailbox_status', op: 'is', value: 'mail likely delivered' }, S) &&
     !M({ entity: 'sensor.mailbox_status', op: 'not', value: 'Mail Likely Delivered' }, S) && M({ entity: 'sensor.mailbox_status', op: 'not', value: 'No Mail' }, S));
  ok('...above and below, as numbers', M({ entity: 'sensor.porch_battery', op: 'below', value: 20 }, S) && !M({ entity: 'sensor.porch_battery', op: 'above', value: '20' }, S) &&
     !M({ entity: 'sensor.mailbox_status', op: 'above', value: 1 }, S));
  ok('...an entity it can\'t read, or unavailable, never holds -- not even Is Not', !M({ entity: 'sensor.gone', op: 'not', value: 'x' }, S) &&
     !M({ entity: 'sensor.unav', op: 'not', value: 'x' }, Object.assign({ 'sensor.unav': { state: 'unavailable' } }, S)));
  ok('...no rule: whenever its entity can be read', X.has(c2, { kind: 'status', entity: 'sensor.porch_battery' }) && !X.has(c2, { kind: 'status', entity: 'sensor.gone' }) &&
     !X.has(c2, { kind: 'status' }));
  ok('...without its entity, it says so', X.SEC.status('less', { kind: 'status' }, c2, ctx).indexOf('Choose an entity') > 0);
})();
// THE WEATHER WHILE ITS STATE IS AWAY (2026-10-30): a page narrowed by Mantel, a reconnect -- the last seen,
// never "No weather"; named from the registry, so a page holding no weather state still asks for it
var wxId = Object.keys(client.states).filter(function (k) { return k.indexOf('weather.') === 0; })[0];
X.SEC.weather('less', {}, client, ctx);
var away = Object.assign({}, client, { states: Object.assign({}, client.states), entities: {} });
delete away.states[wxId]; away.entities[wxId] = { entity_id: wxId };
var kept = X.SEC.weather('less', {}, away, ctx);
ok('...the weather away: its last state, not "No weather"', kept.indexOf('No weather') < 0 && /\d+°/.test(kept), kept.slice(0, 160));
// THE CALENDAR'S SIZES (2026-10-30): Less the next two; More and Full every event in its Days, scrolling inside it,
// each a target (data-ev)
var less = X.SEC.calendar('less', {}, client, ctx), more = X.SEC.calendar('more', {}, client, ctx);
ok('...the calendar: Less the next two, not scrolling; More all of its days, scrolling, each a target',
   (less.match(/data-ev=/g) || []).length === 2 && less.indexOf('evs scroll') < 0 && more.indexOf('evs scroll') > 0 && /data-ev="0"/.test(more), [less.length, more.length]);
// WHERE IT SITS and WHAT A TAP DOES: a row names its entity
ok('...a row names what a tap on it opens (Who\'s Home, Full)', /data-ent="person\./.test(X.SEC.people('full', {}, client, ctx)));
// SECTION HEADINGS: never over the Clock or the Weather
ok('...no heading over the Weather or the Clock', X.SEC.weather('less', {}, client, ctx).indexOf('class="h2"') < 0 &&
   X.SEC.clock('less', {}, client, ctx).indexOf('class="h2"') < 0);
// THE CLOCK'S LOOK (2026-10-31, item 43): a section that sets none draws today's clock, as it was written before the choices
var ck0 = X.SEC.clock('more', { kind: 'clock' }, client, ctx);
ok('Clock: with no choices, today\'s markup (digits, AM/PM beside them, the long date, the sunset)',
   /^<div class="sec" data-k="clock" data-size="more"><div class="big2 ck"><span class="tm">\d{1,2}:\d\d(<small>[AP]M<\/small>)?<\/span><\/div><div class="sub2 ckd"><span class="dl">[^<]+<\/span><span class="ds">[^<]+<\/span><span class="sun">Sunset [^<]+<\/span><\/div><\/div>$/.test(ck0), ck0);
ok('...and the section\'s own classes only for a choice made', X.SEC.clock('more', { kind: 'clock', align: 'right', scale: 'large', weight: 'bold' }, client, ctx).indexOf(
  'class="sec cka-right cks-large ckw-bold"') > 0);
var ckA = X.SEC.clock('more', { kind: 'clock', ampm: false }, client, ctx);
ok('...AM/PM off takes it out', ckA.indexOf('<small>') < 0 && ck0.indexOf('<small>') > 0);
ok('...a 24-hour clock has none to show either', (function () {
  window.hkLocale = Object.assign({}, window.hkLocale, { is24: function () { return true; } });
  var h = X.SEC.clock('more', { kind: 'clock' }, client, ctx); delete window.hkLocale.is24; return h.indexOf('<small>') < 0; })());
var ckC = X.SEC.clock('more', { kind: 'clock', colon: true, date: 'short', line: 'none' }, client, ctx);
ok('...a flashing colon is its own span, the date short, no second line (and no sunset beside it)', ckC.indexOf('<span class="ckc">:</span>') > 0 &&
   ckC.indexOf('class="ds"') < 0 && ckC.indexOf('Sunset') < 0 && ck0.indexOf('ckc') < 0);
ok('...held while motion is off (Reduce Motion, Animations Off, Flat: skyLook().animations)', (function () {
  var was = window.hkSettings.skyLook; window.hkSettings.skyLook = function () { return { animations: false }; };
  var h = X.SEC.clock('more', { kind: 'clock', colon: true }, client, ctx); window.hkSettings.skyLook = was; return h.indexOf('ckc') < 0 && h.indexOf('<span class="tm">') > 0; })());
var ckD = X.SEC.clock('more', { kind: 'clock', line: 'sunset', date: 'full' }, client, ctx), ckE = X.SEC.clock('more', { kind: 'clock', line: 'weather' }, client, ctx);
ok('...Sunset and Weather are a line of their own under the date', /<div class="sub2 ck2">Sunset [^<]+<\/div>/.test(ckD) && ckD.indexOf('class="sun"') < 0 &&
   /<div class="sub2 ck2">54° [^<]+<\/div>/.test(ckE), [ckD, ckE]);
ok('...Date Off leaves only the second line', X.SEC.clock('more', { kind: 'clock', date: 'off', line: 'none' }, client, ctx).indexOf('ckd') < 0 &&
   X.SEC.clock('tiny', { kind: 'clock', date: 'off' }, client, ctx).indexOf('class="v2"') < 0);
var ckS = X.SEC.clock('more', { kind: 'clock', face: 'stacked' }, client, ctx), ckN = X.SEC.clock('more', { kind: 'clock', face: 'analog', date: 'short' }, client, ctx);
ok('...Stacked: the hours over the minutes; Analog: the small face with the time and date beside it', /class="big2 ck stk"><span class="tm"><span>\d{1,2}<\/span><span>\d\d<\/span>/.test(ckS) &&
   /class="ckan"><svg class="face"/.test(ckN) && /<div class="ckt"><b><span class="tm">/.test(ckN) && ckN.indexOf('class="face"') > 0, [ckS, ckN]);
ok('...Full: the face as today, or the digits stacked', /class="facebox"><svg class="face"/.test(X.SEC.clock('full', { kind: 'clock' }, client, ctx)) &&
   /class="facebox"><div class="big2 ck stk"/.test(X.SEC.clock('full', { kind: 'clock', face: 'stacked' }, client, ctx)));
ok('...one over Security (headings on by default)', X.SEC.security('less', {}, client, ctx).indexOf('class="h2"') > 0);
// each pane its own (2026-11-23, the owner: headings on the screensaver's pane but not the dashboard's)
ok('Section Headings: the screensaver\'s pane by saver_headings, the Dashboard\'s by headings, a widget never',
   X.headsOn('saver', { headings: false, saver_headings: true }) && !X.headsOn('dash', { headings: false, saver_headings: true }) &&
   !X.headsOn('saver', { headings: true, saver_headings: false }) && X.headsOn('dash', { headings: true, saver_headings: false }) &&
   X.headsOn('saver', null) && !X.headsOn('widget', {}));
ok('...its words alone, no glyph (2026-10-31, the owner)', /<div class="h2"><span>Security<\/span><\/div>/.test(X.SEC.security('less', {}, client, ctx)));
ok('Tiny is one line: its glyph, the fact and a value', /class="sec cmp"/.test(X.SEC.weather('tiny', {}, client, ctx)) &&
   X.SEC.weather('tiny', {}, client, ctx).indexOf('54° Sunny') > 0);
ok('...the timer\'s countdown', /Pasta[\s\S]*4:1[0-2]/.test(X.SEC.timers('tiny', {}, client, ctx)));
ok('Security: its state and its locks', X.SEC.security('tiny', {}, client, ctx).indexOf('Armed · Home') > 0 && X.SEC.security('tiny', {}, client, ctx).indexOf('1 unlocked') > 0);
ok('...More lists each lock, Full who changed it', X.SEC.security('more', {}, client, ctx).indexOf('Back Door') > 0 && X.SEC.security('full', {}, client, ctx).indexOf('Alex') > 0);
// only what is open (2026-10-31, the owner: "I just need to know when something opens"): All locked the all-clear
var lockWas = [states['lock.front_door'].state, states['lock.back_door'].state];
states['lock.front_door'].state = states['lock.back_door'].state = 'locked';
SET.kinds.windows = ['binary_sensor.office_window'];
states['binary_sensor.office_window'] = { entity_id: 'binary_sensor.office_window', state: 'off', attributes: { friendly_name: 'Office Window', device_class: 'window' } };
var calm = X.SEC.security('less', {}, client, ctx);
ok('Security Less, all shut: All locked, never "all windows closed"', calm.indexOf('All locked') > 0 && !/closed/i.test(calm), calm);
ok('...More: no Windows row while none is open', X.SEC.security('more', {}, client, ctx).indexOf('Windows') < 0);
states['binary_sensor.office_window'].state = 'on';
ok('...a window open: said, in the singular', X.SEC.security('less', {}, client, ctx).indexOf('All locked · 1 window open') > 0 &&
   X.SEC.security('more', {}, client, ctx).indexOf('1 open') > 0);
SET.kinds.windows = []; delete states['binary_sensor.office_window'];
states['lock.front_door'].state = lockWas[0]; states['lock.back_door'].state = lockWas[1];
var more = X.SEC.now_playing('more', {}, client, ctx);
ok('Now Playing: Tiny the song and a pause; More the mini player a size up (2026-10-31, "one family"), Full the screensaver\'s music pane',
   X.SEC.now_playing('tiny', {}, client, ctx).indexOf('Late Light') > 0 && /data-act="pp"/.test(X.SEC.now_playing('tiny', {}, client, ctx)) &&
   !/data-slot="np"/.test(more) && /class="r2 np np2"/.test(more) && /data-act="spk"/.test(more) && /data-act="brw"/.test(more) &&
   /data-slot="np"/.test(X.SEC.now_playing('full', {}, client, ctx)), more);
ok('...More shows the song\'s progress over the row, Less does not', /class="npp" role="progressbar"/.test(more) && more.indexOf('class="npp"') < more.indexOf('data-act="brw"') &&
   !/class="npp"/.test(X.SEC.now_playing('less', {}, client, ctx)));
ok('...Full takes what the pane has left', /class="sec mp grow"/.test(X.SEC.now_playing('full', {}, client, ctx)));
var less = X.SEC.now_playing('less', {}, client, ctx);
var at = function (h, act) { return h.indexOf('data-act="' + act + '"'); };
// (the owner's mockup 12h, 2026-11-09: the speaker line over the song is the Speakers key -- its first room -- and the row
// Browse, back, play / pause, next, Up Next)
ok('...Less, a mini player (2026-10-31, the owner\'s pick): the speaker line over the song, then Browse, back, play / pause, next, Up Next on one row',
   /class="hksl" data-act="spk"[^>]*aria-label="Speakers"/.test(less) && /data-act="brw"[^>]*aria-label="Browse Music"/.test(less) &&
   /data-act="queue"[^>]*aria-label="Up Next"/.test(less) &&
   at(less, 'spk') < less.indexOf('Late Light') && less.indexOf('Late Light') < at(less, 'brw') && at(less, 'brw') < at(less, 'prev') && at(less, 'prev') < at(less, 'pp') &&
   at(less, 'pp') < at(less, 'next') && at(less, 'next') < at(less, 'queue') && /class="mbtn mpp"/.test(less), less);   // (the controls strip's keys since 2026-11-09: hk-np-strip.js)
var src = readFile(HK_ROOT + '/frontend/modules/hk-sidepane.js');
// (2026-11-13: the camera's still loaded every ten seconds through the black, two or three times each)
ok('the camera\'s still rests while nobody can see it: black, hidden, the screensaver over the page (its own pane keeps going)',
   /if \(!c \|\| CAM_REST\.resting\(this\)\) return;/.test(src) && /if \(document\.hidden \|\| black \|\| off\) return true;/.test(src) &&
   /getAttribute\('mode'\) === 'saver'\) return false;/.test(src) && /addEventListener\('hk-saver-covered'/.test(src));
ok('...and is downloaded once, shown from that copy, the one before let go after a while',
   /return fetch\(url, \{ credentials: 'same-origin', cache: 'no-store' \}\)/.test(src) && /stillBlob\(url\)\.then\(function \(shown\)/.test(src) &&
   /setTimeout\(function \(\) \{ URL\.revokeObjectURL\(was\); \}, BLOB_KEEP_MS\)/.test(src));
// (2026-11-13: the page stays live with a wall tablet's display off; the pane redrew for every update behind the black)
ok('under any black the pane follows the house every ten seconds, not every second; the black lifting draws it at once',
   /wait = \(darkNow\(\) \? DARK_MS : 1000\) - \(now - lastPush\)/.test(src) && /var DARK_MS = 10000;/.test(src) &&
   /addEventListener\('hk-black', function \(e\) \{\s*if \(e && e\.detail && e\.detail\.on\) return;/.test(src) &&
   /if \(pushLate\) \{ clearTimeout\(pushLate\); pushLate = 0; \}\s*lastPush = Date\.now\(\); soon\(\);/.test(src));
// (as a drawer from the section since 2026-11-01: the player risen to the pane's top, the tabs under it)
ok('...Speakers, Browse and Up Next open the screensaver\'s panel over the pane, its three tabs (no Volume since 2026-11-12)',
  /musicPanel\(this, act === 'spk' \? 'speakers' : act === 'queue' \? 'queue' : 'browse', b\.closest\('\[data-k="now_playing"\]'\), 'drawer'\)/.test(src) &&
   /tabs: \['speakers', 'queue', 'browse'\]/.test(src));
ok('...no volume where the player reports none', !/data-act="vol"/.test(less));
client.states['media_player.kitchen'].attributes.volume_level = 0.42;
var lessV = X.SEC.now_playing('less', {}, client, ctx);
ok('...and its volume under the row where it does, set where it is let go', at(lessV, 'brw') < at(lessV, 'vol') && /data-act="vol"[^>]*value="42"/.test(lessV) &&
   /'media_player', 'volume_set', \{ volume_level:/.test(src), lessV);
// (in the controls strip's volume row since 2026-11-09 -- hk-np-strip.js: the row 44 px on the screen, the slider as tall)
ok('...a 44 px place for a finger, its track 6 px', /\.hks \.mvs input\{[^}]*height:100%/.test(src) && /--hks-min:calc\(44px \/ var\(--hk-pin-z,1\)\)/.test(src) &&
   /\.hks \.mvs input::-webkit-slider-runnable-track\{height:6px/.test(src));
ok('...back and next go to the music\'s player', /'media_previous_track' : 'media_next_track'/.test(src));
delete client.states['media_player.kitchen'].attributes.volume_level;

ok('Calendar: the next event, then two, four, five', X.SEC.calendar('tiny', {}, client, ctx).indexOf('Pumpkin carving') > 0 &&
   (X.SEC.calendar('less', {}, client, ctx).match(/class="ev"/g) || []).length === 2);
ok('Who’s Home: home and away counts', X.SEC.people('tiny', {}, client, ctx).indexOf('1 home') > 0 && X.SEC.people('tiny', {}, client, ctx).indexOf('1 away') > 0);
ok('Climate: a room and what it is doing', X.SEC.climate('tiny', {}, client, ctx).indexOf('Living Room 68°') > 0 && X.SEC.climate('tiny', {}, client, ctx).indexOf('Heating') > 0);
ok('Energy: use now', X.SEC.energy('tiny', {}, client, ctx).indexOf('1.4 kW') > 0);
ok('Camera Tiny: its name and the age of its still', X.SEC.camera('tiny', {}, client, ctx).indexOf('Front Door') > 0 &&
   X.SEC.camera('tiny', {}, client, ctx).indexOf('8 s ago') > 0);
// THE STILL (2026-10-31, the owner's item 42: a "?" forever): no picture in the markup until one has loaded -- the
// camera's glyph on the dark plate instead -- then the loaded address, which carries no `hk_n` (Mantel's route
// refuses it, a 400)
var camNone = X.SEC.camera('less', {}, client, ctx);
ok('Camera: before a still has loaded, the glyph and no <img> (never the broken "?")', camNone.indexOf('class="cg"') > 0 && camNone.indexOf('<img') < 0);
ctx.stills['camera.front_door'] = '/api/camera_proxy/camera.front_door?token=t&_hk=1&width=480&height=270';
var camGot = X.SEC.camera('less', {}, client, ctx);
ok('Camera: once loaded, a place for its still over the glyph', /<img[^>]*data-still/.test(camGot) && camGot.indexOf('class="cg"') > 0);
// (...whose address is put on after the drawing, _stillsIn: the still is refreshed in place every ten seconds, and with its
// address in the markup every look after a refresh was a new drawing -- the whole fit again, ~95 ms on the Kitchen tablet)
ok('Camera: the still\'s address is not in the drawing, so a refreshed still draws the same', camGot.indexOf('camera_proxy') < 0 &&
   (ctx.stills['camera.front_door'] = '/api/camera_proxy/camera.front_door?token=t&_hk=2&width=480&height=270', X.SEC.camera('less', {}, client, ctx) === camGot));
ok('Camera: its Name is Hide unless chosen', camGot.indexOf('data-name="hide"') > 0 && X.SEC.camera('less', { name: 'show' }, client, ctx).indexOf('data-name="show"') > 0 &&
   X.SEC.camera('less', { name: 'auto' }, client, ctx).indexOf('data-name="auto"') > 0);
delete ctx.stills['camera.front_door'];

// ------------------------------------------------------------ to-do
ok('To-do Tiny: the list and how many', X.SEC.todo('tiny', { kind: 'todo' }, client, ctx).indexOf('Groceries') > 0 && X.SEC.todo('tiny', {}, client, ctx).indexOf('4 items') > 0);
reads.length = 0;
delete X.TODO['todo.groceries'];
X.SEC.todo('more', { kind: 'todo', entity: 'todo.groceries' }, client, ctx);
ok('...More reads its items through hk_frontend/todo/items (hk_core over the House port)',
   reads.length === 1 && eq(reads[0], { type: 'hk_frontend/todo/items', entity_id: 'todo.groceries', completed: false }), reads);
X.SEC.todo('more', { kind: 'todo', entity: 'todo.groceries' }, client, ctx);
ok('...and again only when the list changes', reads.length === 1);
Promise.resolve().then(function () { return Promise.resolve(); }).then(function () {
  var html = X.SEC.todo('less', { kind: 'todo', entity: 'todo.groceries' }, client, ctx);
  ok('...Less shows two, each a circle to check it off', (html.match(/data-act="todo"/g) || []).length === 2 && html.indexOf('Milk') > 0, html);
  var full = X.SEC.todo('full', { kind: 'todo', entity: 'todo.groceries' }, client, ctx);
  ok('...Full shows them all, and Add', (full.match(/data-act="todo"/g) || []).length === 3 && /<form class="add"/.test(full));
  X.TODO['todo.groceries'].off['1'] = true;
  ok('...an item checked off is struck through until the list says so', /class="it done"[^>]*data-uid="1"/.test(X.SEC.todo('less', { kind: 'todo', entity: 'todo.groceries' }, client, ctx)));
}).then(function () {
  // ---- one section as a widget on the Pages screen (Phase J)
  var wd = P.section('weather', 'less', { place: 'pages' });
  ok('a section as a widget: the pane element, widget mode, its one section shown', !!wd && wd.getAttribute('mode') === 'widget' && wd.hasAttribute('on'),
     wd && [wd.getAttribute('mode'), wd.hasAttribute('on')]);
  ok('...nothing for a kind the pane has not', P.section('nope', 'less') === null);
}).then(function () {
  // ---- THE FORECAST (2026-11-01, the owner: under the time only once the Weather page had been opened): asked
  // again at every draw, and the house's forecast sensor first
  var was = window.hkWxForecast, asked = 0, made = 0, port = {};
  window.hkWxForecast = { watch: function (conn) { made++; return { conn: conn, data: function () { return []; }, ensure: function () { asked++; }, release: function () {} }; } };
  // (the element's own method, on a stand-in: the test page does not upgrade custom elements)
  var Pane = customElements.get('hk-side-pane'), pane = { _wx: {}, redraw: function () {}, _forecast: Pane.prototype._forecast },
    cl = { states: { 'sensor.fc': { state: 'ok', attributes: { forecast: [{ datetime: 'x', temperature: 60 }] } } }, subscriptions: port };
  pane._forecast(cl, 'weather.home', 'hourly'); pane._forecast(cl, 'weather.home', 'hourly');
  ok('the pane\'s forecast: one watch, asked again at the next draw (after a refusal, or a reconnect)', made === 1 && asked === 1, [made, asked]);
  SET['weather.forecast_daily'] = 'sensor.fc';
  var got = pane._forecast(cl, 'weather.home', 'daily');
  delete SET['weather.forecast_daily'];
  ok('...the house\'s forecast sensor where Configure -> Weather names one, no subscription', got.length === 1 && got[0].temperature === 60 && made === 1, [got, made]);
  window.hkWxForecast = was;
  // ---- NEVER STUCK (2026-11-01, the owner: "occasionally the calendar doesn't load"): a read with no answer given
  // up after LOST and sent again; a failure asked again after LOST, not at every draw
  var K0 = window.hkCalendar, reads = 0, saved = JSON.stringify([X.CAL.evs, X.CAL.at]);
  window.hkCalendar = { ids: function () { return ['calendar.family']; }, load: function () { reads++; return new Promise(function () {}); } };
  X.CAL.evs = null; X.CAL.busy = false; X.CAL.failAt = 0;
  X.calLoad({ states: {} }, 3, function () {}); X.calLoad({ states: {} }, 3, function () {});
  ok('the calendar: one read out at a time', reads === 1, reads);
  X.CAL.busy = Date.now() - X.LOST - 1;
  X.calLoad({ states: {} }, 3, function () {});
  ok('...one unanswered past LOST is given up and asked again', reads === 2, reads);
  window.hkCalendar = { ids: function () { return []; }, load: function () { reads++; return Promise.resolve({ evs: [] }); } };
  X.CAL.busy = false;
  X.calLoad({ states: {} }, 3, function () {});
  ok('...no calendars known yet: nothing read, nothing kept', reads === 2 && X.CAL.evs === null, [reads, X.CAL.evs]);
  // ...AND ASKED AGAIN BY ITSELF (2026-11-15, the owner: "It says 'reading calendars'"): a quiet pane is drawn only when
  // what it shows changes, so the read that was lost is asked again on the pane's own timer, not at a draw that may not come
  var fire = function () { var id = X.CAL.retry, t = id && __timers[id - 1]; if (t) { __timers[id - 1] = null; X.CAL.retry = 0; t.fn(); } return !!t; };
  if (X.CAL.retry) { clearTimeout(X.CAL.retry); X.CAL.retry = 0; }
  var drawsAgain = 0, pend = 0;
  window.hkCalendar = { ids: function () { return ['calendar.family']; }, load: function () { pend++; return new Promise(function () {}); } };
  X.CAL.evs = null; X.CAL.busy = false; X.CAL.failAt = 0;
  X.calLoad({ states: {} }, 3, function () { drawsAgain++; });
  ok('...a read with no answer leaves one timer of its own, past LOST', pend === 1 && !!X.CAL.retry && __timers[X.CAL.retry - 1].ms > X.LOST, [pend, X.CAL.retry]);
  X.CAL.busy = Date.now() - X.LOST - 1;
  ok('...which draws the pane again with nothing else changing', fire() && drawsAgain === 1, drawsAgain);
  X.calLoad({ states: {} }, 3, function () { drawsAgain++; });
  ok('...and that draw asks again', pend === 2, pend);
  if (X.CAL.retry) { clearTimeout(X.CAL.retry); X.CAL.retry = 0; }
  window.hkCalendar = K0;
  var sv = JSON.parse(saved); X.CAL.evs = sv[0]; X.CAL.at = sv[1]; X.CAL.busy = false; X.CAL.failAt = 0;
  var tw = 0, tcl = { states: { 'todo.chores': { state: '2', last_updated: 'a' } }, callWS: function () { tw++; return Promise.reject({ code: 'gone' }); } };
  X.todoOf(tcl, 'todo.chores', false, function () {});
  return Promise.resolve().then(function () {}).then(function () {
    X.todoOf(tcl, 'todo.chores', false, function () {});
    ok('a to-do list: a failed read is not sent again at once', tw === 1, tw);
    X.TODO['todo.chores'].failAt = Date.now() - X.LOST - 1;
    X.todoOf(tcl, 'todo.chores', false, function () {});
    ok('...but after LOST, with the list unchanged', tw === 2, tw);
    delete X.TODO['todo.chores'];
  });
}).then(function () {
  // (the calendar's retry, on promises: a failed read leaves a timer to ask again; events in, no timer left)
  var K0 = window.hkCalendar, saved = [X.CAL.evs, X.CAL.at], failNow = null;
  if (X.CAL.retry) { clearTimeout(X.CAL.retry); X.CAL.retry = 0; }
  window.hkCalendar = { ids: function () { return ['calendar.family']; }, load: function () { return new Promise(function (res, rej) { failNow = rej; }); } };
  X.CAL.evs = null; X.CAL.busy = false; X.CAL.failAt = 0;
  X.calLoad({ states: {} }, 3, function () {});
  failNow(new Error('gone'));
  return Promise.resolve().then(function () {}).then(function () {
    ok('the calendar: a failed read leaves a timer to ask again, none read yet', !!X.CAL.retry && X.CAL.failAt > 0 && X.CAL.evs === null, [X.CAL.retry, X.CAL.failAt]);
    if (X.CAL.retry) { clearTimeout(X.CAL.retry); X.CAL.retry = 0; }
    window.hkCalendar = { ids: function () { return ['calendar.family']; }, load: function () { return Promise.resolve({ evs: [] }); } };
    X.CAL.busy = false; X.CAL.failAt = 0;
    X.calLoad({ states: {} }, 3, function () {});
  }).then(function () {}).then(function () {
    ok('...events come: no timer left (nothing runs at rest)', X.CAL.evs !== null && !X.CAL.retry, [X.CAL.evs, X.CAL.retry]);
    window.hkCalendar = K0; X.CAL.evs = saved[0]; X.CAL.at = saved[1]; X.CAL.busy = false; X.CAL.failAt = 0;
  });
}).then(function () {
  // UP NEXT KEPT WHEN NOTHING CHANGED (2026-12-01): the pane's tick that keeps its drawing (every 15 s, each half minute)
  // still threw the box away and drew its rows again -- a layout at rest, and a finger's fling on the list stopped dead
  // (music_pane_check under load: the wheel's scroll lost, the box gone as it was read)
  var Pane = customElements.get('hk-side-pane'), sec = new El('div'), made = 0, gcs = globalThis.getComputedStyle, st = states['media_player.kitchen'].state;
  var tog = El.prototype.toggleAttribute;
  El.prototype.toggleAttribute = tog || function () {};
  states['media_player.kitchen'].state = 'playing';
  globalThis.getComputedStyle = gcs || function () { return { rowGap: '12px' }; };
  sec.offsetHeight = 200;
  var secs = { clientHeight: 900, clientWidth: 400, children: [sec],
               querySelector: function (s) { return s === '.npqueue' ? sec.children.filter(function (n) { return n.className === 'npqueue'; })[0] || null : /now_playing/.test(s) ? sec : null; } };
  var songs = [1, 2, 3, 4, 5, 6].map(function (i) { return { id: String(i), title: 'Song ' + i, artist: 'The Harbor Quartet' }; });
  var qc = { states: states, callWS: function () { return Promise.resolve({ ok: true, items: songs }); } };
  var pane = { _secs: secs, isConnected: true, hasAttribute: function () { return true; }, getAttribute: function () { return 'right'; },
               _queue: Pane.prototype._queue };
  var create = document.createElement;
  document.createElement = function (t) { var e = create(t); if (t === 'div') made++; return e; };
  pane._queue(qc);
  return Promise.resolve().then(function () {}).then(function () {
    var box = secs.querySelector('.npqueue'), first = made;
    ok('Up Next: drawn once its songs come', !!box && first === 1, [!!box, first]);
    pane._queue(qc);
    ok('...the pane\'s tick with nothing changed keeps the box as it is', secs.querySelector('.npqueue') === box && made === first, made);
    secs.clientHeight = 700;
    pane._queue(qc);
    ok('...a pane of another size draws it again', secs.querySelector('.npqueue') !== box && made === first + 1, made);
    // (the list scrolled, then the pane drawn again -- its sections' markup new, the box gone with it: where it was stays)
    var qs = secs.querySelector('.npqueue').querySelector('.qs');
    qs.scrollTop = 240; (qs._listeners.scroll || []).forEach(function (f) { f(); });
    ok('...a scroll of the list marks it moving', Date.now() - pane._qAt < 1000 && pane._qTop === 240, [pane._qAt, pane._qTop]);
    sec.removeChild(secs.querySelector('.npqueue'));
    pane._queue(qc);
    ok('...drawn again with the pane, the list where it was scrolled to', secs.querySelector('.npqueue').querySelector('.qs').scrollTop === 240,
       secs.querySelector('.npqueue').querySelector('.qs').scrollTop);
    document.createElement = create; globalThis.getComputedStyle = gcs; El.prototype.toggleAttribute = tog; states['media_player.kitchen'].state = st;
  });
}).then(function () {
  print(fail ? '  ' + fail + ' SIDE PANE TESTS FAILED' : '  ALL ' + pass + ' SIDE PANE TESTS PASS');
  if (fail) throw new Error(fail + ' failed');
}).catch(function (e) { print('  FAIL  Exception: ' + e + ' ' + (e.stack || '')); throw e; });
