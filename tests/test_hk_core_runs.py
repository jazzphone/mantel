"""hk_core.runs: a machine's loads and a vacuum's cleanings from a state's history, and each day's minutes. Fictional."""
from __future__ import annotations

from datetime import datetime, timezone

from hk_core import runs as R

UTC = timezone.utc
NOW = datetime(2026, 11, 29, 18, 0, tzinfo=UTC).timestamp()
H = 3600.0


def test_changes_read_every_shape_of_history_row():
    rows = [{"s": "on", "lu": 20.0}, {"state": "off", "last_changed": "1970-01-01T00:00:10+00:00"}, {"s": 3}, "x"]
    assert R.changes(rows) == [(10.0, "off"), (20.0, "on")]


def test_a_vacuums_runs_keep_short_pauses_inside_and_drop_blips():
    h = [(NOW - 5 * H, "docked"), (NOW - 4 * H, "cleaning"), (NOW - 3.5 * H, "paused"), (NOW - 3.5 * H + 120, "cleaning"),
         (NOW - 3 * H, "returning"), (NOW - 2.9 * H, "docked"), (NOW - 2 * H, "cleaning"), (NOW - 2 * H + 60, "docked")]
    runs = R.vacuum_runs(h, NOW)
    assert len(runs) == 1                                   # the minute-long one is no run
    r = runs[0]
    assert (r["minutes"], r["finished"], r["running"]) == (60, True, False)
    days = R.days(runs, NOW, UTC)
    assert days[-1] == {"day": "2026-11-29", "name": "Today", "count": 1, "minutes": 60} and len(days) == 7


def test_a_washers_loads_split_washing_from_drying_and_read_the_cycle_and_energy():
    m = {"id": "w", "kind": "washer", "status": "sensor.washer_status", "power": "sensor.washer_power"}
    h = {"sensor.washer_status": [(NOW - 3 * H, "off"), (NOW - 2 * H, "washing"), (NOW - 1.5 * H, "drying"),
                                  (NOW - 1 * H, "done")],
         "select.washer_cycle": [(NOW - 5 * H, "normal")]}
    power = [(NOW - 2 * H, "500"), (NOW - 1 * H, "0")]
    loads = R.laundry_loads({**m, "cycle": "select.washer_cycle"}, h, NOW, power)
    assert len(loads) == 1
    load = loads[0]
    assert (load["minutes"], load["wash"], load["dry"], load["cycle"], load["kwh"]) == (60, 30, 30, "Normal", 0.5)
    days = R.days(loads, NOW, UTC, parts=("wash", "dry"))
    assert (days[-1]["wash"], days[-1]["dry"], days[-1]["count"]) == (30, 30, 1)


def test_a_load_still_running_says_so():
    m = {"id": "d", "kind": "dryer", "status": "sensor.dryer_status"}
    h = {"sensor.dryer_status": [(NOW - H, "running")]}
    load = R.laundry_loads(m, h, NOW)[0]
    assert load["running"] and load["dry"] == 60 and load["wash"] == 0 and load["kwh"] is None
