"""Renamed entities in a settings document (hk_core/settings/renames.py): what takes the new id, what a list and a
mapping keep, what is a conflict, and the free-form cards that are only reported."""
from hk_core.settings import renames as R

REN = {"light.bed_s": "light.beds", "sensor.room_s_power": "sensor.rooms_power"}


def test_strings_lists_and_keys_take_the_new_id():
    body = {"counts": {"lights": {"include": ["light.bed_s", "light.desk"]}},
            "energy": {"devices": {"sensor.room_s_power": {"icon": "mdi:bed"}}, "main": "sensor.room_s_power"},
            "name": "light.bed_s is a name, not an id"}
    got = R.rename_doc(body, REN)
    assert got.body == {"counts": {"lights": {"include": ["light.beds", "light.desk"]}},
                        "energy": {"devices": {"sensor.rooms_power": {"icon": "mdi:bed"}}, "main": "sensor.rooms_power"},
                        "name": "light.bed_s is a name, not an id"}
    assert got.changed == ["counts.lights.include[0]", "energy.devices.sensor.room_s_power (key)", "energy.main"]
    assert got.manual == [] and got.conflicts == []
    assert body["counts"]["lights"]["include"][0] == "light.bed_s"       # the document given is left as it was


def test_a_list_keeps_one_new_id_where_the_first_stood():
    got = R.rename_doc({"rooms": {"bed": ["light.lamp", "light.bed_s", "light.desk", "light.beds"]}}, REN)
    assert got.body == {"rooms": {"bed": ["light.lamp", "light.beds", "light.desk"]}}


def test_a_list_with_nothing_renamed_keeps_its_repeats():
    assert R.rename_doc({"x": ["light.beds", "light.beds"]}, REN).body == {"x": ["light.beds", "light.beds"]}


def test_a_key_whose_new_id_has_other_settings_is_a_conflict():
    body = {"entities": {"light.bed_s": {"name": "Bed"}, "light.beds": {"name": "Bed lamp"}}}
    got = R.rename_doc(body, REN)
    assert got.body == body
    assert got.conflicts == ["entities.light.bed_s: light.beds has settings of its own"]


def test_a_key_whose_new_id_has_the_same_settings_goes():
    got = R.rename_doc({"entities": {"light.bed_s": {"name": "Bed"}, "light.beds": {"name": "Bed"}}}, REN)
    assert got.body == {"entities": {"light.beds": {"name": "Bed"}}}
    assert got.conflicts == []


def test_a_renamed_key_keeps_its_place():
    got = R.rename_doc({"a": 1, "light.bed_s": 2, "z": 3}, REN)
    assert list(got.body) == ["a", "light.beds", "z"]


def test_free_form_cards_are_reported_never_rewritten():
    pop = {"items": [{"entity": "light.bed_s", "cards": [{"type": "tile", "entity": "light.bed_s"},
                                                        {"type": "markdown", "content": "{{ states('sensor.room_s_power') }}"}]}]}
    got = R.rename_doc(pop, REN, "house", "popups")
    assert got.body["items"][0]["entity"] == "light.beds"
    assert got.body["items"][0]["cards"] == pop["items"][0]["cards"]
    assert got.manual == ["items[0].cards (light.bed_s, sensor.room_s_power)"]
    board = R.rename_doc({"favorites": ["light.bed_s"], "kiosk_options": {"x": "light.bed_s"}}, REN, "board", "kitchen")
    assert board.body == {"favorites": ["light.beds"], "kiosk_options": {"x": "light.bed_s"}}
    assert board.manual == ["kiosk_options (light.bed_s)"]


def test_mentions_reads_whole_ids_only():
    assert R.mentions({"a": "binary_sensor.bed_s"}, ["sensor.bed_s"]) == []
    assert R.mentions({"a": "states.sensor.bed_s.state"}, ["sensor.bed_s"]) == ["sensor.bed_s"]
    assert R.mentions({"a": "sensor.bed_s_2"}, ["sensor.bed_s"]) == []


def test_renames_compose_in_the_order_they_happened():
    assert R.compose([("light.a", "light.b"), ("light.b", "light.c")]) == {"light.a": "light.c",
                                                                                "light.b": "light.c"}
    swap = R.compose([("light.a", "light.t"), ("light.b", "light.a"), ("light.t", "light.b")])
    assert swap == {"light.a": "light.b", "light.b": "light.a", "light.t": "light.b"}
    assert R.compose([("light.a", "light.b"), ("light.b", "light.a")]) == {"light.b": "light.a"}
    assert R.compose([("light.a", "light.a")]) == {}


def test_pairs_are_entity_ids_in_one_domain():
    assert R.pair_errors([("light.a", "light.b")]) == {}
    assert R.pair_errors([("light.a", "switch.a")]) == {"light.a": "a rename stays in its domain"}
    assert R.pair_errors([("Light A", "light.b")]) == {"Light A": "not an entity id"}
    assert R.pair_errors(["light.a"]) == {"": "each rename is [old id, new id]"}
    assert R.pair_errors([("light.a", "light.b")] * (R.MAX_PAIRS + 1)) == {"": f"at most {R.MAX_PAIRS} renames"}
