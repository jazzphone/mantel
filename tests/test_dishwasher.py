"""The Dishwasher on Mantel Server (features/dishwasher.py, phase 39): found with nothing saved, a real run's watts read to
its phases, its runs kept and learned, Done held (held_done.py, as Laundry's) until Clear, the next run or Clear After;
the sensor every screen reads published when it says something new, never for every sample."""
import json
from pathlib import Path

import gateway_fakes as GF
from hk_core import dishwasher as D
from mantel_server.features.dishwasher import Dishwasher
from mantel_server.settings_store import Actor as SettingsActor

gw = GF.gw          # (the fixture, by name)
HOUR = 3600.0
POWER, ENERGY, LEAK = "sensor.circuit_9_power", "sensor.dishwasher_energy", "binary_sensor.dishwasher_leak"
SAMPLES = json.loads((Path(__file__).parent / "fixtures" / "dishwasher_watts.json").read_text())["samples"]
RUN = (1182599, 1186820)      # (the fixture's last run: 70 min, four heats)


class House:
    def __init__(self, gw):
        self.gw, self.hub, self.host = gw, gw.m.app["hub"], gw.m.app["dishwasher"]
        ents = list(GF.HOUSE_ENTITIES) + [{"entity_id": POWER, "device_id": "panel"}, {"entity_id": ENERGY},
                                          {"entity_id": LEAK, "area_id": "kitchen"}]
        self.hub.registry.load(GF.HOUSE_AREAS, [{"id": "panel", "name": "Circuit monitor"}], ents)
        self.put(POWER, "0", device_class="power", unit_of_measurement="W")
        self.put(ENERGY, "70.0", device_class="energy", source=POWER, unit_of_measurement="kWh")
        self.put(LEAK, "unknown", device_class="moisture")
        self.base = gw.now[0]

    def put(self, eid, state, **attrs):
        old = self.hub.store.states.get(eid)
        a = attrs or (old or {}).get("a") or {}
        self.hub.store.states[eid] = {"s": state, "a": a, "lc": self.gw.now[0], "lu": self.gw.now[0]}
        self.hub.on_change({eid})

    def play(self, a, b, shift=0.0):
        """The fixture's samples from a to b (its seconds), at base + shift; the clock ticked between them."""
        for t, w in SAMPLES:
            if a <= t < b:
                self.gw.now[0] = self.base + shift + t - a
                self.host.tick()
                self.put(POWER, "unavailable" if w is None else str(w))

    def wait(self, secs):
        end = self.gw.now[0] + secs
        while self.gw.now[0] < end:
            self.gw.now[0] += 5
            self.host.tick()

    @property
    def said(self):
        return self.hub.store.states[D.SENSOR]["a"]["dishwashers"]["dishwasher"]


def settings(env, **features):
    env.m.app["settings"].store.write([("house", "settings", {"features": features})], actor=SettingsActor(label="test"))
    env.app["dishwasher"].tick()


async def test_found_with_nothing_saved_and_a_run_read_to_done(gw):
    h = House(gw)
    assert h.host.status()["watching"] == ["dishwasher"] and D.SENSOR in h.hub.store.ours and h.said["state"] == "off"
    h.play(RUN[0] - 300, RUN[0] + 25 * 60)
    assert h.said["state"] == "running" and h.said["phase"] in ("washing", "heating") and h.said["usual"] is None
    assert 23 <= len(h.said["trace"]) <= 25 and h.hub.store.states[D.SENSOR]["s"] in ("washing", "heating")
    h.play(RUN[0] + 25 * 60, RUN[1] + 60, shift=25 * 60 + 300)
    h.wait(310)
    s = h.said
    assert s["state"] == "off" and s["done"] and s["last"]["minutes"] == 70 and 0.5 < s["last"]["kwh"] < 0.8
    assert h.hub.store.states[D.SENSOR]["s"] == "done" and len(s["trace"]) >= 69
    assert gw.m.app["store"].db.execute("SELECT COUNT(*) FROM dishwasher_runs").fetchone()[0] == 1


async def test_the_next_run_clears_done_and_three_runs_give_time_left(gw):
    h = House(gw)
    for i in range(3):
        h.play(RUN[0] - 60, RUN[1] + 60, shift=i * 3 * HOUR)
        h.wait(310)
        assert h.said["done"]
    h.play(RUN[0] - 60, RUN[0] + 10 * 60, shift=10 * HOUR)
    s = h.said
    assert s["done"] is None and s["usual"]["minutes"] == 70 and 59 <= s["left"] <= 61
    assert s["ends"] == s["start"] + s["usual"]["seconds"] and s["runs"][0]["minutes"] == 70


