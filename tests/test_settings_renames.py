"""Renamed entities in Mantel's settings (settings_store/renames.py, Design-Notes.md "Renamed entities"): followed
when Home Assistant renames one (HaClient's on_renames), asked for by an Owner (mantel/settings/rename), each changed
document a new version with its history, free-form cards and a feature's own documents only reported."""
from __future__ import annotations

import pytest

from mantel_server import settings_store as S
from mantel_server.settings_store import renames as RN
from test_settings_store import ADMIN, OWNER, db, now, store, svc  # noqa: F401 -- the store's fixtures

OLD, NEW = "light.fictional_lamp", "light.reading_lamp"
FEATURES = {"energy": {"enabled": True, "options": {"devices": {"sensor.den_s_power": {"icon": "mdi:bed"}},
                                                    "sections": [{"items": ["sensor.den_s_power"]}]}}}


def house(store):  # noqa: F811
    """The seeded house, naming the lamp in more places: a room's tiles, a screen's favorites, a pop-up's own entity
    and its cards, Mantel's feature settings, and a feature's own document."""
    acc = store.body("house", "accessories")
    acc["rooms"] = {"den": ["light.desk", OLD]}
    pop = {"items": [{"hash": "lamp", "name": "Lamp", "entity": OLD, "cards": [{"type": "tile", "entity": OLD}]}]}
    board = {**store.body("board", "dashboard-kitchen"), "favorites": [OLD, "light.desk"]}
    store.write([("house", "accessories", acc), ("house", "popups", pop), ("board", "dashboard-kitchen", board),
                 ("house", "mantel_features", FEATURES), ("house", "intercom", {"rooms": {"den": OLD}})],
                actor=S.Actor(label="test"))


async def test_home_assistant_renames_are_followed_in_one_write(svc, store):  # noqa: F811
    house(store)
    before = {k: store.get("house", k).version for k in ("accessories", "popups", "intercom")}
    feed = []
    svc.subscribe_feed(None, feed.append)
    svc.follow_renames([(OLD, NEW), ("sensor.den_s_power", "sensor.dens_power"), ("light.desk", "switch.desk")])
    acc = store.body("house", "accessories")
    assert acc["entities"] == {NEW: {"name": "Lamp"}} and acc["rooms"] == {"den": ["light.desk", NEW]}
    assert store.body("board", "dashboard-kitchen")["favorites"] == [NEW, "light.desk"]   # never across domains
    pop = store.body("house", "popups")["items"][0]
    assert pop["entity"] == NEW and pop["cards"] == [{"type": "tile", "entity": OLD}]       # a card: never rewritten
    assert store.body("house", "mantel_features")["energy"]["options"] == {
        "devices": {"sensor.dens_power": {"icon": "mdi:bed"}}, "sections": [{"items": ["sensor.dens_power"]}]}
    assert store.get("house", "intercom").version == before["intercom"]                  # a feature's own: reported
    assert store.get("house", "accessories").version == before["accessories"] + 1
    row = store.history("house", "accessories", 1, False)[0]
    assert row["message"] == "mantel/settings/rename" and row["source"] == "Home Assistant"
    assert feed, "the screens are sent the new settings"


async def test_what_was_left_is_planned_and_answered(svc, store):  # noqa: F811
    house(store)
    rp = svc.rename_plan([(OLD, NEW)])
    assert rp.manual == {"house/popups": ["items[0].cards (light.fictional_lamp)"],
                         "house/intercom": ["names light.fictional_lamp (its own page in Mantel Settings)"]}
    assert sorted(rp.changed) == ["board/dashboard-kitchen", "house/accessories", "house/popups"]
    got = await svc.save(OWNER, {"type": "mantel/settings/rename", "renames": {OLD: NEW}})
    assert {(d["scope"], d["key"]) for d in got["documents"]} == {("house", "accessories"), ("house", "popups"),
                                                                    ("board", "dashboard-kitchen")}
    assert all(d["version"] == d["previous"] + 1 for d in got["documents"])
    assert got["manual"] == rp.manual and got["conflicts"] == {} and got["refused"] == {}
    again = await svc.save(OWNER, {"type": "mantel/settings/rename", "renames": {OLD: NEW}})
    assert again["documents"] == []


async def test_a_new_id_with_settings_of_its_own_is_a_conflict(svc, store):  # noqa: F811
    acc = store.body("house", "accessories")
    acc["entities"][NEW] = {"name": "Reading"}
    store.write([("house", "accessories", acc)], actor=S.Actor(label="test"))
    got = await svc.save(OWNER, {"type": "mantel/settings/rename", "renames": {OLD: NEW}})
    assert got["conflicts"] == {"house/accessories": [f"entities.{OLD}: {NEW} has settings of its own"]}
    assert store.body("house", "accessories")["entities"] == {OLD: {"name": "Lamp"}, NEW: {"name": "Reading"}}


async def test_only_an_owner_renames_and_the_pairs_are_checked(svc, store):  # noqa: F811
    with pytest.raises(S.SettingsError) as err:
        await svc.save(ADMIN, {"type": "mantel/settings/rename", "renames": {OLD: NEW}})
    assert err.value.code == "forbidden"
    with pytest.raises(S.SettingsError) as err:
        await svc.save(OWNER, {"type": "mantel/settings/rename", "renames": {OLD: "switch.lamp"}})
    assert err.value.fields == {f"renames.{OLD}": "a rename stays in its domain"}
    with pytest.raises(S.SettingsError) as err:
        await svc.save(OWNER, {"type": "mantel/settings/rename", "renames": {}})
    assert err.value.fields == {"renames": "object"}


async def test_a_document_its_checks_refuse_is_left_whole(store, svc):  # noqa: F811
    house(store)

    def check(scope, key, body):
        if key == "accessories":
            raise S.SettingsError("invalid", "house/accessories: no")
    rp = RN.plan(store, {OLD: NEW}, check)
    assert rp.refused == {"house/accessories": "house/accessories: no"}
    assert ("house", "accessories") not in rp.expect

