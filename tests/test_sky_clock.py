"""The sky's one clock (web/hk/sky-parts/hk-sky-api.js): every animation in a sky held at playbackRate 0 and stepped
from one timer when its picture has moved about a pixel, so Chromium draws ~10 frames a second for a cloudy sky
instead of ~70. What is read here is the part that decides WHEN -- from each animation's keyframes, as Chromium gives
them: how far a segment moves a box's corners, an opacity step worth drawing, what is out of sight, what is too quick
to step -- and the shared beat the steps fall on. Run in node, as the browser runs them; the clock itself, frames and
all, is measured in a browser (Sky Lab's scenes; the numbers are in the part's comment)."""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
NODE = shutil.which("node")

SCRIPT = r"""
const fs = require('fs'), root = process.argv[1];
globalThis.window = globalThis;
globalThis.innerWidth = 1280; globalThis.innerHeight = 800;
globalThis.setTimeout = () => 0; globalThis.setInterval = () => 0;
globalThis.document = { head: { appendChild() {} }, readyState: 'complete', addEventListener() {},
                        createElement: () => ({ setAttribute() {}, style: {} }) };
for (const f of ['hk-sky-api', 'hk-sky-handover']) eval(fs.readFileSync(root + '/web/hk/sky-parts/' + f + '.js', 'utf8'));
const K = { ST: {} };
window.hkSkyParts['hk-sky-api'](K);
window.hkSkyParts['hk-sky-handover'](K);
const C = K._clock;
const kf = (list) => list.map(([o, props, e]) => Object.assign({ offset: o, computedOffset: o, easing: e || 'linear', composite: 'auto' }, props));
// an animation as the clock reads it: its keyframes, and where it is now
const A = (frames, at) => ({
  effect: {
    getKeyframes: () => frames,
    getComputedTiming: () => Object.assign({ progress: 0, currentIteration: 0, duration: 1000, localTime: 0 }, at),
    getTiming: () => Object.assign({ direction: 'normal', delay: 0 }, at),
  },
});
// (Infinity is null in the JSON)
const r = (w) => ({ every: Math.round(w.every), left: Math.round(w.left), fast: w.fast });
const big = { w: 400, h: 300 }, star = { w: 4, h: 4 };
const out = {};
// a realistic cloud: 1542 px across in 374 s
const cloud = kf([[0, { transform: 'translate3d(1280px, 0px, 0px)' }], [1, { transform: 'translate3d(-262px, 0px, 0px)' }]]);
out.cloud = r(C.due(A(cloud, { duration: 374000, progress: 0.5 }), big, 0));
out.cloudPace = C.pace(C.due(A(cloud, { duration: 374000, progress: 0.5 }), big, 0), 101);
// a rain deck: a screen's height in 0.6 s
out.rain = r(C.due(A(kf([[0, { transform: 'translate3d(0px, -820px, 0px)' }], [1, { transform: 'none' }]]), { duration: 600, progress: 0.3 }), big, 0));
// a star's twinkle: waiting, then a quick rise (opacity, and a small sprite: four steps up)
const tw = kf([[0, { opacity: '0.3' }], [0.5, { opacity: '0.3' }], [0.55, { opacity: '1' }], [1, { opacity: '0.3' }]]);
out.twinkleWaits = r(C.due(A(tw, { duration: 6000, progress: 0.2 }), star, 0));
out.twinkleRises = r(C.due(A(tw, { duration: 6000, progress: 0.52 }), star, 0));
// a flock (1600 px in 10 s) out of sight (opacity 0 throughout this part): nothing to draw however fast it goes
const flock = kf([[0, { opacity: '0', transform: 'translate3d(1400px, 0px, 0px)' }], [0.8, { opacity: '0' }],
                  [0.81, { opacity: '0.85' }], [1, { opacity: '0', transform: 'translate3d(-200px, 0px, 0px)' }]]);
out.flockAway = r(C.due(A(flock, { duration: 10000, progress: 0.4 }), big, 0));
out.flockSeen = r(C.due(A(flock, { duration: 10000, progress: 0.9 }), big, 0));
// a sway: a turn of 2.3 degrees moves a big box's corners ~10 px
out.sway = Math.round(C.far(C.affine('rotate(-1deg)', 400, 300), C.affine('rotate(1.3deg)', 400, 300), 400, 300));
// a percent of the box, and scale about the center
out.percent = Math.round(C.far(C.affine('translate3d(-6%, 0px, 0px)', 400, 300), C.affine('translate3d(6%, 0px, 0px)', 400, 300), 400, 300));
out.scale = Math.round(C.far(C.affine('scale(1)', 400, 300), C.affine('scale(1.04)', 400, 300), 400, 300));
// on its way back (alternate, an odd iteration): what is left of the segment is behind it
out.back = r(C.due(A(cloud, { duration: 374000, progress: 0.25, currentIteration: 1, direction: 'alternate' }), big, 0));
// before its delay: nothing until then
out.delayed = r(C.due(A(cloud, { duration: 10000, progress: null, localTime: 300, delay: 2000 }), big, 0));
// something the clock can't measure (a filter, a custom property): never stepped
out.filter = r(C.due(A(kf([[0, { filter: 'blur(0px)' }], [1, { filter: 'blur(4px)' }]]), { duration: 5000, progress: 0.5 }), big, 0));
// a flipbook: steps(4) over 400 ms changes every 100 ms
out.flip = r(C.due(A(kf([[0, { opacity: '1' }, 'steps(4)'], [1, { opacity: '0' }]]), { duration: 400, progress: 0.1 }), big, 0));
// the beat: a power of two of TICK, no later than the pace changes
out.pace = [C.pace({ every: 50, left: Infinity }, 100), C.pace({ every: 240, left: Infinity }, 101),
            C.pace({ every: 240, left: 60 }, 101), C.pace({ every: Infinity, left: Infinity }, 101),
            C.pace({ every: 100000, left: Infinity }, 7)];
out.tick = C.TICK;
console.log(JSON.stringify(out));
"""


