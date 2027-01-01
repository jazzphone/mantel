"""hk_core.walk_in and hk_core.holidays: when somebody walks into a screen's empty room, whose turn it is, and what each slide
says. A FICTIONAL house."""
import json
import shutil
import subprocess
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from hk_core import holidays as H
from hk_core import walk_in as W
from hk_core.house import Entity, State

A1, ZONE = "s0123456789ab", ZoneInfo("America/New_York")
NOW = datetime(2026, 12, 31, 7, 42, tzinfo=ZONE)
NODE = shutil.which("node") or "/opt/homebrew/bin/node"


def test_what_is_saved_is_checked_and_whole():
    got = W.setting({A1: {"on": True, "sensor": "binary_sensor.den_occupancy", "slides": ["energy", "weather"], "from": "7:05"}})[A1]
    assert got == {"on": True, "slides": ["weather", "energy"], "sensor": "binary_sensor.den_occupancy", "every": 15, "seconds": 15,
                   "from": "07:05", "to": "21:30"}
    assert W.setting({A1: {}})[A1] == W.DEFAULTS and W.setting({}) == {}
    sensor = {"sensor": "binary_sensor.den"}
    for bad, field in (({"on": True}, "sensor"), ({"on": True, "slides": [], **sensor}, "slides"), ({"slides": ["photos"]}, "slides"),
                       ({"every": 7}, "every"), ({"every": True}, "every"), ({"seconds": 90}, "seconds"), ({"from": "25:00"}, "from"),
                       ({"to": None}, "to"), ({"sensor": "light.den"}, "sensor"), ({"on": 1}, "on"), ({"stream": True}, "slides")):
        with pytest.raises(W.Invalid) as exc:
            W.setting({A1: bad})
        assert exc.value.args[0] == field, bad
    for bad in ([], {"den": {}}, {A1: None}, {f"s{i:012x}": {} for i in range(33)}):
        with pytest.raises(W.Invalid):
            W.setting(bad)


def test_somebody_walks_in_only_where_nobody_was():
    def walk(*steps):
        room = W.Room()
        return [room.seen(state, at) for at, state in steps]
    assert walk((0, "off"), (119, "on")) == [False, False]                            # not empty long enough
    assert walk((0, "off"), (60, "off"), (120, "on"), (121, "on"), (900, "on")) == [False, False, True, False, False]
    assert walk((0, "on"), (500, "off"), (505, "on"), (510, "off"), (700, "on")) == [False, False, False, False, True]
    # a sensor that went away says nothing of who is there: it starts over
    assert walk((0, "off"), (300, "unavailable"), (301, "on")) == [False] * 3 == walk((0, "off"), (300, None), (301, "on"))
    assert walk((0, "off"), (300, "unavailable"), (301, "off"), (302, "on")) == [False] * 4


def test_its_hours_and_whose_turn_it_is():
    def at(h, m=0, **one):
        return W.open_now({**W.DEFAULTS, **one}, NOW.replace(hour=h, minute=m))
    assert [at(7, 29), at(7, 30), at(21, 29), at(21, 30)] == [False, True, True, False]
    late = {"from": "18:00", "to": "01:00"}
    assert [at(17, **late), at(23, **late), at(0, 59, **late), at(1, **late)] == [False, True, True, False]
    assert at(3, **{"from": "00:00", "to": "00:00"})
    assert W.turn(W.SLIDES, None) == ["weather", "days", "energy"] and W.turn(W.SLIDES, "weather") == ["days", "energy", "weather"]
    # the house's turn: what any screen showed longest ago, never what this one showed last while there is another
    assert W.turn(W.SLIDES, None, ["weather"]) == ["days", "energy", "weather"]
    assert W.turn(W.SLIDES, "energy", ["energy", "weather", "days"]) == ["weather", "days", "energy"]
    assert W.turn(["weather", "energy"], "energy", ["energy", "days", "weather"]) == ["weather", "energy"]
    assert W.turn(["energy"], "energy", ["energy"]) == ["energy"]
    # somebody walking through six rooms, round and round: never the same slide twice running, in the house or in a room
    shown, last, seen = [], {}, []
    for room in [0, 1, 2, 3, 4, 5, 0, 2, 1, 1, 3, 0, 5, 4, 4, 2] * 3:
        got = W.turn(W.SLIDES, last.get(room), shown)[0]
        assert got != last.get(room) and (not seen or got != seen[-1]), (room, got)
        last[room], shown = got, [s for s in shown if s != got] + [got]
        seen.append(got)


