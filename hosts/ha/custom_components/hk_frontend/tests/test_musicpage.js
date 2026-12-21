// hk-music.js: the Music page's rules -- room names fitted to one line, where
// a library item plays with nothing playing, and the group's volume calls.
// (The page itself is checked live, headless: hk_house/tools/headless.)
var DIR = HK_ROOT + '/';
load(DIR + 'tests/dom.js');
load(DIR + 'tests/card_harness.js');
load(DIR + 'frontend/cards/hk-base.js');
load(DIR + 'frontend/modules/hk-saver-panel.js');   // (the group's volume rule lives there)
load(DIR + 'frontend/cards/hk-music.js');

var pass = 0, fail = 0;
function ok(name, condition, detail) {
  if (condition) { pass++; print('  PASS  ' + name); }
  else { fail++; print('  FAIL  ' + name + (detail !== undefined ? '   ' + JSON.stringify(detail) : '')); }
}
var U = window.hkMusicPage && window.hkMusicPage._;
ok('loads: the card and its rules', !!U && !!customElements.get('hk-music-card'));

// ONE LINE: a character is 10 px in this measure
var w = function (s) { return s.length * 10; };
var rooms = ['Living Room', 'Kitchen', 'Master Bedroom', 'Office'];
ok('every name when they fit', U.fitNames(rooms, 1000, w) === 'Living Room, Kitchen, Master Bedroom and Office');
ok('...as many as fit, then "and N more"', U.fitNames(rooms, 340, w) === 'Living Room, Kitchen and 2 more', U.fitNames(rooms, 340, w));
ok('...one name and "and N more" at the least', U.fitNames(rooms, 230, w) === 'Living Room and 3 more');
ok('...and "Living Room +3" when even that does not fit', U.fitNames(rooms, 150, w) === 'Living Room +3', U.fitNames(rooms, 150, w));
ok('...two names joined with "and"', U.fitNames(['Kitchen', 'Loft'], 1000, w) === 'Kitchen and Loft');

// WHERE A LIBRARY ITEM PLAYS, nothing playing
var presets = [{ name: 'Downstairs', entity: 'preset:p1', members: ['k', 'lr'] }];
var t = U.playTarget(['lr', 'k'], presets);
ok('a preset\'s rooms: the first, then all of them (its id is no player)', t.player === 'lr' && JSON.stringify(t.then) === '["lr","k"]', t);
t = U.playTarget(['loft'], presets);
ok('one room: that room', t.player === 'loft' && t.then === null);
t = U.playTarget(['office', 'loft'], presets);
ok('an ad-hoc set: the first, then all of them brought together', t.player === 'office' && JSON.stringify(t.then) === '["office","loft"]', t);
ok('no rooms: no player', U.playTarget([], presets).player === null);

// THE GROUP'S VOLUME (the room card's rule)
var c1 = { key: 'k', kind: 'room', members: ['k'] };
ok('one room: that room', JSON.stringify(U.volumeCalls(c1, presets, 0.3)) === '[{"entity_id":"k","volume_level":0.3}]');
var cg = { key: 'lr', kind: 'group', members: ['lr', 'k', 'o'] };
ok('an ad-hoc group: every member in one call', JSON.stringify(U.volumeCalls(cg, presets, 0.4)) === '[{"entity_id":["lr","k","o"],"volume_level":0.4}]');
var cp = { key: 'k', kind: 'group', preset: 'Downstairs', members: ['k', 'lr'] };
var vp = U.volumeCalls(cp, presets, 0.5);
ok('a preset\'s rooms: every room in one call, never its id', vp.length === 1 && JSON.stringify(vp[0].entity_id) === '["k","lr"]', vp);
ok('nothing playing: no calls', U.volumeCalls(null, presets, 0.5).length === 0);

// THE FIRST LAYOUT IS NOT ANIMATED (2026-10-13): built with no column count
// (drawn unseen until _layout measures it), and a change of columns laid
// with transitions off -- on a phone Now Playing slid off the foot on every
// first visit, a sheet popping up and away
(function () {
  var src = readFile(HK_ROOT + '/frontend/cards/hk-music.js');
  ok('the page is built with no column count, unseen until it has one',
     src.indexOf('<div class="mu">') >= 0 && src.indexOf('<div class="mu" cols=') < 0 && src.indexOf("'.mu:not([cols]){visibility:hidden}'") >= 0);
  ok('...and a new column count is laid with its transitions off',
     /mu\.classList\.add\('relay'\);\s*mu\.setAttribute\('cols', String\(cols\)\);/.test(src) && src.indexOf("'.mu.relay,.mu.relay *{transition:none!important}'") >= 0 &&
     /requestAnimationFrame\(function \(\) \{ mu\.classList\.remove\('relay'\); \}\)/.test(src));
})();

