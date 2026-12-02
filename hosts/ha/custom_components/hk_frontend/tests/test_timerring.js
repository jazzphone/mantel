// The timer ring's sound (modules/hk-timer-ring.js), WHEN THE SOUND IS MADE: per engine, so a first touch after a load
// does not make an AudioContext inside its own pointerdown where the engine does not need it (2026-12-01, the owner's
// choice). Nothing is played: the context is a fake that counts how it is made and resumed.
if (typeof HK_ROOT === 'undefined') throw new Error('run through tests/run');
if (typeof window === 'undefined') globalThis.window = globalThis;
var pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) { pass++; print('  PASS  ' + name); }
  else { fail++; print('  FAIL  ' + name + (detail !== undefined ? '   ' + JSON.stringify(detail) : '')); }
}
var made, resumed, idle, timeouts, downs, gesture, startsRunning;
function FakeAC() { made.push(gesture ? 'touch' : 'later'); this.state = startsRunning || gesture ? 'running' : 'suspended'; this.currentTime = 0; this.destination = {}; }
FakeAC.prototype.resume = function () { resumed.push(gesture ? 'touch' : 'later'); if (gesture) this.state = 'running'; return Promise.resolve(); };
FakeAC.prototype.createOscillator = function () { return { frequency: {}, connect: function () {}, start: function () {}, stop: function () {} }; };
FakeAC.prototype.createGain = function () { return { gain: { setValueAtTime: function () {}, exponentialRampToValueAtTime: function () {} }, connect: function () {} }; };
globalThis.document = { addEventListener: function (t, f) { if (t === 'pointerdown') downs.push(f); }, createElement: function () { return {}; } };
globalThis.setTimeout = function (fn) { timeouts.push(fn); return 1; };
globalThis.setInterval = function () { return 1; };
globalThis.clearInterval = function () {};
function page(ua, app) {
  made = []; resumed = []; idle = []; timeouts = []; downs = []; gesture = false; startsRunning = !!app;
  globalThis.navigator = { userAgent: ua };
  globalThis.AudioContext = FakeAC;
  globalThis.requestIdleCallback = function (fn, o) { idle.push([fn, o && o.timeout]); return 1; };
  delete window.hkTimerRing;
  if (app) window.hkHostPlaysUntouched = true; else delete window.hkHostPlaysUntouched;
  load(HK_ROOT + '/frontend/modules/hk-timer-ring.js');
  return window.hkTimerRing;
}
function touch() { gesture = true; downs.forEach(function (f) { f({}); }); gesture = false; }
function idleRuns() { var q = idle; idle = []; q.forEach(function (x) { x[0](); }); }

var ANDROID_APP = 'Mozilla/5.0 (Linux; Android 16; Tablet Build/X; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.7339.207 Safari/537.36';
var CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
var IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
var IOS_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0 Mobile/15E148 Safari/604.1';

page(ANDROID_APP, true);
touch(); idleRuns();
ok('A host whose page plays untouched (Mantel for Android): the first touch makes no AudioContext, now or later', made.length === 0 && idle.length === 0, made);
window.hkTimerRing.hear('bell');
ok('...the context is made when a sound is wanted, and runs', made.length === 1, made);

var R = page(CHROME, false);
touch();
ok('Chromium: the first touch makes no AudioContext inside it', made.length === 0, made);
ok('...it is made in an idle moment just after (at most 1.5 s on)', idle.length === 1 && idle[0][1] === 1500);
touch();
ok('...a second touch before then asks for no second one', idle.length === 1);
idleRuns();
ok('...made then, outside the touch (allowed once the page has been touched)', made.join() === 'later', made);
touch();
ok('...and a context that came out suspended is resumed by the next touch', resumed.indexOf('touch') >= 0, resumed);

page(IPAD, false);
touch();
ok('WebKit (an iPad\'s Safari): made inside the first touch, as before', made.join() === 'touch' && idle.length === 0, made);
page(IOS_CHROME, false);
touch();
ok('Chrome on an iPhone is WebKit too: inside the touch', made.join() === 'touch' && idle.length === 0, made);
page(IPAD, false);
window.mantelNative = { platform: 'ios' };
touch();
ok('the iPhone and iPad app (a bridge, but WebKit, and no word that it plays untouched): inside the touch', made.join() === 'touch', made);
delete window.mantelNative;

page(CHROME, false);
delete globalThis.requestIdleCallback;
touch();
ok('Chromium with no requestIdleCallback: a short timeout instead', made.length === 0 && timeouts.length >= 1);

print('\n' + (fail ? 'FAIL ' + fail + ' TIMER RING TESTS' : 'ALL ' + pass + ' TIMER RING TESTS PASS'));
if (fail) throw new Error('timer ring tests failed');
