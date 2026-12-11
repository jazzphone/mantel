"""Pages drawn by the tablet app (phase 41, docs/phase41/PLAN.md): the tablet's own setting (Pages Drawn by the App,
hk_core's tablet_rules.py `app_pages`), the shells' page painter (hkShell.pagePainter), the page's drawing
(web/hk/modules/hk-appdraw.js: its CSS readers, run in node as the browser runs them), and the let-go the app runs
itself, which must stay hk-drag.js's (the fingerprint below). The walk of a real page is
tools/headless/appdraw_check.py's; the hand-over of a swipe is hk-pageswipe's jsc suite (test_pageswipe.js)."""
from __future__ import annotations

import hashlib
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from hk_core.settings import changes as C
from hk_core.settings import model as S

ROOT = Path(__file__).resolve().parents[1]
NODE = shutil.which("node")


def run_node(script: str) -> dict:
    if not NODE:
        pytest.skip("node is not installed")
    out = subprocess.run([NODE, "-e", script, str(ROOT)], capture_output=True, text=True, timeout=60)
    assert out.returncode == 0, out.stderr
    return json.loads(out.stdout.strip().splitlines()[-1])


# ------------------------------------------------------------------ the setting (hk_core)
def test_app_pages_is_on_by_default_and_only_off_when_said():
    assert S.TABLET_DEFAULTS["app_pages"] is True
    assert S.tablet({}, "loft")["app_pages"] is True
    assert S.tablet({"app_pages": "no"}, "loft")["app_pages"] is True
    assert S.tablet({"app_pages": 0}, "loft")["app_pages"] is True
    assert S.tablet({"app_pages": False}, "loft")["app_pages"] is False


def test_only_mantel_for_android_draws_the_pages():
    assert S.pages_by_app(S.tablet({"app": "android_app"}, "loft")) is True
    assert S.pages_by_app(S.tablet({"app": "android_app", "app_pages": False}, "loft")) is False
    # the switch is kept through a change of Kiosk App, and means nothing under another
    for app in ("kiosk_satellite", "fully", "wallpanel", "browser"):
        assert S.pages_by_app(S.tablet({"app": app}, "loft")) is False
    assert S.pages_by_app(None) is False


def test_the_tablet_page_saves_it_and_stores_it_only_when_off():
    from hk_core.settings.model.stored_rules import tablet_stored
    data, errors = C.apply_tablet({"app": "android_app"}, {"app_pages": False}, "loft")
    assert not errors and data["app_pages"] is False
    assert tablet_stored(data, "loft")["app_pages"] is False
    data, errors = C.apply_tablet(data, {"app_pages": True}, "loft")
    assert not errors and data["app_pages"] is True
    assert "app_pages" not in tablet_stored(data, "loft")
    _, errors = C.apply_tablet({"app": "android_app"}, {"app_pages": "on"}, "loft")
    assert errors == {"app_pages": "bool"}


def test_the_page_is_told_the_decision():
    """Both feeds send the decision (pages_by_app), not the raw switch."""
    from hk_core.settings.model import saver_rules
    assert '"app_pages": pages_by_app(t)' in Path(saver_rules.__file__).read_text()
    svc = (ROOT / "hosts/server/mantel_server/settings_store/service.py").read_text()
    assert '"app_pages": SM.pages_by_app(t)' in svc
    tab = (ROOT / "web/shim/settings/tablet-app.js").read_text()
    assert "Pages Drawn by the App" in tab and "app_pages" in tab


# ------------------------------------------------------------------ the shells' painter
SHELLS = r"""
const fs = require('fs'), root = process.argv[1];
globalThis.window = globalThis;
globalThis.CustomEvent = class { constructor(n, i) { this.type = n; this.detail = i && i.detail; } };
globalThis.dispatchEvent = () => true;
globalThis.document = { body: {}, getElementById: () => null };
eval(fs.readFileSync(root + '/web/client/hk-host-shell.js', 'utf8'));
const out = { facade: hkShell.pagePainter() };
eval(fs.readFileSync(root + '/web/shim/mantel-shell.js', 'utf8'));
out.none = hkShell.pagePainter();
globalThis.mantelNative = { platform: 'ios', pages: () => true };
out.ios = hkShell.pagePainter();
globalThis.mantelNative = { platform: 'android', sky: () => true };
out.oldApp = hkShell.pagePainter();
const sent = [];
globalThis.mantelNative = { platform: 'android', pages: (json) => { sent.push(json); } };
const P = hkShell.pagePainter();
out.same = P === hkShell.pagePainter();
P.post('{"type":"draw","op":"hello"}');
out.sent = sent;
console.log(JSON.stringify(out));
"""


def test_the_shells_page_painter():
    out = run_node(SHELLS)
    assert out["facade"] is None
    assert out["none"] is None and out["ios"] is None and out["oldApp"] is None
    assert out["same"] is True
    assert out["sent"] == ['{"type":"draw","op":"hello"}']


