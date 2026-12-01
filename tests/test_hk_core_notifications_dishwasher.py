"""The Dishwasher's notifications (phase 39; hk_core/notifications/dishwasher.py): a dishwasher is a virtual accessory (`dishwasher.<id>`) whose
state is hk_core.dishwasher.state_of's, and Is Done, Water Leak and Starts are changes of it. Run against a fake House that sends nothing."""
from hk_core import dishwasher as R
from hk_core.house import State
from hk_core.notifications import accessories as A, banner as B, dishwasher as ND, rules, settings as P, virtual as V
from hk_core.notifications.const import DEFAULTS

from test_hk_core_notifications import FakeHouse

POWER, LEAK = "sensor.dishwasher_power", "binary_sensor.dishwasher_leak"
DW = {"id": "dishwasher", "name": "Dishwasher", "area": "kitchen", "power": POWER, "energy": None, "leak": LEAK, "on": 35, "heat": 400}
DRAWER = {"id": "drawer", "name": "Drawer", "area": None, "power": "sensor.drawer_power", "energy": None, "leak": None, "on": 35, "heat": 400}
ITEM = {"id": "n", "category": "dishwasher", "when": "done"}


class Dishes(FakeHouse):
    """A house whose server watches dishwashers (the House's optional ``dishwashers``), with a Done that can be held."""
    def __init__(self, dishwashers=(DW,)):
        super().__init__(states=[State(POWER, "0", {}), State(LEAK, "unknown", {}), State("sensor.drawer_power", "0", {})],
                         areas={"kitchen": "Kitchen"})
        self.dishwashers_ = [dict(d) for d in dishwashers]

    def dishwashers(self):
        return self.dishwashers_

    def server(self, state="off", phase=None, done=False):
        run = {"state": state, "phase": phase, "done": {"since": 1.0} if done else None}
        self.set(R.SENSOR, state, dishwashers={"dishwasher": run})


def test_the_dishwasher_is_a_category_the_house_has_one_for():
    h = Dishes()
    assert rules.category("dishwasher") == ("dishwasher", "Dishwasher", ("dishwasher",), {"when": "done", "tap": "sheet"})
    assert rules.choices("dishwasher") == [("done", "Is Done"), ("leak", "Water Leak"), ("start", "Starts")]
    assert rules.default_when("dishwasher") == "done" and rules.category_of("dishwasher") == "dishwasher"
    assert rules.kind_of("dishwasher", None) == "dishwasher" and rules.look("dishwasher") == ("hk:dishwasher", "#30b0c7")
    assert A.candidates(h, "dishwasher") == ["dishwasher.dishwasher"] and A.kind(h, "dishwasher.dishwasher") == "dishwasher"
    assert A.members(h, ITEM) == ["dishwasher.dishwasher"]
    assert A.members(h, {**ITEM, "exclude": ["dishwasher.dishwasher"]}) == []
    # nothing is offered where the house has none, or its host has no server to hold a Done (Home Assistant's House)
    assert A.candidates(Dishes(dishwashers=()), "dishwasher") == []
    assert A.candidates(FakeHouse(), "dishwasher") == [] and ND.machines(FakeHouse()) == []
    assert A.name_of(h, "dishwasher.dishwasher") == "Dishwasher" and V.of("dishwasher.x") is V.KINDS["dishwasher."]
    assert V.of("laundry.x").kind == "laundry" and V.of("light.x") is None


def test_the_page_lists_the_dishwasher_only_with_one_and_new_notifications_start_at_is_done_opening_its_sheet():
    cats = {c["key"]: c for c in P.page(Dishes([DW, DRAWER]), {**DEFAULTS, "items": []}, {}, "loaded")["categories"]}
    assert [(a["entity"], a["name"], a["area"]) for a in cats["dishwasher"]["accessories"]] == [
        ("dishwasher.drawer", "Drawer", ""), ("dishwasher.dishwasher", "Dishwasher", "Kitchen")]
    assert "dishwasher" not in {c["key"] for c in P.page(FakeHouse(), {**DEFAULTS, "items": []}, {}, "loaded")["categories"]}
    new = P.new_category("dishwasher", set())
    assert (new["when"], new["tap"], new["important"]) == ("done", "sheet", False)
    assert P.apply_item(Dishes(), new, {"when": "leak"})[0]["when"] == "leak"
    assert P.apply_item(Dishes(), new, {"when": "error"})[1] == {"when": "choice"}
    d = A.about(Dishes(), new)
    assert (d["name"], d["title"], d["message"], d["icon"]) == ("Dishwasher", "Dishwasher is done", "Ready to unload.", "hk:dishwasher")


