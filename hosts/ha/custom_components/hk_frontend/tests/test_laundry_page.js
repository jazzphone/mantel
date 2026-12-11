// THE LAUNDRY PAGE'S CARDS (phase 37, docs/phase37/PLAN.md): the machine card (a row for one machine, a plate each for two), This Load, This Week and
// Last Loads, in every state the plan names -- running, paused, ready, Done (Clear), off (Power dark), Needs Help, a leak first, unavailable, no
// history -- and what a tap asks of the machine (one service call, by hkLaundry.controlCall, the way the Laundry block sends one). A fictional house.
// The jsc DOM does not parse markup: a card's markup is read from what it kept (_html, _last) and a tap is handed to its delegated listener as
// an element with the attributes the markup gave it.
if (typeof HK_ROOT === 'undefined') throw new Error('run tests/run laundry_page');
load(HK_ROOT + '/tests/fixed_clock.js');
load(HK_ROOT + '/tests/dom.js');
load(HK_ROOT + '/tests/card_harness.js');
load(HK_ROOT + '/tests/give.js');
window.customCards = [];
window.loadCardHelpers = function () { return new Promise(function () {}); };
globalThis.location.pathname = '/hk-kitchen/0';
globalThis.history = { pushState: function () {} };

var MACHINES = [];
window.hkSettings = {
  version: 1,
  get: function (path, fb) { return path === 'features.laundry' ? MACHINES : fb; },
  tablet: function () { return null; },
  subscribe: function () { return function () {}; }
};
load(HK_ROOT + '/frontend/modules/hk-stats.js');
load(HK_ROOT + '/frontend/cards/hk-base.js');
load(HK_ROOT + '/frontend/cards/hk-laundry-page.js');
load(HK_ROOT + '/frontend/cards/hk-laundry-history.js');
var ok = H.ok, eq = H.eq, L = window.hkLaundry;

var NOW = Date.now(), iso = function (min) { return new Date(NOW + min * 60000).toISOString(); };
var CYCLES = ['AI OptiWash+Dry', 'Normal', 'Towels', 'Bedding', 'Delicates', 'Heavy Duty', 'Super Speed', 'Steam Sanitize', 'Time Dry', 'Quick Wash', 'Sportswear', 'Jeans'];
var PICKS = { on_off: 'switch.%_power', start: 'button.%_start', cycle: 'select.%_cycle_name', temperature: 'select.%_temperature_name', spin: 'select.%_spin_name',
              dry_level: 'select.%_dry_level_name', extra_rinse: 'switch.%_extra_rinse', wrinkle: 'switch.%_wrinkle_prevent', light: 'light.%_drum_light',
              delay: 'number.%_delay_start', smart: 'binary_sensor.%_smart_control' };
