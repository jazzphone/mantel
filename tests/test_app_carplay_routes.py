"""The CarPlay app's routes on a HomeView (2026-11-29: apps/app_watch.py, app_today.py, app_activity.py, app_house.py):
everything the website does but the dashboard and the rooms, each answer only what the person may see. Fictional house."""
from __future__ import annotations

import asyncio

from test_app_auth import StubGateway, sign_in_app

TV, ATV = "media_player.living_room_tv", "media_player.living_room_apple_tv"
HOUSE = {
    "camera.porch": {"s": "idle", "a": {"friendly_name": "Porch"}, "lc": 1.0, "lu": 1.0},
    "camera.porch_low": {"s": "idle", "a": {"friendly_name": "Porch Low"}, "lc": 1.0, "lu": 1.0},
    "camera.yard": {"s": "recording", "a": {"friendly_name": "Yard"}, "lc": 1.0, "lu": 1.0},
    "camera.tv_channel_4": {"s": "idle", "a": {"friendly_name": "Channel 4"}, "lc": 1.0, "lu": 1.0},
    "camera.tv_channel_7": {"s": "idle", "a": {"friendly_name": "TV Channel 7"}, "lc": 1.0, "lu": 1.0},
    TV: {"s": "on", "a": {"friendly_name": "Living Room TV", "device_class": "tv", "source": "HDMI 1",
                          "source_list": ["HDMI 1", "HDMI 2"], "supported_features": 4 | 8 | 128 | 256 | 2048},
         "lc": 1.0, "lu": 1.0},
    ATV: {"s": "playing", "a": {"friendly_name": "Living Room Apple TV", "app_name": "Nature",
                                "source_list": ["Nature", "Movies"], "app_id": "com.example.nature"}, "lc": 1.0, "lu": 1.0},
    "remote.living_room_apple_tv": {"s": "on", "a": {}, "lc": 1.0, "lu": 1.0},
    "person.ann": {"s": "home", "a": {"friendly_name": "Ann", "entity_picture": "/api/image/serve/abc123/512x512"},
                   "lc": 900.0, "lu": 900.0},
    "person.bo": {"s": "work", "a": {"friendly_name": "Bo"}, "lc": 800.0, "lu": 800.0},
    "zone.work": {"s": "0", "a": {"friendly_name": "The Office Park"}, "lc": 1.0, "lu": 1.0},
    "weather.home": {"s": "sunny", "a": {"friendly_name": "Home", "temperature": 61, "humidity": 40,
                                         "temperature_unit": "°F", "forecast": "never sent"}, "lc": 1.0, "lu": 1.0},
    "calendar.family": {"s": "off", "a": {"friendly_name": "Family"}, "lc": 1.0, "lu": 1.0},
    "todo.groceries": {"s": "3", "a": {"friendly_name": "Groceries"}, "lc": 1.0, "lu": 1.0},
    "vacuum.robo": {"s": "docked", "a": {"friendly_name": "Robo", "battery_level": 100}, "lc": 1.0, "lu": 1.0},
    "sensor.running_quick_timers": {"s": "1", "lc": 1.0, "lu": 1.0, "a": {
        "running": [{"entity_id": "timer.pasta", "name": "Pasta"}], "ringing": [],
        "rooms": [{"id": "kitchen", "name": "Kitchen"}],
        "homepod": {"timers": {"media_player.kitchen_homepod": {"room": "kitchen"}}, "alarms": [{"id": "a1"}]}}},
    "timer.pasta": {"s": "active", "a": {"friendly_name": "Pasta"}, "lc": 1.0, "lu": 1.0},
}
ENTITIES = [
    {"entity_id": "camera.porch", "platform": "unifiprotect", "device_id": "cam1"},
    {"entity_id": "camera.porch_low", "platform": "unifiprotect", "device_id": "cam1"},
    {"entity_id": "camera.yard", "platform": "unifiprotect", "device_id": "cam2", "area_id": "yard"},
    {"entity_id": "camera.tv_channel_4", "platform": "hk_tv"},
    {"entity_id": "camera.tv_channel_7", "platform": "mantel"},                # Mantel Link's own (Live TV, alerts)
    {"entity_id": TV, "platform": "samsungtv", "device_id": "tv1", "area_id": "living"},
    {"entity_id": ATV, "platform": "apple_tv", "device_id": "atv1", "area_id": "living"},
    {"entity_id": "remote.living_room_apple_tv", "platform": "apple_tv", "device_id": "atv1", "area_id": "living"},
]
AREAS = [{"area_id": "living", "name": "Living Room"}, {"area_id": "yard", "name": "Yard"}]


