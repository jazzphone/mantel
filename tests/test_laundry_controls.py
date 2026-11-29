"""A machine's controls (phase 37, docs/phase37/PLAN.md): hk_core/laundry.py CONTROLS and the rules around them.

Found on the machine's device by each role's domain and words, or picked by hand; a select of codes or of one option is no choice;
settings change only while the machine waits for a load, the live ones (power, drum light, wrinkle prevent) any time; Start only
where the machine says a start from away is allowed. The page keeps a copy of the table (hk-laundry.js, CONTROLS-BEGIN / -END)."""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from hk_core import laundry as LA

ROOT = Path(__file__).resolve().parents[1]
JS = ROOT / "web/hk/modules/hk-laundry.js"

# A fictional SmartThings-style washer-dryer: its own cycle select says codes, a helper the person made says words.
DEV = "dev_combo"
ENTRIES = {e: {"device_id": DEV} for e in (
    "sensor.combo_machine_state", "sensor.combo_job_state", "switch.combo_power", "button.combo_start", "button.combo_start_diagnosis",
    "button.combo_pause", "button.combo_stop", "select.combo_cycle", "select.combo_wash_temperature", "select.combo_spin_speed",
    "select.combo_dry_level", "select.combo_dry_time", "select.combo_soil_level", "switch.combo_extra_rinse", "switch.combo_bubble_soak",
    "switch.combo_wrinkle_prevent", "switch.combo_auto_detergent", "switch.combo_auto_softener", "light.combo_drum_light",
    "number.combo_delay_start", "time.combo_finish_by", "binary_sensor.combo_smart_control")}
ENTRIES["select.combo_cycle_name"] = {"device_id": None}


def sel(*opts):
    return {"s": opts[0], "a": {"options": list(opts)}}


STATES = {
    "sensor.combo_machine_state": {"s": "stop"},
    "switch.combo_power": {"s": "on"},
    "binary_sensor.combo_smart_control": {"s": "on"},
    "select.combo_cycle": sel("ad", "a8", "5b", "Normal Cold"),
    "select.combo_cycle_name": sel("AI OptiWash+Dry", "Normal", "Towels"),
    "select.combo_wash_temperature": sel("tap_cold", "cold", "warm", "hot"),
    "select.combo_spin_speed": sel("rinse_hold", "no_spin", "extra_low", "low", "medium", "high", "extra_high"),
    "select.combo_dry_level": sel("none", "damp", "less", "normal", "more"),
    "select.combo_dry_time": sel("00:00:00", "00:20:00", "01:30:00", "02:00:00"),
    "select.combo_soil_level": sel("normal"),
    "switch.combo_wrinkle_prevent": {"s": "off"}, "light.combo_drum_light": {"s": "off"}, "switch.combo_extra_rinse": {"s": "off"},
    "switch.combo_bubble_soak": {"s": "off"}, "switch.combo_auto_detergent": {"s": "on"}, "switch.combo_auto_softener": {"s": "on"},
    "number.combo_delay_start": {"s": "0.0"}, "time.combo_finish_by": {"s": "unknown"}, "button.combo_start": {"s": "unknown"},
    "button.combo_pause": {"s": "unknown"}, "button.combo_stop": {"s": "unknown"},
}
M = {"id": "combo", "name": "Washer & Dryer", "kind": "combo", "status": "sensor.combo_machine_state", "phase": "sensor.combo_job_state"}


def test_the_page_has_the_same_controls_table():
    body = JS.read_text().split("// CONTROLS-BEGIN", 1)[1].split("// CONTROLS-END", 1)[0]
    t = json.loads(body.split("=", 1)[1].rsplit(";", 1)[0])
    assert t["CONTROLS"] == {k: [list(d), rx] for k, (d, rx) in LA.CONTROLS.items()}
    assert t["LIVE"] == list(LA.LIVE) and t["OPTIONS"] == list(LA.OPTIONS) and t["NAMES"] == LA.CONTROL_NAMES


def test_controls_are_found_on_the_machines_device():
    c = LA.controls_found(M, ENTRIES, STATES)
    assert c["on_off"] == "switch.combo_power" and c["start"] == "button.combo_start"      # never the diagnosis key
    assert c["temperature"] == "select.combo_wash_temperature" and c["spin"] == "select.combo_spin_speed"
    assert c["dry_level"] == "select.combo_dry_level" and c["dry_time"] == "select.combo_dry_time"
    assert c["soak"] == "switch.combo_bubble_soak" and c["wrinkle"] == "switch.combo_wrinkle_prevent"
    assert c["light"] == "light.combo_drum_light" and c["delay"] == "number.combo_delay_start"
    assert c["finish_by"] == "time.combo_finish_by" and c["smart"] == "binary_sensor.combo_smart_control"
    assert "cycle" not in c                                  # its own select says codes: nothing to choose from
    assert "soil" not in str(c)                              # one option is no choice


