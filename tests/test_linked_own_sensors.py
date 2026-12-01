"""Mantel's own Dishwasher and Laundry sensors in Home Assistant (linked/linked_house.py OWN_SENSORS): published through
the bridge while Mantel runs the house and a machine is watched, following every change, Home Assistant's copy coming
back ignored (ha/state.py `ours`), and Clear from Home Assistant as `mantel.clear_done` (linked_actions.py), through the
gateway as the Service actor `mantel:linked`."""
from hk_core import dishwasher as D, laundry as LD
from test_features import AREAS, DEVICES, ENTITIES, ENTRY, make_env  # noqa: F401 -- the fixture
from test_linked_owners import HA_REGISTRY, house_env
from test_mantel_link_server import Client

POWER, ENERGY, LEAK = "sensor.dishwasher_power", "sensor.dishwasher_energy", "binary_sensor.dishwasher_leak"
UID = f"{ENTRY}_mantel_dishwasher"


def dishwasher(env):
    hub = env.app["hub"]
    hub.registry.load(AREAS, DEVICES + [{"id": "panel", "name": "Circuit monitor"}],
                      ENTITIES + HA_REGISTRY + [{"entity_id": POWER, "device_id": "panel"}, {"entity_id": ENERGY},
                                                {"entity_id": LEAK, "area_id": "kitchen"}])
    hub.store.apply_event({"a": {POWER: {"s": "0", "lc": 1.0, "a": {"device_class": "power", "unit_of_measurement": "W"}},
                                 ENERGY: {"s": "70.0", "lc": 1.0, "a": {"device_class": "energy", "source": POWER,
                                                                        "unit_of_measurement": "kWh"}},
                                 LEAK: {"s": "unknown", "lc": 1.0, "a": {"device_class": "moisture"}}}})
    hub.on_change({POWER, ENERGY, LEAK})
    env.app["dishwasher"].tick()
    return hub


async def settle(env):
    import asyncio
    for _ in range(5):
        await asyncio.sleep(0.02)


async def test_published_while_a_dishwasher_is_watched_and_following_each_change(make_env):  # noqa: F811 (the fixture)
    env = await house_env(make_env)
    reg, house = env.app["linked"].registry, env.app["linked_house"]
    await house.refresh()
    assert reg.get(UID) is None, "no dishwasher in the house: no Dishwasher sensor in Home Assistant"
    hub = dishwasher(env)
    await settle(env)
    got = reg.get(UID)
    assert got is not None, "it appeared with the dishwasher (the hub tap)"
    assert (got["entity_id"], got["platform"], got["state"]) == (D.SENSOR, "sensor", "off")
    assert set(got["attributes"]["dishwashers"]) == {"dishwasher"} and got["attributes"]["plumbing"] is True
    assert "friendly_name" not in got["attributes"], "the entity's own name in Home Assistant"
    # a Done held: the copy follows at once
    dw = env.app["dishwasher"]
    dw.held.hold("dishwasher", env.now[0], "Done")
    hub.on_change({D.SENSOR})
    await settle(env)
    assert reg.get(UID)["state"] == "done" and reg.get(UID)["attributes"]["dishwashers"]["dishwasher"]["done"]
    # Home Assistant's copy comes back over the house's states: Mantel's own stays as Mantel said it
    hub.store.apply_event({"c": {D.SENSOR: {"+": {"s": "off", "lc": 9.0}}}})
    hub.store.apply_event({"a": {D.SENSOR: {"s": "off", "lc": 9.0, "a": {"friendly_name": "Dishwasher"}}}})
    hub.store.apply_event({"r": [D.SENSOR]})
    assert hub.store.states[D.SENSOR]["s"] == "done"


async def test_the_laundry_s_done_only_with_a_machine_watched(make_env):  # noqa: F811 (the fixture)
    env = await house_env(make_env)
    reg, house = env.app["linked"].registry, env.app["linked_house"]
    env.app["hub"].on_change(set())
    assert LD.SENSOR in env.app["hub"].store.states
    await house.refresh()
    assert reg.get(f"{ENTRY}_mantel_laundry_done") is None, "no washer or dryer: nothing in Home Assistant"
    env.app["laundry"].machines = [{"id": "washer"}]
    await house.refresh()
    got = reg.get(f"{ENTRY}_mantel_laundry_done")
    assert got["entity_id"] == LD.SENSOR and got["attributes"]["machines"] == {}


async def test_not_while_home_assistant_runs_the_house(make_env):  # noqa: F811 (the fixture)
    env = await make_env(settings={"linked": {"enabled": True, "entry_id": ENTRY}})
    dishwasher(env)
    await env.app["linked_house"].refresh()
    await settle(env)
    assert env.app["linked"].registry.get(UID) is None


async def test_clear_done_from_home_assistant_through_the_gateway(make_env):  # noqa: F811 (the fixture)
    env = await house_env(make_env, commands=True)
    dishwasher(env)
    dw = env.app["dishwasher"]
    dw.held.hold("dishwasher", env.now[0], "Done")
    c = Client(env, "domain=mantel; protocol=2; features=bridge")
    await c.connect()
    res, _ = await c.call(1, type="call_service", service="clear_done", data={"kind": "dishwasher", "machine": "dishwasher"})
    assert res["success"] and res["result"]["cleared"] and not dw.held.rows
    row = env.audit(action="script.dishwasher_done_clear")[0]
    assert (row["actor"], row["decision"]) == ("mantel:linked", "allowed")
    assert env.fake.sent == [], "Mantel clears it itself: nothing to Home Assistant"
    for bad in ({"kind": "oven", "machine": "x"}, {"kind": "laundry"}, {"kind": "dishwasher", "machine": ""}):
        res, _ = await c.call(2, type="call_service", service="clear_done", data=bad)
        assert res["error"]["code"] == "invalid", bad
    await c.ws.close()


def test_mantel_s_own_are_never_home_assistant_s():
    from mantel_server.ha.state import StateStore
    st = StateStore()
    st.states["sensor.x"] = {"s": "mine", "a": {}}
    st.ours.add("sensor.x")
    assert st.apply_event({"a": {"sensor.x": {"s": "theirs"}, "sensor.y": {"s": "1"}}}) == {"sensor.y"}
    assert st.apply_event({"c": {"sensor.x": {"+": {"s": "theirs"}}}, "r": ["sensor.x"]}) == set()
    assert st.states["sensor.x"]["s"] == "mine"
