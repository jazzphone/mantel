"""The screensaver's forecast, entered late, goes under a music slide already up (web/hk/saver/hk-saver-draw.js,
enterForecast). The photos are listed after the screensaver starts; when none come, the forecast takes the screen. A
music slide asked for meanwhile (the Side Pane's cover, hkSaver.showMusic; the editor's preview) was up first, and the
forecast was revealed over it: the music hidden while the screensaver still had it showing, so a finger on its Up Next
went through to a wake (2026-12-01, music_pane_check under a loaded full run). Run under macOS's JavaScriptCore with no
DOM: the part's own function, given the kit (K) hk-saver.js would give it."""
import json
import subprocess
from pathlib import Path

import pytest

JSC = Path("/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc")
ROOT = Path(__file__).resolve().parents[1]
FILE = ROOT / "web/hk/saver/hk-saver-draw.js"

pytestmark = pytest.mark.skipif(not JSC.exists(), reason="JavaScriptCore's jsc is macOS's")

SCRIPT = r"""
var window = this, out = {};
setTimeout = function () { return 1; }; clearTimeout = function () {}; setInterval = function () { return 1; };
function el() {
  var attrs = {};
  return { attrs: attrs, setAttribute: function (k) { attrs[k] = true; }, removeAttribute: function (k) { delete attrs[k]; },
           hasAttribute: function (k) { return !!attrs[k]; }, style: { setProperty: function () {}, removeProperty: function () {} } };
}
// (a forecast layer already built: buildForecast keeps it)
var fc = el(); fc.querySelector = function () { return { classList: { contains: function () { return false; } } }; };
var root = { querySelector: function (s) { return s === '.fc' ? fc : null; }, querySelectorAll: function () { return []; } };
var revealed = [], ticks = [], entrances = 0;
load(FILE);
var ST = { on: true, root: root, host: el(), cfg: { show: 'photos', band: false }, muShowing: false, enShowing: false,
           entrance: function () { entrances++; } };
var K = { ST: ST, FACE_SHOWS: {}, clientNow: function () { return null; }, dashConf: function () { return null; },
          setAttr: function (n, k, on) { if (on) n.setAttribute(k); else n.removeAttribute(k); },
          Black: { forecastTick: function (on) { ticks.push(on); } },
          Run: { reveal: function (n) { revealed.push(n === fc ? 'fc' : '?'); }, slideCancel: function () {} },
          Screens: { takeover: function () { return false; } },
          Layout: { WX: {}, HL: {}, TM: {}, layoutSlides: function () {}, layoutModules: function () { return Promise.resolve([]); } },
          mus: {}, Pane: {}, Draw: {} };
window.hkSaverParts['hk-saver-draw'](K);
// the photos listed none, the music slide up already
ST.muShowing = true;
K.enterForecast();
out.underMusic = { mode: ST.mode, revealed: revealed.slice(), ticks: ticks.slice(), forecast: !!ST.host.attrs.forecast, entrances: entrances };
// ...and with nothing over it, as before: revealed, its sky moving
ST.mode = 'photos'; revealed = []; ticks = []; ST.muShowing = false;
K.enterForecast();
out.alone = { mode: ST.mode, revealed: revealed.slice(), ticks: ticks.slice() };
print(JSON.stringify(out));
"""


@pytest.fixture(scope="module")
def got(tmp_path_factory):
    f = tmp_path_factory.mktemp("saver") / "t.js"
    f.write_text("var FILE = " + json.dumps(str(FILE)) + ";\n" + SCRIPT)
    out = subprocess.run([str(JSC), str(f)], capture_output=True, text=True, timeout=60)
    assert out.returncode == 0, out.stderr + out.stdout
    return json.loads(out.stdout.strip().splitlines()[-1])


def test_a_forecast_entered_under_a_music_slide_stays_under_it(got):
    u = got["underMusic"]
    # the forecast is the background now (the music's leaving reveals it: hideMusicSlide), but not over the music
    assert u["mode"] == "forecast" and u["forecast"]
    assert u["revealed"] == []
    # its sky holds still under the music, as showMusicSlide holds it; the entrance goes on
    assert True not in u["ticks"] and u["entrances"] == 1


def test_a_forecast_with_nothing_over_it_is_revealed(got):
    assert got["alone"] == {"mode": "forecast", "revealed": ["fc"], "ticks": [True]}
