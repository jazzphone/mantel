"""An Apple HomeView's apps (docs/phase36/PLAN.md): the kit's pure part and how the pages are wired.

The kit (web/hk/cards/hk-hv.js) has a part with no card base, `window.hkHV.lib`, run here in node: harvest() reading a
page's accessories from the cards the strategy built, the state words, the glyph a tile config draws. And the wiring:
every page the strategy hands to a HomeView card is a card some HomeView file registers, and every HomeView file waits
to be asked for (mantel_server/hk_cards.py LAZY), so a wall tablet never loads one.
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
NODE = shutil.which("node") or "/opt/homebrew/bin/node"
KIT = ROOT / "web/hk/cards/hk-hv.js"

SCRIPT = r"""
const fs = require('fs');
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
(0, eval)(fs.readFileSync(process.argv[1], 'utf8'));
const L = window.hkHV.lib, out = {};
const tile = (id, extra) => Object.assign({ type: 'custom:hk-tile-card', entity: id }, extra || {});
const section = (name, tiles) => ({ type: 'grid', cards: [{ type: 'custom:hk-heading-card', name }, { type: 'custom:hk-grid-card', cards: tiles }] });
// a Lights page as the strategy builds it: the title bar (its heading has a height: not a room), the status row, two rooms
const src = [
  { type: 'custom:hk-grid-card', page_header: true, cards: [{ type: 'custom:hk-back-card' }, { type: 'custom:hk-heading-card', name: 'Lights', height: '44px' }] },
  { type: 'custom:hk-page-status-card', page: 'lights' },
  section('Kitchen', [tile('light.pendants', { name: 'Pendants', hk_place: { area: 'kitchen' } }), tile('light.island')]),
  section('Office', [tile('light.desk'), tile('light.pendants')]),
  { type: 'custom:hk-grid-card', card: { type: 'custom:hk-thermostat-card', entity: 'climate.downstairs' } }
];
const h = L.harvest(src);
out.groups = h.groups.map(g => [g.name, g.ids]);
out.first = [h.byId['light.pendants'].group, h.byId['light.pendants'].area, h.byId['light.pendants'].cfg.name];
out.thermostat = L.cardOf(h, 'hk-thermostat-card').entity;
out.cardsOf = L.cardsOf(h, 'hk-page-status-card').length;
out.empty = L.harvest(undefined).tiles.length;
const st = (id, s, a) => ({ entity_id: id, state: s, attributes: a || {} });
out.words = [
  L.word(st('light.a', 'on', { brightness: 128 })), L.word(st('light.a', 'on')), L.word(st('light.a', 'off')),
  L.word(st('lock.a', 'unlocked')), L.word(st('cover.a', 'open', { current_position: 40 })), L.word(st('cover.a', 'open', { current_position: 100 })),
  L.word(st('binary_sensor.a', 'on', { device_class: 'moisture' })), L.word(st('binary_sensor.a', 'off', { device_class: 'window' })),
  L.word(st('fan.a', 'on', { percentage: 33 })), L.word(st('vacuum.a', 'returning')), L.word(st('light.a', 'unavailable')), L.word(null)];
const now = Date.parse('2026-11-26T18:00:00Z');
out.ago = ['2026-11-26T17:59:40Z', '2026-11-26T17:56:00Z', '2026-11-26T16:00:00Z', '2026-11-24T18:00:00Z', 'x'].map(t => L.ago(t, now));
out.icons = [L.iconOf({ icon: 'hk:lock', icon_states: { unlocked: 'hk:lock-open-variant' } }, st('lock.a', 'unlocked')),
             L.iconOf({ icon: 'hk:lock', icon_states: { unlocked: 'hk:lock-open-variant' } }, st('lock.a', 'locked')),
             L.iconOf({ entity: 'fan.a' }, st('fan.a', 'on')), L.iconOf({}, st('light.a', 'on', { icon: 'mdi:lamp' }))];