class House:
    AREAS = {"den": "Den", "hall": "Hall"}

    def __init__(self, *rows):
        self.rows = {f"binary_sensor.{k}": (State(f"binary_sensor.{k}", "off", {"device_class": kind, "friendly_name": name}),
                                            Entity(f"binary_sensor.{k}", area_id=area, device_id=device, hidden=hidden))
                     for k, kind, name, area, device, hidden in rows}

    def states(self, domain=None):
        return [s for s, _e in self.rows.values()]

    def entity(self, eid):
        return self.rows[eid][1]

    def device(self, did):
        return None

    def area_name(self, area):
        return self.AREAS.get(area)


def test_a_screens_sensor_is_its_rooms():
    found = W.sensors(House(
        ("den_motion", "motion", "Den Motion", "den", "d1", False), ("den_fp2", "occupancy", "Den Corner", "den", "d2", False),
        ("occupancy_den", "occupancy", "Occupancy - Den", None, None, False), ("den_all", "occupancy", "Den", "den", None, True),
        ("garden", "occupancy", "Garden Occupancy", None, None, False), ("hall_motion", "motion", "Hall Motion", "hall", "d3", False),
        ("den_door", "door", "Den Door", "den", "d4", False)))
    assert [s["name"] for s in found] == ["Den Corner", "Den Motion", "Garden Occupancy", "Hall Motion", "Occupancy - Den"]
    # the house's own of several before one device's, occupancy before motion, and never another word's room
    assert W.suggested("Den HomeView", found) == "binary_sensor.occupancy_den"
    assert W.suggested("Den", [s for s in found if s["entity"] != "binary_sensor.occupancy_den"]) == "binary_sensor.den_fp2"
    assert W.suggested("Hall Apple HomeView", found) == "binary_sensor.hall_motion"
    assert W.suggested("Loft HomeView", found) is None is W.suggested("HomeView", found)


def hours(*conditions, start=8, temp=40, chance=None):
    return [{"datetime": NOW.replace(hour=0, minute=0) .__add__(timedelta(hours=start + i)).astimezone(ZoneInfo("UTC")).isoformat(),
             "condition": c, "temperature": temp + i, "precipitation_probability": chance} for i, c in enumerate(conditions)]


SUN = {"attributes": {"next_rising": "2027-01-01T12:27:00+00:00", "next_setting": "2026-12-31T21:55:00+00:00"}}
DAY = [{"datetime": "2026-12-31T05:00:00+00:00", "temperature": 58, "templow": 39}]


def sky(condition="partlycloudy", ahead=(), day=DAY, now=NOW, temp=46):
    return W.weather({"state": condition, "attributes": {"temperature": temp}}, day, ahead, SUN, now)


def test_the_weather():
    got = sky(ahead=hours(*["sunny"] * 7, *["rainy"] * 5))
    assert got == {"slide": "weather", "title": "Weather", "time": "7:42 AM", "temp": "46°", "sky": "part", "words": "Partly Cloudy",
                   "span": "High 58°, low 39°", "note": "Rain from 3 PM",
                   "hours": [{"at": "9 AM", "sky": "sun", "temp": "41°"}, {"at": "Noon", "sky": "sun", "temp": "44°"},
                             {"at": "3 PM", "sky": "rain", "temp": "47°"}, {"at": "6 PM", "sky": "rain", "temp": "50°"}]}
    # the night has a moon, by the sun's own times
    late = sky("sunny", hours(*["clear-night", "partlycloudy"] * 7, start=20), now=NOW.replace(hour=19, minute=0))
    assert (late["sky"], late["words"]) == ("moon", "Clear") and {h["sky"] for h in late["hours"]} <= {"moon", "partnight"}
    assert late["hours"][1]["at"] == "Midnight"
    # what falls now, and for how long; a slight chance is no rain
    assert sky("rainy", hours("rainy", "rainy", "cloudy"))["note"] == "Rain until 10 AM"
    assert sky("snowy", hours(*["snowy"] * 14))["note"] == "Snow all day"
    assert sky(ahead=hours("sunny", "rainy", chance=20))["note"] == "" != sky(ahead=hours("sunny", "rainy", chance=60))["note"]
    # warmer now than its high said; no forecast at all; no weather at all
    assert sky(temp=61)["span"] == "High 61°, low 39°"
    assert sky(day=[], temp=-3.6) == {**sky(day=[]), "temp": "-4°"} and sky(day=[])["span"] == "" and sky(day=[])["hours"] == []
    assert sky("unavailable") is None is W.weather(None, [], [], None, NOW) and sky(temp=None) is None


def days(rows=(), now=NOW, **house):
    return W.days(rows, house, now)