async def house(m):
    m.app["hub"].store.states.update(HOUSE)
    m.app["hub"].registry.load(AREAS, [], ENTITIES)
    phone, _ = await sign_in_app(m)
    m.forget_cookies()
    return phone


async def test_every_new_route_wants_the_app_credential(mantel):
    m = mantel
    for path in ("/api/app/cameras", "/api/app/camera?id=camera.porch", "/api/app/tvs", "/api/app/tv/icon?app=x",
                 "/api/app/calendar", "/api/app/todo", "/api/app/weather", "/api/app/timers", "/api/app/people",
                 "/api/app/person/picture?id=person.ann", "/api/app/timeline", "/api/app/timeline/summary",
                 "/api/app/timeline/pic?id=x", "/api/app/alerts", "/api/app/vacuums"):
        assert (await m.client.get(path)).status == 401, path
    for path in ("/api/app/alerts/mute", "/api/app/vacuums/clean"):
        assert (await m.client.post(path, json={})).status == 401, path


async def test_the_cameras_are_the_houses_one_per_device_and_a_child_sees_none(mantel):
    m = mantel
    phone = await house(m)
    r, got = await phone.call("GET", "/api/app/cameras")
    assert r.status == 200
    assert [c["entity_id"] for c in got["cameras"]] == ["camera.yard", "camera.porch_low"]   # Live TV's, Mantel Link's out
    assert got["cameras"][0]["area_name"] == "Yard"
    r, got = await phone.call("GET", "/api/app/camera?id=light.kitchen")
    assert r.status == 404
    r, got = await phone.call("GET", "/api/app/camera?id=camera.porch&size=big")
    assert r.status == 400                                                   # camera_still's own query rule
    kid, _ = await sign_in_app(m, "kid", "child")
    m.forget_cookies()
    r, got = await kid.call("GET", "/api/app/cameras")
    assert r.status == 200 and got["cameras"] == []
    r, got = await kid.call("GET", "/api/app/camera?id=camera.porch")
    assert r.status == 403


async def test_a_tv_set_says_what_each_key_sends(mantel):
    m = mantel
    phone = await house(m)
    r, got = await phone.call("GET", "/api/app/tvs")
    assert r.status == 200 and len(got["tvs"]) == 1
    s = got["tvs"][0]
    assert (s["tv"], s["player"], s["room"], s["arrows"], s["title"]) == (TV, ATV, "Living Room", "player", "Nature")
    assert s["commands"]["keys"]["select"] == {"domain": "remote", "service": "send_command",
                                               "entity_id": "remote.living_room_apple_tv", "data": {"command": "select"}}
    assert [a["name"] for a in s["apps"]] == ["Movies", "Nature"] and s["apps"][0]["open"][-1]["data"] == {"source": "Movies"}
    kid, _ = await sign_in_app(m, "kid", "child")
    m.forget_cookies()
    r, got = await kid.call("GET", "/api/app/tvs")
    assert r.status == 200 and got["tvs"] == []
    r, _ = await phone.call("GET", "/api/app/tv/icon?app=../../etc")
    assert r.status == 404


async def test_who_is_home_comes_first_with_where_the_others_are(mantel):
    m = mantel
    phone = await house(m)
    r, got = await phone.call("GET", "/api/app/people")
    assert r.status == 200
    ann, bo = got["people"]
    assert (ann["name"], ann["home"], ann["where"], ann["picture"]) == \
        ("Ann", True, "Home", "/api/app/person/picture?id=person.ann")
    assert (bo["where"], bo["picture"], bo["since"]) == ("The Office Park", None, 800.0)
    r, _ = await phone.call("GET", "/api/app/person/picture?id=person.bo")
    assert r.status == 404                                                    # no portrait
    r, _ = await phone.call("GET", "/api/app/person/picture?id=camera.porch")
    assert r.status == 404


async def test_the_timers_page_reads_its_presets_and_the_timers_one_may_see(mantel):
    m = mantel
    phone = await house(m)
    r, got = await phone.call("GET", "/api/app/timers")
    assert r.status == 200
    assert got["presets"] == [5, 10, 15, 20, 30, 60] and got["names"][0] == "Pasta"
    assert [t["entity_id"] for t in got["running"]] == ["timer.pasta"] and got["rooms"][0]["name"] == "Kitchen"
    assert got["homepod"]["alarms"] == [{"id": "a1"}] and got["can_start"] is False
    assert got["homepod"]["timers"] == [{"homepod": "media_player.kitchen_homepod", "room": "kitchen"}]   # a list