out.colors = [L.colorName({ icon_color: 'Purple' }, null), L.colorName({}, st('light.a', 'on')), L.colorName({}, st('sensor.a', '1'))];
out.isOn = ['on', 'open', 'unlocked', 'off', 'locked', 'closed'].map(s => L.isOn(st('x.a', s)));
out.P = L.P(15);
process.stdout.write(JSON.stringify(out));
"""


@pytest.fixture(scope="module")
def lib():
    if not Path(NODE).exists():
        pytest.skip("no node")
    run = subprocess.run([NODE, "-e", SCRIPT, str(KIT)], capture_output=True, text=True, timeout=60)
    assert run.returncode == 0, run.stderr
    return json.loads(run.stdout)


def test_harvest_reads_rooms_in_order_and_skips_the_title(lib):
    # the title bar's heading (it has a height) is no room; an accessory under two rooms is the first one's
    assert lib["groups"] == [["Kitchen", ["light.pendants", "light.island"]], ["Office", ["light.desk"]]]
    assert lib["first"] == ["Kitchen", "kitchen", "Pendants"]
    assert lib["thermostat"] == "climate.downstairs"         # a card held as `card`, not `cards`
    assert lib["cardsOf"] == 1
    assert lib["empty"] == 0


def test_state_words_are_the_home_apps(lib):
    assert lib["words"] == ["50%", "On", "Off", "Unlocked", "40% Open", "Open", "Leak", "Closed", "33%", "Returning",
                            "No Response", "Not Found"]
    assert lib["ago"] == ["now", "4m", "2h", "2d", ""]
    assert lib["isOn"] == [True, True, True, False, False, False]


def test_a_tile_configs_glyph_and_color(lib):
    assert lib["icons"] == ["hk:lock-open-variant", "hk:lock", "hk:fan", "mdi:lamp"]
    assert lib["colors"] == ["purple", "yellow", "gray"]
    assert lib["P"] == "calc(15 * var(--pt))"


def test_every_page_the_strategy_hands_over_is_registered_and_lazy():
    views = (ROOT / "web/hk/strategy/hk-strategy-views.js").read_text()
    block = views[views.index("var HV_TAG = {"):]
    block = block[:block.index("};")]
    tags = set(re.findall(r":\s*'([a-z]+)'", block)) | {"power"}
    files = sorted((ROOT / "web/hk/cards").glob("hk-hv*.js"))
    registered = set()
    for f in files:
        registered |= set(re.findall(r"register\('hk-hv-([a-z]+)-card'", f.read_text()))
    assert tags <= registered, sorted(tags - registered)
    import sys
    sys.path.insert(0, str(ROOT / "hosts/server"))
    from mantel_server import hk_cards
    assert {f.name for f in files} <= hk_cards.LAZY
    for f in files:
        assert hk_cards.tags_of(f), f.name                    # a lazy file names its elements, or it would load at the start


def test_homeview_pages_is_a_screens_own_option_off_by_default():
    # a screen's HomeView Pages (the owner, 2026-11-26: "an option to enable these 'HomeView' pages on a Dashboard/Screen so
    # that way you can see them on a desktop computer"): off unless set, and written as a plain true / false
    from hk_core.settings import changes
    from hk_core.settings.model import dashboard_rules
    assert dashboard_rules.board({})["homeview_pages"] is False
    assert dashboard_rules.board({"homeview_pages": True})["homeview_pages"] is True
    assert dashboard_rules.board({"homeview_pages": "yes"})["homeview_pages"] is False
    assert changes.BOARD["homeview_pages"](True) is True
    views = (ROOT / "web/hk/strategy/hk-strategy-views.js").read_text()
    assert "b.homeview_pages === true" in views


def test_the_kit_floats_a_switch_on_the_body_keeps_short_pages_steady_and_frames_pages_elsewhere():
    kit = KIT.read_text()
    # the float lives on the body, fixed to the window (a sticky copy inside the page didn't follow the HomeView's own
    # scrolling). Since 2026-12-20 it is the page's tabs at the screen's foot, above the Home pill, lent by the page shown
    # (any view shown asks again: a page kept beside it for a swipe gives it back), the title row's own copy hidden and room
    # kept at the page's foot; its words the look's ink on its overlay, the chosen one the other way round (Flat Light's
    # bar was white with white words)
    # Locked in place since the same day ("when you scroll down it goes away until you slightly scroll up"): held to the small
    # window's foot, measured (footY), not the window's moving one; a Home button at its lower left on every HomeView page,
    # alone where there are no tabs; the page's foot clears it however far Safari's bar has folded
    assert "document.body.appendChild(el)" in kit and "top:calc(var(--foot, 100svh) - env(safe-area-inset-bottom, 0px) - 64 * var(--pt))" in kit
    assert "el.style.setProperty('--foot', footY() + 'px')" in kit and "h > FOOT.h + FOLD" in kit
    assert "window.addEventListener('hk-view-ready', this._onView)" in kit and "offstage(this)" in kit
    assert "'<div class=\"row\">' + HOME_KEY + (seg ? seg.outerHTML : '') + '</div>'" in kit and "act === 'home'" in kit
    assert "':host([hvtabs]) .hd .hdr>.seg{display:none}'" in kit and ":host([hvfoot]) .hvi{padding-bottom:calc(100lvh - 100svh" in kit
    assert "'.seg button.on{background:' + v('ink', '#fff') + ';color:' + v('overlay-solid', '#1c1c1e') + '}'" in kit
    assert "'scroll', this._onScroll" not in kit
    # a page between Safari's small and large window is made taller than the large one, so its bar folding can't bounce it
    assert "height:100svh" in kit and "d.style.height = '100lvh'" in kit and "_settle()" in kit
    # a HomeView is the screen's width; anywhere else the HomeView's 544, centered
    assert ":host{--hvw:min(100vw, 544px)" in kit and ":host([hvdev]){--hvw:100vw" in kit
    shim = (ROOT / "web/shim/homeview.js").read_text()
    assert "'touch-action', 'pan-y'" in shim and "'overflow-x', 'clip'" in shim
    assert "root.style.setProperty('--hk-safe-top', px + 'px')" in shim          # the top room, measured once
    # no room kept for Safari's bar: it no longer floats over the page, which starts under it (2026-12-20: "quite a bit space
    # above the header")
    assert "  var TOP = 0;" in shim
    assert "if (!car) el.style.setProperty('overscroll-behavior-y', 'none');" in shim    # no bounce of the whole page (2026-12-20)
    # up and down only, never left zoomed: the frame says pan-y itself (the body's stops at a scroller), the Apps page takes no
    # pinch on a HomeView, and a page Safari zoomed anyway goes back to its own size once let go (2026-12-20: "I can drag the
    # page left and right and it moves")
    assert "'scrollbar-width:none;touch-action:pan-y}'" in kit
    pages = (ROOT / "web/hk/cards/hk-pages-screen.js").read_text()
    assert "hvz = window.hkHomeView && !window.hkHomeView.car ? '' : ' pinch-zoom'" in pages and "touch-action:pan-y' + hvz" in pages
    assert "vv.width >= window.innerWidth * 0.98" in shim and "VIEW + ', maximum-scale=' + (width / LAYOUT).toFixed(4)" in shim
    # no side safe areas: its Safari may say one on one side only, and every page sat off center by half of it (2026-12-20)
    assert "root.style.setProperty('--hk-safe-left', '0px');" in shim and "root.style.setProperty('--hk-safe-right', '0px');" in shim
    # Safari's bar in Flat: the ground's top edge as it shows, under its Fade, told by the sky as it changes -- never the
    # page's near-black (2026-12-20: "Sometimes it's black?")
    assert "if (/** @type {any} */ (sky)._hkFlat) { flatTint(" in shim and "window.addEventListener('hk-flat-ground'" in shim
    assert "if (layer._hkFlatScrim) c = over(c, rgbaOf(getComputedStyle(layer._hkFlatScrim).backgroundColor));" in shim
    mount = (ROOT / "web/hk/sky-parts/hk-sky-mount.js").read_text()
    assert "window.dispatchEvent(new Event('hk-flat-ground'))" in mount and "layer._hkGroundSaid !== said" in mount
    assert "'.home{position:absolute;left:calc(28 * var(--pt));" in kit                   # clear of the display's corner


def test_a_room_without_an_icon_takes_one_its_name_says_and_the_vacuum_rooms_are_checked_rows():
    # (the house gave its areas no icons, so every room drew the same floor plan -- the owner, 2026-11-26)
    js = r"""