async def test_clear_from_any_screen_and_a_wall_tablet_may(gw):
    h = House(gw)
    h.play(RUN[0] - 60, RUN[1] + 60)
    h.wait(310)
    await gw.login("avery", "owner")
    r = await gw.m.post("/api/devices/enroll", {"name": "Kitchen tablet", "room": "kitchen"})
    assert r.status == 201
    ws = await gw.socket()
    got = await gw.command(ws, id=1, kind="service", domain="script", service=D.CLEAR, data={"dishwasher": "dishwasher"},
                           return_response=True)
    assert got["result"]["response"] == {"cleared": True} and h.said["done"] is None
    again = await gw.command(ws, id=2, kind="service", domain="script", service=D.CLEAR, data={"dishwasher": "dishwasher"},
                             return_response=True)
    assert again["result"]["response"] == {"cleared": False, "reason": "not_done"}
    assert not gw.fake.sent
    await ws.close()


async def test_clear_after_counts_from_the_runs_end(gw):
    h = House(gw)
    h.play(RUN[0] - 60, RUN[1] + 60)
    h.wait(310)
    since = h.said["done"]["since"]
    gw.now[0] = since + 4 * HOUR - 5
    h.host.tick()
    assert h.said["done"]
    gw.now[0] += 10
    h.host.tick()
    assert h.said["done"] is None


async def test_a_saved_dishwasher_and_its_runs_survive_a_restart(gw):
    h = House(gw)
    settings(gw, dishwasher=[{"id": "dw", "name": "Dishwasher", "power": POWER}], dishwasher_clear=0)
    assert h.host.status()["watching"] == ["dw"]
    h.play(RUN[0] - 60, RUN[1] + 60)
    h.wait(310)
    gw.now[0] += 400 * HOUR
    h.host.tick()
    again = Dishwasher(gw.m.app, h.hub, lambda: gw.now[0])        # a Mantel that starts now reads the same tables
    again.overlay({POWER})
    assert again.held.rows["dw"]["since"] == h.host.held.rows["dw"]["since"]
    assert len(again.watches["dw"].history) == 1


async def test_a_leak_and_the_sensor_published_only_when_it_says_something_new(gw):
    h = House(gw)
    h.play(RUN[0] - 60, RUN[0] + 5 * 60)
    seen = []
    h.hub.overlays.append(lambda changed: seen.append(D.SENSOR in changed) or changed)
    h.play(RUN[0] + 5 * 60, RUN[0] + 15 * 60, shift=5 * 60 + 60)
    assert 0 < sum(seen) <= 16, f"published {sum(seen)} times for {len(seen)} batches"
    h.put(LEAK, "on")
    assert D.state_of(h.host.dishwashers[0], {k: v for k, v in h.hub.store.states.items()}) == "leak"


class History:
    """Home Assistant's history, stood in: the fixture's watts ending now, or no answer at all (still starting)."""
    def __init__(self, now, fail=False):
        self.now, self.fail, self.asked = now, fail, 0

    async def request(self, msg, server_read=False):
        self.asked += 1
        if self.fail:
            raise ConnectionError("not connected yet")
        shift = self.now - SAMPLES[-1][0]
        return {POWER: [{"s": "unavailable" if w is None else str(w), "lu": t + shift} for t, w in SAMPLES]}

    async def close(self):
        pass


async def test_the_recorders_history_gives_the_usual_run_on_day_one(gw):
    h = House(gw)
    h.hub.readproxy = History(gw.now[0])
    await h.host.seed(list(h.host.dishwashers))
    assert h.said["usual"]["minutes"] == 71 and len(h.said["runs"]) == 5
    assert gw.m.app["store"].db.execute("SELECT COUNT(*) FROM dishwasher_runs").fetchone()[0] == 12


async def test_a_history_home_assistant_could_not_answer_is_asked_again_a_minute_later(gw):
    h = House(gw)
    h.hub.readproxy = History(gw.now[0], fail=True)
    await h.host.seed(list(h.host.dishwashers))
    assert h.host.seeded == set() and h.host.seed_after == gw.now[0] + 60
    h.host.tick()
    assert h.host.seeding is None or h.host.seeding.done()          # (not before the minute is up)
    h.hub.readproxy.fail = False
    gw.now[0] += 61
    h.host.tick()
    await h.host.seeding
    assert h.host.seeded == {"dishwasher"} and h.said["usual"] is not None