// THE LIBRARY INSIDE THE PAGE gets what goes with each new client, through the host
// adapter's bridge (in HA, the frontend's object, which an HkBase card turns back
// into the same client).
(function () {
  var card = new (customElements.get('hk-music-card'))(), lib = {}, host = { states: {} };
  card._lib = lib;
  card.hass = host;
  ok('the library card is handed the object that goes with the page\'s client', lib.hass === host);
  ok('...and the page\'s client is that object\'s client', card.client === window.hkHostClient.from(host));
})();

// THE SECOND'S TICK RESTS UNDER THE SCREENSAVER AND THE BLACK (2026-10-29)
(function () {
  var card = new (customElements.get('hk-music-card'))(), saver = { up: false, dark: false };
  card.isConnected = true;
  card._pos = { playing: true, pos: 5, dur: 100, at: Date.now() };
  window.hkSaver = { running: function () { return saver.up; }, black: function () { return saver.dark; } };
  card._tickOn();
  ok('playing on a lit page: the tick runs', !!card._tick);
  saver.up = true; card._tickOn();
  ok('...the screensaver up: it rests', !card._tick);
  saver.up = false; saver.dark = true; card._tickOn();
  ok('...the kiosk\'s black: it rests', !card._tick);
  saver.dark = false; card._tickOn();
  ok('...both ended: it runs again', !!card._tick);
  card.disconnectedCallback();
  delete window.hkSaver;
})();

// A PLAYLIST'S COVER IN YOUR PLAYLISTS (2026-11-01): the picture of what it is built with fills the tile's well;
// a playlist with none keeps its glyph
(function () {
  var card = new (customElements.get('hk-music-card'))(), drawn = [];
  var pls = [{ name: 'Morning', icon: 'mdi:coffee', key: 'a', image: '/ma/imageproxy/aa?size=256' }, { name: 'Evening', icon: 'mdi:moon', key: 'b' }];
  card._M = function () { return { playlists: function () { return pls; } }; };
  card._ctx = function () { return { members: [], title: '' }; };
  card._nextSet = function () { return false; };
  card._label = card._nextLabel = function () { return ''; };
  card._artImage = function (url, box, icon, size) { drawn.push([url, box.className, /icon="mdi:coffee"/.test(icon), size]); };
  var el = card._playlistsEl();
  // (innerHTML does not parse in this harness: the tiles the page would find are stood in)
  var tiles = pls.map(function (p, i) {
    var well = { className: 'well', classList: { add: function (c) { well.className += ' ' + c; }, remove: function () {} }, addEventListener: function () {} };
    return { getAttribute: function () { return String(i); }, querySelector: function (sel) { return sel === '.well' ? well : null; } };
  });
  el.querySelectorAll = function (sel) { return sel === '[data-pl]' ? tiles : []; };
  card._refreshPlaylists(true);
  ok('Your Playlists: the playlist with a picture draws it in its well, the glyph kept for when it fails',
     JSON.stringify(drawn) === JSON.stringify([['/ma/imageproxy/aa?size=256', 'well pic', true, 150]]), drawn);
  ok('...the one without is not drawn: its glyph stays', drawn.length === 1);
})();

// HELD UPRIGHT, BROWSE KEEPS THE PLAYER'S ROOM FROM ITS FIRST FRAME (2026-12-20, the Kitchen's upright tablet: "sometimes" the player
// drew behind the sections). The room is measured from Browse's search row (_upFit), and Browse draws that row after the page's first
// layout: the page's own Plays on button rides in it, so the page's ResizeObserver watches the button -- the row arriving lays the
// page out in that frame -- from the button's making and again after every reconnect.
(function () {
  var made = [], RO0 = window.ResizeObserver;
  window.ResizeObserver = function (fn) { var me = { fn: fn, seen: [] }; made.push(me);
    return { observe: function (el) { me.seen.push(el); }, disconnect: function () { me.gone = true; } }; };
  var card = new (customElements.get('hk-music-card'))();
  card.connectedCallback();
  var btn = card._routeEl(), ro = made[made.length - 1];
  ok('the Plays on button Browse draws in its search row is watched once made', !!ro && ro.seen.indexOf(btn) >= 0, ro && ro.seen.length);
  card.disconnectedCallback();
  card.connectedCallback();
  var ro2 = made[made.length - 1];
  ok('...and again after the page comes back (a new observer)', ro2 !== ro && ro.gone === true && ro2.seen.indexOf(btn) >= 0);
  card.disconnectedCallback();
  window.ResizeObserver = RO0;
})();

