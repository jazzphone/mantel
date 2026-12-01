"""The Dishwasher's notifications on Mantel Server (phase 39): the Notifier follows a dishwasher the dishwasher watch finds; what Mantel's own
sensor says (``sensor.hk_dishwasher``: running, Done held) and the leak sensor set off Is Done, Starts and Water Leak. A fictional house, a
fake connection, and the delivery is a list the test reads: nothing is sent anywhere."""
import asyncio

import gateway_fakes as GF
from hk_core import dishwasher as R
from mantel_server import features as F
from mantel_server.settings_store import Actor

POWER, LEAK = "sensor.circuit_9_power", "binary_sensor.dishwasher_leak"
DW = {"id": "dishwasher", "name": "Dishwasher", "area": "kitchen", "power": POWER, "energy": None, "leak": LEAK, "on": 35, "heat": 400}
assert R.dishwasher(DW) == DW
ITEM = {"id": "n_dw", "category": "dishwasher", "when": "done", "title": "", "message": "", "tap": "sheet"}


async def until(test, timeout=3.0):
    t0 = asyncio.get_running_loop().time()
    while not test():
        if asyncio.get_running_loop().time() - t0 > timeout:
            return False
        await asyncio.sleep(0.02)
    return True


class Dishes:
    """The notifications loaded for a house with one dishwasher (saved in Accessories), delivery recorded. Its watts are fed as the house
    would, the clock ticked between them: the dishwasher watch reads a run, holds its Done and publishes the sensor the Notifier reads."""
    def __init__(self, app, host, now):
        self.app, self.hub, self.host, self.now = app, app["hub"], host, now
        self.payloads: list[dict] = []
        first = host.feed.send
        host.feed.send = lambda payload: (self.payloads.append(payload), first(payload))[1]

    def put(self, eid, state, **attrs):
        old = self.hub.store.states.get(eid)
        self.hub.store.states[eid] = {"s": state, "a": attrs or (old or {}).get("a") or {}, "lc": self.now[0], "lu": self.now[0]}
        self.hub.ha.on_change({eid})

    def run(self, minutes=4, watts="60"):
        """Pump watts for a few minutes (a run under 3 minutes is none), a sample every 16 seconds."""
        for _ in range(minutes * 60 // 16):
            self.now[0] += 16
            self.app["dishwasher"].tick()
            self.put(POWER, watts)

    def quiet(self, secs=330):
        self.put(POWER, "0")
        end = self.now[0] + secs
        while self.now[0] < end:
            self.now[0] += 5
            self.app["dishwasher"].tick()

    @property
    def said(self):
        return self.hub.store.states[R.SENSOR]["a"]["dishwashers"]["dishwasher"]


async def build(tmp_path, monkeypatch, *items):
    app, store, now, _fake = await GF.make(tmp_path, monkeypatch, commands=False)
    hub = app["hub"]
    app["settings"].store.write([("house", "settings", {"features": {"dishwasher": [DW]}})], actor=Actor(label="test"))
    app["dishwasher"].tick()                           # (found from the saved list)
    app["settings"].store.write(
        [("house", F.FEATURES_DOC, F.check_settings({"notifications": {"enabled": True, "items": list(items)}}))],
        actor=Actor(label="test"))
    host = F.register(app, hub, {"may_read": app["authz"].may_read, "tick": 3600.0})
    await host.start()
    d = Dishes(app, host, now)
    d.hub.store.states[POWER] = {"s": "0", "a": {"device_class": "power"}, "lc": now[0], "lu": now[0]}
    d.hub.store.states[LEAK] = {"s": "unknown", "a": {"device_class": "moisture"}, "lc": now[0], "lu": now[0]}
    d.put(POWER, "0")
    return app, store, host, d


async def test_a_run_ending_sets_off_is_done_once_with_its_name_and_a_tap_to_its_sheet(tmp_path, monkeypatch):
    app, store, host, d = await build(tmp_path, monkeypatch, ITEM)
    try:
        assert host.notifier.watched == {"n_dw": ["dishwasher.dishwasher"]} and host.notifier.virtual["dishwasher"].on
        assert not host.notifier.virtual["laundry"].on and not host.notifier.sent
        d.run()
        assert d.said["state"] == "running" and not host.notifier.sent and not d.payloads, "running is not Is Done"
        d.quiet()
        assert d.said["done"]
        assert await until(lambda: len(host.notifier.sent) == 1)
        n = d.payloads[-1]
        assert (n["title"], n["entity"], n["kind"], n["item"]) == ("Dishwasher is done", "dishwasher.dishwasher", "dishwasher", "n_dw")
        assert (n["tap"], n["mute"], n["test"]) == ("sheet", "n_dw:dishwasher.dishwasher", False)
        d.run()                                                       # the next run clears the held Done: no second one
        await asyncio.sleep(0.05)
        assert len(host.notifier.sent) == 1
        d.quiet()
        assert await until(lambda: len(host.notifier.sent) == 2), "the next run is its own"
    finally:
        await host.stop()
        store.db.close()


async def test_water_leak_and_starts_are_the_dishwashers_own_state(tmp_path, monkeypatch):
    leak, start = {**ITEM, "id": "n_leak", "when": "leak"}, {**ITEM, "id": "n_start", "when": "start"}
    app, store, host, d = await build(tmp_path, monkeypatch, leak, start)
    try:
        assert not host.notifier.sent, "found off and dry: nothing is news"
        d.run(2)
        assert await until(lambda: [p["title"] for p in d.payloads] == ["Dishwasher started"])
        d.run(1, "900")                                               # a step is no start
        d.put(LEAK, "on")
        assert await until(lambda: [p["title"] for p in d.payloads] == ["Dishwasher started", "Dishwasher has a water leak"])
        d.put(LEAK, "unknown")                                        # dry again: nothing
        await asyncio.sleep(0.05)
        assert len(d.payloads) == 2
    finally:
        await host.stop()
        store.db.close()


async def test_nothing_is_followed_while_no_notification_is_a_dishwasher(tmp_path, monkeypatch):
    app, store, host, d = await build(tmp_path, monkeypatch, {"id": "n_door", "entity": "lock.front_door", "when": "unlocked"})
    try:
        assert not any(f.on or f.roles for f in host.notifier.virtual.values()) and host.notifier.vcache == {}
        d.run()
        d.put(LEAK, "on")
        d.quiet()
        assert not host.notifier.sent
    finally:
        await host.stop()
        store.db.close()

