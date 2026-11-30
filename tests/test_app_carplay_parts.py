"""What the CarPlay app's pages still lacked (2026-11-30: apps/app_parts.py, the cameras' keys in app_watch.py, and
hk_core.device_parts, flowprint and energy.periods): the Energy page's This Week and This Month, the Water page's
Flowprint fixtures, Device Care's low batteries, a camera's own light and lock. Fictional house."""
from __future__ import annotations

from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from test_app_auth import sign_in_app

from hk_core import device_parts as DP
from hk_core import flowprint as FP
from hk_core.energy import periods as EP

L = 3.785411784   # liters in a gallon

HOUSE = {
    "camera.porch": {"s": "idle", "a": {"friendly_name": "Porch"}, "lc": 1.0, "lu": 1.0},
    "light.porch_floodlight": {"s": "off", "a": {"friendly_name": "Porch Floodlight"}, "lc": 1.0, "lu": 1.0},
    "lock.porch_gate": {"s": "locked", "a": {"friendly_name": "Porch Gate"}, "lc": 1.0, "lu": 1.0},
    "switch.porch_chime": {"s": "on", "a": {"friendly_name": "Porch Chime"}, "lc": 1.0, "lu": 1.0},
    "binary_sensor.side_door": {"s": "off", "a": {"friendly_name": "Side Door", "device_class": "door"}, "lc": 1.0, "lu": 1.0},
    "sensor.side_door_battery": {"s": "12", "a": {"device_class": "battery", "unit_of_measurement": "%"}, "lc": 1.0, "lu": 1.0},
    "binary_sensor.sink_leak": {"s": "off", "a": {"friendly_name": "Sink Leak", "device_class": "moisture"}, "lc": 1.0, "lu": 1.0},
    "sensor.sink_leak_battery": {"s": "64", "a": {"device_class": "battery"}, "lc": 1.0, "lu": 1.0},
    "sensor.water_today": {"s": "40.0", "lc": 1.0, "lu": 1.0, "a": {
        "unit_of_measurement": "gal", "usual_day_liters": 50 * L,
        "hours": [{"shower": 10 * L}, {"toilet": 1.6 * L, "faucet": 0.4 * L}] + [{}] * 22,
        "fixtures": [{"fixture_id": "f2", "name": "Hall Toilet", "kind": "toilet", "liters": 1.6 * L, "uses": 1},
                     {"fixture_id": "f1", "name": "Upstairs Shower", "kind": "shower", "liters": 10 * L, "uses": 1},
                     {"fixture_id": None, "name": "Other", "kind": "other", "liters": 0.4 * L, "uses": 2}]}},
    "sensor.upstairs_shower_water_today": {"s": "10.0", "lc": 1.0, "lu": 1.0, "a": {
        "unit_of_measurement": "gal", "fixture_id": "f1", "kind": "shower", "room": "Upstairs", "uses_today": 1,
        "week": [8 * L, 9 * L, 0, 12 * L, 10 * L, 7 * L, 10 * L, 99], "usual": {"liters": 9 * L, "duration_s": 480, "hot": "hot"},
        "recent": [{"start": "2026-11-30T07:02:00", "duration_s": 600, "liters": 10 * L}]}},
    "sensor.hall_toilet_water_today": {"s": "1.6", "lc": 1.0, "lu": 1.0, "a": {
        "unit_of_measurement": "gal", "fixture_id": "f2", "kind": "toilet", "room": "Hall"}},
    "sensor.other_water_today": {"s": "0.4", "a": {"unit_of_measurement": "gal"}, "lc": 1.0, "lu": 1.0},
    "sensor.water_to_review": {"s": "3", "a": {"not_found": [{"room": "Hall", "kind": "faucet"}]}, "lc": 1.0, "lu": 1.0},
    "select.water_running_now": {"s": "Not sure", "a": {"running": True, "since": "2026-11-30T09:40:00"}, "lc": 1.0, "lu": 1.0},
}
DEVICES = [{"id": "fp", "name": "Flowprint"}, {"id": "fx1", "name": "Upstairs Shower", "via_device_id": "fp"},
           {"id": "fx2", "name": "Hall Toilet", "name_by_user": "Hall Bath Toilet", "via_device_id": "fp"},
           {"id": "cam", "name": "Porch Camera"}, {"id": "door", "name": "Side Door Sensor"}, {"id": "leak", "name": "Sink Leak"}]
