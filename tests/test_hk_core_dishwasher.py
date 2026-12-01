"""The Dishwasher's rules (hk_core/dishwasher.py, phase 39): the saved list's checks, finding one from a circuit's watts with
nothing saved, and one state from the leak sensor, Mantel Server's sensor or the watts alone."""
import pytest

from hk_core import dishwasher as D
from hk_core import power_runs as P

OK = {"id": "dishwasher", "name": "Dishwasher", "power": "sensor.circuit_9_power"}


def test_a_saved_dishwasher_takes_its_defaults():
    assert D.dishwasher(OK) == {"id": "dishwasher", "name": "Dishwasher", "area": None, "on": P.ON, "heat": P.HEAT,
                                "power": "sensor.circuit_9_power", "energy": None, "leak": None}


@pytest.mark.parametrize("bad,code", [
    ({**OK, "power": None}, "required"),
    ({**OK, "power": "switch.dishwasher"}, "entity"),
    ({**OK, "leak": "sensor.dishwasher_leak"}, "entity"),
    ({**OK, "name": " "}, "text"),
    ({**OK, "id": "Dish Washer"}, "choice"),
    ({**OK, "on": 400, "heat": 300}, "choice"),
    ({**OK, "on": True}, "choice"),
    ({**OK, "wattage": 5}, "choice"),
])
def test_a_bad_dishwasher_says_why(bad, code):
    with pytest.raises(D.Invalid) as err:
        D.dishwasher(bad)
    assert err.value.code == code


def test_the_list_and_clear_after():
    assert D.dishwashers(None) == [] and len(D.dishwashers([OK, {**OK, "id": "drawer"}])) == 2
    with pytest.raises(D.Invalid):
        D.dishwashers([OK, OK])
    with pytest.raises(D.Invalid):
        D.dishwashers([{**OK, "id": f"d{i}"} for i in range(D.MAX + 1)])
    assert D.clear_after(4) == 4 and D.DEFAULT_CLEAR == 4
    with pytest.raises(D.Invalid):
        D.clear_after(3)


def house():
    """A circuit monitor's channel named for nothing, an energy sensor named for the dishwasher summed from it, and a leak
    sensor under the sink."""
    entries = {"sensor.circuit_9_power": {"device_id": "panel"}, "sensor.dishwasher_energy": {},
               "sensor.dishwasher_utility": {}, "binary_sensor.dishwasher_leak_sensor_water_leak": {"device_id": "leak1"},
               "sensor.dishwasher_leak_sensor_battery": {"device_id": "leak1"}, "light.kitchen": {"area_id": "kitchen"}}
    devices = {"panel": {"area_id": "utility"}, "leak1": {"area_id": "kitchen"}}
    states = {
        "sensor.circuit_9_power": {"s": "0", "a": {"device_class": "power", "unit_of_measurement": "W"}},
        "sensor.dishwasher_utility": {"s": "14.6", "a": {"device_class": "energy"}},
        "sensor.dishwasher_energy": {"s": "77.8", "a": {"device_class": "energy", "source": "sensor.circuit_9_power"}},
        "binary_sensor.dishwasher_leak_sensor_water_leak": {"s": "unknown", "a": {"device_class": "moisture"}},
        "sensor.dishwasher_leak_sensor_battery": {"s": "100", "a": {"device_class": "battery"}},
        "light.kitchen": {"s": "on", "a": {}},
    }
    return entries, devices, states


def test_found_from_the_energy_sensors_source_with_its_leak_sensors_room():
    got = D.found(*house())
    assert got == [{"id": "dishwasher", "name": "Dishwasher", "area": "kitchen", "power": "sensor.circuit_9_power",
                    "energy": "sensor.dishwasher_energy", "leak": "binary_sensor.dishwasher_leak_sensor_water_leak",
                    "on": P.ON, "heat": P.HEAT}]
    assert D.dishwasher(got[0]) == got[0]


def test_found_before_its_source_has_come_and_none_without_watts():
    entries, devices, states = house()
    states.pop("sensor.circuit_9_power")
    assert D.found(entries, devices, states)[0]["power"] == "sensor.circuit_9_power"
    states.pop("sensor.dishwasher_energy")
    assert D.found(entries, devices, states) == []


def test_may_find_only_for_a_dishwashers_entities():
    assert D.may_find({"sensor.dishwasher_energy"}) and not D.may_find({"sensor.thing_3_temperature", "light.kitchen"})


def test_its_state_a_leak_first_then_the_servers_word_then_the_watts():
    d = D.found(*house())[0]
    _e, _d, states = house()
    assert D.state_of(d, states) == "off"                          # (the leak sensor's "unknown" is dry)
    states["sensor.circuit_9_power"]["s"] = "52"
    assert D.state_of(d, states) == "washing"                      # (the watts alone: HK Frontend inside Home Assistant)
    states[D.SENSOR] = {"s": "heating", "a": {"dishwashers": {"dishwasher": {"state": "running", "phase": "heating"}}}}
    assert D.state_of(d, states) == "heating"
    states[D.SENSOR]["a"]["dishwashers"]["dishwasher"] = {"state": "off", "done": {"since": 1.0}}
    assert D.state_of(d, states) == "done"
    states["binary_sensor.dishwasher_leak_sensor_water_leak"]["s"] = "on"
    assert D.state_of(d, states) == "leak"
    states.pop(D.SENSOR)
    states["binary_sensor.dishwasher_leak_sensor_water_leak"]["s"] = "unavailable"
    states["sensor.circuit_9_power"]["s"] = "unavailable"
    assert D.state_of(d, states) == "offline"