def run() -> dict:
    if not NODE:
        pytest.skip("node is not installed")
    res = subprocess.run([NODE, "-e", SCRIPT, str(ROOT)], capture_output=True, text=True, timeout=60)
    assert res.returncode == 0, res.stderr
    return json.loads(res.stdout.strip().splitlines()[-1])


def test_a_cloud_steps_when_it_has_moved_a_pixel():
    out = run()
    # 1542 px in 374 s: a pixel every ~243 ms, on the beat every 4 ticks (200 ms)
    assert out["cloud"] == {"every": 243, "left": 187000, "fast": False}
    assert out["cloudPace"] == 104 and out["tick"] == 50


def test_what_is_too_quick_to_step_runs_every_frame():
    out = run()
    assert out["rain"]["fast"] is True
    assert out["filter"] == {"every": 0, "left": 2500, "fast": True}


def test_opacity_steps_and_waits():
    out = run()
    # waiting at 0.3: nothing until the rise begins (1.8 s on)
    assert out["twinkleWaits"] == {"every": None, "left": 1800, "fast": False}
    # the rise, 0.7 in 300 ms on a tiny sprite: steps of 0.25, quick but never "fast" (opacity never jumps a pixel)
    assert 100 <= out["twinkleRises"]["every"] <= 120 and out["twinkleRises"]["fast"] is False
    # a flipbook changes at its steps
    assert out["flip"]["every"] == 100


def test_out_of_sight_draws_nothing():
    out = run()
    assert out["flockAway"] == {"every": None, "left": 4000, "fast": False}
    assert out["flockSeen"]["fast"] is True


def test_corners_not_just_the_center():
    out = run()
    assert out["sway"] == 10          # a turn moves the corners, though the center stays
    assert out["percent"] == 48       # 12 % of a 400 px box
    assert out["scale"] == 10         # 4 % larger about the center: a corner moves sqrt(8^2 + 6^2)


def test_the_way_back_and_the_delay():
    out = run()
    assert out["back"] == {"every": 243, "left": 93500, "fast": False}
    assert out["delayed"] == {"every": None, "left": 1700, "fast": False}


def test_the_beat():
    out = run()
    # every tick; 240 ms -> every 4 ticks (the next multiple of 4 after 101); its pace changing sooner wins;
    # nothing to do -> the longest pace (32 ticks); a very slow one no slower than that
    assert out["pace"] == [101, 104, 103, 128, 32]