function machine(id, name, kind) {
  var m = { id: id, name: name, kind: kind, watts: 10, area: 'laundry_room', status: 'sensor.' + id + '_state', phase: 'sensor.' + id + '_job', time: 'sensor.' + id + '_end',
            progress: null, door: 'binary_sensor.' + id + '_door', remote: 'binary_sensor.' + id + '_remote', leak: 'binary_sensor.leak', power: 'sensor.' + id + '_power', running: null };
  Object.keys(PICKS).forEach(function (k) { m[k] = PICKS[k].replace('%', id); });
  return m;
}
// a machine's rows: status word, step, minutes left, its power key, its Smart Control, and what it is set to
function rows(id, state, step, min, o) {
  o = o || {};
  var r = {};
  r['sensor.' + id + '_state'] = [state, { options: ['pause', 'run', 'stop', 'error'], device_class: 'enum' }];
  r['sensor.' + id + '_job'] = [step, { options: ['wash', 'rinse', 'spin', 'drying', 'cooling', 'finish', 'none'], device_class: 'enum' }];
  r['sensor.' + id + '_end'] = [min ? iso(min) : 'unknown', { device_class: 'timestamp' }];
  r['binary_sensor.' + id + '_door'] = ['off', { device_class: 'door' }];
  r['binary_sensor.' + id + '_remote'] = [o.remote === false ? 'off' : 'on', {}];
  r['binary_sensor.leak'] = [o.leak ? 'on' : 'off', { device_class: 'moisture' }];
  r['sensor.' + id + '_power'] = [state === 'run' ? '1840' : '0', { unit_of_measurement: 'W', device_class: 'power' }];
  r['switch.' + id + '_power'] = [o.off ? 'off' : 'on', {}];
  r['button.' + id + '_start'] = ['unknown', {}];
  r['button.' + id + '_pause'] = ['unknown', {}];
  r['button.' + id + '_stop'] = ['unknown', {}];
  r['binary_sensor.' + id + '_smart_control'] = [o.smart === false ? 'off' : 'on', {}];
  r['select.' + id + '_cycle_name'] = [CYCLES[0], { options: CYCLES }];
  r['select.' + id + '_temperature_name'] = ['Cold', { options: ['Tap Cold', 'Cold', 'Warm', 'Hot'] }];
  r['select.' + id + '_spin_name'] = ['Extra High', { options: ['No Spin', 'Low', 'Medium', 'High', 'Extra High'] }];
  r['select.' + id + '_dry_level_name'] = ['Normal', { options: ['None', 'Damp', 'Less', 'Normal', 'More'] }];
  r['switch.' + id + '_extra_rinse'] = ['off', {}];
  r['switch.' + id + '_wrinkle_prevent'] = ['on', {}];
  r['light.' + id + '_drum_light'] = ['off', {}];
  r['number.' + id + '_delay_start'] = ['0', {}];
  return r;
}
function hassOf(list, held) {
  var all = {};
  list.forEach(function (r) { Object.assign(all, r); });
  if (held) all['sensor.laundry_done'] = ['on', { machines: held }];
  var h = H.house(all).hass();
  h.areas = { laundry_room: { name: 'Laundry Room' } }; h.floors = {}; h.devices = {}; h.entities = {};
  Object.keys(all).forEach(function (id) { var m = /^[a-z_]+\.([a-z]+)_/.exec(id); h.entities[id] = { device_id: 'dev_' + (m ? m[1] : 'x') }; });
  return h;
}
var CONFIRM = null, PICKED = null;
window.hkCards.confirmSheet = function (text, onOk, o) { CONFIRM = { text: text, ok: onOk, o: o }; };
window.hkCards.chooseSheet = function (title, options, onPick) { PICKED = { title: title, options: options, pick: onPick }; };
function card(tag, cfg, hassObj) {
  var c = H.make(tag);
  c.setConfig(Object.assign({ type: 'custom:' + tag }, cfg || {}));
  hkGive(c, hassObj);
  c._render();
  return c;
}
function row(cfg, hassObj) { return card('hk-laundry-machine-card', Object.assign({ layout: 'row', machine: 'combo' }, cfg || {}), hassObj); }
// a tap: the card's delegated listener, given an element made of the attributes a button's markup carries
function tap(c, html, act, extra) {
  var m = new RegExp('<(button|a)[^>]*data-act="' + act + '"[^>]*' + (extra ? extra : '') + '[^>]*>').exec(html);
  if (!m) return false;
  var attrs = {};
  m[0].replace(/([a-z-]+)="([^"]*)"/g, function (x, k, v) { attrs[k] = v.replace(/&quot;/g, '"').replace(/&amp;/g, '&'); return ''; });
  var el = { getAttribute: function (k) { return attrs[k]; }, hasAttribute: function (k) { return k === 'disabled' ? /\sdisabled(\s|>)/.test(m[0]) : k in attrs; },
    closest: function () { return el; } };
  c._click({ target: el, stopPropagation: function () {} });
  return true;
}
function count(s, re) { return (s.match(re) || []).length; }
var CALLS;
function watch(c) { CALLS = []; c._call = function (d, s, data) { CALLS.push([d, s, data]); }; }
var COMBO = machine('combo', 'Washer', 'combo');
var running = function (o) { return hassOf([rows('combo', 'run', 'drying', 24, o)]); };