ENTITIES = [
    {"entity_id": "camera.porch", "platform": "unifiprotect", "device_id": "cam"},
    {"entity_id": "light.porch_floodlight", "platform": "unifiprotect", "device_id": "cam"},
    {"entity_id": "lock.porch_gate", "platform": "unifiprotect", "device_id": "cam"},
    {"entity_id": "switch.porch_chime", "platform": "unifiprotect", "device_id": "cam"},
    {"entity_id": "binary_sensor.side_door", "platform": "zha", "device_id": "door"},
    {"entity_id": "sensor.side_door_battery", "platform": "zha", "device_id": "door", "entity_category": "diagnostic"},
    {"entity_id": "binary_sensor.sink_leak", "platform": "zha", "device_id": "leak"},
    {"entity_id": "sensor.sink_leak_battery", "platform": "zha", "device_id": "leak"},
    {"entity_id": "sensor.water_today", "platform": "flowprint", "device_id": "fp", "translation_key": "water_today"},
    {"entity_id": "sensor.upstairs_shower_water_today", "platform": "flowprint", "device_id": "fx1", "translation_key": "water_today"},
    {"entity_id": "sensor.hall_toilet_water_today", "platform": "flowprint", "device_id": "fx2", "translation_key": "water_today"},
    {"entity_id": "sensor.other_water_today", "platform": "flowprint", "device_id": "fp", "translation_key": "other_water_today"},
    {"entity_id": "sensor.water_to_review", "platform": "flowprint", "device_id": "fp", "translation_key": "to_review"},
    {"entity_id": "select.water_running_now", "platform": "flowprint", "device_id": "fp", "translation_key": "running_now"},
]


async def house(m):
    m.app["hub"].store.states.update(HOUSE)
    m.app["hub"].registry.load([], DEVICES, ENTITIES)
    phone, _ = await sign_in_app(m)
    m.forget_cookies()
    return phone


# ------------------------------------------------------------------------------------------------ hk_core, plainly
def test_a_cameras_keys_are_its_own_light_then_its_lock():
    entries = {e["entity_id"]: e for e in ENTITIES}
    by = DP.by_device(entries)
    assert DP.camera_keys("camera.porch", entries, by) == [{"entity_id": "light.porch_floodlight", "kind": "light"},
                                                           {"entity_id": "lock.porch_gate", "kind": "lock"}]
    entries["light.porch_floodlight"] = {**entries["light.porch_floodlight"], "hidden_by": "user"}
    assert [k["kind"] for k in DP.camera_keys("camera.porch", entries, by)] == ["lock"]   # a hidden light is no key
    assert DP.camera_keys("camera.nowhere", entries, by) == []


def test_device_care_finds_the_batteries_on_the_watched_devices_lowest_first():
    entries = {e["entity_id"]: e for e in ENTITIES}
    found = DP.batteries(["binary_sensor.side_door", "binary_sensor.sink_leak"], entries, DP.by_device(entries), HOUSE)
    assert found == {"sensor.side_door_battery": "binary_sensor.side_door", "sensor.sink_leak_battery": "binary_sensor.sink_leak"}
    assert DP.low_batteries(found, HOUSE, 20) == [{"entity_id": "sensor.side_door_battery", "of": "binary_sensor.side_door", "level": 12}]
    assert [x["level"] for x in DP.low_batteries(found, HOUSE, 70)] == [12, 64]
    assert DP.low_level({"security": {"low_battery": 35}}) == 35 and DP.low_level({"security": {"low_battery": True}}) == 20


