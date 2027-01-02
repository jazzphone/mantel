"""Laundry's notifications on Mantel Server (phase 37): the Notifier follows a machine the laundry watch finds, and what Done held says
(``sensor.laundry_done``) sets off Is Done; Needs Help and Starts are the machine's own state. A fictional house, a fake connection, and
the delivery is a list the test reads: nothing is sent anywhere."""
import asyncio

import gateway_fakes as GF
from hk_core import laundry as R
from mantel_server import features as F
from mantel_server.settings_store import Actor

ST, JOB, DOOR = "sensor.washer_machine_state", "sensor.washer_job_state", "binary_sensor.washer_door"
JOBS = ["drying", "finish", "none", "rinse", "spin", "wash", "wrinkle_prevent"]
ITEM = {"id": "n_laundry", "category": "laundry", "when": "done", "title": "", "message": "", "tap": "page", "page": "laundry"}


async def until(test, timeout=3.0):
    t0 = asyncio.get_running_loop().time()
    while not test():
        if asyncio.get_running_loop().time() - t0 > timeout:
            return False
        await asyncio.sleep(0.02)
    return True


class Washer:
    """One washer-dryer on its device (found by itself, as test_laundry_done's), the notifications loaded, delivery recorded."""
    def __init__(self, app, host, now):
        self.app, self.hub, self.host, self.now = app, app["hub"], host, now
        self.payloads: list[dict] = []
        first = host.feed.send
        host.feed.send = lambda payload: (self.payloads.append(payload), first(payload))[1]

    def put(self, eid, state, **attrs):
        old = self.hub.store.states.get(eid)
        self.hub.store.states[eid] = {"s": state, "a": attrs or (old or {}).get("a") or {}, "lc": self.now[0], "lu": self.now[0]}
        self.hub.ha.on_change({eid})                   # the hub's overlays, then the features: what HaClient calls

    def run(self):
        self.put(ST, "run")
        self.put(JOB, "wash")

    def finish(self):
        self.put(ST, "stop")
        self.put(JOB, "finish")
        self.put(JOB, "none")


async def build(tmp_path, monkeypatch, *items):
    app, store, now, _fake = await GF.make(tmp_path, monkeypatch, commands=False)
    hub = app["hub"]
    ents = list(GF.HOUSE_ENTITIES) + [{"entity_id": e, "device_id": "w1"} for e in (ST, JOB, DOOR)]
    hub.registry.load(GF.HOUSE_AREAS, [{"id": "w1", "name": "Washer", "model": "WD53"}], ents)
    app["settings"].store.write(
        [("house", F.FEATURES_DOC, F.check_settings({"notifications": {"enabled": True, "items": list(items)}}))],
        actor=Actor(label="test"))
    host = F.register(app, hub, {"may_read": app["authz"].may_read, "tick": 3600.0})
    await host.start()
    w = Washer(app, host, now)
    states = {ST: ("stop", {"device_class": "enum", "options": ["pause", "run", "stop"]}),
              JOB: ("none", {"device_class": "enum", "options": JOBS}), DOOR: ("off", {"device_class": "door"})}
    for eid, (s, a) in states.items():
        hub.store.states[eid] = {"s": s, "a": a, "lc": now[0], "lu": now[0]}
    hub.ha.on_change(set(states))                      # the first look: the machine found, nothing is news
    return app, store, host, w


async def test_a_machine_finishing_sets_off_is_done_once_with_its_name_and_a_tap_to_the_laundry_page(tmp_path, monkeypatch):
    app, store, host, w = await build(tmp_path, monkeypatch, ITEM)
    try:
        assert host.notifier.watched == {"n_laundry": ["laundry.washer"]} and host.notifier.virtual["laundry"].on
        w.run()
        w.now[0] += 3600
        w.put(JOB, "drying")
        assert not host.notifier.sent and not w.payloads, "running is not Is Done"
        w.finish()
        assert await until(lambda: len(host.notifier.sent) == 1)
        n = w.payloads[-1]
        assert (n["title"], n["entity"], n["kind"], n["item"]) == ("washer is done", "laundry.washer", "laundry", "n_laundry")
        assert (n["tap"], n["page"], n["mute"], n["test"]) == ("page", "laundry", "n_laundry:laundry.washer", False)
        assert R.SENSOR in app["hub"].store.ours and "washer" in app["hub"].store.states[R.SENSOR]["a"]["machines"]
        w.put(DOOR, "on")                              # unloading clears the held Done: no second one
        w.put(DOOR, "off")
        assert len(host.notifier.sent) == 1
        w.run()
        w.finish()
        assert await until(lambda: len(host.notifier.sent) == 2), "the next load is its own"
    finally:
        await host.stop()
        store.db.close()


async def test_starts_and_needs_help_are_the_machines_own_state_and_a_first_state_is_no_change(tmp_path, monkeypatch):
    start = {**ITEM, "id": "n_start", "when": "start"}
    app, store, host, w = await build(tmp_path, monkeypatch, start)
    try:
        assert not host.notifier.sent, "the machine was found already stopped: that is no start"
        w.run()
        assert await until(lambda: [p["title"] for p in w.payloads] == ["washer started"])
        w.put(JOB, "drying")                           # a step is no start
        w.put(ST, "pause")                             # a pause is none
        await asyncio.sleep(0.05)
        assert len(w.payloads) == 1
    finally:
        await host.stop()
        store.db.close()


async def test_nothing_is_followed_while_no_notification_is_laundry(tmp_path, monkeypatch):
    app, store, host, w = await build(tmp_path, monkeypatch, {"id": "n_door", "entity": "lock.front_door", "when": "unlocked"})
    try:
        assert not any(f.on or f.roles for f in host.notifier.virtual.values()) and host.notifier.vcache == {}
        w.run()
        w.finish()
        assert not host.notifier.sent
    finally:
        await host.stop()
        store.db.close()
