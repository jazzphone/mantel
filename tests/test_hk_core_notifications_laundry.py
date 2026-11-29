"""Laundry's notifications (phase 37; hk_core/notifications/laundry.py): a machine is a virtual accessory (`laundry.<id>`) whose state is
worked out from the House, and Is Done, Needs Help and Starts are changes of it. Run against a fake House that sends nothing."""
from hk_core import laundry as R
from hk_core.house import Device, Entity, State
from hk_core.notifications import accessories as A, banner as B, laundry as NL, rules, settings as P
from hk_core.notifications.const import DEFAULTS

from test_hk_core_notifications import FakeHouse

STATUS, CYCLE_CODES, CYCLE = "sensor.combo_machine_state", "select.combo_cycle", "select.combo_cycle_name"
COMBO = {"id": "combo", "name": "Washer & Dryer", "kind": "combo", "area": "laundry", "status": STATUS, "watts": 10}
WASHER = {"id": "washer", "name": "Washer", "kind": "washer", "area": None, "status": "sensor.washer_state", "watts": 10}


class Laundry(FakeHouse):
    """A house whose server watches machines (the House's optional ``laundry_machines``), with a Done that can be held."""
    def __init__(self, machines=(COMBO,)):
        super().__init__(
            states=[State(STATUS, "stop", {}), State(CYCLE_CODES, "ad", {"options": ["ad", "a8", "5b"]}),
                    State(CYCLE, "Towels", {"options": ["Normal", "Towels", "AI OptiWash+Dry"]}),
                    State("sensor.washer_state", "off", {}), State("sensor.laundry_done", "0", {"machines": {}})],
            entities=[Entity(STATUS, device_id="d1"), Entity(CYCLE_CODES, device_id="d1"), Entity(CYCLE, device_id="d1"),
                      Entity("sensor.washer_state")],
            devices=[Device("d1", name="Combo")], areas={"laundry": "Laundry Room"})
        self.machines = [dict(m) for m in machines]

    def laundry_machines(self):
        return self.machines

    def done(self, *ids):
        self.set("sensor.laundry_done", str(len(ids)), machines={i: {"since": 1.0, "words": "Done"} for i in ids})


ITEM = {"id": "n", "category": "laundry", "when": "done"}


def run(h, state, prev=None, m=COMBO):
    h.set(m["status"], state)
    return NL.read(h, m, prev)


def test_laundry_is_a_category_the_house_has_machines_for():
    h = Laundry()
    assert rules.category("laundry")[:3] == ("laundry", "Laundry", ("laundry",))
    assert rules.category("laundry")[3] == {"when": "done", "tap": "page", "page": "laundry"}
    assert rules.choices("laundry") == [("done", "Is Done"), ("error", "Needs Help"), ("start", "Starts")]
    assert rules.default_when("laundry") == "done" and rules.category_of("laundry") == "laundry"
    assert A.candidates(h, "laundry") == ["laundry.combo"] and A.kind(h, "laundry.combo") == "laundry"
    assert A.members(h, ITEM) == ["laundry.combo"]
    assert A.members(h, {**ITEM, "exclude": ["laundry.combo"]}) == []
    # nothing is offered where the house has no machine, or its host has no server to hold a Done (Home Assistant's House)
    assert A.candidates(Laundry(machines=()), "laundry") == []
    assert A.candidates(FakeHouse(), "laundry") == [] and NL.machines(FakeHouse()) == []


def test_the_page_lists_laundry_only_with_a_machine_and_names_each_by_what_it_is():
    cats = {c["key"]: c for c in P.page(Laundry([COMBO, WASHER]), {**DEFAULTS, "items": []}, {}, "loaded")["categories"]}
    assert [(a["entity"], a["name"], a["area"], a["note"]) for a in cats["laundry"]["accessories"]] == [
        ("laundry.washer", "Washer", "", "Washer"), ("laundry.combo", "Washer & Dryer", "Laundry Room", "Washer & Dryer")]
    assert "laundry" not in {c["key"] for c in P.page(FakeHouse(), {**DEFAULTS, "items": []}, {}, "loaded")["categories"]}
    new = P.new_category("laundry", set())
    assert (new["when"], new["tap"], new["page"], new["important"]) == ("done", "page", "laundry", False)
    out, errors = P.apply_item(Laundry(), new, {"when": "error"})
    assert errors == {} and out["when"] == "error"
    assert P.apply_item(Laundry(), new, {"when": "docked"})[1] == {"when": "choice"}
    d = A.about(Laundry(), new)
    assert (d["name"], d["title"], d["message"]) == ("Laundry", "Washer is done", "Towels")


def test_a_machines_state_is_what_it_does_with_a_held_done_over_off():
    h = Laundry()
    s = run(h, "run")
    assert (s.entity_id, s.state) == ("laundry.combo", "running")
    assert run(h, "stop", s).state == "off"
    h.done("combo")
    assert NL.read(h, COMBO, s).state == "done"
    assert NL.read(h, COMBO, None).state == "done"
    h.set(STATUS, "run")
    assert NL.read(h, COMBO).state == "running", "running again beats a Done still held for a moment"
    h.set(STATUS, "unavailable")
    assert NL.read(h, COMBO).state == "offline"