def test_a_picked_control_wins():
    c = LA.controls_found({**M, "cycle": "select.combo_cycle_name"}, ENTRIES, STATES)
    assert c["cycle"] == "select.combo_cycle_name"
    saved = LA.machine({**M, "cycle": "select.combo_cycle_name", "light": "light.combo_drum_light"})
    assert saved["cycle"] == "select.combo_cycle_name"
    with pytest.raises(LA.Invalid):
        LA.machine({**M, "cycle": "switch.combo_power"})     # a cycle is a select


@pytest.mark.parametrize("raw,want", [
    ("extra_high", "Extra High"), ("tap_cold", "Tap Cold"), ("00:20:00", "20 min"), ("01:30:00", "1 h 30 min"), ("02:00:00", "2 h"),
    ("00:00:00", "Off"), ("ad", None), ("5b", None), ("AI OptiWash+Dry", "AI OptiWash+Dry"), ("Normal Cold", "Normal Cold"), ("", None),
])
def test_an_option_in_words(raw, want):
    assert LA.choice_word(raw) == want


def test_choices():
    assert LA.choices(STATES["select.combo_wash_temperature"])[1] == ("cold", "Cold")
    assert LA.choices(STATES["select.combo_cycle"]) == []
    assert LA.choices(STATES["select.combo_soil_level"]) == []
    assert LA.choices(None) == []


def test_settings_wait_for_a_ready_machine():
    assert LA.settable("off") and LA.settable("done")
    assert not any(LA.settable(s) for s in LA.RUNNING)
    assert LA.allowed("wrinkle", "drying") and LA.allowed("on_off", "washing") and LA.allowed("light", "spinning")
    assert not LA.allowed("temperature", "washing") and LA.allowed("temperature", "off")
    assert not LA.allowed("smart", "off")


def test_start_only_where_the_machine_allows_it():
    c = LA.controls_found(M, ENTRIES, STATES)
    assert LA.may_start(c, "off", STATES)
    assert not LA.may_start(c, "washing", STATES)
    assert not LA.may_start(c, "off", {**STATES, "binary_sensor.combo_smart_control": {"s": "off"}})
    assert not LA.may_start(c, "off", {**STATES, "switch.combo_power": {"s": "off"}})
    assert not LA.may_start({k: v for k, v in c.items() if k != "smart"}, "off", STATES)   # no word from the machine: no key


def test_a_control_becomes_one_call():
    c = LA.controls_found({**M, "cycle": "select.combo_cycle_name"}, ENTRIES, STATES)
    assert LA.control_call(c, "on_off", False) == ("switch", "turn_off", {"entity_id": "switch.combo_power"})
    assert LA.control_call(c, "light", True) == ("light", "turn_on", {"entity_id": "light.combo_drum_light"})
    assert LA.control_call(c, "start", None) == ("button", "press", {"entity_id": "button.combo_start"})
    assert LA.control_call(c, "cycle", "Towels") == ("select", "select_option", {"entity_id": "select.combo_cycle_name", "option": "Towels"})
    assert LA.control_call(c, "delay", 2) == ("number", "set_value", {"entity_id": "number.combo_delay_start", "value": 2.0})
    assert LA.control_call(c, "finish_by", "18:30") == ("time", "set_value", {"entity_id": "time.combo_finish_by", "time": "18:30"})
    assert LA.control_call(c, "on_off", "yes") is None
    assert LA.control_call(c, "delay", 99) is None
    assert LA.control_call(c, "smart", True) is None         # the machine's own switch, never ours
    assert LA.control_call(c, "nope", True) is None


# ------------------------------------------------------------ the page reads the same (node runs hk-laundry.js on the same house)
NODE = shutil.which("node") or "/opt/homebrew/bin/node"


