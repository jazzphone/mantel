"""Runs from a power sensor (hk_core/power_runs.py, phase 39): a real dishwasher's two weeks of watts read to its runs, their
phases and the usual run; a blip is no run, a door opened mid-cycle is a pause, a run rides over a sensor's moment away."""
import json
from pathlib import Path

import pytest

from hk_core import power_runs as P

SAMPLES = json.loads((Path(__file__).parent / "fixtures" / "dishwasher_watts.json").read_text())["samples"]
END = SAMPLES[-1][0] + 3600


@pytest.fixture(scope="module")
def found():
    return P.replay(SAMPLES, until=END)[1]


def before(t):
    return [s for s in SAMPLES if s[0] < t]


def test_two_weeks_are_twelve_runs_and_the_blips_are_none(found):
    assert len(found) == 12
    mins = [(r["end"] - r["start"]) / 60 for r in found]
    assert all(66 <= m <= 89 for m in mins), mins
    assert all(0.55 <= r["kwh"] <= 0.75 for r in found)
    assert sorted(r["heats"] for r in found)[1:] == [4] * 11          # (one ran its two middle heats together)


def test_each_runs_phases_add_up_to_its_length_and_drying_follows_the_last_heat(found):
    for r in found:
        assert sum(r["phases"].values()) == pytest.approx(r["end"] - r["start"], abs=2)
    learned = found[4:]                                                  # (drying needs the usual heat count: three runs)
    assert all(300 <= r["phases"]["drying"] <= 420 for r in learned)
    assert all(len(r["trace"]) == pytest.approx((r["end"] - r["start"]) / 60, abs=1) for r in found)
    assert found[-1]["trace"][-1][1] == "drying" and any(p == "heating" and w > 800 for w, p in found[-1]["trace"])


def test_the_dips_before_a_heat_are_the_water_filling(found):
    # (2026-11-28's run: the meter saw a fill in the 18-20 W dips before the first and the last heat)
    assert all(r["phases"]["filling"] > 0 for r in found)
    assert all(r["phases"]["filling"] < 10 * 60 for r in found)            # (about 5 min a run: four or five fills)
    last = found[-1]
    fill = next(t for t, v in SAMPLES if last["start"] < t and v is not None and P.FILL <= v < P.ON)
    w, _ = P.replay(before(fill + 5), until=fill + 5)
    assert w.state(fill + 5)["phase"] == "filling"


def test_the_usual_run_is_the_median_of_the_last_ten(found):
    u = P.usual(found)
    assert u["minutes"] == 71 and u["heats"] == 4 and 0.6 <= u["kwh"] <= 0.7
    assert P.usual(found[:2]) is None


def test_while_it_runs_its_phase_time_left_and_finish(found):
    last = found[-1]
    w, _ = P.replay(before(last["start"] + 120), until=last["start"] + 120)
    st = w.state(last["start"] + 120)
    assert st["state"] == "running" and st["phase"] == "washing" and st["start"] == last["start"]
    assert st["ends"] == last["start"] + st["usual"]["seconds"] and st["left"] == pytest.approx(st["usual"]["seconds"] - 120)
    heat = next(t for t, v in SAMPLES if t > last["start"] and (v or 0) > 800)
    w, _ = P.replay(before(heat + 30), until=heat + 30)
    assert w.state(heat + 30)["phase"] == "heating"
    w, _ = P.replay(before(last["end"] - 60), until=last["end"] - 60)
    assert w.state(last["end"] - 60)["phase"] == "drying"


def test_a_lone_blip_is_no_run():
    w = P.Watch()
    w.feed(0, 0)
    w.feed(100, 346)
    w.feed(116, 0)
    assert w.tick(1000) == [] and w.run is None and w.state(1000)["state"] == "off"


def test_a_run_starts_from_its_first_sample_over():
    w = P.Watch()
    w.feed(0, 0)
    w.feed(100, 52)
    assert w.run is None
    w.tick(150)
    assert w.run is not None and w.state(150)["start"] == 100


def test_a_door_opened_mid_cycle_is_a_pause_and_the_same_run_goes_on(found):
    last = found[-1]
    cut, back = last["start"] + 20 * 60, last["start"] + 32 * 60     # twelve minutes with the door open
    samples = [s for s in SAMPLES if s[0] < cut] + [[cut, 0]] + [s for s in SAMPLES if s[0] >= back]
    w, _ = P.replay([s for s in samples if s[0] < cut + 9 * 60], until=cut + 9 * 60)
    assert w.state(cut + 9 * 60)["state"] == "paused"
    w, got = P.replay(samples, until=END)
    assert got[-1]["start"] == last["start"] and got[-1]["end"] == last["end"]


def test_a_pause_that_never_ends_is_done_when_the_watts_fell(found):
    last = found[-1]
    cut = last["start"] + 20 * 60
    samples = [s for s in SAMPLES if s[0] < cut] + [[cut, 0]]
    w, got = P.replay(samples, until=cut + P.QUIET + P.PAUSE_HOLD - 10)
    assert len(got) == 11 and w.state(cut + 1400)["state"] == "paused"
    assert w.tick(cut + P.QUIET + P.PAUSE_HOLD)[0]["end"] == cut


def test_unavailable_rides_inside_a_run_and_is_offline_when_off():
    w = P.Watch()
    w.feed(0, 0)
    w.feed(10, 60)
    w.feed(70, 60)
    w.feed(100, None)
    assert w.tick(1000) == [] and w.state(1000)["state"] == "running"
    v = P.Watch()
    v.feed(0, 0)
    v.feed(10, "unavailable")
    assert v.state(20)["state"] == "offline"


def test_a_run_under_three_minutes_is_none():
    w = P.Watch()
    w.feed(0, 60)
    w.feed(60, 60)
    w.feed(120, 0)
    assert w.tick(1000) == [] and w.history == []


def test_kept_as_plain_data_mid_run(found):
    last = found[-1]
    w, _ = P.replay(before(last["start"] + 30 * 60), runs=found[:-1])
    again = P.Watch.from_dict(json.loads(json.dumps(w.to_dict())))
    got = [r for t, v in SAMPLES if t >= last["start"] + 30 * 60 for r in again.feed(t, v)] + again.tick(END)
    assert [r["start"] for r in got] == [last["start"]] and got[0]["kwh"] == last["kwh"]