def test_its_state_is_the_dishwashers_with_a_held_done_and_a_leak_ahead():
    h = Dishes()
    assert ND.read(h, DW).state == "off" and ND.read(h, DW).entity_id == "dishwasher.dishwasher"
    h.server("running", "heating")
    assert ND.read(h, DW).state == "heating"
    h.server("off", done=True)
    s = ND.read(h, DW)
    assert s.state == "done" and ND.read(h, DW, s) is s, "no change keeps the same state"
    h.set(LEAK, "on")
    assert ND.read(h, DW).state == "leak"
    h.set(LEAK, "unknown")
    h.set(POWER, "unavailable")
    h._states.pop(R.SENSOR)
    assert ND.read(h, DW).state == "offline"
    assert ND.watches(DW) == {POWER, LEAK, R.SENSOR} and ND.roles([DW, DRAWER]) == {POWER, LEAK, "sensor.drawer_power", R.SENSOR}


def test_is_done_water_leak_and_starts_are_changes_of_its_state():
    h = Dishes()
    watched = {"n": ["dishwasher.dishwasher"]}

    def fire(old, new, item=ITEM):
        return B.goes_off(h, [item], watched, "dishwasher.dishwasher", State("dishwasher.dishwasher", old, {}) if old else None,
                          State("dishwasher.dishwasher", new, {}), last={}, mute={}, now=0, epoch=1000.0)

    assert fire("drying", "done") == [ITEM] and fire("off", "done") == [ITEM]
    assert fire("done", "done") == [] and fire(None, "done") == [], "no change, and a first state is no change"
    assert fire("offline", "done") == [], "a Done back from offline is no news"
    assert fire("leak", "done") == [], "nor one a leak had hidden"
    assert fire("drying", "washing") == [] and fire("washing", "paused") == []
    leak = {**ITEM, "when": "leak"}
    assert fire("off", "leak", leak) == [leak] and fire("offline", "leak", leak) == [leak] and fire("leak", "leak", leak) == []
    assert fire("off", "leak") == [], "Is Done is not a leak"
    start = {**ITEM, "when": "start"}
    assert fire("off", "washing", start) == [start] and fire("done", "heating", start) == [start]
    assert fire("paused", "washing", start) == [] and fire("washing", "heating", start) == [] and fire("offline", "washing", start) == []
    assert fire("leak", "washing", start) == [] and fire("off", "paused", start) == [] and fire("washing", "done", start) == []
    # Only When and Not Again For are the rules' own
    h.set("zone.home", "1")
    assert fire("washing", "done", {**ITEM, "only": "away"}) == [], "Only When nobody is home: someone is"


def test_the_banner_says_what_happened_and_opens_its_sheet():
    h = Dishes()
    opts = {**DEFAULTS, "items": []}
    item = {**P.new_category("dishwasher", set()), "id": "n"}
    n = B.build(h, opts, item, State("dishwasher.dishwasher", "done", {}), eid="dishwasher.dishwasher")
    assert (n["title"], n["message"], n["kind"], n["entity"]) == ("Dishwasher is done", "Ready to unload.", "dishwasher", "dishwasher.dishwasher")
    assert (n["tap"], n["icon"], n["important"], n["mute"]) == ("sheet", "hk:dishwasher", False, "n:dishwasher.dishwasher")
    leak = B.build(h, opts, {**item, "when": "leak"}, State("dishwasher.dishwasher", "leak", {}), eid="dishwasher.dishwasher")
    assert (leak["title"], leak["message"]) == ("Dishwasher has a water leak", "Check the floor around it.")
    start = B.build(h, opts, {**item, "when": "start"}, State("dishwasher.dishwasher", "washing", {}), eid="dishwasher.dishwasher")
    assert (start["title"], start["message"]) == ("Dishwasher started", "")
    t = B.build(h, opts, item, None, test=True, eid="dishwasher.dishwasher")      # Send Test: no state, as if it went off
    assert t["title"] == "Dishwasher is done" and t["test"] is True
    assert ND.words("Drawer", None, "leak")[0] == "Drawer has a water leak" and ND.words("Drawer", ("washing", {}))[0] == "Drawer started"
