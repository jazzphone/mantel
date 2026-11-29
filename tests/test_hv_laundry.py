"""The Laundry page for an Apple HomeView (docs/phase37/PLAN.md): its pure part, run in node.

web/hk/cards/hk-hv-laundry.js keeps the decisions that need no card base in `window.hkHvLaundry.lib`: the title row's line
that leads with a number, what a machine is called (Ready, Off), whether a next load may be set up, the cycle keys and
their "All N", the week's bars, the steppers for a delay and a finish time. The wiring (registered, lazy) is
tests/test_hv_kit.py's.
"""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
NODE = shutil.which("node") or "/opt/homebrew/bin/node"
PAGE = ROOT / "web/hk/cards/hk-hv-laundry.js"

SCRIPT = r"""
const fs = require('fs');
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
(0, eval)(fs.readFileSync(process.argv[1], 'utf8'));
const L = window.hkHvLaundry.lib, out = {};
const dur = (s) => Math.round(s / 60) + ' min';
const look = (o) => Object.assign({ name: 'Washer', state: 'off', machine: 'off', runs: false, left: null, endsWords: '', short: 'Off', title: 'Off', sub: '' }, o);
const run = look({ state: 'drying', machine: 'drying', runs: true, left: 1440, endsWords: 'Done at 7:06 PM', short: '24 min left', title: 'Drying' });
out.one = L.sumLine([{ o: run, word: 'Drying' }], dur);
out.idle = L.sumLine([{ o: look({}), word: 'Ready' }], dur);
out.leak = L.sumLine([{ o: look({ state: 'leak', machine: 'drying', runs: true, left: 600 }), word: 'Drying' }], dur);
out.err = L.sumLine([{ o: look({ state: 'error', machine: 'error' }), word: 'Needs Help' }], dur);
out.two = L.sumLine([{ o: look({ state: 'done', machine: 'done', short: 'Done' }), word: 'Done' },
                     { o: look({ name: 'Dryer', state: 'drying', machine: 'drying', runs: true, left: 3120 }), word: 'Drying' }], dur);
out.none = L.sumLine([], dur);
out.esc = L.sumLine([{ o: look({ name: '<b>', state: 'done', machine: 'done', sub: 'a & b' }), word: 'Done' }], dur);
const pw = (on) => ({ on, can: true });
const base = { settings: [], options: [], start: null, power: null };
out.words = [
  L.wordOf(look({}), Object.assign({}, base, { power: pw(true) })),            // idle and on: Ready
  L.wordOf(look({}), Object.assign({}, base, { power: pw(false) })),           // its Power key is off: Off
  L.wordOf(look({}), base),                                                    // nothing to set or start, no power: Off
  L.wordOf(look({}), Object.assign({}, base, { start: { ok: true } })),        // can start: Ready
  L.wordOf(run, Object.assign({}, base, { power: pw(true) })),                 // running: its own title
  L.wordOf(look({ state: 'leak', machine: 'washing', title: 'Water Leak' }), base, { washing: 'Washing' })];
const set = Object.assign({}, base, { power: pw(true), settings: [{ role: 'cycle' }] });
out.next = [L.nextLoad(look({}), set), L.nextLoad(look({ state: 'done', machine: 'done' }), set), L.nextLoad(run, set),
            L.nextLoad(look({}), Object.assign({}, set, { power: pw(false) })), L.nextLoad(look({ state: 'leak' }), set),
            L.nextLoad(look({ state: 'offline' }), set), L.nextLoad(look({}), base)];
const ch = Array.from({ length: 24 }, (_, i) => ({ value: 'c' + i, name: 'Cycle ' + i }));
const a = L.cells(ch, 'c2', 8), b = L.cells(ch, 'c20', 8), c = L.cells(ch.slice(0, 6), 'c2', 8);
out.cells = [a.shown.length, a.all, a.shown.map(x => x.value).indexOf('c2') >= 0, b.shown.length, b.shown[6].value, b.shown.map(x => x.value).indexOf('c20'), c.shown.length, c.all];
const days = [0, 1, 2, 3, 4, 5, 6].map(i => ({ name: 'D' + i, n: i ? 1 : 0, wash: i === 0 ? 0 : 30 * i, dry: i === 6 ? 60 : 0 }));
const bars = L.bars(days, 78);
out.bars = [bars[0].empty, bars[6].today, bars[6].hw + bars[6].hd, Math.max(...bars.map(x => x.hw + x.hd)) <= 80, bars[1].hw >= 4, bars[1].hd];
out.bars0 = L.bars([{ name: 'a', n: 0, wash: 0, dry: 0 }], 78)[0].empty;
out.steps = [L.stepDelay('0.0', -1), L.stepDelay('3', 1), L.stepDelay('24', 1), L.stepDelay('x', 1), L.stepTime('19:30:00', 1), L.stepTime('23:45:00', 1),
             L.stepTime('00:10:00', -1), L.stepTime('unknown', 1), L.timeWords('19:30:00'), L.timeWords('00:05:00'), L.timeWords('12:00:00'), L.timeWords('unknown')];
out.line = [L.cycleLine({ settings: [{ role: 'cycle', word: 'Normal' }, { role: 'temperature', word: 'Cold' }, { role: 'dry_time', word: 'Off' }, { role: 'spin', word: '' }] }, 'x'),
            L.cycleLine({ settings: [] }, 'Cold · Normal Soil'), L.cycleLine(null, '')];
const dt = { choices: [{ value: 'Off' }, { value: '20 min' }] };
out.drytime = [L.wantsDryTime('Time Dry', dt, 'Off'), L.wantsDryTime('Normal', dt, 'Off'), L.wantsDryTime('Normal', dt, '20 min'), L.wantsDryTime('Normal', dt, '')];
process.stdout.write(JSON.stringify(out));
"""