globalThis.window = globalThis; globalThis.addEventListener = () => {}; globalThis.document = { addEventListener() {} };
(0, eval)(require('fs').readFileSync(process.argv[1], 'utf8'));
const g = window.hkMenu._.roomGlyph;
console.log(JSON.stringify([g('Guest Bathroom'), g('Bedroom Closet'), g('Garage Entry'), g('Kitchen'), g('Hallway'), g('Kitchen', 'mdi:stove')]));
"""
    out = subprocess.run([NODE, "-e", js, str(ROOT / "web/hk/modules/hk-menu.js")], capture_output=True, text=True, check=True)
    assert json.loads(out.stdout) == ["mdi:shower", "mdi:hanger", "mdi:garage", "mdi:silverware-fork-knife", "mdi:floor-plan", "mdi:stove"]
    # the HomeView's Rooms sheet: the speaker list's capsule rows with a check at the right, not two columns of pills
    assert "layout: 'panel', rows: true, pick: vid" in (ROOT / "web/hk/cards/hk-hv-care.js").read_text()
    vac = (ROOT / "web/hk/home-cards/hk-home-vacuum.js").read_text()
    assert "rw ? 'rws' : 'grid'" in vac and "H.roomGlyph(a.name || id, icon)" in vac


def test_lights_and_climate_share_the_glance_and_home_pills_and_power_levels_are_long_sliders():
    # (the owner, 2026-11-26: "the heading from L4, but our standard HomeKit Pills" ... "make sure the Lights and Climate page
    # match"; the rooms at the foot "the list layout you had before"; Power's levels as mockup L2's long sliders)
    kit = KIT.read_text()
    assert "pill: pill, sectionKey: sectionKey, glance: glance, wellOf: wellOf" in kit
    assert ".grid.pills{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:' + P(70)" in kit      # Rule 5's 70 tall pill
    home = (ROOT / "web/hk/cards/hk-hv-home.js").read_text()
    lights, climate = home.split("class HvLights")[1].split("H.register('hk-hv-lights-card'")[0], home.split("class HvClimate")[1]
    for page in (lights, climate):
        assert "H.glance(" in page and "H.pill(" in page and "H.level(" not in page
    assert "H.list(dark.map(" in lights                                    # the rooms that are all off, one list
    assert "H.plate({ cls: 'sls' }" in (ROOT / "web/hk/cards/hk-hv-energy.js").read_text()


def test_a_scrolled_page_keeps_its_place_through_a_shorter_draw():
    # (the owner's video, 2026-11-26: scrolled down the Power page, it jumped to the top as a reading changed -- one draw came
    # out short for a moment and the browser pulled the page up to its new end)
    kit = KIT.read_text()
    render = kit.split("    _render() {")[1].split("    draw() {")[0]
    assert render.index("this._holdPlace();") < render.index("this._root.innerHTML =")       # held before the page is replaced
    assert "(window.scrollY || 0) < 1" in kit and "var KEEP_MS = 8000;" in kit
    assert "this._hv.mode = m; this._fresh = true;" in kit and "this._hv.deep = d; this._fresh = true;" in kit    # not for the person's own steps


def test_a_homeview_page_scrolls_in_its_own_frame_so_safaris_bar_never_folds():
    # (the owner, 2026-12-20: the floating tabs "scroll with the page ... and even disappear when you scroll past them" -- Safari
    # 26-27 misplaces fixed elements while its bar folds, WebKit bug 297779; the window never scrolls on a HomeView now)
    kit = KIT.read_text()
    assert "':host([hvdev]){display:block;height:var(--hv-h," in kit and "min-height:0 !important}'" in kit
    assert "':host([hvdev]) .hvi{height:100%;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;" in kit
    render = kit.split("    _render() {")[1].split("    draw() {")[0]
    assert "this._drawInFrame(hvi0, html)" in render                    # the frame stays through a redraw: the place holds
    frame = kit.split("    _drawInFrame(hvi, html) {")[1].split("    _fit() {")[0]
    assert "if (fresh) { if (hvi.scrollTop) hvi.scrollTop = 0; return; }" in frame and "hvi.scrollTop = top" in frame
    assert "if (!hvi || !this.isConnected || this.hasAttribute('hvdev')) return;" in kit       # no window fold to settle
    assert "Math.floor(footY() - top)" in kit and "this.style.setProperty('--hv-h', h + 'px')" in kit
    assert "if (hvi && hvi.scrollTop && this.hasAttribute('hvdev')) hvi.scrollTop = 0;" in kit    # a page that left starts at its top
    # every page's own scroll goes through the kit, never the window's
    for name in ("hk-hv-media.js", "hk-hv-laundry.js", "hk-hv-info.js"):
        src = (KIT.parent / name).read_text()
        assert "window.scrollTo" not in src and "document.scrollingElement" not in src, name
    media = (KIT.parent / "hk-hv-media.js").read_text()
    assert "this._frame(o); } catch" in media and "this._float();\n      this._hkSig = this._sigOf();" in media    # Cameras too


def test_the_homeview_music_page_lists_the_house_and_shows_up_next_only_with_a_queue():
    # (the owner, 2026-12-20: the Music page "keeps all the functionality necessary" on a HomeView) -- the other music in the
    # house, playing or paused, a row a stream that follows it, its own key for one player; Up Next, its key and Shuffle only
    # when Music Assistant holds a queue (the Music page's rule, 2026-11-29), never a note that it can't be read
    media = (ROOT / "web/hk/cards/hk-hv-media.js").read_text()
    assert "Mu.streams(Mu.contexts(this.client))" in media and "H.section('Playing in the House')" in media
    assert "data-act=\"follow\"" in media and "act: 'hpp'" in media and "x.ctxs.length === 1 ? H.key(" in media
    assert "this._where(c, Mu.label(c), lv) + this._house(c)" in media and "this._where(null, label, -1) + this._house(null)" in media
    assert "if (hasQ && q && items)" in media and "Loading the queue" not in media and "can’t be read" not in media
    # the cover and its controls fit what the small window leaves above the floating tabs, so the speakers capsule is never under them
    assert "var PLH = 'clamp(' + P(170) + ', calc(var(--hv-foot, 100svh) - var(--hk-safe-top, 0px)" in media and "'.player>.art{width:var(--plh);height:var(--plh)" in media
    # (the owner, 2026-12-20, a photo) the speakers capsule is the cover's width, the volume the progress bar's, both bars 6 thick;
    # Up Next's key on the title row, so it never shortens the volume
    assert "'.player{--plh:' + PLH + ';display:flex;gap:' + P(22)" in media and "'.where{--plh:' + PLH + ';display:flex;align-items:center;gap:' + P(22)" in media
    assert "'.where .cap{flex:none;width:var(--plh);" in media and "act: 'rooms', clip: true })" in media
    assert "H.svg('quiet', 20, 'var(--hk-ink-2)')" in media and "H.svg('volume', 20, 'var(--hk-ink-2)') + '</div></div>'" in media
    assert "'<div class=\"pprog\"><div class=\"trk\"><i data-prog" in media and "'.vt{flex:1;height:' + P(6)" in media
    assert "var qk = mode === 'play' && this._upNext(c) ? H.key(" in media and "mode, 'mode') + qk })" in media


def test_a_homeview_page_safari_zoomed_goes_back_to_its_own_size_once_let_go():
    # (2026-12-20, the owner: "I can drag the page left and right and it moves..like it's too big for the frame")
    js = r"""