def test_home_assistants_shell_offers_none_and_the_loader_asks():
    src = (ROOT / "hosts/ha/frontend/hk-ha-shell.js").read_text()
    assert "HA.pagePainter = function () { return null; };" in src
    assert "pagePainter(): HkPagePainter | null;" in (ROOT / "tools/typecheck/types/hk-shell.d.ts").read_text()
    loader = (ROOT / "web/hk/modules/hk-loader.js").read_text()
    head = loader[:loader.index("var MODULES")]
    # (never one of everyone's modules: only where the host has an app to draw the pages)
    assert "'hk-appdraw.js'" not in loader[loader.index("var MODULES"):loader.index("];", loader.index("var MODULES"))]
    assert "MODULES.concat(['hk-appdraw.js'])" in loader and "pagePainter" in loader and head


def test_every_canvas_painter_on_a_page_says_so():
    # (a canvas painted by script is no change to the page: Mantel for Android's drawing keeps what it read -- a camera
    # black after the screensaver -- unless its painter calls hkAppDraw.painted)
    for f, at in (("web/hk/cameras/hk-cameras-mosaic.js", "_blit(slot, im) {"), ("web/hk/modules/hk-campost.js", "function paint(p, src) {")):
        src = (ROOT / f).read_text()
        body = src[src.index(at):src.index("\n      }\n", src.index(at)) if "mosaic" in f else src.index("\n  }\n", src.index(at))]
        assert "drawImage(" in body and "hkAppDraw.painted(" in body, f


def test_the_radar_playing_says_so():
    # (its history plays a frame a second by script, no animation the browser knows of: unless it says so the app shows
    # its drawing of one frame, and the page reads the card again each second for nothing)
    src = (ROOT / "web/hk/modules/hk-radar.js").read_text()
    play = src[src.index("function play(on) {"):src.index("function step(start) {")]
    assert "hkAppDraw.moving(E.rc, S.playing)" in play
    detach = src[src.index("function detach() {"):src.index("function state() {")]
    assert "hkAppDraw.moving(E.rc, false)" in detach


def test_a_cards_endless_loop_leaves_the_page_at_rest():
    # (the weather glyph's twinkle: counted as moving, the Kitchen's Home was never at rest and the app never drew it;
    # a card's fade, which ends, is still waited for)
    src = (ROOT / "web/hk/modules/hk-appdraw.js").read_text()
    mov = src[src.index("  function moving() {"):]
    mov = mov[:mov.index("\n  }\n")]
    assert "allAnims(inCards)" in mov
    assert "t.iterations === Infinity && inCards.has(an)" in mov


def test_a_notifications_banner_shows_the_page():
    # (on the body, in no drawing: the app drew over the Kitchen's reminders)
    draw = (ROOT / "web/hk/modules/hk-appdraw.js").read_text()
    assert "NT.up()) return 'notice'" in draw and "'hk-note-gone'" in draw
    swipe = (ROOT / "web/hk/modules/hk-pageswipe.js").read_text()
    assert "NT.up()) return 'notice'" in swipe
    note = (ROOT / "web/hk/modules/hk-notify.js").read_text()
    assert "new Event('hk-note-gone')" in note and "up: function ()" in note


# ------------------------------------------------------------------ the page's CSS readers
READERS = r"""
const fs = require('fs'), root = process.argv[1];
globalThis.window = globalThis;
globalThis.devicePixelRatio = 2;
globalThis.innerWidth = 720; globalThis.innerHeight = 1280;
globalThis.document = { createRange: () => ({}), getElementById: () => null, addEventListener() {} };
eval(fs.readFileSync(root + '/web/hk/modules/hk-appdraw.js', 'utf8'));
const X = hkAppDraw._;
const out = {
  rgb: X.color('rgb(10, 20, 30)'), rgba: X.color('rgba(10, 20, 30, 0.5)'), srgb: X.color('color(srgb 1 0.5 0 / 0.25)'), none: X.color('transparent'),
  hex: X.hex([255, 128, 0, 1], 0.5),
  shadows: X.shadows('rgba(0, 0, 0, 0.3) 0px 2px 6px 0px, rgba(0, 0, 0, 0.1) 0px 0px 1px 1px inset', 1),
  noShadow: X.shadows('none', 1),
  lin: X.gradient('linear-gradient(90deg, rgb(255, 0, 0) 0%, rgb(0, 0, 255) 100%)', 1),
  three: X.gradient('linear-gradient(rgb(255, 0, 0), rgb(0, 255, 0), rgb(0, 0, 255))', 1),
  radii: X.radii({ borderTopLeftRadius: '12px', borderTopRightRadius: '50%', borderBottomRightRadius: '0px', borderBottomLeftRadius: '100px' },
                 { width: 100, height: 40 }),
  bounds: X.bounds([{ x: 10, y: 10, w: 20, h: 20 }, { x: 0, y: 0, w: 100, h: 100, clip: { x: 5, y: 5, w: 10, h: 10 } },
                    { x: 50, y: 50, w: 10, h: 10, sh: [{ x: 0, y: 4, b: 6, s: 0 }] }]),
  version: hkAppDraw.VERSION, drawing: hkAppDraw.drawing()
};
console.log(JSON.stringify(out));
"""