def test_the_week_and_the_month_sum_the_houses_own_days():
    tz = ZoneInfo("America/Chicago")
    now = datetime(2026, 11, 25, 15, 0, tzinfo=tz).timestamp()            # a Wednesday afternoon
    week = EP.days_of("week", now, tz, 0)
    assert (week[0].isoformat(), week[-1].isoformat()) == ("2026-11-22", "2026-11-28")
    assert EP.days_of("week", now, tz, 1)[0].isoformat() == "2026-11-23"   # a Monday-first calendar
    assert len(EP.days_of("month", now, tz)) == 30
    # 2 kWh at 9 AM every day for three weeks: a usual day is 2 kWh, and today (Wednesday) has its 2 already
    rows = {"sensor.grid": [{"start": datetime(2026, 11, d, 9, tzinfo=tz).timestamp(), "change": 2.0} for d in range(4, 26)]}
    got = EP.period("week", {"energy": ["sensor.grid"]}, rows, now, tz, lambda r: r["start"])
    assert got["name"] == "This Week" and [d["values"] for d in got["days"]][3:5] == [{"energy": 2.0}, None]
    assert got["days"][3]["today"] is True
    r = got["rings"][0]
    assert (r["key"], r["value"], r["usual"], r["unit"]) == ("energy", 8.0, 14.0, "kWh")
    assert r["heading"] == round(8.0 + 2.0 * (7 - 3 - 15 / 24), 3) and r["by_now"] == round((3 + 15 / 24) / 7, 4)
    month = EP.period("month", {"energy": ["sensor.grid"]}, rows, now, tz, lambda r: r["start"])
    assert month["name"] == "November" and month["rings"][0]["value"] == 44.0
    assert EP.since("month", now, tz) == datetime(2026, 11, 1, tzinfo=tz).timestamp()
    assert EP.since("week", now, tz) == datetime(2026, 11, 11, tzinfo=tz).timestamp()     # DAYS before today


def test_flowprint_is_found_and_read_in_the_houses_unit():
    entries = {e["entity_id"]: e for e in ENTITIES}
    devices = {d["id"]: d for d in DEVICES}
    found = FP.find(entries, devices)
    assert found["main"] == "sensor.water_today" and found["other"] == "sensor.other_water_today"
    assert found["fixtures"] == ["sensor.hall_toilet_water_today", "sensor.upstairs_shower_water_today"]
    page = FP.page(found, HOUSE, entries, devices, set(entries))
    day = page["day"]
    assert (day["today"], day["unit"], day["usual"], day["uses"]) == (40.0, "gal", 50.0, 4)
    assert day["hours"][0] == {"shower": 10.0} and day["hours"][1] == {"toilet": 1.6, "faucet": 0.4}
    assert [(w["name"], w["amount"], w["entity_id"]) for w in day["where"]] == [
        ("Upstairs Shower", 10.0, "sensor.upstairs_shower_water_today"), ("Hall Toilet", 1.6, "sensor.hall_toilet_water_today"),
        ("Other", 0.4, "sensor.other_water_today")]
    toilet, shower = page["fixtures"]                                       # A to Z by room
    assert (toilet["name"], toilet["short"], toilet["room"]) == ("Hall Bath Toilet", "Bath Toilet", "Hall")
    assert shower["week"] == [9.0, 0.0, 12.0, 10.0, 7.0, 10.0, 26.15] and shower["week"][-1] == round(99 / L, 2)
    assert shower["usual"] == {"amount": 9.0, "duration_s": 480.0, "flow": None, "hot": "hot"}
    assert shower["recent"] == [{"start": "2026-11-30T07:02:00", "duration_s": 600.0, "amount": 10.0}]
    assert page["review"] == {"entity_id": "sensor.water_to_review", "count": 3, "not_found": 1}
    assert page["now"]["running"] is True and page["now"]["state"] == "Not sure"
    # a fixture the person may not view is in neither list, and Where It Went keeps its figure without a way in
    some = set(entries) - {"sensor.hall_toilet_water_today"}
    page = FP.page(found, HOUSE, entries, devices, some)
    assert [f["entity_id"] for f in page["fixtures"]] == ["sensor.upstairs_shower_water_today"]
    assert page["day"]["where"][1]["entity_id"] is None
    assert FP.page(found, HOUSE, entries, devices, some - {"sensor.water_today"}) is None