H.run('LAUNDRY PAGE', [
function () {
  H.section('running: the plate with its steps and what it is set to (locked), Controls beside it, the Power key on');
  MACHINES = [COMBO];
  var c = row({}, running()), h = c._html;
  ok('one plate for the machine, one for Controls', count(h, /<hk-plate /g) === 2 && /class="lp mc two"/.test(h) && /class="lp ctl side"/.test(h), h.slice(0, 300));
  ok('its name and room over the state in the hero type, the time and the finish', /Washer &amp; Dryer · Laundry Room/.test(h) && />Drying</.test(h) && /24 min left · Done at /.test(h),
    h.slice(0, 900));
  ok('the steps: a washer-dryer has Wash, Rinse, Spin and Dry, the last one it is in', ['Wash', 'Rinse', 'Spin', 'Dry'].every(function (n) { return h.indexOf('>' + n + '<') >= 0; }) &&
    /class="s now"/.test(h));
  ok('what it is set to, as readings, and the lock\'s note', />AI OptiWash\+Dry</.test(h) && />Cold</.test(h) && />Extra High</.test(h) && />Normal</.test(h) &&
    /Settings are set before a load starts/.test(h));
  ok('the Power key, on (white)', /class="pwr"[^>]*aria-pressed="true"/.test(h));
  ok('Controls: Pause and Stop, Remote Control on', /data-act="pause"/.test(h) && /data-act="stop"/.test(h) && /Remote Control on/.test(h));
  ok('...Wrinkle Prevent (On) and Drum Light (Off), When It\'s Done', /Wrinkle Prevent/.test(h) && /data-role="wrinkle"[^>]*aria-pressed="true"/.test(h) &&
    /data-role="light"[^>]*aria-pressed="false"/.test(h) &&
     /When It’s Done/.test(h) && /Notify the phones/.test(h));
  ok('...no Next Load while it runs', !/Next Load/.test(h) && !/data-act="start"/.test(h));
  // THE SAME TWO PLATES IN EVERY STATE (the owner, 2026-12-11: "The layout should remain the same"): the machine across two columns with
  // its readings, the side plate one column -- running, paused, ready, Done, off, a leak, Needs Help -- so nothing under them moves
  var shape = function (html) {
    return (html.match(/<hk-plate class="lp [a-z ]+"/g) || []).map(function (x) { return x.replace(/<hk-plate class="lp |"/g, '').replace(/^(ctl|nl) side$/, 'side'); }).join('|') +
      (/class="rd"/.test(html) ? '+readings' : '') + (/class="steps/.test(html) ? '+steps' : '') + (/class="lockn/.test(html) ? '+lock' : '');
  };
  var heldD = { combo: { since: Math.floor(NOW / 1000) - 60, words: 'Done' } }, states = {
    running: h, paused: row({}, hassOf([rows('combo', 'pause', 'drying', 24)]))._html, ready: row({}, hassOf([rows('combo', 'stop', 'none', 114)]))._html,
    done: row({}, hassOf([rows('combo', 'stop', 'finish', 0)], heldD))._html, off: row({}, hassOf([rows('combo', 'stop', 'none', 0, { off: true })]))._html,
    leak: row({}, running({ leak: true }))._html, error: row({}, hassOf([rows('combo', 'error', 'none', 0)]))._html
  };
  var shapes = Object.keys(states).map(function (k) { return k + ': ' + shape(states[k]); });
  ok('the same plates in every state: the machine (two columns, readings, the steps\' room, the lock\'s) and one side plate',
     Object.keys(states).every(function (k) { return shape(states[k]) === 'mc two|side+readings+steps+lock'; }), shapes);
  watch(c);
  tap(c, h, 'pause');
  eq('Pause presses the machine\'s own pause', CALLS[0], ['button', 'press', { entity_id: 'button.combo_pause' }]);
  tap(c, h, 'stop');
  eq('Stop presses its stop', CALLS[1], ['button', 'press', { entity_id: 'button.combo_stop' }]);
  tap(c, h, 'live', 'data-role="light"');
  eq('the Drum Light key turns it on', CALLS[2], ['light', 'turn_on', { entity_id: 'light.combo_drum_light' }]);
  tap(c, h, 'live', 'data-role="wrinkle"');
  eq('...Wrinkle Prevent off', CALLS[3], ['switch', 'turn_off', { entity_id: 'switch.combo_wrinkle_prevent' }]);
  CONFIRM = null;
  tap(c, h, 'power');
  ok('the Power key, while it runs, asks first: "This stops the load."', CONFIRM && /Turn Off the Washer &amp; Dryer\?|Turn Off the Washer & Dryer\?/.test(CONFIRM.text) &&
    /stops the load/.test(CONFIRM.text) && CALLS.length === 4,
     CONFIRM && CONFIRM.text);
  CONFIRM.ok();
  eq('...and turns it off on a yes', CALLS[4], ['switch', 'turn_off', { entity_id: 'switch.combo_power' }]);
},
function () {
  H.section('paused: Resume in place of Pause; Remote Control off: the keys dimmed, with why');
  MACHINES = [COMBO];
  var c = row({}, hassOf([rows('combo', 'pause', 'wash', 31)])), h = c._html;
  ok('paused: Resume (the machine\'s own run) and Stop, no Pause', !/data-act="pause"/.test(h) && /data-act="stop"/.test(h) && />Paused</.test(h), h.slice(0, 400));
  var nr = row({}, running({ remote: false })).constructor && row({}, running({ remote: false })), hh = nr._html;
  ok('Remote Control off: Pause and Stop are dimmed and say why', /data-act="pause"[^>]*disabled/.test(hh) && /data-act="stop"[^>]*disabled/.test(hh) &&
    /Turn on Remote Control on the washer/.test(hh) && /Remote Control off/.test(hh), hh.slice(0, 200));
  var dis = row({}, running({ remote: false })); watch(dis);
  ok('...a dimmed key asks nothing', (tap(dis, dis._html, 'pause'), CALLS.length === 0));
},
function () {
  H.section('ready: the machine plate as ever, Next Load beside it in one column -- Start, then a cell for each setting that opens its list');
  MACHINES = [COMBO];
  var c = row({}, hassOf([rows('combo', 'stop', 'none', 114)])), h = c._html;
  ok('Ready: the machine plate in its two columns, Next Load beside it in one, no Controls', />Ready</.test(h) && /class="lp mc two"/.test(h) && /class="lp nl side"/.test(h) &&
     !/Controls/.test(h), h.slice(0, 300));
  var cell = function (role, val, name) { return new RegExp('data-act="menu" data-role="' + role + '"[^>]*><b>' + val + '</b><span>' + name + '</span>').test(h); };
  ok('each setting a cell, what it is set to over its name: Cycle across the plate, Temperature, Dry Level, Spin', cell('cycle', 'AI OptiWash\\+Dry', 'Cycle') &&
     /class="cell w" data-act="menu" data-role="cycle"/.test(h) && cell('temperature', 'Cold', 'Temperature') && cell('dry_level', 'Normal', 'Dry Level') && cell('spin', 'Extra High', 'Spin'),
     h.slice(h.indexOf('Next Load'), h.indexOf('Next Load') + 900));
  ok('...Start (Now) and Options (the one on, by name)', /data-act="when-menu"[^>]*><b>Now<\/b><span>Start</.test(h) && /data-act="opts"[^>]*><b>Wrinkle Prevent<\/b><span>Options</.test(h));
  ok('...no chips, segmented controls or menus of the old Next Load, and no 52 px Start', !/class="chip|class="sc"|class="menu"|class="est"/.test(h));
  ok('...the machine\'s own estimate under the hero, and Start enabled in the title row (Smart Control on)', /class="sub">About 1 h 54 min · Done at /.test(h) &&
    /<b>Next Load<\/b><button[^>]*data-act="start"/.test(h) && !/data-act="start"[^>]*disabled/.test(h), h.slice(0, 900));
  watch(c);
  PICKED = null; tap(c, h, 'menu', 'data-role="cycle"');
  ok('the Cycle cell lists every cycle, the one chosen first', PICKED && PICKED.title === 'Cycle' && PICKED.options.length === 12 && PICKED.options[0].name === 'AI OptiWash+Dry', PICKED);
  PICKED.pick(PICKED.options.filter(function (o) { return o.name === 'Towels'; })[0]);
  eq('...a pick selects it', CALLS[0], ['select', 'select_option', { entity_id: 'select.combo_cycle_name', option: 'Towels' }]);
  PICKED = null; tap(c, h, 'menu', 'data-role="temperature"');
  PICKED.pick(PICKED.options.filter(function (o) { return o.name === 'Warm'; })[0]);
  eq('a temperature too', CALLS[1], ['select', 'select_option', { entity_id: 'select.combo_temperature_name', option: 'Warm' }]);
  PICKED = null; tap(c, h, 'menu', 'data-role="spin"');
  ok('Spin opens its list', PICKED && PICKED.title === 'Spin' && PICKED.options.length === 5, PICKED);
  PICKED.pick(PICKED.options[3]);
  eq('...and a choice sets it', CALLS[2], ['select', 'select_option', { entity_id: 'select.combo_spin_name', option: 'High' }]);
  PICKED = null; tap(c, h, 'when-menu');
  ok('the Start cell: Now, then Delay… (the machine has a delay)', PICKED && PICKED.title === 'Start' && PICKED.options[0].name === 'Now' &&
     PICKED.options.some(function (o) { return o.name === 'Delay…'; }), PICKED && PICKED.options);
  PICKED.pick(PICKED.options.filter(function (o) { return o.name === 'Delay…'; })[0]);
  PICKED.pick(PICKED.options[1]);
  eq('Delay… asks for hours (a number control)', CALLS[3], ['number', 'set_value', { entity_id: 'number.combo_delay_start', value: 2 }]);
  tap(c, h, 'start');
  eq('Start presses the machine\'s start', CALLS[4], ['button', 'press', { entity_id: 'button.combo_start' }]);
  PICKED = null; tap(c, h, 'opts');
  ok('the Options cell lists each option with whether it is on', PICKED && PICKED.title === 'Options' && PICKED.options.some(function (o) { return o.name === 'Extra Rinse: Off'; }) &&
     PICKED.options.some(function (o) { return o.name === 'Wrinkle Prevent: On'; }), PICKED && PICKED.options);
  PICKED.pick(PICKED.options.filter(function (o) { return o.name === 'Extra Rinse: Off'; })[0]);
  eq('...a pick turns that one on', CALLS[5], ['switch', 'turn_on', { entity_id: 'switch.combo_extra_rinse' }]);
  var nosmart = row({}, hassOf([rows('combo', 'stop', 'none', 0, { smart: false })])), ns = nosmart._html;
  ok('Smart Control off: Start dimmed, with the reason; the estimate left out where the sensor says none', /data-act="start"[^>]*disabled/.test(ns) &&
    /Turn on Smart Control at the washer to start it here\./.test(ns) && !/About /.test(ns), ns.slice(-400));
  watch(nosmart); tap(nosmart, ns, 'start');
  ok('...and asks nothing of the machine', CALLS.length === 0);
},
function () {
  H.section('Done (held): the mint state, Clear (the server\'s), the same Next Load; off: Power dark, nothing to do but turn it on');
  MACHINES = [COMBO];
  var held = { combo: { since: Math.floor(NOW / 1000) - 18 * 60, words: 'Done' } };
  var c = row({}, hassOf([rows('combo', 'stop', 'finish', 0)], held)), h = c._html;
  ok('Done in mint, "Finished 18 min ago", a Clear key and when it clears', />Done</.test(h) && /class="hero mint"/.test(h) && /Finished 18 min ago/.test(h) && /data-act="clear"/.test(h) &&
    /Clears when the door opens, or after 4 hours/.test(h) && /Next Load/.test(h),
     h.slice(0, 600));
  watch(c); tap(c, h, 'clear');
  eq('Clear is the house server\'s script', CALLS[0], ['script', 'laundry_done_clear', { machine: 'combo' }]);
  var off = row({}, hassOf([rows('combo', 'stop', 'none', 0, { off: true })])), o = off._html;
  ok('off: "Off", the Power key dark (not pressed), the settings and Start dimmed, "Turn the washer on first."', />Off</.test(o) && /class="pwr"[^>]*aria-pressed="false"/.test(o) &&
    /data-act="menu" data-role="cycle"[^>]*disabled/.test(o) &&
     /Turn the washer on first\./.test(o) && /data-act="start"[^>]*disabled/.test(o), o.slice(0, 500));
  watch(off); tap(off, o, 'power');
  eq('...the Power key turns it on (no asking: nothing is running)', CALLS[0], ['switch', 'turn_on', { entity_id: 'switch.combo_power' }]);
},
function () {
  H.section('a leak first and red, Needs Help, unavailable, and a machine with nothing to set');
  MACHINES = [COMBO];
  var leak = row({}, running({ leak: true })), lh = leak._html;
  ok('a leak: "Water Leak" in red over the rest', /class="hero red"[^>]*>Water Leak</.test(lh) && /Water under the washer/.test(lh));
  var err = row({}, hassOf([rows('combo', 'error', 'none', 0)])), eh = err._html;
  ok('Needs Help: red, and what to do', /class="hero red"[^>]*>Needs Help</.test(eh) && /Check the washer/.test(eh));
  var gone = {}; var hs = hassOf([rows('combo', 'run', 'drying', 24)]);
  Object.keys(hs.states).forEach(function (id) { hs.states[id] = Object.assign({}, hs.states[id], { state: 'unavailable' }); });
  var off = row({}, hs), oh = off._html;
  ok('unavailable: "Unavailable", "Not answering", nothing offered', />Unavailable</.test(oh) && /Not answering/.test(oh) && !/data-act="pause"/.test(oh), oh.slice(0, 300));
  MACHINES = [Object.assign({}, COMBO, { on_off: null, start: null, cycle: null, temperature: null, spin: null, dry_level: null, extra_rinse: null, wrinkle: null, light: null, delay: null,
    smart: null })];
  var bhass = hassOf([rows('combo', 'stop', 'none', 0)]);
  Object.keys(bhass.entities).forEach(function (id) { bhass.entities[id] = {}; });          // (no device: nothing is found beside the picks)
  var bare = row({}, bhass), bh = bare._html;
  ok('a machine with no controls found: Ready, no Power key, Controls says there is nothing to set', />Ready</.test(bh) && !/class="pwr"/.test(bh) && /Nothing to set here/.test(bh) &&
    !/Next Load/.test(bh), bh.slice(0, 300));
  MACHINES = [];
  var none = row({}, hassOf([{}])), nh = none._html;
  ok('no machine: the page card names where to add one', /No washer or dryer yet/.test(nh) && /Accessories/.test(nh));
},
function () {
  H.section('a washer and a dryer: a plate each with its keys inside, Next Load under the one that waits');
  var W = machine('washer', 'Washer', 'washer'), D = machine('dryer', 'Dryer', 'dryer');
  MACHINES = [W, D];
  var held = { washer: { since: Math.floor(NOW / 1000) - 18 * 60, words: 'Done' } };
  var c = card('hk-laundry-machine-card', { layout: 'compact', machines: ['washer', 'dryer'] }, hassOf([rows('washer', 'stop', 'finish', 0), rows('dryer', 'run', 'drying', 52)], held)), h = c._html;
  ok('two machine plates (and Next Load under the washer, the one that is ready)', count(h, /class="lp mc cp"/g) === 2 && count(h, /class="lp nl side"/g) === 1 && /class="grid cmp"/.test(h),
    count(h, /<hk-plate /g));
  ok('the washer: Done, Clear, Drum Light; the dryer: Drying, Pause, Stop, Wrinkle Prevent', />Done</.test(h) && /data-act="clear" data-m="washer"/.test(h) && />Drying</.test(h) &&
    /data-act="pause" data-m="dryer"/.test(h) &&
     /data-act="stop" data-m="dryer"/.test(h) && /Wrinkle Prevent/.test(h) && /52 min left/.test(h));
  ok('...each with its Power key, a washer\'s three steps and a dryer\'s two', count(h, /class="pwr"/g) === 2 && />Rinse</.test(h) && />Cool</.test(h));
  ok('...Next Load is the washer\'s (its Cycle cell sets the washer\'s select)', /data-act="menu" data-role="cycle" data-m="washer"/.test(h));
  watch(c); tap(c, h, 'pause', 'data-m="dryer"');
  eq('Pause on the dryer presses the dryer\'s button', CALLS[0], ['button', 'press', { entity_id: 'button.dryer_pause' }]);
  var idle = card('hk-laundry-machine-card', { layout: 'compact', machines: ['washer', 'dryer'] }, hassOf([rows('washer', 'stop', 'none', 0), rows('dryer', 'stop', 'none', 0)])), ih = idle._html;
  ok('both ready: neither Next Load is open until one is asked for (a Next Load key on each)', !/class="lp nl/.test(ih) && count(ih, /data-act="open-next"/g) === 2);
  tap(idle, ih, 'open-next', 'data-m="dryer"');
  ok('...asked for, it opens under the plate that was asked', /data-role="cycle" data-m="dryer"/.test(idle._html) || idle._open === 'dryer', idle._open);
  MACHINES = [W, Object.assign({}, D, { leak: 'binary_sensor.dryer_leak' })];
  var lh = hassOf([rows('washer', 'stop', 'none', 0), rows('dryer', 'run', 'drying', 52), { 'binary_sensor.dryer_leak': ['on', { device_class: 'moisture' }] }]);
  var leaky = card('hk-laundry-machine-card', { layout: 'compact', machines: ['washer', 'dryer'] }, lh);
  ok('a leak: that machine\'s plate first, in red', /class="hero red"/.test(leaky._html) && leaky._html.indexOf('Water Leak') < leaky._html.indexOf('>Ready<'), leaky._html.indexOf('Water Leak'));
},
function () {
  H.section('read when told: the signature moves with what the card reads and with nothing else');
  MACHINES = [COMBO];
  var a = row({}, running()), s0 = a._sigOf();
  ok('the same house: the same signature', a._sigOf() === s0);
  var other = running(); other.states['switch.combo_wrinkle_prevent'] = Object.assign({}, other.states['switch.combo_wrinkle_prevent'], { state: 'off', last_changed: 'x' });
  hkGive(a, other);
  ok('a control it reads changes: a new signature', a._sigOf() !== s0);
  var ids = L.ids(a.client, COMBO);
  ok('...and the controls are among the ids the machine says it reads (hkLaundry.ids)', ids.indexOf('switch.combo_power') >= 0 && ids.indexOf('select.combo_cycle_name') >= 0, ids.length);
},
// -------------------------------------------------------------------------------------------------------------------- THE HISTORY ROW
function () {
  H.section('history: This Load while one runs -- its kWh, watts and a graph in the step\'s colors; Last Load in the same place while none does');
  MACHINES = [COMBO];
  var hass = running();
  var min = function (m) { return new Date(NOW - m * 60000); };
  var HL = { 'sensor.combo_state': [{ t: min(300), s: 'run' }, { t: min(186), s: 'stop' }],
    'sensor.combo_job': [{ t: min(300), s: 'wash' }, { t: min(200), s: 'drying' }, { t: min(186), s: 'none' }] };
  window.hkStats.history = function (cl, id) { return HL[id] || []; };
  var idle = card('hk-laundry-load-card', { machines: ['combo'] }, hassOf([rows('combo', 'stop', 'none', 0)])), il = idle._last || '';
  ok('idle: Last Load in This Load\'s place -- how long it ran, when it finished, the leak sensor', idle.style.display !== 'none' && /<b>Last Load<\/b>/.test(il) &&
     /class="n num">1<\/span><span class="u">h<\/span><span class="n num">54</.test(il) && /Finished Today /.test(il) && /Leak sensor dry/.test(il), il.slice(0, 500));
  window.hkStats.history = function () { return []; };
  ok('...no load in the week: said so, in the same place', /No loads in the past week/.test(card('hk-laundry-load-card', { machines: ['combo'] }, hassOf([rows('combo', 'stop', 'none', 0)]))._last));
  // the status said run 90 minutes ago, the step went wash, rinse, spin, drying; its power sampled every 10 minutes
  var H0 = {
    'sensor.combo_state': [{ t: min(95), s: 'run' }], 'sensor.combo_job': [{ t: min(95), s: 'wash' }, { t: min(55), s: 'rinse' }, { t: min(40), s: 'spin' }, { t: min(30), s: 'drying' }],
    'sensor.combo_power': [95, 85, 75, 65, 55, 45, 35, 25, 15, 5].map(function (m, i) { return { t: min(m), v: i < 4 ? 400 : 4800 }; })
  };
  window.hkStats.history = function (cl, id, hours, cd, text) { return H0[id] || (text ? [] : []); };
  var c = card('hk-laundry-load-card', { machines: ['combo'] }, hass), h = c._last;
  ok('running: the card is shown', c.style.display !== 'none', c.style.display);
  ok('This Load, when it started, the kWh and the watts now', /This Load/.test(h) && /Started \d+:\d\d (AM|PM)/.test(h) && /class="u">kWh</.test(h) && /1,840 W now/.test(h), h.slice(0, 400));
  ok('...a graph, each stretch the color of its step (wash blue, rinse, spin, dry)', count(h, /<path d="[^"]*" fill="none" stroke="#/g) >= 4 && /#0a84ff/.test(h) && /#ffb15c/.test(h),
    count(h, /stroke="#/g));
  ok('...the start, Now, and the door and leak sensor', /class="ax"/.test(h) && />Now</.test(h) && /Door closed/.test(h) && /Leak sensor dry/.test(h));
  window.hkStats.history = function () { return null; };
  var wait = card('hk-laundry-load-card', { machines: ['combo'] }, hass)._last;
  ok('while the history comes: the watts alone, no graph', /1,840/.test(wait) && !/<svg/.test(wait), wait.slice(0, 200));
},
function () {
  H.section('history: This Week -- seven days of bars, washing under drying; a washer\'s and a dryer\'s when there are two; no loads said so');
  MACHINES = [COMBO];
  var min = function (m) { return new Date(NOW - m * 60000); };
  // two loads: 70 min washing + 130 drying, begun 3 hours ago; and a wash only 30 hours ago
  var series = function (loads) {
    var st = [], ph = [];
    loads.forEach(function (l) {
      st.push({ t: min(l[0]), s: 'run' }); ph.push({ t: min(l[0]), s: 'wash' }, { t: min(l[0] - l[1] * 0.6), s: 'rinse' });
      if (l[2]) ph.push({ t: min(l[0] - l[1]), s: 'drying' });
      st.push({ t: min(l[0] - l[1] - l[2]), s: 'stop' }); ph.push({ t: min(l[0] - l[1] - l[2]), s: 'none' });
    });
    return { 'sensor.combo_state': st, 'sensor.combo_job': ph };
  };
  var H1 = series([[1900, 62, 0], [200, 70, 130]]);
  window.hkStats.history = function (cl, id, hours, cd, text) { return H1[id] || []; };
  var c = card('hk-laundry-week-card', { machines: ['combo'] }, hassOf([rows('combo', 'stop', 'none', 0)])), h = c._last;
  ok('This Week: two loads, their hours', />This Week</.test(h) && /class="n num">2</.test(h) && /class="u">loads</.test(h) && /4 h 22 min|4 h 2[0-9] min/.test(h), h.slice(0, 500));
  ok('...seven columns, the last Today; a bar each for washing (blue) and drying (orange)', count(h, /class="d( today)?" data-i="/g) === 7 && /class="d today"/.test(h) &&
    /background:#0a84ff/.test(h) && /background:#ffb15c/.test(h));
  ok('...a day without a load is a thin line', /class="b nil"/.test(h));
  ok('...the legend says Washing and Drying (one machine does both)', />Washing</.test(h) && />Drying</.test(h) && !/>Washer</.test(h));
  ok('...one column whether or not a machine runs (This Load keeps its place beside it)', !c.style.gridColumn, c.style.gridColumn);
  eq('...a day read says its loads (hover, touch, the arrow keys)', c._say(6).indexOf('Today') === 0 && /load/.test(c._say(6)), true);
  var runs = card('hk-laundry-week-card', { machines: ['combo'] }, running());
  ok('...while one runs too', !runs.style.gridColumn, runs.style.gridColumn);
  H1 = {};
  var none = card('hk-laundry-week-card', { machines: ['combo'] }, hassOf([rows('combo', 'stop', 'none', 0)]))._last;
  ok('no loads: "No loads in the past week"', /No loads in the past week/.test(none), none.slice(0, 200));
  window.hkStats.history = function () { return null; };
  ok('history on its way: "Loading the week"', /Loading the week/.test(card('hk-laundry-week-card', { machines: ['combo'] }, hassOf([rows('combo', 'stop', 'none', 0)]))._last));
  // a washer and a dryer: Washer under Dryer, one color each
  var W = machine('washer', 'Washer', 'washer'), D = machine('dryer', 'Dryer', 'dryer');
  MACHINES = [W, D];
  var HP = { 'sensor.washer_state': [{ t: min(400), s: 'run' }, { t: min(340), s: 'stop' }], 'sensor.washer_job': [{ t: min(400), s: 'wash' }, { t: min(340), s: 'none' }],
             'sensor.dryer_state': [{ t: min(320), s: 'run' }, { t: min(200), s: 'stop' }], 'sensor.dryer_job': [{ t: min(320), s: 'drying' }, { t: min(200), s: 'none' }] };
  window.hkStats.history = function (cl, id) { return HP[id] || []; };
  var pair = card('hk-laundry-week-card', {}, hassOf([rows('washer', 'stop', 'none', 0), rows('dryer', 'stop', 'none', 0)]))._last;
  ok('a pair: "Laundry This Week", Washer and Dryer in the legend, both colors in the bars', /Laundry This Week/.test(pair) && />Washer</.test(pair) && />Dryer</.test(pair) && /#0a84ff/.test(pair) &&
    /#ffb15c/.test(pair), pair.slice(0, 300));
},
function () {
  H.section('history: Last Loads -- the cycle, when, how long; Run Again puts the cycle and what the controls recorded back where the machine waits');
  MACHINES = [COMBO];
  var min = function (m) { return new Date(NOW - m * 60000); };
  var H2 = {
    'sensor.combo_state': [{ t: min(400), s: 'run' }, { t: min(280), s: 'stop' }, { t: min(1700), s: 'run' }, { t: min(1640), s: 'stop' }].sort(function (a, b) { return a.t - b.t; }),
    'sensor.combo_job': [{ t: min(400), s: 'wash' }, { t: min(340), s: 'drying' }, { t: min(280), s: 'none' }, { t: min(1700), s: 'wash' }, { t: min(1640), s: 'none' }].sort(
      function (a, b) { return a.t - b.t; }),
    'select.combo_cycle_name': [{ t: min(1701), s: 'Delicates' }, { t: min(401), s: 'Towels' }],
    'select.combo_temperature_name': [{ t: min(1701), s: 'Cold' }, { t: min(401), s: 'Warm' }],
    'select.combo_spin_name': [{ t: min(401), s: 'High' }],
    'select.combo_dry_level_name': [{ t: min(401), s: 'More' }]
  };
  window.hkStats.history = function (cl, id) { return H2[id] || []; };
  var c = card('hk-laundry-last-card', { machines: ['combo'], rows: 3 }, hassOf([rows('combo', 'stop', 'none', 0)])), h = c._last;
  ok('Last Loads: Towels then Delicates, newest first, "Tap to run again"', /Last Loads/.test(h) && h.indexOf('Towels') > 0 && h.indexOf('Towels') < h.indexOf('Delicates') &&
    /Tap to run again/.test(h), h.slice(0, 300));
  ok('...Towels: the settings it ran with; Delicates (a wash only): washed only', /Warm · High · More/.test(h) && /washed only/.test(h) && count(h, /class="again"/g) === 2, h.slice(0, 900));
  watch(c);
  c._click = null;
  c._again(0);
  eq('Run Again sets the cycle first, then what was recorded (choices it has now)', CALLS.map(function (x) { return x[2].option; }), ['Towels', 'Warm', 'High', 'More']);
  var run = card('hk-laundry-last-card', { machines: ['combo'], rows: 3 }, running())._last;
  ok('while the machine runs: no Run Again (its Next Load is not there), when and how long instead', !/class="again"/.test(run) && /\d+ h/.test(run) && /Today/.test(run), run.slice(0, 300));
  window.hkStats.history = function () { return []; };
  ok('no loads in the week', /No loads in the past week/.test(card('hk-laundry-last-card', { machines: ['combo'] }, hassOf([rows('combo', 'stop', 'none', 0)]))._last));
}
]);