def test_the_css_the_drawing_reads():
    out = run_node(READERS)
    assert out["rgb"] == [10, 20, 30, 1] and out["rgba"] == [10, 20, 30, 0.5]
    assert out["srgb"] == [255, 127.5, 0, 0.25]               # (color-mix comes out as color(srgb ...))
    assert out["none"] is None
    assert out["hex"] == "#ff800080"
    assert out["shadows"] == [{"x": 0, "y": 2, "b": 6, "s": 0, "c": "#0000004d"}]  # (an inset one is the box's own: left out)
    assert out["noShadow"] is None
    assert out["lin"] == {"t": "l", "a": 90, "s": [["#ff0000ff", 0], ["#0000ffff", 1]]}
    assert out["three"]["a"] == 180 and [s[1] for s in out["three"]["s"]] == [0, 0.5, 1]
    assert out["radii"] == [12, 20, 0, 20]                     # (as the browser caps them: half the shorter side)
    # (a clip cuts what is drawn; a shadow reaches past its box)
    assert out["bounds"] == {"x": 5, "y": 5, "w": 63, "h": 67}
    assert out["version"] == 1 and out["drawing"] is False


# ------------------------------------------------------------------ the let-go: the app's copy is hk-drag.js's
# THE APP RUNS THE LET-GO ITSELF (jazzphone/mantel-android nativehome/NhPhysics.kt: speed, untwitch, lands, spring), from
# the numbers the page sends (hkDrag.PHYSICS, hkPageSwipe._.NUMBERS). A change to any of them here changes how a page
# swipe feels in the browser and not on the tablet: change NhPhysics.kt the same way (its tests are the web's numbers),
# then put this fingerprint, and the one at the top of NhPhysics.kt, at the new value.
PHYSICS_FINGERPRINT = "22836ea4713ff4f8"


def physics_source() -> str:
    d = (ROOT / "web/hk/modules/hk-drag.js").read_text()
    a = d.index("  var OMEGA = 0.028")
    b, c = d.index("  function untwitch(pts) {"), d.index("  function easing(s, full) {")
    ps = (ROOT / "web/hk/modules/hk-pageswipe.js").read_text()
    e = ps.index("  var EDGE = 24, START = 10")
    return d[a:d.index("\n", a)] + "\n" + d[b:c] + "\n" + ps[e:ps.index("\n", e)]


def test_the_let_go_the_app_runs_is_the_pages():
    got = hashlib.sha256(physics_source().encode()).hexdigest()[:16]
    assert got == PHYSICS_FINGERPRINT, (
        "hk-drag.js's let-go (speed, untwitch, lands, spring, its numbers) or hk-pageswipe.js's NUMBERS changed: the tablet "
        "app runs a copy (jazzphone/mantel-android app/src/main/java/.../nativehome/NhPhysics.kt). Change it there the same "
        f"way, then set PHYSICS_FINGERPRINT here and in NhPhysics.kt to {got}.")


# ---------------------------------------------------------------- the font the app draws with
def test_sf_pro_truetype_is_the_uploaded_woff2_unpacked_into_the_cache(tmp_path):
    """Mantel for Android reads TrueType only: /hk/fonts/SF-Pro.ttf answers with the house's WOFF2 unpacked into
    <data>/cache/fonts (never beside the uploads, never in the repository: rule 5); the uploaded TTF wins."""
    from fontTools.ttLib import TTFont
    from mantel_server.storage.user_files import TRUETYPE_URL, UserFiles

    inter = ROOT / "hosts/server/mantel_server/cameras/fonts/Inter.ttf"
    store = UserFiles(tmp_path / "user-files")
    assert TRUETYPE_URL == "/hk/fonts/SF-Pro.ttf"
    assert store.sf_pro_truetype() is None                       # nothing uploaded: nothing to draw with
    fonts = store.hk / "fonts"
    fonts.mkdir(parents=True)
    f = TTFont(str(inter))
    f.flavor = "woff2"
    f.save(str(fonts / "SF-Pro.woff2"))
    out = store.sf_pro_truetype()
    assert out == tmp_path / "cache" / "fonts" / "SF-Pro.ttf"
    assert out.read_bytes()[:4] == b"\x00\x01\x00\x00"           # TrueType, not WOFF2
    assert not (fonts / "SF-Pro.ttf").exists()
    (fonts / "SF-Pro.ttf").write_bytes(inter.read_bytes())
    assert store.sf_pro_truetype() == fonts / "SF-Pro.ttf"