# ------------------------------------------------------------------------------------------------ the routes
async def test_the_new_routes_want_the_app_credential(mantel):
    m = mantel
    for path in ("/api/app/energy/period?period=week", "/api/app/water", "/api/app/batteries?ids=binary_sensor.side_door"):
        assert (await m.client.get(path)).status == 401, path


async def test_a_camera_carries_its_keys_and_device_care_its_low_batteries(mantel):
    m = mantel
    phone = await house(m)
    r, got = await phone.call("GET", "/api/app/cameras")
    assert r.status == 200
    assert [(k["kind"], k["name"], k["state"]) for k in got["cameras"][0]["keys"]] == [
        ("light", "Porch Floodlight", "off"), ("lock", "Porch Gate", "locked")]
    r, got = await phone.call("GET", "/api/app/batteries?ids=binary_sensor.side_door,binary_sensor.sink_leak")
    assert r.status == 200 and got["limit"] == 20
    assert got["low"] == [{"entity_id": "sensor.side_door_battery", "of": "binary_sensor.side_door", "level": 12,
                           "name": "Side Door Sensor"}]
    for bad in ("", "?ids=", "?ids=x", "?ids=binary_sensor.side_door&more=1", "?ids=" + ",".join(["a.b"] * 121)):
        r, _ = await phone.call("GET", "/api/app/batteries" + bad)
        assert r.status == 400, bad
    kid, _ = await sign_in_app(m, "kid", "child")
    m.forget_cookies()
    r, got = await kid.call("GET", "/api/app/batteries?ids=binary_sensor.side_door")
    assert r.status == 200 and got["low"] == []


async def test_the_water_route_is_flowprints_part_of_the_page(mantel):
    m = mantel
    phone = await house(m)
    r, got = await phone.call("GET", "/api/app/water")
    assert r.status == 200
    fp = got["flowprint"]
    assert fp["day"]["today"] == 40.0 and len(fp["fixtures"]) == 2 and fp["review"]["count"] == 3
    r, _ = await phone.call("GET", "/api/app/water?x=1")
    assert r.status == 400
    m.app["hub"].registry.load([], [], [])
    r, got = await phone.call("GET", "/api/app/water")
    assert r.status == 200 and got["flowprint"] is None                  # no Flowprint: nothing, not an error


async def test_this_week_reads_the_hourly_statistics_from_a_usual_days_reach(mantel, monkeypatch):
    m = mantel
    phone = await house(m)
    host = m.app["features"]
    monkeypatch.setattr(host, "on", lambda k: False)
    r, got = await phone.call("GET", "/api/app/energy/period?period=week")
    assert r.status == 409 and got["error"] == "energy_off"
    monkeypatch.setattr(host, "on", lambda k: k == "energy")
    host.energy_cache = {"total": {"stat": "sensor.grid_energy", "cost": "sensor.grid_cost"}, "power": {}}
    asked = []
    now = float(m.app["clock"]())

    class Proxy:
        async def request(self, msg):
            asked.append(msg)
            if msg["type"] == "energy/get_prefs":
                return {"energy_sources": []}
            return {"sensor.grid_energy": [{"start": now - 7200, "change": 3.0}],
                    "sensor.grid_cost": [{"start": now - 7200, "change": 0.6}]}

        async def close(self):
            pass
    monkeypatch.setattr(m.app["hub"], "readproxy", Proxy(), raising=False)
    r, got = await phone.call("GET", "/api/app/energy/period?period=week&week_start=1")
    assert r.status == 200 and got["period"] == "week" and len(got["days"]) == 7 and got["has_cost"] is True
    assert [x["key"] for x in got["rings"]] == ["energy", "cost"] and got["rings"][0]["value"] == 3.0
    stat = asked[-1]
    assert stat["period"] == "hour" and stat["statistic_ids"] == ["sensor.grid_energy", "sensor.grid_cost"]
    assert datetime.fromisoformat(stat["start_time"]) <= datetime.fromtimestamp(now - 14 * 86400 + 86400, timezone.utc)
    for bad in ("", "?period=year", "?period=week&week_start=7", "?period=week&week_start=-1"):
        r, _ = await phone.call("GET", "/api/app/energy/period" + bad)
        assert r.status == 400, bad