async def test_a_timer_starts_through_the_command_route_with_no_entity(mantel, monkeypatch):
    m = mantel
    phone = await house(m)
    gw = StubGateway({"type": "command_result", "result": None, "audit_id": 9})
    monkeypatch.setitem(m.app._state, "gateway", gw)
    body = {"domain": "script", "service": "quick_timer_start", "data": {"duration": "00:10:00", "name": "Tea"}}
    r, got = await phone.call("POST", "/api/app/command", body)
    assert r.status == 200 and got["audit_id"] == 9
    assert gw.seen[0][1]["target"] == {} and gw.seen[0][1]["data"] == {"duration": "00:10:00", "name": "Tea"}


async def test_the_weather_and_its_forecast(mantel, monkeypatch):
    m = mantel
    phone = await house(m)

    class Reads:
        asked = []

        async def subscribe(self, principal, msg, on_event):
            self.asked.append(msg["forecast_type"])
            asyncio.get_running_loop().call_soon(on_event, {"type": msg["forecast_type"], "forecast": [
                {"datetime": "2026-11-30T00:00:00Z", "condition": "rainy", "temperature": 55, "secret": 1}]})

            async def stop():
                return None
            return stop

        async def calendar_events(self, principal, eid, start, end):
            return [{"summary": "Dentist", "start": {"dateTime": "2026-11-12T15:00:00-05:00"},
                     "end": {"dateTime": "2026-11-12T16:00:00-05:00"}},
                    {"summary": "Trip", "start": {"date": "2026-11-12"}, "end": {"date": "2026-11-13"}}]
    monkeypatch.setitem(m.app, "filtered_reads", Reads())
    r, got = await phone.call("GET", "/api/app/weather")
    assert r.status == 200 and got["condition"] == "sunny" and got["now"]["temperature"] == 61
    assert "forecast" not in got["now"] and got["daily"] == [{"datetime": "2026-11-30T00:00:00Z", "condition": "rainy",
                                                              "temperature": 55}]
    r, got = await phone.call("GET", "/api/app/weather")
    assert sorted(Reads.asked) == ["daily", "hourly"]                         # kept: asked once
    r, got = await phone.call("GET", "/api/app/calendar?days=2")
    assert r.status == 200 and got["calendars"][0]["entity_id"] == "calendar.family"
    assert [(e["summary"], e["all_day"]) for e in got["events"]] == [("Trip", True), ("Dentist", False)]
    for bad in ("?days=0", "?days=30", "?days=x", "?when=now"):
        r, _ = await phone.call("GET", "/api/app/calendar" + bad)
        assert r.status == 400, bad


async def test_the_todo_lists(mantel):
    m = mantel
    phone = await house(m)
    r, got = await phone.call("GET", "/api/app/todo")
    assert r.status == 200 and got["lists"] == [{"entity_id": "todo.groceries", "name": "Groceries", "left": 3}]
    r, _ = await phone.call("GET", "/api/app/todo?entity=todo.nowhere")
    assert r.status == 404


async def test_recent_alerts_are_the_persons_and_mute_is_audited(mantel):
    m = mantel
    phone = await house(m)
    notifier = m.app["features"].notifier
    notifier.sent.extend([
        {"at": 1.0, "title": "Porch", "message": "Someone is at the door", "entity": "camera.porch", "users": [],
         "mute": "doorbell", "snap": "s1", "important": False},
        {"at": 2.0, "title": "Bo's", "message": "Only for Bo", "entity": None, "users": ["bo-id"], "mute": None},
        {"at": 3.0, "title": "Leak", "message": "Water under the sink", "entity": None, "users": [], "important": True},
    ])
    r, got = await phone.call("GET", "/api/app/alerts")
    assert r.status == 200 and [a["title"] for a in got["alerts"]] == ["Leak", "Porch"]
    assert got["alerts"][1]["snap"] == "/api/app/snap?id=s1" and got["alerts"][1]["mute"] == "doorbell"
    r, got = await phone.call("POST", "/api/app/alerts/mute", {"key": "doorbell", "seconds": 3600})
    assert r.status == 200 and got["until"]
    r, _ = await phone.call("POST", "/api/app/alerts/mute", {"key": "doorbell", "seconds": 999999})
    assert r.status == 400
    kid, _ = await sign_in_app(m, "kid", "child")
    m.forget_cookies()
    r, got = await kid.call("GET", "/api/app/alerts")
    assert [a["title"] for a in got["alerts"]] == ["Leak"]                    # the porch camera isn't the Child's
    r, _ = await kid.call("POST", "/api/app/alerts/mute", {"key": "doorbell"})
    assert r.status == 403