def test_is_done_goes_off_once_when_the_server_holds_a_machines_done():
    h = Laundry()
    watched = {"n": ["laundry.combo"]}
    running = run(h, "run")
    h.done("combo")
    h.set(STATUS, "stop")
    done = NL.read(h, COMBO, running)

    def fire(old, new, item=ITEM):
        return B.goes_off(h, [item], watched, "laundry.combo", old, new, last={}, mute={}, now=0, epoch=1000.0)

    assert fire(running, done) == [ITEM]
    assert fire(done, NL.read(h, COMBO, done)) == [], "no change, no notification"
    assert fire(None, done) == [], "a first state is no change"
    assert fire(State("laundry.combo", "offline"), done) == [], "a machine back from offline to a held Done is no news"
    h.done()                                                  # (Clear: the held Done is gone, the machine is off)
    cleared = NL.read(h, COMBO, done)
    assert cleared.state == "off" and fire(done, cleared) == []
    # Needs Help and Starts are their own choices
    assert fire(running, State("laundry.combo", "error"), {**ITEM, "when": "error"}) != []
    assert fire(running, State("laundry.combo", "error")) == []
    started = {**ITEM, "when": "start"}
    assert fire(State("laundry.combo", "off"), State("laundry.combo", "washing"), started) == [started]
    assert fire(State("laundry.combo", "done"), State("laundry.combo", "running"), started) == [started]
    assert fire(State("laundry.combo", "paused"), State("laundry.combo", "washing"), started) == []
    assert fire(State("laundry.combo", "washing"), State("laundry.combo", "drying"), started) == []
    assert fire(State("laundry.combo", "offline"), State("laundry.combo", "washing"), started) == []
    assert fire(State("laundry.combo", "washing"), State("laundry.combo", "paused"), started) == []
    # Only When, Mute 1 Hour and Not Again For are the rules' own
    last, quiet = {}, {**ITEM, "cooldown": 60}
    args = dict(mute={}, epoch=1000.0)
    assert B.goes_off(h, [quiet], watched, "laundry.combo", running, done, last=last, now=0, **args) == [quiet]
    assert B.goes_off(h, [quiet], watched, "laundry.combo", running, done, last=last, now=30, **args) == []
    h.set("zone.home", "1")
    assert fire(running, done, {**ITEM, "only": "away"}) == [], "Only When nobody is home: someone is"
    assert B.goes_off(h, [ITEM], watched, "laundry.combo", running, done, last={}, mute={"n:laundry.combo": 5000.0},
                      now=0, epoch=1000.0) == [], "Mute 1 Hour mutes that machine"


def test_the_banner_says_the_machine_is_done_and_its_cycle_and_opens_the_laundry_page():
    h = Laundry()
    running = run(h, "run")
    assert running.attributes["cycle"] == "Towels", "the cycle's words, from the select that has them (never the codes)"
    h.done("combo")
    done = run(h, "stop", running)
    assert done.attributes["cycle"] == "Towels"
    opts = {**DEFAULTS, "items": []}
    item = {**P.new_category("laundry", set()), "id": "n"}
    n = B.build(h, opts, item, done, eid="laundry.combo")
    assert (n["title"], n["message"], n["kind"], n["entity"]) == ("Washer & Dryer is done", "Towels", "laundry", "laundry.combo")
    assert (n["tap"], n["page"], n["icon"], n["important"], n["mute"]) == ("page", "laundry", "hk:washing-machine", False, "n:laundry.combo")
    assert B.build(h, opts, {**item, "tap": "sheet"}, done, eid="laundry.combo")["tap"] == "sheet"
    err = B.build(h, opts, {**item, "when": "error"}, State("laundry.combo", "error", {}), eid="laundry.combo")
    assert (err["title"], err["message"]) == ("Washer & Dryer needs help", "")
    start = B.build(h, opts, {**item, "when": "start"}, State("laundry.combo", "washing", {"cycle": "Normal"}), eid="laundry.combo")
    assert (start["title"], start["message"]) == ("Washer & Dryer started", "Normal")
    # Send Test: no state, as if it went off
    t = B.build(h, opts, item, None, test=True, eid="laundry.combo")
    assert t["title"] == "Washer & Dryer is done" and t["test"] is True


def test_a_cycle_that_only_says_codes_says_nothing_and_a_picked_one_is_read():
    h = Laundry()
    h.set(CYCLE, "unknown", options=["Normal", "Towels"])
    assert run(h, "run").attributes.get("cycle") is None
    assert B.build(h, {**DEFAULTS, "items": []}, {**P.new_category("laundry", set()), "id": "n"}, run(h, "stop"),
                   eid="laundry.combo")["message"] == ""
    h.set("select.helper_cycle", "Delicates", options=["Delicates", "Normal"])
    assert NL.read(h, {**COMBO, "cycle": "select.helper_cycle"}).attributes["cycle"] == "Delicates"
    # a machine that stopped with no word of its cycle keeps the words of the load that ran
    h.set(CYCLE, "Normal", options=["Normal", "Towels"])
    ran = run(h, "run")
    h.set(CYCLE, "unknown", options=["Normal", "Towels"])
    assert run(h, "stop", ran).attributes["cycle"] == "Normal"


def test_a_machine_found_by_status_alone_and_every_choice_of_words():
    assert NL.words("Dryer", ("running", {}), "washing") == ("Dryer started", "")
    assert NL.words("Dryer", None, "done") == ("Dryer is done", "")
    assert NL.watches(COMBO) == {STATUS, R.SENSOR}
    assert NL.roles([COMBO, WASHER]) == {STATUS, "sensor.washer_state", R.SENSOR}