@pytest.mark.skipif(not Path(NODE).exists(), reason="no node")
def test_the_page_finds_and_reads_the_controls_as_python_does():
    def js_state(st):
        return {"state": st["s"], "attributes": st.get("a") or {}}
    client = {"states": {k: js_state(v) for k, v in STATES.items()},
              "entities": {k: {"entity_id": k, **v} for k, v in ENTRIES.items()}}
    words = ["extra_high", "tap_cold", "00:20:00", "01:30:00", "00:00:00", "ad", "AI OptiWash+Dry", "Normal Cold", ""]
    script = f"""
      globalThis.window = globalThis; require({json.dumps(str(JS))});
      const L = globalThis.hkLaundry, c = {json.dumps(client)}, m = {json.dumps(M)};
      const ctl = L.controlsOf(c, m), p = L.panel(c, m, {{state: 'off', kind: 'combo'}});
      const run = L.panel(c, m, {{state: 'drying', kind: 'combo'}});
      console.log(JSON.stringify({{ctl, words: {json.dumps(words)}.map(L.choiceWord), start: p.start, locked: [p.locked, run.locked],
        settings: p.settings.map(r => r.role), options: p.options.map(r => [r.role, r.can]), runCan: run.settings.map(r => r.can),
        live: run.live.map(r => [r.role, r.can]), power: p.power && p.power.on,
        call: L.controlCall(ctl, 'temperature', 'warm')}}));
    """
    out = json.loads(subprocess.run([NODE, "-e", script], capture_output=True, text=True, check=True).stdout)
    assert out["ctl"] == LA.controls_found(M, ENTRIES, STATES)
    assert out["words"] == [LA.choice_word(w) for w in words]
    assert out["start"] == {"id": "button.combo_start", "ok": True, "why": None}
    assert out["locked"] == [False, True]
    assert out["settings"] == ["temperature", "spin", "dry_level", "dry_time"]   # the cycle's own select says codes
    assert [r for r, _ in out["options"]] == list(LA.OPTIONS) and all(can for _, can in out["options"])
    assert not any(out["runCan"])
    assert out["live"] == [["wrinkle", True], ["light", True]] and out["power"] is True
    assert out["call"] == ["select", "select_option", {"entity_id": "select.combo_wash_temperature", "option": "warm"}]


def test_the_apps_panel():
    p = LA.panel(M, ENTRIES, STATES, "off")
    assert p["power"]["on"] is True and p["start"] == {"entity": "button.combo_start", "ok": True, "why": None} and not p["locked"]
    assert [r["role"] for r in p["settings"]] == ["temperature", "spin", "dry_level", "dry_time"]
    t = p["settings"][0]
    assert t["value"] == "tap_cold" and t["word"] == "Tap Cold" and t["choices"][1] == ["cold", "Cold"] and t["can"]
    assert [r["role"] for r in p["live"]] == ["wrinkle", "light"] and [r["role"] for r in p["when"]] == ["delay", "finish_by"]
    run = LA.panel(M, ENTRIES, STATES, "drying")
    assert run["locked"] and run["start"]["ok"] is False and run["start"]["why"] is None
    assert not any(r["can"] for r in run["settings"] + run["options"] if r["role"] != "wrinkle") and all(r["can"] for r in run["live"])
    off = LA.panel(M, ENTRIES, {**STATES, "binary_sensor.combo_smart_control": {"s": "off"}}, "off")
    assert off["start"]["why"] == "Turn on Smart Control at the washer to start it here."
    dark = LA.panel(M, ENTRIES, {**STATES, "switch.combo_power": {"s": "off"}}, "off")
    assert dark["start"]["why"] == "Turn the washer on first."


def test_pause_and_stop_for_the_apps():
    p = LA.panel(M, ENTRIES, STATES, "drying")
    assert p["pause"] == {"entity": "button.combo_pause", "service": "button.press"}
    assert p["stop"] == {"entity": "button.combo_stop", "service": "button.press"} and p["resume"] is None and p["why"] is None
    sel_dev = {"select.w_machine_state": {"device_id": "w"}}
    st = {"select.w_machine_state": {"s": "run", "a": {"options": ["Run", "Pause", "Stop"]}}, "switch.w_remote": {"s": "off"}}
    h = LA.stops({"status": "select.w_machine_state", "remote": "switch.w_remote", "name": "Washer"}, sel_dev, st)
    assert h["pause"] == {"entity": "select.w_machine_state", "service": "select.select_option", "option": "Pause"}
    assert h["resume"]["option"] == "Run" and h["stop"]["option"] == "Stop"
    assert h["why"] == "Turn on Remote Control on the washer to pause or stop it here."


def test_a_dryers_timer_is_a_timed_cycles():
    states = {**STATES, "select.combo_cycle_name": sel("AI OptiWash+Dry", "Time Dry", "Towels")}
    m = {**M, "cycle": "select.combo_cycle_name"}
    assert "dry_time" not in [r["role"] for r in LA.panel(m, ENTRIES, states, "off")["settings"]]
    timed = {**states, "select.combo_cycle_name": {"s": "Time Dry", "a": {"options": ["AI OptiWash+Dry", "Time Dry", "Towels"]}}}
    assert "dry_time" in [r["role"] for r in LA.panel(m, ENTRIES, timed, "off")["settings"]]
    set_ = {**states, "select.combo_dry_time": {"s": "00:40:00", "a": {"options": ["00:00:00", "00:40:00"]}}}
    assert "dry_time" in [r["role"] for r in LA.panel(m, ENTRIES, set_, "off")["settings"]]
