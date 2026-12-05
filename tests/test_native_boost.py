"""Ready before the finger (2026-12-05, the owner: "Whatever we can do to make sure it's ready to go by the time we need to
touch it"): Mantel for Android holds the tablet's processor at full speed while somebody is at the screen (its
TouchBoost.kt, from a touch and the display coming on), and the page (web/shim/mantel-native.js) asks it to when someone is
about to be there: HK's black lifting, the screensaver ending, a pop-up opening, a notification coming up. Never as they
go, and nothing from an app that has no boost (before 0.1.28)."""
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
const on = {};
globalThis.window = globalThis;
globalThis.addEventListener = (t, f) => { (on[t] = on[t] || []).push(f); };
globalThis.setTimeout = () => 0; globalThis.setInterval = () => 0;
const fire = (t, detail) => (on[t] || []).forEach((f) => f({ type: t, detail }));
const src = fs.readFileSync(root + '/web/shim/mantel-native.js', 'utf8');
let boosts = 0;
globalThis.mantelNative = { platform: 'android', boost: () => { boosts++; } };
eval(src);
const seen = [];
const step = (name, t, d) => { const b = boosts; fire(t, d); seen.push([name, boosts - b]); };
step('black lifts', 'hk-black', { on: false });
step('black falls', 'hk-black', { on: true });
step('saver ends', 'hk-saver', { on: false });
step('saver starts', 'hk-saver', { on: true });
step('a pop-up opens', 'hk-popup-change', { open: 1, cover: 0 });
step('the last closes', 'hk-popup-change', { open: 0, cover: 0 });
step('a notification', 'hk-note-shown');
for (const k of Object.keys(on)) delete on[k];
globalThis.mantelNative = { platform: 'android', status: () => '{}' };
eval(src);
console.log(JSON.stringify({ seen, oldApp: ['hk-black', 'hk-saver', 'hk-popup-change', 'hk-note-shown'].some((t) => on[t]) }));
"""


def test_the_page_readies_the_tablet_before_a_finger():
    if not NODE:
        pytest.skip("node is not installed")
    run = subprocess.run([NODE, "-e", SCRIPT, str(ROOT)], capture_output=True, text=True, timeout=60)
    assert run.returncode == 0, run.stderr
    out = json.loads(run.stdout.strip().splitlines()[-1])
    assert dict(out["seen"]) == {"black lifts": 1, "black falls": 0, "saver ends": 1, "saver starts": 0,
                                 "a pop-up opens": 1, "the last closes": 0, "a notification": 1}
    assert out["oldApp"] is False                     # an app with no boost: nothing listened for