def test_the_days_until():
    trip = {"summary": "Beach Trip", "start": "2027-01-13", "end": "2027-01-17"}
    got = days([trip, {"summary": "Dentist", "start": "2027-01-05T09:00:00-05:00"}, {"summary": "Trash", "start": "2027-01-01"}],
               look={"saver": {"holiday_off": ["newyear"]}})
    assert got == {"slide": "days", "title": "Days Until", "time": "7:42 AM", "count": "13 days", "name": "Beach Trip",
                   "date": "Wednesday, January 13", "then": {"name": "Valentine’s Day", "count": "45 days"}}
    # the screens' own holidays, a birthday of the sky's, a date of your own
    got = days(sky={"birthdays": [{"name": "Emma", "month": 1, "day": 4}]},
               look={"saver": {"holiday_own": [{"name": "Move-In Day", "month": 1, "day": 20, "year": 2027}]}})
    assert (got["name"], got["count"]) == ("New Year’s Day", "Tomorrow") and got["then"] == {"name": "Emma’s Birthday", "count": "4 days"}
    assert days(now=NOW + timedelta(days=1))["count"] == "Today"
    # the same day said twice is once; a meal or a chore, or one kept off the Calendar page, is not something to look forward to
    twice = days([{"summary": "Valentine's Day 💌", "start": "2027-02-14"}, {"summary": "Valentine’s Day", "start": "2027-02-14"},
                  {"summary": "Dinner: Tacos", "start": "2027-01-09"}], calendar={"meal_words": ["dinner"]},
                 look={"saver": {"holiday_off": ["newyear", "easter"]}})
    assert twice["name"] == "Valentine’s Day"
    # Countdowns' words, when the house has some: theirs alone, timed ones too
    words = {"countdowns": {"words": ["vacation"], "days": 30}}
    got = days([trip, {"summary": "Vacation!", "start": "2027-01-08T10:00:00-05:00"}], calendar=words,
               look={"saver": {"holiday_off": list(H.BUILT_IN)}})
    assert got["name"] == "Vacation!" and got["count"] == "8 days" and got["then"] is None
    assert days(look={"saver": {"holiday_off": list(H.BUILT_IN)}}) is None
    assert W.window(NOW, words)[1].date() == date(2027, 1, 31) and W.window(NOW, {})[0].hour == 0


def ring(key="energy", value=41.0, usual=50.0, by_now=1.0, unit="kWh", name="Energy"):
    return {"key": key, "name": name, "value": value, "usual": usual, "by_now": by_now, "unit": unit}


def test_the_energy():
    got = W.energy([ring(), ring("cost", 5.741, 4.0, 0.9, "", "Cost"), ring("gas", 2.14, 0, None, "therms", "Gas")], "86.4", NOW)
    assert [(r["amount"], r["unit"], round(r["share"], 2)) for r in got["rings"]] == [("41", "kWh", 0.82), ("$5.74", "", 1.44), ("2.1", "therms", 0)]
    assert (got["note"], got["tone"], got["line"]) == ("18% less than usual", "less", "House battery 86%")
    assert W.energy([ring(value=60)], None, NOW)["note"] == "20% more than usual"
    assert W.energy([ring(value=25, by_now=0.5)], None, NOW)["note"] == "About the usual"
    # too early in the day to say; nothing used yet, or no rings: no slide
    assert W.energy([ring(value=2, by_now=0.05)], "unavailable", NOW)["note"] == "" == W.energy([ring()], "unavailable", NOW)["line"]
    assert W.energy([ring(value=0)], None, NOW) is None is W.energy([], None, NOW)


@pytest.mark.skipif(not Path(NODE).exists(), reason="no node")
def test_the_holidays_fall_when_the_screens_say():
    """web/hk/modules/hk-holidays.js is the screens' calendar: the same dates, from the first of every month for 12 years."""
    opts = {"off": ["mothers"], "own": [{"name": "Move-In Day", "month": 9, "day": 3}, {"name": "Trip", "month": 6, "day": 2, "year": 2029}],
            "birthdays": [{"name": "Emma", "month": 2, "day": 29}, {"name": "", "month": 1, "day": 1}]}
    script = f"""globalThis.window = globalThis; require({json.dumps(str(Path(__file__).parents[1] / 'web/hk/modules/hk-holidays.js'))});
    const out = {{}}; for (let y = 2026; y < 2038; y++) for (let m = 1; m <= 12; m++)
      out[y + '-' + m] = window.hkHolidays.list({{ y: y, m: m, d: 1 }}, {json.dumps(opts)}).map((h) => [h.name, h.short, h.days]);
    console.log(JSON.stringify(out));"""
    done = subprocess.run([NODE, "-e", script], capture_output=True, text=True, timeout=30)
    assert done.returncode == 0, done.stderr
    for key, theirs in json.loads(done.stdout).items():
        y, m = map(int, key.split("-"))
        ours = [[h["name"], h["short"], h["days"]] for h in H.coming(date(y, m, 1), **opts)]
        assert sorted(ours) == sorted(theirs) and [h[2] for h in ours] == [h[2] for h in theirs], key