async def test_the_timeline_reads_as_the_screens_do(mantel):
    m = mantel
    phone = await house(m)
    r, got = await phone.call("GET", "/api/app/timeline?limit=5")
    assert r.status == 200 and got["events"] == []
    r, _ = await phone.call("GET", "/api/app/timeline?shade=red")
    assert r.status == 400
    r, got = await phone.call("GET", "/api/app/timeline/summary?window=today")
    assert r.status == 200 and got["window"] == "today"
    r, got = await phone.call("GET", "/api/app/timeline/pic?id=" + "a" * 32)
    assert r.status == 404 and got == {"error": "not_found"}


async def test_the_vacuums_and_clean_areas_off(mantel):
    m = mantel
    phone = await house(m)
    r, got = await phone.call("GET", "/api/app/vacuums")
    assert r.status == 200 and got["vacuums"][0]["battery"] == 100 and got["configured"] is False
    r, got = await phone.call("POST", "/api/app/vacuums/clean", {"areas": ["kitchen"]})
    assert r.status == 409 and got["error"] == "not_set_up"


async def test_the_vacuums_are_status_and_chips_less_hidden_accessories(mantel, monkeypatch):
    m = mantel
    m.app["hub"].store.states.update({
        "vacuum.twin": {"s": "docked", "a": {"friendly_name": "Robo (Other Integration)"}, "lc": 1.0, "lu": 1.0},
        "vacuum.gone": {"s": "docked", "a": {"friendly_name": "Gone"}, "lc": 1.0, "lu": 1.0}})
    phone = await house(m)
    m.app["hub"].registry.load(AREAS, [], ENTITIES + [{"entity_id": "vacuum.gone", "platform": "x", "hidden_by": "user"}])
    monkeypatch.setattr(m.app["settings"], "kind_lists", lambda: None)            # before Mantel has the house
    r, got = await phone.call("GET", "/api/app/vacuums")
    assert r.status == 200 and [v["entity_id"] for v in got["vacuums"]] == ["vacuum.robo", "vacuum.twin"]
    monkeypatch.setattr(m.app["settings"], "kind_lists", lambda: {"vacuums": ["vacuum.robo"]})   # twin hidden in Mantel
    r, got = await phone.call("GET", "/api/app/vacuums")
    assert [v["entity_id"] for v in got["vacuums"]] == ["vacuum.robo"]


async def test_a_vacuums_water_tank_report_and_its_week(mantel, monkeypatch):
    m = mantel
    m.app["hub"].store.states["sensor.vacuum_water_tanks"] = {"s": "1", "lc": 1.0, "lu": 1.0, "a": {
        "tanks": {"vacuum.robo": {"since": 5.0, "words": "Water tank empty"}}}}
    phone = await house(m)
    r, got = await phone.call("GET", "/api/app/vacuums")
    assert got["vacuums"][0]["water"] == {"since": 5.0, "words": "Water tank empty"}
    now = m.now[0]

    class Proxy:
        asked = []

        async def request(self, msg):
            self.asked.append(msg["entity_ids"])
            return {"vacuum.robo": [{"s": "cleaning", "lu": now - 7200}, {"s": "returning", "lu": now - 5400},
                                    {"s": "docked", "lu": now - 5300}]}

        async def close(self):
            return None
    monkeypatch.setattr(m.app["hub"], "readproxy", Proxy(), raising=False)
    r, got = await phone.call("GET", "/api/app/vacuums/history?vacuum=vacuum.robo")
    assert r.status == 200 and got["runs"][0]["minutes"] == 30 and got["runs"][0]["finished"] is True
    assert len(got["days"]) == 7 and Proxy.asked == [["vacuum.robo"]]
    r, _ = await phone.call("GET", "/api/app/vacuums/history?vacuum=light.kitchen")
    assert r.status == 404
    r, _ = await phone.call("GET", "/api/app/laundry/history?machine=nowhere")
    assert r.status == 404
    kid, _ = await sign_in_app(m, "kid", "child")
    m.forget_cookies()
    r, _ = await kid.call("GET", "/api/app/vacuums/history?vacuum=vacuum.robo")
    assert r.status == 403