// ...AND THE ROOM IS THE PLATE LESS THE ROW'S ROOM AS IT WAS SET (2026-12-20): read with the row's new height, a row that shrank
// ("Next plays on" gone) left the gap that much too big -- the list stopped 46 px short of the player, and nothing measured it again
(function () {
  var card = new (customElements.get('hk-music-card'))(), bar = { offsetHeight: 74 }, lib = { style: card.style.constructor ? new card.style.constructor() : {} };
  lib.shadowRoot = { querySelector: function (s) { return s === '.bar' ? bar : null; } };
  card._lib = lib; card._up = true;
  card._e = { left: { offsetHeight: 412 } };          // laid out with the row's room at 120 px: 412 - 120 = 292 above the row
  card.style.setProperty('--mu-bar', '120px');
  card._upFit();
  ok('upright, the row grew smaller: the row\'s room is its new height', card.style.getPropertyValue('--mu-bar') === '74px', card.style.getPropertyValue('--mu-bar'));
  ok('...and Browse keeps what is above the row, plus the 12 px between (292 + 12)', lib.style.getPropertyValue('--hk-lib-gap') === '304px',
     lib.style.getPropertyValue('--hk-lib-gap'));
  card._e.left.offsetHeight = 366;                     // the next layout: the plate with the 74 px row
  card._upFit();
  ok('...the same gap once the plate has shrunk with it', lib.style.getPropertyValue('--hk-lib-gap') === '304px', lib.style.getPropertyValue('--hk-lib-gap'));
})();

// SEVERAL SPEAKERS PLAYING, HELD UPRIGHT (2026-12-20): the player is this page's own speaker, so "Also Playing" lists only the
// other music -- none, no list -- and marks how many rows it has (two a line; an odd last one spans; past four it scrolls)
(function () {
  var M0 = window.hkMusic, card = new (customElements.get('hk-music-card'))();
  var st = function (key, title) { return { ctxs: [{ key: key, members: [key] }], members: [key], title: title, artist: 'A', playing: true, state: 'playing' }; };
  var ss = [];
  window.hkMusic = { streams: function () { return ss; }, contexts: function () { return []; }, home: function () { return 'lr'; },
                     label: function (x) { return x.key; } };
  var house = document.createElement('div'), mu = document.createElement('div');
  card._e = { house: house, mu: mu };
  card._up = true; card._artImage = function () {}; card._targetRooms = function () { return ['lr']; }; card._houseFit = function () {};
  var mine = { key: 'lr' }, rows = function () { return house.children.filter(function (x) { return x.className.indexOf('cx') === 0; }); };
  ss = [st('lr', 'Mine')];
  card._drawHouse(mine);
  ok('upright, only this page\'s music: no list', rows().length === 0 && !mu.hasAttribute('multi'));
  ss = [st('lr', 'Mine'), st('k', 'Two'), st('o', 'Three'), st('b', 'Four')];
  card._drawHouse(mine);
  ok('...other music: listed without this page\'s own, under "Also Playing"',
     JSON.stringify(rows().map(function (x) { return x.getAttribute('data-ctx'); })) === '["k","o","b"]' && house.children[0].textContent === 'Also Playing',
     rows().map(function (x) { return x.getAttribute('data-ctx'); }));
  ok('...the page marked multi, the list its count, an odd count marked', mu.hasAttribute('multi') && house.getAttribute('n') === '3' &&
     house.hasAttribute('odd') && !house.hasAttribute('more'));
  ss = ss.concat([st('p', 'Five'), st('q', 'Six')]);
  card._drawHouse(mine);
  ok('...past four rows it scrolls ([more])', house.getAttribute('n') === '5' && house.hasAttribute('more'));
  card._up = false;
  var EP = document.createElement('div').constructor.prototype, ia = EP.insertAdjacentHTML;
  EP.insertAdjacentHTML = function () {};             // (the lit card's eq bars: this harness has no HTML parser)
  card._drawHouse(mine);
  EP.insertAdjacentHTML = ia;
  ok('on its side, every stream as before, this page\'s lit, and no multi', rows().length === 6 && rows()[0].className.indexOf(' on') > 0 &&
     !mu.hasAttribute('multi') && !house.hasAttribute('n'));
  window.hkMusic = M0;
})();

print('\n' + (fail ? fail + ' FAILED, ' : 'ALL ') + pass + ' MUSIC PAGE TESTS PASS');
if (fail) throw new Error(fail + ' failed');