const L = {}, on = (t) => (k, f) => { (L[t + k] = L[t + k] || []).push(f); };
const meta = { content: '', setAttribute(k, v) { this.content = v; log.push(v); } }, log = [];
const style = { setProperty() {} }, el = { style, setAttribute() {}, appendChild() {}, querySelectorAll: () => [] };
const timers = []; globalThis.setTimeout = (f) => { timers.push(f); return timers.length; }; globalThis.clearTimeout = () => {};
globalThis.window = globalThis;
Object.assign(globalThis, { screen: { width: 544, height: 544 }, innerWidth: 440, addEventListener: on('w:'),
  visualViewport: { width: 300, addEventListener: on('v:') } });
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) Mobile' } });
globalThis.document = { documentElement: el, body: null, activeElement: null, addEventListener: on('d:'),
  querySelector: (s) => s.indexOf('viewport') >= 0 ? meta : null, createElement: () => el };
(0, eval)(require('fs').readFileSync(process.argv[1], 'utf8'));
const run = () => { while (timers.length) timers.shift()(); };
log.length = 0; L['v:resize'][0](); run();                                         // zoomed: the visual viewport narrower than the layout's
const zoomed = log.slice();
log.length = 0; visualViewport.width = 440; L['v:resize'][0](); run();   // at its own size: nothing
console.log(JSON.stringify({ zoomed, still: log }));
"""
    out = subprocess.run([NODE, "-e", js, str(ROOT / "web/shim/homeview.js")], capture_output=True, text=True, check=True)
    got = json.loads(out.stdout)
    assert got["zoomed"] == ["width=440, user-scalable=no, viewport-fit=cover, maximum-scale=1.2364", "width=440, user-scalable=no, viewport-fit=cover"]
    assert got["still"] == []