@pytest.fixture(scope="module")
def lib():
    if not Path(NODE).exists():
        pytest.skip("no node")
    run = subprocess.run([NODE, "-e", SCRIPT, str(PAGE)], capture_output=True, text=True, timeout=60)
    assert run.returncode == 0, run.stderr
    return json.loads(run.stdout)


def test_the_title_rows_line_leads_with_a_number(lib):
    assert lib["one"] == "<b>24 min</b> left · Done at 7:06 PM"
    assert lib["idle"] == "<b>Ready</b>"
    assert lib["leak"] == '<span class="bad">Water Leak</span>'
    assert lib["err"] == '<span class="bad">Needs Help</span>'
    assert lib["two"] == "<b>2 Machines</b> · Washer Done · Dryer 52 min left"
    assert lib["none"] == "None"
    assert lib["esc"] == "<b>Done</b> · a &amp; b"            # words from a machine are escaped


def test_what_a_machine_is_called(lib):
    assert lib["words"] == ["Ready", "Off", "Off", "Ready", "Drying", "Washing"]


def test_a_next_load_is_set_up_only_while_the_machine_waits_for_one(lib):
    # idle, done: yes; running, powered off, a leak, offline, or nothing to set or start: no
    assert lib["next"] == [True, True, False, False, False, False, False]


def test_the_cycle_keys_and_their_all_n(lib):
    # 24 cycles: seven keys and "All 24"; the cycle chosen is always among them; six cycles need no "All"
    assert lib["cells"] == [7, 24, True, 7, "c20", 6, 6, 0]


def test_the_weeks_bars(lib):
    empty, today, tall, fits, floor, dry = lib["bars"]
    assert empty is True and today is True and fits is True and floor is True and dry == 0
    assert abs(tall - 78) <= 1                               # the longest day fills the height (a point's rounding)
    assert lib["bars0"] is True


def test_the_steppers_and_the_times(lib):
    assert lib["steps"] == [0, 4, 24, 1, "20:00:00", "00:15:00", "23:40:00", "00:30:00", "7:30 PM", "12:05 AM", "12:00 PM", ""]


def test_the_cycle_line_and_the_dry_timer(lib):
    assert lib["line"] == ["Normal · Cold", "Cold · Normal Soil", ""]
    assert lib["drytime"] == [True, False, True, False]
