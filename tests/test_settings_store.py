"""P3.5: HK settings in Mantel. The store (versions, history, restore), the thin model's checks, RBAC on
saves, the settings feed after a save, the client API wired as P3.7 will wire it, and the one-time
import from a fake Home Assistant (idempotent; never a write to HA). Fictional data only."""
from __future__ import annotations

import asyncio
import json
import re
import sqlite3
import sys
import threading
import types
from pathlib import Path

import pytest
from aiohttp import web
from aiohttp.test_utils import TestClient, TestServer
from argon2 import PasswordHasher

from connector_fakes import HA_TOKEN, FakeHa
from hk_core.settings import home_grid as HG
from hk_core.settings import model as M
from mantel_server.ha import readproxy
from mantel_server import settings_store as S
from mantel_server.connectors import Ctx, Forbidden, Hooks
from mantel_server.storage.db import Database
from mantel_server.ha.readproxy import READ_ALLOWED, RULES, SERVER_ONLY_READS, FilteredReads, ReadBlocked, ReadProxy
from mantel_server.server import classify
from mantel_server.identity.sessions import Device, Identity, User

ROOT = Path(__file__).resolve().parent.parent

# -------------------------------------------------------------------------------- fictional data
PANEL = {   # what a fictional HA's hk_frontend/panel/get answers (a trimmed copy of its real shape)
    "entry_id": "fictional-entry", "setup_done": True,
    "settings": {
        "weather": {"entity": "weather.fictional_home", "place": "Fictional Town", "humidity": None},
        "look": {"glass": "blur", "flat": False, "frost": 40, "flat_theme": "dark"},
        "sky": {"hemisphere": "north", "seasonal": None},
        "calendar": {"entities": ["calendar.family"], "event_colors": {}},
        "security": {"alarm": "alarm_control_panel.fictional"},
        "counts": {"lights": None},
    },
    "boards": {"dashboard-kitchen": {"menu": "auto", "pages": ["lights", "climate"], "chips": ["lights", "chip:battery"],
                                     "chips_custom": ["battery"], "custom_pages": ["fictional-page"],
                                     "headers": {"home": True}, "tabs": 6}},
    "tablets": {"kitchen": {"name": "Kitchen Tablet", "screen": "dashboard-kitchen", "room": "kitchen", "user": "",
                            "app": "kiosk_satellite", "device": "", "idle_return": None, "idle_time": None,
                            "black_screen": "kiosk", "uid": "tablet_kitchen", "item": "sub-1",
                            "parts": {"screensaver": "switch.kitchen_saver"}}},
    "popups": [{"hash": "front-door", "name": "Front Door", "cards": [], "item": "sub-2"}],
    "custom_pages": [{"path": "fictional-page", "title": "Fictional Page", "view": {"cards": []}, "item": "sub-3",
                      "used_on": ["dashboard-kitchen"]}],
    "custom_chips": [{"key": "battery", "name": "Battery", "after": "end", "card": {"type": "custom:hk-status-chip-card"}}],
    "accessories": {"entities": {"light.fictional_lamp": {"name": "Lamp"}}, "rooms": {}, "into": {}, "pages": {}},
    "choices": {"themes": ["halloween"]}, "presets": [{"key": "tablet"}], "chip_kinds": ["lights"], "page_kinds": ["lights"],
    "scene_pages": [], "shelves": {},
    # what HA works out at run time: not settings, never kept
    "dashboards": [{"path": "dashboard-kitchen"}], "kiosk_devices": [{"id": "d1"}], "users": ["Fictional Person"],
    "counts": {"lights": {"n": 3}}, "thirdparty": {"x": {}}, "integration": {"sidebar": True},
}


def ident(role=None, uid=None, device_role=None, did=None, door="lan"):
    user = User(uid or f"{role}-id", role.title(), role, "hk") if role else None
    device = Device(did or "tablet-1", "Loft Tablet", device_role) if device_role else None
    return Identity(user, device, door)


OWNER, ADMIN, ADULT, CHILD, GUEST = (ident(r) for r in ("owner", "admin", "adult", "child", "guest"))
TABLET = ident(device_role="wall_tablet")
ADULT_AT_TABLET = ident("adult", device_role="wall_tablet")


@pytest.fixture
def db(tmp_path):
    d = Database(tmp_path / "data" / "mantel.db")
    with d.conn:
        for uid, role in (("owner-id", "owner"), ("admin-id", "admin"), ("adult-id", "adult"),
                          ("child-id", "child"), ("guest-id", "guest")):
            d.conn.execute("INSERT INTO users (id, name, role, kind, created, updated) VALUES (?,?,?,?,1,1)",
                           (uid, role.title(), role, "hk"))
    yield d
    d.close()


@pytest.fixture
def now():
    return [1_000_000.0]


@pytest.fixture
def store(db, now):
    return S.SettingsStore(db.conn, lambda: now[0])


async def seeded(store):
    async def fetch():
        return json.loads(json.dumps(PANEL))
    await S.import_settings(store, fetch, actor=S.Actor(label="test"))
    return store


@pytest.fixture
async def svc(store):
    await seeded(store)
    return S.SettingsService(store, S.SettingsHooks(may_configure=S.rbac_may_configure(clock=lambda: 1_000_000.0)),
                             S.ThinModel())


class Feed:
    def __init__(self):
        self.events = []

    def __call__(self, payload):
        self.events.append(payload)


# ------------------------------------------------------------------------------------- migration
def test_migration_creates_the_tables_and_history_is_append_only(db, store):
    names = {r[0] for r in db.conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    assert {"settings_docs", "settings_history", "settings_import"} <= names
    assert db.conn.execute("SELECT name FROM schema_version WHERE version=3").fetchone()[0] == "settings"
    store.write([("house", "settings", {"look": {"glass": "blur"}})], actor=S.Actor(label="t"))
    with pytest.raises(sqlite3.DatabaseError, match="append-only"):
        with db.conn:
            db.conn.execute("UPDATE settings_history SET actor='someone else'")
    with pytest.raises(sqlite3.DatabaseError, match="append-only"):
        with db.conn:
            db.conn.execute("DELETE FROM settings_history")
    with pytest.raises(sqlite3.IntegrityError):
        with db.conn:
            db.conn.execute("INSERT INTO settings_docs (scope, key, version, body, updated) VALUES ('nope','k',1,'{}',1)")


# ----------------------------------------------------------------------------- versions, history
def test_versions_history_and_diff(store, now):
    a = S.Actor(user_id="owner-id", role="owner")
    [v1] = store.write([("house", "settings", {"look": {"glass": "blur", "frost": 40}})], actor=a, message="m1")
    assert (v1.version, v1.updated_by) == (1, "owner-id")
    assert store.write([("house", "settings", {"look": {"glass": "blur", "frost": 40}})], actor=a) == []   # unchanged
    now[0] += 60
    [v2] = store.write([("house", "settings", {"look": {"glass": "clear", "frost": 40}, "sky": {"x": 1}})],
                       actor=S.Actor(user_id="admin-id", role="admin", device_id="dev-9"), message="hk_frontend/settings/set")
    assert v2.version == 2 and store.get("house", "settings").version == 2
    hist = store.history("house", "settings")
    assert [h["version"] for h in hist] == [2, 1]
    assert hist[0]["diff"] == {"added": {"sky": {"x": 1}}, "removed": {}, "changed": {"look.glass": ["blur", "clear"]}}
    assert (hist[0]["actor"], hist[0]["actor_role"], hist[0]["device"], hist[0]["created"], hist[0]["message"]) == \
        ("admin-id", "admin", "dev-9", 1_000_060.0, "hk_frontend/settings/set")
    assert hist[0]['actor_name'] == 'Admin'
    assert hist[1]["diff"]["added"] == {"look": {"glass": "blur", "frost": 40}}
    assert "body" not in hist[0] and store.history("house", "settings", bodies=True)[1]["body"] == v1.body


def test_key_order_is_kept_and_a_reorder_alone_is_no_version(store):
    a = S.Actor(label="t")
    store.write([("house", "custom_pages", {"items": [{"view": {"cards": [{"type": "tile", "entity": "light.x"}]}}]})], actor=a)
    card = store.get("house", "custom_pages").body["items"][0]["view"]["cards"][0]
    assert list(card) == ["type", "entity"]                         # a card's YAML reads back as it was written
    assert store.write([("house", "custom_pages", {"items": [{"view": {"cards": [{"entity": "light.x", "type": "tile"}]}}]})],
                       actor=a) == []


def test_restore_makes_a_new_version_from_an_old_body(store):
    a = S.Actor(user_id="owner-id", role="owner")
    store.write([("board", "dashboard-x", {"menu": "auto"})], actor=a)
    store.write([("board", "dashboard-x", {"menu": "tabbar"})], actor=a)
    got = store.restore("board", "dashboard-x", 1, actor=S.Actor(user_id="admin-id", role="admin"))
    assert got.version == 3 and got.body == {"menu": "auto"}
    h = store.history("board", "dashboard-x")
    assert (h[0]["action"], h[0]["source"], h[0]["actor"]) == ("restore", "v1", "admin-id")
    assert store.restore("board", "dashboard-x", 1, actor=a) is None          # already that body: no version
    with pytest.raises(S.SettingsError) as err:
        store.restore("board", "dashboard-x", 9, actor=a)
    assert err.value.code == "no_version"


def test_a_multi_document_write_is_all_or_nothing(store):
    a = S.Actor(label="t")
    store.write([("board", "b1", {"menu": "auto"})], actor=a)
    with pytest.raises(S.SettingsError):
        store.write([("board", "b1", {"menu": "open"}), ("nope", "x", {})], actor=a)
    assert store.get("board", "b1").body == {"menu": "auto"} and store.get("board", "b1").version == 1
    with pytest.raises(S.SettingsError) as err:
        store.write([("board", "b1", {"menu": "open"})], actor=a, expect={("board", "b1"): 7})
    assert err.value.code == "conflict"
    with pytest.raises(S.SettingsError) as err:
        store.write([("board", "b1", {"blob": "x" * (S.MAX_DOC + 1)})], actor=a)
    assert err.value.code == "too_big"


# ------------------------------------------------------------------------------------ the model
HOUSE = {"look": {"glass": "blur", "flat": False, "frost": 40}, "weather": {"entity": "weather.home", "place": "X"},
         "calendar": {"entities": ["calendar.a"]}, "sky": {}}


@pytest.mark.parametrize("changes, errors", [
    ({"look.glass": "clear"}, {}),
    ({"look.frost": 70, "weather.place": "Y"}, {}),
    ({"sky.anything_new": "ok"}, {}),                                 # a section with no stored keys yet
    ({"look.glass": True}, {"look.glass": "text"}),
    ({"look.flat": "yes"}, {"look.flat": "bool"}),
    ({"look.nope": 1}, {"look.nope": "unknown"}),
    ({"nosection.key": 1}, {"nosection.key": "unknown"}),
    ({"look": {"glass": "clear"}}, {"look": "unknown"}),
    ({"weather.entity": "not an entity"}, {"weather.entity": "entity"}),
    ({"weather.entity": None}, {}),
    ({"calendar.entities": ["calendar.b", "bad"]}, {"calendar.entities": "entity"}),
    ({"sidebar": False}, {"sidebar": "ha_only"}),
    ({"files_folder": "/config/x"}, {"files_folder": "ha_only"}),
    ({"sky.reset": True}, {"sky.reset": "needs_model"}),
    ({"look.flat_colors.accent": "red"}, {"look.flat_colors.accent": "needs_model"}),
    ({"look.glass": "clear", "look.flat": 3}, {"look.flat": "bool"}),           # all or nothing
    ({"weather.place": "x" * (S.MAX_VALUE + 10)}, {"weather.place": "too_big"}),
    ({"weather.place": float("nan")}, {"weather.place": "invalid"}),
])
def test_house_checks(changes, errors):
    new, got = S.ThinModel().apply_house(HOUSE, changes)
    assert got == errors
    if errors:
        assert new == HOUSE
    else:
        for path, value in changes.items():
            section, key = path.split(".")
            assert new[section][key] == value
    assert HOUSE["look"]["glass"] == "blur"                                      # never mutated


def test_board_tablet_and_user_checks():
    m = S.ThinModel()
    board = {"menu": "auto", "tabs": 6, "headers": {"home": True}}
    assert m.apply_board(board, {"menu": "tabbar", "tabs": 4}) == ({"menu": "tabbar", "tabs": 4, "headers": {"home": True}}, {})
    assert m.apply_board(board, {"menu.x": 1})[1] == {"menu.x": "needs_model"}
    assert m.apply_board(board, {"unknown_key": 1})[1] == {"unknown_key": "unknown"}
    assert m.apply_board(board, {"tabs": "six"})[1] == {"tabs": "number"}
    with pytest.raises(S.SettingsError):
        m.apply_board(board, {})
    with pytest.raises(S.SettingsError):
        m.apply_board(board, {f"k{i}": 1 for i in range(S.MAX_CHANGES + 1)})
    tablet = {"name": "Kitchen", "screen": "dashboard-kitchen", "uid": "tablet_kitchen"}
    assert m.apply_tablet(tablet, {"name": "  Den  "}, "kitchen")[0]["name"] == "Den"
    assert m.apply_tablet(tablet, {"name": "  "}, "kitchen")[1] == {"name": "name_needed"}
    assert m.apply_tablet(tablet, {"uid": "other"}, "kitchen")[1] == {"uid": "unknown"}
    mine, err = m.apply_user({}, {"look.glass": "clear"}, HOUSE)
    assert (mine, err) == ({"look": {"glass": "clear"}}, {})
    assert m.apply_user(mine, {"look.glass": None}, HOUSE) == ({}, {})
    assert m.apply_user({}, {"weather.place": "Mine"}, HOUSE)[1] == {"weather.place": "not_personal"}
    assert m.apply_user({}, {"look.glass": 1}, HOUSE)[1] == {"look.glass": "text"}
    chip, err = m.chip(" Battery ", None, {"type": "custom:x"})
    assert chip == {"name": "Battery", "after": "end", "card": {"type": "custom:x"}} and not err
    assert m.chip("", "middle", {"type": ""})[1] == {"name": "name_needed", "after": "choice", "card": "chip_card"}
    assert m.chip("x", "end", {"type": "t", "big": "x" * S.CHIP_CARD_MAX})[1] == {"card": "chip_card"}


def test_hk_core_model_plugs_in_when_present(monkeypatch):
    calls = []
    fake = types.ModuleType("hk_core.settings.changes")
    schema = types.ModuleType("hk_core.settings.model")
    schema.merged = lambda options: {**{"look": {"glass": "blur"}}, **options["dashboard"]}

    def apply_house(options, changes):
        calls.append(changes)
        if "look.glass" in changes and changes["look.glass"] not in ("blur", "clear"):
            return options, {"look.glass": "choice"}
        return {"dashboard": {**options["dashboard"], "look": {"glass": changes.get("look.glass", "blur")}}}, {}
    fake.apply_house = apply_house
    fake.apply_board = lambda data, changes: ({**data, **changes}, {})
    fake.apply_tablet = lambda data, changes, tid: ({**data, **changes}, {})
    monkeypatch.setitem(sys.modules, "hk_core.settings.changes", fake)
    monkeypatch.setitem(sys.modules, "hk_core.settings.model", schema)
    model = S.load_model()
    assert isinstance(model, S.HkCoreModel)
    assert model.apply_house({"look": {"glass": "blur"}}, {"look.glass": "clear"}) == ({"look": {"glass": "clear"}}, {})
    assert model.apply_house({"look": {"glass": "blur"}}, {"look.glass": "rainbow"})[1] == {"look.glass": "choice"}
    assert model.apply_house({}, {"sidebar": True})[1] == {"sidebar": "ha_only"} and len(calls) == 2
    del fake.apply_tablet
    assert type(S.load_model()) is S.ThinModel                     # incomplete: the thin model, not half of one


def test_the_real_hk_core_settings_model_is_the_one_used():
    # hk_core/settings/ is in the repo: saves are checked by the same model HA uses
    model = S.load_model()
    assert isinstance(model, S.HkCoreModel)
    ok, errors = model.apply_house({}, {"sky.decorations": False})
    assert errors == {} and ok["sky"]["decorations"] is False, "a real setting is saved through hk_core's checks"
    _, bad = model.apply_house({}, {"sky.decorations": "rainbow"})
    assert bad, "a wrong value is refused by name"


# ---------------------------------------------------------------------------------- RBAC on saves
@pytest.mark.parametrize("who, scope, ok", [
    (OWNER, S.Scope("house", "settings"), True),
    (ADMIN, S.Scope("house", "settings"), True),
    (ADMIN, S.Scope("board", "dashboard-kitchen"), True),
    (ADULT, S.Scope("house", "settings"), False),
    (ADULT, S.Scope("board", "dashboard-kitchen"), False),
    (ADULT, S.Scope("tablet", "kitchen"), False),
    (ADULT, S.Scope("user", "adult-id"), True),                    # their own: feature profile
    (ADULT, S.Scope("user", "child-id"), False),                   # someone else's: feature settings
    (CHILD, S.Scope("user", "child-id"), True),
    (GUEST, S.Scope("user", "guest-id"), False),
    (OWNER, S.Scope("user", "adult-id"), True),
    (TABLET, S.Scope("house", "settings"), False),                 # a wall tablet alone
    (ADULT_AT_TABLET, S.Scope("user", "adult-id"), False),         # the person's rights ∩ the tablet's
    (ident("owner", door="tunnel"), S.Scope("house", "settings"), True),
    (None, S.Scope("house", "settings"), False),
    ({"user_id": "owner-id", "role": "owner"}, S.Scope("house", "settings"), True),
])
def test_rbac_may_configure(who, scope, ok):
    assert S.rbac_may_configure(clock=lambda: 1.0)(who, scope) is ok


async def test_a_screens_save_is_answered_as_read_so_its_side_pane_groups_survive_the_next_change(store):
    # (2026-11-01, the owner: setting the Side Pane's Dim on one screen "deleted my whole side pane configuration":
    # board/set's answer was the stored document, without side_pane_read, and the settings page, which keeps the
    # answer as the screen, saved its next change as that one group alone)
    await seeded(store)
    svc = S.SettingsService(store, S.SettingsHooks(may_configure=S.rbac_may_configure(clock=lambda: 1_000_000.0)), S.load_model())
    own = {"side": "left", "dashboard": {"show": "home", "sections": [{"kind": "weather"}, {"kind": "calendar"}]}}
    got = await svc.save(OWNER, {"type": "hk_frontend/board/set", "dashboard": "dashboard-kitchen", "changes": {"side_pane": own}})
    read = got["board"]["side_pane_read"]
    assert read["own"] == ["side", "dashboard"] and read["dashboard"] == own["dashboard"], "answered as read, its own groups named"
    # what the page then saves for one more group: the groups the answer says are the screen's, and the new one
    mine = {g: read[g] for g in read["own"]}
    got = await svc.save(OWNER, {"type": "hk_frontend/board/set", "dashboard": "dashboard-kitchen",
                                 "changes": {"side_pane": {**mine, "dim": "medium"}}})
    assert got["board"]["side_pane_read"]["own"] == ["side", "dashboard", "dim"]
    assert got["board"]["side_pane_read"]["dashboard"]["sections"] == own["dashboard"]["sections"], "nothing of the pane lost"


async def test_owner_and_admin_save_house_wide_adults_only_their_own(svc, store):
    got = await svc.save(OWNER, {"type": "hk_frontend/settings/set", "changes": {"look.glass": "clear"}})
    assert got["settings"]["look"]["glass"] == "clear"
    await svc.save(ADMIN, {"type": "hk_frontend/board/set", "dashboard": "dashboard-kitchen", "changes": {"menu": "tabbar"}})
    for who, msg in ((ADULT, {"type": "hk_frontend/settings/set", "changes": {"look.glass": "blur"}}),
                     (ADULT, {"type": "hk_frontend/board/set", "dashboard": "dashboard-kitchen", "changes": {"menu": "off"}}),
                     (ADULT, {"type": "mantel/settings/user/set", "user_id": "child-id", "changes": {"look.glass": "blur"}}),
                     (TABLET, {"type": "hk_frontend/tablet/set", "tablet": "kitchen", "changes": {"name": "Mine"}}),
                     (GUEST, {"type": "mantel/settings/user/set", "changes": {"look.glass": "blur"}})):
        with pytest.raises(S.SettingsError) as err:
            await svc.save(who, msg)
        assert err.value.code == "forbidden", msg
    mine = await svc.save(ADULT, {"type": "mantel/settings/user/set", "changes": {"look.glass": "frosted"}})
    assert mine == {"user_id": "adult-id", "settings": {"look": {"glass": "frosted"}}}
    other = await svc.save(OWNER, {"type": "mantel/settings/user/set", "user_id": "child-id", "changes": {"sky.hemisphere": "south"}})
    assert other["settings"] == {"sky": {"hemisphere": "south"}}
    with pytest.raises(S.SettingsError) as err:
        await svc.save(OWNER, {"type": "mantel/settings/user/set", "user_id": "nobody", "changes": {"look.glass": "x"}})
    assert err.value.code == "no_user"
    assert svc.house_settings()["look"]["glass"] == "clear"
    assert "glass" not in store.get("house", "settings").body["look"], "the default again: not stored (SET-2)"
    assert store.get("board", "dashboard-kitchen").body["menu"] == "tabbar"
    assert store.history("house", "settings")[0]["actor"] == "owner-id"


async def test_saves_check_shapes_and_answer_like_ha(svc, store):
    with pytest.raises(S.SettingsError) as err:
        await svc.save(OWNER, {"type": "hk_frontend/settings/set", "changes": {"look.glass": 5, "look.frost": 10}})
    assert err.value.code == "invalid_format" and json.loads(str(err.value)) == {"look.glass": "text"}
    assert store.get("house", "settings").body["look"]["frost"] == 40              # nothing written
    with pytest.raises(S.SettingsError) as err:
        await svc.save(OWNER, {"type": "hk_frontend/settings/set", "changes": {}, "extra": 1})
    assert json.loads(str(err.value)) == {"extra": "unexpected"}
    with pytest.raises(S.SettingsError) as err:
        await svc.save(OWNER, {"type": "hk_frontend/board/set", "dashboard": "dashboard-none", "changes": {"menu": "x"}})
    assert err.value.code == "no_item"
    with pytest.raises(S.SettingsError) as err:
        await svc.save(OWNER, {"type": "hk_frontend/tablet/set", "tablet": "den", "changes": {"name": "x"}})
    assert err.value.code == "no_tablet"
    assert await svc.save(OWNER, {"type": "hk_frontend/setup/done", "done": False}) == {"setup_done": False}
    assert await svc.save(OWNER, {"type": "hk_frontend/calendar/color", "key": "event-1", "color": "teal"}) == \
        {"event_colors": {"event-1": "teal"}}
    with pytest.raises(S.SettingsError):
        await svc.save(OWNER, {"type": "hk_frontend/calendar/color", "key": "event-1", "color": "plaid"})
    # (2026-11-29) an event a chore with a glyph, a day's chore ticked off, and the chore unmarked
    got = await svc.save(OWNER, {"type": "hk_frontend/calendar/mark", "key": "uid:trash", "chore": True, "glyph": "mdi:trash-can"})
    assert got["event_marks"] == {"uid:trash": {"chore": True, "glyph": "mdi:trash-can"}}
    day = __import__("datetime").date.today().isoformat()
    got = await svc.save(OWNER, {"type": "hk_frontend/calendar/mark", "key": "uid:trash", "day": day, "done": True})
    assert got["chores_done"] == ["uid:trash@" + day]
    got = await svc.save(OWNER, {"type": "hk_frontend/calendar/mark", "key": "uid:trash", "chore": False, "glyph": None})
    assert got["event_marks"] == {}
    with pytest.raises(S.SettingsError):
        await svc.save(OWNER, {"type": "hk_frontend/calendar/mark", "key": "uid:trash", "glyph": "a broom"})
    t = await svc.save(OWNER, {"type": "hk_frontend/tablet/set", "tablet": "kitchen", "changes": {"name": "Galley"}})
    assert t["tablet"]["name"] == "Galley" and "parts" not in t["tablet"]


async def test_a_chore_is_ticked_off_by_whoever_is_at_the_tablet_but_marked_only_by_who_configures(store):
    # (2026-11-29, the owner: "I get not allowed when I try and complete a chore" -- from the wall tablet)
    svc = S.SettingsService(store, S.SettingsHooks(may_configure=S.rbac_may_configure(clock=lambda: 1_000_000.0),
                                                   may_control=S.rbac_may_control(clock=lambda: 1_000_000.0)), S.load_model())
    day = __import__("datetime").date.today().isoformat()
    for who in (TABLET, CHILD, ADULT):
        got = await svc.save(who, {"type": "hk_frontend/calendar/mark", "key": "uid:trash", "day": day, "done": True})
        assert got["chores_done"] == ["uid:trash@" + day]
    with pytest.raises(S.SettingsError) as err:
        await svc.save(GUEST, {"type": "hk_frontend/calendar/mark", "key": "uid:trash", "day": day, "done": False})
    assert err.value.code == "forbidden"
    for mark in ({"chore": True}, {"glyph": "mdi:broom"}, {"chore": True, "day": day, "done": True}):
        with pytest.raises(S.SettingsError) as err:
            await svc.save(TABLET, {"type": "hk_frontend/calendar/mark", "key": "uid:trash", **mark})
        assert err.value.code == "forbidden"


async def test_a_screen_save_with_the_version_it_opened_is_refused_once_that_version_is_old(svc, store):
    """SET-7: board/set's optional expect_version (from panel/get's versions) is checked against the stored
    version: the same saves and answers the new one; an older one is a `conflict` and writes nothing; none at
    all (Save Anyway) saves as before."""
    opened = (await svc.panel_get(OWNER, {"type": "hk_frontend/panel/get"}))["versions"]["board/dashboard-kitchen"]
    got = await svc.save(OWNER, {"type": "hk_frontend/board/set", "dashboard": "dashboard-kitchen",
                                 "expect_version": opened, "changes": {"menu": "tabbar"}})
    assert got["board"]["menu"] == "tabbar" and got["version"] == opened + 1 == store.get("board", "dashboard-kitchen").version
    with pytest.raises(S.SettingsError) as err:
        await svc.save(OWNER, {"type": "hk_frontend/board/set", "dashboard": "dashboard-kitchen",
                               "expect_version": opened, "changes": {"menu": "off"}})
    assert err.value.code == "conflict"
    assert store.body("board", "dashboard-kitchen")["menu"] == "tabbar" and store.get("board", "dashboard-kitchen").version == opened + 1
    for bad in ("1", True, None, 1.0):
        with pytest.raises(S.SettingsError) as err:
            await svc.save(OWNER, {"type": "hk_frontend/board/set", "dashboard": "dashboard-kitchen",
                                   "expect_version": bad, "changes": {"menu": "off"}})
        assert err.value.code == "invalid_format" and err.value.fields == {"expect_version": "number"}, bad
    got = await svc.save(OWNER, {"type": "hk_frontend/board/set", "dashboard": "dashboard-kitchen", "changes": {"menu": "off"}})
    assert got["board"]["menu"] == "off" and got["version"] == opened + 2
    # nothing changed: no new version, and the answer says the one it is
    got = await svc.save(OWNER, {"type": "hk_frontend/board/set", "dashboard": "dashboard-kitchen",
                                 "expect_version": opened + 2, "changes": {"menu": "off"}})
    assert got["version"] == opened + 2


async def test_chips_save_and_remove_from_every_screen(svc, store):
    got = await svc.save(OWNER, {"type": "hk_frontend/chip/save", "name": "Fictional Pool", "card": {"type": "custom:x"}})
    assert got["key"] == "fictional-pool" and [c["key"] for c in got["custom_chips"]] == ["battery", "fictional-pool"]
    got = await svc.save(OWNER, {"type": "hk_frontend/chip/save", "key": "fictional-pool", "name": "Pool", "after": "lights",
                                 "card": {"type": "custom:y"}})
    assert [c for c in got["custom_chips"] if c["key"] == "fictional-pool"][0]["after"] == "lights"
    with pytest.raises(S.SettingsError) as err:
        await svc.save(OWNER, {"type": "hk_frontend/chip/save", "key": "gone", "name": "X", "card": {"type": "t"}})
    assert json.loads(str(err.value)) == {"key": "chip_gone"}
    before = store.get("board", "dashboard-kitchen").version
    await svc.save(OWNER, {"type": "hk_frontend/chip/remove", "key": "battery"})
    board = store.get("board", "dashboard-kitchen")
    assert board.body["chips"] == ["lights"] and board.body["chips_custom"] == [] and board.version == before + 1
    assert [c["key"] for c in store.body("house", "custom_chips")["items"]] == ["fictional-pool"]


async def test_history_get_and_restore_through_the_api(svc, store):
    await svc.save(OWNER, {"type": "hk_frontend/settings/set", "changes": {"weather.place": "Elsewhere"}})
    h = await svc.history(ADMIN, {"type": "mantel/settings/history", "scope": "house", "key": "settings"})
    assert h["version"] == 2 and [x["action"] for x in h["history"]] == ["set", "import"]
    assert h["history"][0]["diff"]["changed"] == {"weather.place": ["Fictional Town", "Elsewhere"]}
    with pytest.raises(Forbidden):
        await svc.history(ADULT, {"type": "mantel/settings/history", "scope": "house", "key": "settings"})
    own = await svc.history(ADULT, {"type": "mantel/settings/history", "scope": "user", "key": "adult-id"})
    assert own["version"] == 0 and own["history"] == []
    r = await svc.save(OWNER, {"type": "mantel/settings/restore", "scope": "house", "key": "settings", "version": 1})
    assert r == {"scope": "house", "key": "settings", "version": 3, "restored_from": 1, "changed": True}
    assert store.body("house", "settings")["weather"]["place"] == "Fictional Town"
    got = await svc.get(OWNER, {"type": "mantel/settings/get", "scope": "house", "key": "settings"})
    assert got["version"] == 3
    with pytest.raises(S.SettingsError) as err:
        await svc.save(ADULT, {"type": "mantel/settings/restore", "scope": "house", "key": "settings", "version": 1})
    assert err.value.code == "forbidden"
    with pytest.raises(S.SettingsError) as err:
        await svc.save(OWNER, {"type": "mantel/settings/restore", "scope": "house", "key": "catalog", "version": 1})
    assert err.value.code == "forbidden"
    with pytest.raises(S.SettingsError) as err:
        await svc.save(OWNER, {"type": "mantel/settings/restore", "scope": "house", "key": "settings", "version": 99})
    assert err.value.code == "no_version"


# ------------------------------------------------------------------------- refusals: HA and later
def _client_writes():
    src = (ROOT / "web/client/hk-client.js").read_text()
    block = re.search(r"var WRITES = \[(.*?)\];", src, re.S).group(1)
    return set(re.findall(r"'([^']+)'", block))


def test_every_frontend_write_is_classified():
    writes = _client_writes()
    assert writes and writes <= set(S.SAVE_KINDS), sorted(writes - set(S.SAVE_KINDS))
    assert S.SETTINGS_SAVES <= writes
    assert not (S.SETTINGS_SAVES | S.MANTEL_SAVES) & (S.HA_WRITES | S.NOT_YET)


@pytest.mark.parametrize("t, code", [
    ("hk_frontend/talk/live", "ha_write"), ("input_select/create", "ha_write"), ("lovelace/dashboards/create", "ha_write"),
    ("call_service", "ha_write"), ("hk_frontend/tablet/act", "ha_write"), ("image/delete", "ha_write"),
    ("hk_notify/mute", "not_yet"),
    ("get_states", "unknown_type"), ("hk_frontend/panel/get", "unknown_type"),
])
async def test_saves_that_touch_ha_or_are_not_here_are_refused(svc, t, code):
    with pytest.raises(S.SettingsError) as err:
        await svc.save(OWNER, {"type": t, "changes": {}})
    assert err.value.code == code


# ----------------------------------------------------------------------------------- the feed
async def test_feed_payload_and_events_after_a_save(svc):
    feeds = {who: Feed() for who in ("owner", "adult", "child")}
    ends = [svc.subscribe_feed(OWNER, feeds["owner"]), svc.subscribe_feed(ADULT, feeds["adult"]),
            svc.subscribe_feed(CHILD, feeds["child"])]
    first = feeds["owner"].events[0]
    assert first["configured"] is True and first["weather"]["place"] == "Fictional Town"
    assert "counts" not in first and first["boards"]["dashboard-kitchen"]["menu"] == "auto"
    assert first["tablet_items"]["kitchen"]["screen"] == "dashboard-kitchen"
    assert [p["path"] for p in first["custom_pages"]] == ["fictional-page"] and first["personal"] == {}
    await svc.save(OWNER, {"type": "hk_frontend/settings/set", "changes": {"weather.place": "Saved Town"}})
    assert [len(f.events) for f in feeds.values()] == [2, 2, 2]
    assert all(f.events[-1]["weather"]["place"] == "Saved Town" for f in feeds.values())
    await svc.save(ADULT, {"type": "mantel/settings/user/set", "changes": {"look.glass": "clear"}})
    assert [len(f.events) for f in feeds.values()] == [2, 3, 2]                       # only that person's feed
    assert feeds["adult"].events[-1]["look"]["glass"] == "clear" and feeds["adult"].events[-1]["personal"] == \
        {"look": {"glass": "clear"}}
    assert feeds["owner"].events[-1]["look"]["glass"] == "blur"
    await svc.save(OWNER, {"type": "hk_frontend/settings/set", "changes": {"weather.place": "Saved Town"}})
    assert [len(f.events) for f in feeds.values()] == [2, 3, 2]                       # unchanged: no event
    for end in ends:
        end()
    await svc.save(OWNER, {"type": "hk_frontend/settings/set", "changes": {"weather.place": "Later"}})
    assert [len(f.events) for f in feeds.values()] == [2, 3, 2]


async def test_publish_sends_only_to_subscribers_whose_frame_changed(svc):
    """2026-10-29: a publish rebuilt and re-sent every subscriber's frame, identical or not. Now a subscriber is
    sent nothing when its frame is the one it holds; a first subscribe always sends; a change sends."""
    owner, adult = Feed(), Feed()
    ends = [svc.subscribe_feed(OWNER, owner), svc.subscribe_feed(ADULT, adult)]
    assert (len(owner.events), len(adult.events)) == (1, 1)                  # a first frame, always
    assert svc.publish() == 0 and (len(owner.events), len(adult.events)) == (1, 1)     # nothing changed: nothing sent
    await svc.save(ADULT, {"type": "mantel/settings/user/set", "changes": {"look.glass": "clear"}})
    assert (len(owner.events), len(adult.events)) == (1, 2)                  # only the person whose frame changed
    assert svc.publish() == 0 and len(adult.events) == 2
    await svc.save(OWNER, {"type": "hk_frontend/settings/set", "changes": {"weather.place": "Saved Town"}})
    assert (len(owner.events), len(adult.events)) == (2, 3)                  # a house change reaches everyone
    # a subscriber that comes back (the same person, a new subscription) is sent a first frame again
    ends[1]()
    again = Feed()
    ends.append(svc.subscribe_feed(ADULT, again))
    assert len(again.events) == 1 and again.events[0] == adult.events[-1]
    assert svc.publish() == 0 and len(again.events) == 1
    for end in ends:
        end()


async def test_publish_always_tells_an_in_process_listener(svc):
    """linked_house and the feature host subscribe with no identity and re-read the store on every publish: they
    keep being told, even when the frame they were given is the same."""
    heard = Feed()
    end = svc.subscribe_feed(None, heard)
    assert len(heard.events) == 1
    assert svc.publish() == 1 and svc.publish() == 1 and len(heard.events) == 3
    end()


async def test_a_listener_that_failed_is_sent_the_frame_again(svc):
    calls = []

    def flaky(payload):
        calls.append(payload)
        if len(calls) == 2:
            raise RuntimeError("lost")
    end = svc.subscribe_feed(OWNER, flaky)
    await svc.save(OWNER, {"type": "hk_frontend/settings/set", "changes": {"weather.place": "Saved Town"}})
    assert len(calls) == 2                                                   # (it raised; the others go on)
    assert svc.publish() == 1 and len(calls) == 3                            # the failed frame is not remembered as held
    assert svc.publish() == 0
    end()


async def test_the_feed_sends_discover_rows_as_queries_not_keys(svc):
    """Browse Music's Discover rows are stored as keys but go to a screen as the queries (HA's as_client:
    discover_rows), which hk-library.js runs as music_assistant.get_library. Sent as keys, every shelf asked
    for nothing and drew empty (the house, 2026-10-18)."""
    await svc.save(OWNER, {"type": "hk_frontend/settings/set",
                           "changes": {"browse.discover": ["recent_playlists", "favourite_radio", "no_such_row"]}})
    feed = Feed()
    end = svc.subscribe_feed(OWNER, feed)
    rows = feed.events[0]["browse"]["discover"]
    assert rows == [
        {"key": "recent_playlists", "title": "Recently played playlists", "media_type": "playlist",
         "order_by": "last_played_desc"},
        {"key": "favourite_radio", "title": "Favorite radio", "media_type": "radio", "favorite": True}]
    assert svc.house_settings()["browse"]["discover"][:2] == ["recent_playlists", "favourite_radio"]   # stored as keys
    end()


async def test_panel_get_shape_and_rights(svc):
    p = await svc.panel_get(ADMIN, {"type": "hk_frontend/panel/get"})
    for key in ("entry_id", "settings", "boards", "tablets", "popups", "custom_pages", "custom_chips", "accessories",
                "setup_done", "choices", "presets", "chip_kinds", "page_kinds", "dashboards", "users", "kiosk_devices"):
        assert key in p, key
    # the merged settings, as HA's panel/get answers them (stored as the differences: SET-2)
    assert p["settings"]["counts"]["lights"] is None and p["settings"]["look"]["glass"] == "blur"
    assert set(p["settings"]) == set(M.merged(None)) and p["setup_done"] is True
    assert p["custom_pages"][0]["used_on"] == ["dashboard-kitchen"] and p["tablets"]["kitchen"]["parts"] == {}
    assert p["choices"] == {"themes": ["halloween"]} and p["users"] == []
    # the screens: one per board, in HA's panel/get shape, so Screens counts them and each opens
    assert p["dashboards"] == [{"path": "dashboard-kitchen", "title": "Kitchen", "mode": "mantel", "id": None,
                                "generated": True, "require_admin": False, "item": "dashboard-kitchen", "icon": None}]
    assert p["versions"]["house/settings"] == 1
    with pytest.raises(Forbidden):
        await svc.panel_get(ADULT, {"type": "hk_frontend/panel/get"})


def test_screen_titles_from_boards(svc):
    st = type(svc)
    assert st.screen_title("dashboard-living-room", {}) == "Living Room"
    assert st.screen_title("hk-front_door", {}) == "Front Door"
    assert st.screen_title("dashboard-x", {"title": " Den "}) == "Den"
    assert st.screen_title("plain", {}) == "Plain"
    out = svc.dashboards({"dashboard-b": {}, "dashboard-a": {"title": "Zed", "icon": "mdi:sofa"}, "dashboard-c": {}})
    assert [d["title"] for d in out] == ["B", "C", "Zed"] and out[2]["icon"] == "mdi:sofa" and out[2]["item"] == "dashboard-a"


# ---------------------------------------------------------------------------- read-proxy allowlist
class SettingsHa(FakeHa):
    """The fake HA, also answering HK Settings' one read with fictional settings."""

    def __init__(self, panel=None):
        super().__init__()
        self.panel = PANEL if panel is None else panel

    async def answer(self, ws, msg):
        if msg.get("type") == "hk_frontend/panel/get":
            return await ws.send_json({"id": msg["id"], "type": "result", "success": True, "result": self.panel})
        return await super().answer(ws, msg)


@pytest.fixture
async def ha():
    fake = SettingsHa()
    async with TestServer(fake.app()) as server:
        proxy = ReadProxy(str(server.make_url("")).rstrip("/"), HA_TOKEN)
        yield type("Ha", (), dict(fake=fake, proxy=proxy, url=str(server.make_url("")).rstrip("/")))
        await proxy.close()


def test_panel_get_is_on_the_allowlist_as_a_server_only_read():
    assert READ_ALLOWED["hk_frontend/panel/get"] == frozenset()
    assert SERVER_ONLY_READS == {"hk_frontend/panel/get", "hk_notify/settings/get", "hk_clean_areas/settings/get",
                                 "hk_energy/settings/get", "hk_energy/sources", "mantel/energy/sources", "mantel/page_headers/get", "hk_tv/settings/get",
                                 "hk_music/settings/get", "hk_alarm_pin/settings/get",
                                 "media_source/resolve_media"} and "hk_frontend/panel/get" in RULES
    readproxy.check_read({"type": "hk_frontend/panel/get"})
    with pytest.raises(ReadBlocked):
        readproxy.check_read({"type": "hk_frontend/panel/get", "entry_id": "x"})
    for write in ("hk_frontend/settings/set", "hk_frontend/board/set", "hk_frontend/setup/done"):
        assert write not in READ_ALLOWED


async def test_a_page_can_never_read_panel_get_from_ha(ha):
    with pytest.raises(ReadBlocked):
        await ha.proxy.request({"type": "hk_frontend/panel/get"})            # server.py's Phase 0 path
    reads = FilteredReads(lambda: ha.proxy, Hooks(may_read=lambda who, kind, ids: ids))
    with pytest.raises(ReadBlocked):
        await reads.request("owner", {"type": "hk_frontend/panel/get"})
    assert ha.fake.frames == []                                               # not even a connection
    assert await ha.proxy.read_hk_settings() == PANEL
    assert ha.fake.sent_types() == ["auth", "hk_frontend/panel/get"]


# ------------------------------------------------------------------------------------- the import
async def test_import_from_ha_writes_version_1_and_records_the_source(ha, store):
    got = await S.import_settings(store, ha.proxy.read_hk_settings, actor=S.Actor(user_id="owner-id", role="owner"))
    assert got["imported"] is True and got["source"] == "ha:fictional-entry" and got["skipped"] == []
    assert set(got["written"]) == {"house/settings", "house/setup", "house/popups", "house/custom_pages", "house/custom_chips",
                                   "house/accessories", "house/catalog", "board/dashboard-kitchen", "tablet/kitchen"}
    assert ha.fake.sent_types() == ["auth", "hk_frontend/panel/get"]          # one read, nothing written to HA
    for key in got["written"]:
        scope, k = key.split("/")
        d = store.get(scope, k)
        assert d.version == 1 and d.updated_by == "owner-id"
        h = store.history(scope, k)
        assert len(h) == 1 and (h[0]["action"], h[0]["source"], h[0]["message"]) == \
            ("import", "ha:fictional-entry", "hk_frontend/panel/get")
    assert store.body("house", "settings")["weather"]["place"] == "Fictional Town"
    assert "parts" not in store.body("tablet", "kitchen") and "used_on" not in store.body("house", "custom_pages")["items"][0]
    assert store.body("house", "catalog")["presets"] == [{"key": "tablet"}]
    assert not any(store.get("house", k) for k in ("dashboards", "users", "kiosk_devices"))
    rec = store.import_record()
    assert rec["source"] == "ha:fictional-entry" and rec["read"] == "hk_frontend/panel/get" and len(rec["checksum"]) == 64


async def test_the_import_is_idempotent_and_never_reads_again(ha, store):
    first = await S.import_settings(store, ha.proxy.read_hk_settings, actor=S.Actor(label="cli"))
    store.write([("house", "settings", {**store.body("house", "settings"), "look": {"glass": "clear"}})],
                actor=S.Actor(user_id="owner-id", role="owner"))
    frames = len(ha.fake.frames)
    again = await S.import_settings(store, ha.proxy.read_hk_settings, actor=S.Actor(label="cli"))
    assert again == {"imported": False, "already": store.import_record()}
    assert again["already"]["written"] == first["written"]
    assert len(ha.fake.frames) == frames                                     # HA was not asked again
    assert store.get("house", "settings").version == 2 and store.body("house", "settings")["look"] == {"glass": "clear"}


async def test_the_import_leaves_existing_documents_alone(store):
    store.write([("board", "dashboard-kitchen", {"menu": "open"})], actor=S.Actor(user_id="owner-id"))

    async def fetch():
        return PANEL
    got = await S.import_settings(store, fetch, actor=S.Actor(label="t"))
    assert got["skipped"] == ["board/dashboard-kitchen"] and "board/dashboard-kitchen" not in got["written"]
    assert store.get("board", "dashboard-kitchen").body == {"menu": "open"}


# -------------------------------------------------------------- the generated Home screen (no screens yet)
def test_a_mantel_without_screens_gets_a_generated_home_screen_once(store):
    """A fresh Mantel whose Home Assistant has no HK Frontend: one screen HK's strategy builds from the rooms and
    devices (its pages empty), as Add Screen starts a phones-and-computers screen (hk_core new_board)."""
    from hk_core.settings import model as SM
    assert S.seed_home_screen(store) is True
    doc = store.get("board", "dashboard-home")
    assert doc.version == 1 and doc.body == SM.new_board("personal", None)
    assert doc.body["pages"] == [] and doc.body["home_page"] is True and doc.body["menu"] == "auto"
    [h] = store.history("board", "dashboard-home")
    assert (h["action"], h["source"]) == ("set", "mantel:generated")
    assert S.SettingsService.screen_title("dashboard-home", doc.body) == "Home"
    assert S.seed_home_screen(store) is False and store.get("board", "dashboard-home").version == 1


async def test_no_generated_screen_where_there_are_screens_or_an_import(store):
    store.write([("board", "dashboard-kitchen", {"menu": "open"})], actor=S.Actor(label="t"))
    assert S.seed_home_screen(store) is False and list(store.docs("board")) == ["dashboard-kitchen"]

    async def fetch():
        return {**PANEL, "boards": {}}            # HK Frontend with no screens: the import makes none either
    other = S.SettingsStore(store.conn)
    with other.conn:
        other.conn.execute("DELETE FROM settings_docs")
    await S.import_settings(other, fetch, actor=S.Actor(label="t"))
    assert S.seed_home_screen(other) is False and other.docs("board") == {}     # imported: exactly what came over


async def test_the_import_replaces_the_untouched_generated_screen(store):
    S.seed_home_screen(store)

    async def fetch():
        return PANEL
    got = await S.import_settings(store, fetch, actor=S.Actor(label="t"))
    assert got["replaced"] == ["board/dashboard-home"] and got["skipped"] == []
    assert list(store.docs("board")) == ["dashboard-kitchen"]          # exactly HA's screens
    assert store.history("board", "dashboard-home")[0]["message"] == "replaced by the import"
    assert store.get("board", "dashboard-kitchen").version == 1


async def test_the_import_keeps_a_generated_screen_someone_changed_or_when_ha_has_none(store):
    S.seed_home_screen(store)
    store.write([("board", "dashboard-home", {**store.body("board", "dashboard-home"), "accent": "blue"})],
                actor=S.Actor(user_id="owner-id"))

    async def fetch():
        return PANEL
    got = await S.import_settings(store, fetch, actor=S.Actor(label="t"))
    assert "replaced" not in got and sorted(store.docs("board")) == ["dashboard-home", "dashboard-kitchen"]
    assert store.body("board", "dashboard-home")["accent"] == "blue"


async def test_an_hk_frontend_without_screens_keeps_the_generated_one(store):
    S.seed_home_screen(store)

    async def fetch():
        return {**PANEL, "boards": {}}
    got = await S.import_settings(store, fetch, actor=S.Actor(label="t"))
    assert "replaced" not in got and list(store.docs("board")) == ["dashboard-home"]


@pytest.mark.parametrize("payload", [None, [], {"entry_id": "x"}, {"settings": "nope"}])
async def test_the_import_refuses_what_is_not_hk_settings(store, payload):
    async def fetch():
        return payload
    with pytest.raises(S.SettingsError) as err:
        await S.import_settings(store, fetch, actor=S.Actor(label="t"))
    assert err.value.code == "not_hk_settings" and store.empty() and store.import_record() is None


async def test_two_imports_at_once_write_once(store):
    gate = asyncio.Event()

    async def fetch():
        await gate.wait()
        return json.loads(json.dumps(PANEL))
    a = asyncio.create_task(S.import_settings(store, fetch, actor=S.Actor(label="a")))
    b = asyncio.create_task(S.import_settings(store, fetch, actor=S.Actor(label="b")))
    await asyncio.sleep(0)
    gate.set()
    got = await asyncio.gather(a, b)
    assert sorted(g["imported"] for g in got) == [False, True]
    assert all(len(store.history("house", "settings")) == 1 for _ in got)


def test_the_cli_imports_once_from_ha(tmp_path, capsys):
    from mantel_server.__main__ import main
    fake = SettingsHa()
    loop = asyncio.new_event_loop()
    runner = web.AppRunner(fake.app())
    loop.run_until_complete(runner.setup())
    site = web.TCPSite(runner, "127.0.0.1", 0)
    loop.run_until_complete(site.start())
    port = site._server.sockets[0].getsockname()[1]
    thread = threading.Thread(target=loop.run_forever, daemon=True)
    thread.start()
    try:
        token = tmp_path / "ha_token"
        token.write_text(HA_TOKEN)
        args = ["import-settings", "--data-dir", str(tmp_path / "data"), "--ha-url", f"http://127.0.0.1:{port}",
                "--token-file", str(token)]
        assert main(args) == 0
        assert "imported HK settings from ha:fictional-entry: 10 documents written as version 1" in capsys.readouterr().out
        assert main(args) == 0
        assert "already imported from ha:fictional-entry" in capsys.readouterr().out
        assert fake.sent_types() == ["auth", "hk_frontend/panel/get"]
        assert main(args[:-1] + [str(tmp_path / "missing")]) == 2
    finally:
        asyncio.run_coroutine_threadsafe(runner.cleanup(), loop).result(5)
        loop.call_soon_threadsafe(loop.stop)
        thread.join(5)
    d = Database(tmp_path / "data" / "mantel.db")
    assert d.conn.execute("SELECT COUNT(*) FROM settings_docs").fetchone()[0] == 10      # + house/mantel_features (no features added in HA)
    d.close()


class ServedHa:
    """A fake HA served on a real port from a thread of its own (the CLI runs its own event loop)."""

    def __enter__(self):
        self.fake = SettingsHa()
        self.loop = asyncio.new_event_loop()
        self.runner = web.AppRunner(self.fake.app())
        self.loop.run_until_complete(self.runner.setup())
        site = web.TCPSite(self.runner, "127.0.0.1", 0)
        self.loop.run_until_complete(site.start())
        self.url = f"http://127.0.0.1:{site._server.sockets[0].getsockname()[1]}"
        self.thread = threading.Thread(target=self.loop.run_forever, daemon=True)
        self.thread.start()
        return self

    def __exit__(self, *exc):
        asyncio.run_coroutine_threadsafe(self.runner.cleanup(), self.loop).result(5)
        self.loop.call_soon_threadsafe(self.loop.stop)
        self.thread.join(5)


def save_connection(tmp_path, url, token=HA_TOKEN, key_dir="secrets"):
    """Home Assistant connected the normal way: on Mantel Settings -> Connections, sealed in the data folder."""
    from mantel_server.storage import atrest
    from mantel_server import connections
    files = connections.SealedFiles(tmp_path / "data" / "connections",
                                    atrest.SecretBox(tmp_path / key_dir / atrest.KEY_FILE))
    files.save(connections.Record(kind="ha", url=url, token=token, method="oauth", since=1.0))


def test_the_cli_imports_with_the_connection_saved_on_connections(tmp_path, capsys):
    """The usual Docker/LXC install: ha_token is an empty placeholder and HA was connected on the Connections page.
    The command reaches HA as the server does (connections.ha_in_effect): the saved connection's address and token."""
    from mantel_server.__main__ import main
    empty = tmp_path / "ha_token"
    empty.write_text("")
    with ServedHa() as ha:
        save_connection(tmp_path, ha.url)
        args = ["import-settings", "--data-dir", str(tmp_path / "data"), "--token-file", str(empty),
                "--secrets-dir", str(tmp_path / "secrets")]          # no --ha-url: the saved connection has it
        assert main(args) == 0
        assert "imported HK settings from ha:fictional-entry" in capsys.readouterr().out
        assert main(args) == 0
        assert "already imported" in capsys.readouterr().out
        assert ha.fake.sent_types() == ["auth", "hk_frontend/panel/get"]


def test_the_cli_says_how_to_connect_when_nothing_is_connected(tmp_path, capsys):
    from mantel_server.__main__ import main
    empty = tmp_path / "ha_token"
    empty.write_text("")
    base = ["import-settings", "--data-dir", str(tmp_path / "data"), "--secrets-dir", str(tmp_path / "secrets")]
    assert main(base + ["--token-file", str(empty)]) == 2
    assert "Mantel Settings -> Connections" in capsys.readouterr().err
    assert not (tmp_path / "secrets").exists()               # nothing to open: no at-rest key made for it
    save_connection(tmp_path, "http://127.0.0.1:9", key_dir="other-secrets")   # sealed with another key
    assert main(base + ["--token-file", str(empty)]) == 2
    err = capsys.readouterr().err
    assert "could not be opened" in err and HA_TOKEN not in err


# ------------------------------------------------------------- the client API, wired as P3.7 will
class Page:
    """One client connection: a Ctx whose sends are collected."""

    def __init__(self, identity):
        self.frames = []
        self.ctx = Ctx(send=self._send, identity=identity)

    async def _send(self, msg):
        self.frames.append(msg)

    def of(self, kind, rid=None):
        return [f for f in self.frames if f.get("type") == kind and (rid is None or f.get("id") == rid)]


async def settle():
    for _ in range(5):
        await asyncio.sleep(0)


@pytest.fixture
async def wired(store, ha):
    await seeded(store)
    app = web.Application()
    hub = types.SimpleNamespace(readproxy=ha.proxy)
    readproxy.register(app, hub, Hooks(may_read=lambda who, kind, ids: ids))
    service = S.register(app, hub, S.SettingsHooks(may_configure=S.rbac_may_configure()), store=store,
                         model=S.ThinModel())
    return type("Wired", (), dict(app=app, service=service, handlers=app["ws_handlers"], ha=ha))


async def test_the_pages_reads_and_saves_go_to_the_store_never_ha(wired):
    h = wired.handlers
    assert {"settings_write", "read", "read_subscribe"} <= set(h)
    assert set(S.READS) <= set(wired.app["read_routes"])
    owner, adult = Page(OWNER), Page(ADULT)
    await h["read"](owner.ctx, {"type": "read", "id": 1, "msg": {"type": "hk_frontend/panel/get"}})
    assert owner.of("read_result", 1)[0]["result"]["settings"]["weather"]["place"] == "Fictional Town"
    await h["read"](adult.ctx, {"type": "read", "id": 1, "msg": {"type": "hk_frontend/panel/get"}})
    assert adult.of("read_result", 1)[0]["error"]["code"] == "forbidden"
    await h["read_subscribe"](adult.ctx, {"type": "read_subscribe", "id": 2, "msg": {"type": "hk_frontend/settings/subscribe"}})
    await settle()
    assert adult.of("read_result", 2)[0]["result"] is None
    assert adult.of("read_event", 2)[0]["event"]["weather"]["place"] == "Fictional Town"
    # a save, as the page sends it to HA, inside settings_write -> settings_result, and the feed follows
    await h["settings_write"](owner.ctx, {"type": "settings_write", "id": 3, "msg": {
        "type": "hk_frontend/settings/set", "changes": {"weather.place": "Wired Town"}}})
    await settle()
    assert owner.of("settings_result", 3)[0]["result"]["settings"]["weather"]["place"] == "Wired Town"
    assert adult.of("read_event", 2)[-1]["event"]["weather"]["place"] == "Wired Town"
    await h["settings_write"](adult.ctx, {"type": "settings_write", "id": 4, "msg": {
        "type": "hk_frontend/settings/set", "changes": {"weather.place": "Adult Town"}}})
    assert adult.of("settings_result", 4)[0]["error"]["code"] == "forbidden"
    await h["settings_write"](owner.ctx, {"type": "settings_write", "id": 5, "msg": {"type": "input_select/create", "name": "x"}})
    assert owner.of("settings_result", 5)[0]["error"]["code"] == "ha_write"
    await h["settings_write"](owner.ctx, {"type": "settings_write", "id": 6, "service": "lock.unlock", "msg": {}})
    assert owner.of("settings_result", 6)[0]["error"]["code"] == "invalid_format"
    await h["settings_write"](owner.ctx, {"type": "settings_write", "id": 7, "msg": {
        "type": "hk_frontend/settings/set", "changes": {"look.glass": False}}})
    err = owner.of("settings_result", 7)[0]["error"]
    assert err["code"] == "invalid_format" and json.loads(err["message"]) == {"look.glass": "text"}
    await h["read"](owner.ctx, {"type": "read", "id": 8, "msg": {"type": "mantel/settings/history", "scope": "house",
                                                                 "key": "settings", "limit": 1}})
    assert owner.of("read_result", 8)[0]["result"]["history"][0]["actor"] == "owner-id"
    await adult.ctx.close()                                       # the socket ends: its feed ends
    assert wired.service._feeds == {}
    assert wired.ha.fake.frames == []                             # not one frame to Home Assistant


def test_settings_saves_are_not_commands_so_they_work_while_commands_are_disabled():
    # server.classify refuses command-shaped frames with commands_disabled; a settings save is HK's own
    # data, not a house command, so it passes on to app["ws_handlers"] (P3.7's dispatch).
    save = {"type": "settings_write", "id": 1, "msg": {"type": "hk_frontend/settings/set", "changes": {"look.glass": "clear"}}}
    assert classify(save) == "unknown"
    assert classify({"type": "settings_write", "id": 1, "service": "lock.unlock"}) == "command"


# -------------------------------------------------------------------------------- REST: import
@pytest.fixture
async def mantel_app(tmp_path, monkeypatch):
    from mantel_server.config import Config
    from mantel_server.ha.ha_client import HaClient
    from mantel_server.server import build_app
    from mantel_server.storage.store import Store

    async def forbidden(*args, **kwargs):
        pytest.fail("attempted upstream access")

    monkeypatch.setattr(HaClient, "run", forbidden)
    monkeypatch.setattr(ReadProxy, "request", forbidden)
    cfg = Config(data_dir=tmp_path / "data", secrets_dir=tmp_path / "secrets", port=0)
    st = Store(cfg.data_dir / "mantel.db")
    app = build_app(cfg, "unused-fictional-token", store=st, connect_ha=False)
    app["accounts"].hasher = PasswordHasher(time_cost=1, memory_cost=8, parallelism=1)
    fetched = []

    async def fetch():
        fetched.append(1)
        return PANEL
    # build_app registers the settings store (server.wire); this test gives it a fake HA to import from
    service = app["settings"]
    service.hooks = S.SettingsHooks(may_configure=S.rbac_may_configure(), fetch_ha_settings=fetch)
    async with TestClient(TestServer(app)) as client:
        origin = str(client.make_url("")).rstrip("/")
        client.session.headers["Origin"] = origin
        yield type("M", (), dict(app=app, client=client, service=service, fetched=fetched))
    st.db.close()


async def _sign_in(m, username, role):
    await m.app["accounts"].create_user(username, username.title(), role, "correct horse battery staple")
    m.client.session.cookie_jar.clear()
    r = await m.client.post("/api/auth/password", json={"username": username, "password": "correct horse battery staple"})
    assert r.status == 200, await r.text()
    jar = m.client.session.cookie_jar.filter_cookies(m.client.make_url("/"))
    return {"X-CSRF-Token": jar["mantel_csrf"].value}


async def test_rest_import_is_owner_only_and_idempotent(mantel_app):
    m = mantel_app
    h = await _sign_in(m, "fictional-admin", "admin")
    assert (await m.client.post("/api/settings/import", headers=h)).status == 403
    # not imported; the store holds only the generated Home screen (server.wire: seed_home_screen)
    assert (await (await m.client.get("/api/settings/import")).json()) == {"import": None, "empty": False}
    assert list(m.service.store.docs("board")) == [S.HOME_SCREEN]
    h = await _sign_in(m, "fictional-adult", "adult")
    assert (await m.client.get("/api/settings/import")).status == 403
    h = await _sign_in(m, "fictional-owner", "owner")
    assert (await m.client.post("/api/settings/import")).status == 403         # no CSRF token
    r = await m.client.post("/api/settings/import", headers=h)
    body = await r.json()
    assert r.status == 200 and body["imported"] is True and body["source"] == "ha:fictional-entry"
    assert body["replaced"] == ["board/dashboard-home"] and list(m.service.store.docs("board")) == ["dashboard-kitchen"]
    r = await m.client.post("/api/settings/import", headers=h)
    assert (await r.json())["imported"] is False and m.fetched == [1]
    status = await (await m.client.get("/api/settings/import")).json()
    assert status["import"]["source"] == "ha:fictional-entry" and status["empty"] is False
    owner_id = m.service.store.get("house", "settings").updated_by
    assert owner_id and owner_id != "system"


async def test_screens_and_tablets_are_sent_as_read_following_all_screens_and_all_tablets(store):
    """HA's feed and panel/get hand each screen and tablet AS READ (hk_core boards()/tablets()). Mantel sent the
    stored documents: a screen following All Screens' menu, tab bar or screensaver kept the defaults, and a
    tablet following All Tablets' Idle never returned Home (null read as off). The import, which copies HA's
    resolved answer, kept frozen copies of All Screens' screensaver and All Tablets' Idle; it keeps the screen's
    and the tablet's own settings now."""
    async def fetch():
        panel = json.loads(json.dumps(PANEL))
        panel["settings"]["look"] = {**panel["settings"].get("look", {}), "saver": {"starts_after": 60}}
        panel["settings"]["tablets"] = {"idle_return": True, "idle_time": 30}
        panel["boards"]["dashboard-kitchen"].update(screensaver_options={"starts_after": 60}, screensaver_house=True,
                                                    menu_house=True, tablets=["kitchen"], idle_room="kitchen")
        panel["tablets"]["kitchen"].update(idle_return=True, idle_time=30, idle_return_own=None, idle_time_own=None)
        return panel
    await S.import_settings(store, fetch, actor=S.Actor(label="test"))
    board = store.body("board", "dashboard-kitchen")
    assert board["screensaver_options"] is None and "screensaver_house" not in board and "tablets" not in board
    tab = store.body("tablet", "kitchen")
    assert tab["idle_return"] is None and tab["idle_time"] is None and "idle_return_own" not in tab
    svc = S.SettingsService(store, S.SettingsHooks(may_configure=S.rbac_may_configure(clock=lambda: 1_000_000.0)),
                            S.ThinModel())
    feed = Feed()
    end = svc.subscribe_feed(OWNER, feed)
    got = feed.events[0]
    assert got["boards"]["dashboard-kitchen"]["screensaver_house"] is True
    assert got["boards"]["dashboard-kitchen"]["screensaver_options"]["starts_after"] == 60
    assert got["tablet_items"]["kitchen"]["idle_return"] is True and got["tablet_items"]["kitchen"]["idle_time"] == 30
    # All Screens' changes reach the screen that follows them: its menu accent and its screensaver
    await svc.save(OWNER, {"type": "hk_frontend/settings/set", "changes": {"menu.accent": "blue",
                                                                         "look.saver": {"starts_after": 20}}})
    got = feed.events[-1]["boards"]["dashboard-kitchen"]
    assert got["accent"] == "blue" and got["menu_house"] is True and got["screensaver_options"]["starts_after"] == 20
    panel = svc.panel_payload()
    assert panel["boards"]["dashboard-kitchen"]["screensaver_options"]["starts_after"] == 20
    assert panel["tablets"]["kitchen"]["idle_return_own"] is None and panel["tablets"]["kitchen"]["idle_time"] == 30
    end()


async def test_grid_starter_is_admin_only_and_never_writes(svc, store):
    before = store.history('board', 'dashboard-kitchen', bodies=True)
    msg = {'type': 'hk_frontend/grid/starter', 'options': {'concept': 'A', 'rooms': ['kitchen']}}
    for who in (OWNER, ADMIN):
        got = await svc.grid_starter(who, msg)
        assert got['grid']['cols'] == 6
    for who in (ADULT, CHILD, GUEST, TABLET, ADULT_AT_TABLET):
        with pytest.raises(Forbidden):
            await svc.grid_starter(who, msg)
    with pytest.raises(S.SettingsError):
        await svc.grid_starter(OWNER, {**msg, 'options': {'concept': 'wrong'}})
    assert store.history('board', 'dashboard-kitchen', bodies=True) == before


async def test_home_grid_save_restore_and_copy_preserve_other_screen_settings(svc, store):
    from hk_core.settings.home_grid import starter
    svc.model = S.load_model()
    original = store.body('board', 'dashboard-kitchen')
    layout = starter('A', rooms=['kitchen'], tablet_room='kitchen')
    async def save(layout, who=OWNER):
        return await svc.save(who, {'type': 'hk_frontend/board/set', 'dashboard': 'dashboard-kitchen',
                                    'changes': {'home_style': 'grid', 'home_grid': layout}})
    await save(layout)
    changed = {**layout, 'band': False}
    await save(changed, ADMIN)
    # Restore only the layout from a historical body, through the ordinary checked write.
    history = await svc.history(ADMIN, {'type': 'mantel/settings/history', 'scope': 'board',
                                      'key': 'dashboard-kitchen', 'bodies': True})
    older = next(row for row in history['history'] if row['body'].get('home_grid') == layout)
    await save(older['body']['home_grid'])
    current = store.body('board', 'dashboard-kitchen')
    assert current['home_grid'] == layout
    assert current['pages'] == original['pages'] and current['menu'] == original['menu']
    assert [row['actor_role'] for row in store.history('board', 'dashboard-kitchen')[:3]] == ['owner', 'admin', 'owner']
    # Another board receives the relative tablet-room option, without receiving other settings.
    store.write([('board', 'dashboard-den', {'pages': ['weather'], 'menu': 'tabbar', 'menu_custom': True})], actor=S.Actor(label='fixture'))
    await svc.save(ADMIN, {'type': 'hk_frontend/board/set', 'dashboard': 'dashboard-den',
                           'changes': {'home_style': 'grid', 'home_grid': current['home_grid']}})
    target = store.body('board', 'dashboard-den')
    assert target['pages'] == ['weather'] and target['menu'] == 'tabbar'
    room = next(i for i in target['home_grid']['items'] if i['card'] == 'room')
    assert room['pages']['start'] == 'tablet_room'
    before = store.history('board', 'dashboard-kitchen')
    for who in (ADULT, GUEST, TABLET):
        with pytest.raises(S.SettingsError, match='may not change'):
            await save(changed, who)
    assert store.history('board', 'dashboard-kitchen') == before


# ------------------------------------------------------------------------------------- the audit's second pass
def test_a_person_cannot_keep_what_the_house_would_be_refused():
    """SET-8 (audit, second pass): a person's look/sky values only had to be plain JSON of the house value's
    kind; the house model's own checks (a choice, a range) never ran on them, and _personalise lays them over the
    feed as they are."""
    from hk_core.settings import model as M
    model = S.load_model()
    house = M.merged(None)
    _, house_errors = model.apply_house({}, {"look.glass": "bogus"})
    assert house_errors
    _, mine = model.apply_user({}, {"look.glass": "bogus"}, house)
    assert mine
    out, ok = model.apply_user({}, {"look.glass": house["look"]["glass"]}, house)
    assert ok == {} and out["look"]["glass"] == house["look"]["glass"]


def _naming_house(store):
    """Screens, accessories, chips and a pop-up that name things (camera.porch, lock.safe_room, scene.secret...)."""
    items = [
        {"id": "cam", "card": "camera", "size": "L", "at": [0, 0], "opts": {"entity": "camera.porch"}},
        {"id": "th", "card": "thermostat", "size": "S", "at": [2, 0], "opts": {"entity": "climate.loft"}},
        {"id": "sc", "card": "scenes", "size": "W", "at": [3, 0], "opts": {"scenes": ["scene.evening", "scene.secret"]}},
        {"id": "ac", "card": "accessories", "size": "W", "at": [0, 2],
         "opts": {"accessories": [{"entity": "light.kitchen_main"}, {"entity": "lock.safe_room"}]}},
        {"id": "w", "card": "weather", "size": "S", "at": [2, 1], "when": {"kind": "entity_state", "entity": "lock.safe_room",
                                                                          "state": "unlocked"}, "fallback": {"card": "clock"}},
        {"id": "r", "card": "clock", "size": "S", "at": [3, 1], "rules": [
            {"when": {"all": [{"kind": "entity_state", "entity": "lock.safe_room", "state": "locked"}]}, "card": "weather"},
            {"when": {"kind": "after_sunset"}, "card": "battery"}]},
        {"id": "pg", "card": "scene", "size": "S", "at": [4, 1], "opts": {"scene": "scene.secret"}}]
    store.write([
        ("board", "dashboard-security", {"title": "Security", "home_style": "grid", "home_grid": {
            "v": 1, "cols": 6, "rows": 4, "frame": [1280, 800], "band": True, "items": items}}),
        ("house", "accessories", {"entities": {"camera.porch": {"names": {"*": "Nursery Camera Secret Name"}},
                                               "light.kitchen_main": {"name": "Main", "fav_with": ["lock.safe_room"]}},
                                  "rooms": {"kitchen": ["lock.safe_room", "light.kitchen_main"]}, "into": {},
                                  "pages": {"security": ["camera.porch"]}}),
        ("house", "custom_chips", {"items": [
            {"key": "c1", "name": "Safe", "after": "end", "card": {"type": "x", "entity": "lock.safe_room"}},
            {"key": "c2", "name": "Mail", "after": "end", "card": {"type": "conditional", "conditions": [
                {"entity": "light.kitchen_main", "state": "on"}], "card": {"type": "y", "title": "v1.2"}}}]}),
        ("house", "popups", {"items": [{"hash": "door", "name": "Door", "kind": "camera", "entity": "camera.porch"}]}),
    ], actor=S.Actor(label="t"))
    return items


def test_a_screens_own_lists_and_custom_pages_name_only_what_its_person_may_view(store):
    """SRV-4's remainder (2026-11-02): a screen's camera, scene, favorite and chip lists and a custom page's cards went
    to every screen as written, so a Child's tablet learned `camera.nursery` existed. Each entity the person may not
    view is left out; the lists' other tokens and the page's other cards stay."""
    store.write([
        ("board", "dashboard-kids", {"title": "Kids", "cameras_custom": True, "cameras": ["camera.nursery", "camera.yard"],
                                     "favorites": ["light.kitchen_main", "lock.safe_room"],
                                     "chips": ["security", "lock.safe_room", "light.kitchen_main"]}),
    ], actor=S.Actor(label="t"))
    seen = {"light.kitchen_main", "camera.yard"}
    host = types.SimpleNamespace(hooks=types.SimpleNamespace(may_read=lambda who, kind, ids: [
        i for i in ids if who is OWNER or i in seen]), client_part=lambda identity: {})
    svc = S.SettingsService(store, S.SettingsHooks(may_configure=lambda identity, scope: True), S.load_model())
    svc.features = host
    page = {"path": "p-den", "title": "Den", "icon": "", "view": {"cards": [
        {"type": "vertical-stack", "cards": [{"type": "tile", "entity": "camera.nursery"}, {"type": "tile", "entity": "light.kitchen_main"}]},
        {"type": "entities", "entities": ["lock.safe_room", {"entity": "light.kitchen_main"}]},
        {"type": "picture-glance", "camera_image": "camera.nursery"}]}}
    svc._items = lambda kind, _orig=svc._items: [page] if kind == "custom_pages" else _orig(kind)
    full, kid = json.dumps(svc.feed_payload(OWNER)), svc.feed_payload(CHILD)
    assert "camera.nursery" in full and "lock.safe_room" in full
    b = kid["boards"]["dashboard-kids"]
    assert b["cameras"] == ["camera.yard"] and b["favorites"] == ["light.kitchen_main"]
    assert b["chips"] == ["security", "light.kitchen_main"], "a chip kind stays"
    [p] = [p for p in kid["custom_pages"] if p["path"] == "p-den"]
    assert p["view"]["cards"] == [{"type": "vertical-stack", "cards": [{"type": "tile", "entity": "light.kitchen_main"}]},
                                  {"type": "entities", "entities": [{"entity": "light.kitchen_main"}]}]
    assert "camera.nursery" not in json.dumps(kid) and "lock.safe_room" not in json.dumps(kid)


def test_a_settings_feed_names_only_what_its_person_may_view(store):
    """SRV-4 (third audit pass): ``hk_frontend/settings/subscribe`` sent a Child every screen's Home Grid entity ids, the
    Owner's own names for accessories the Child cannot view, and custom chips' cards. Cut to what the subject may
    ``view``: a block arrives without the entity (its place stays, so the grid is whole), the rest is left out."""
    items = _naming_house(store)
    seen = {"light.kitchen_main", "climate.loft", "scene.evening"}          # what the person may view
    host = types.SimpleNamespace(hooks=types.SimpleNamespace(may_read=lambda who, kind, ids: [
        i for i in ids if who is OWNER or i in seen]), client_part=lambda identity: {})
    svc = S.SettingsService(store, S.SettingsHooks(may_configure=lambda identity, scope: True), S.load_model())
    svc.features = host
    full = svc.feed_payload(OWNER)
    assert [i["id"] for i in full["boards"]["dashboard-security"]["home_grid"]["items"]] == [i["id"] for i in items]
    assert "Nursery Camera Secret Name" in json.dumps(full) and "lock.safe_room" in json.dumps(full)
    mine = svc.feed_payload(CHILD)
    text = json.dumps(mine)
    for secret in ("camera.porch", "Nursery Camera Secret Name", "lock.safe_room", "scene.secret", "Safe"):
        assert secret not in text, secret
    grid = mine["boards"]["dashboard-security"]["home_grid"]
    by = {i["id"]: i for i in grid["items"]}
    assert list(by) == [i["id"] for i in items], "every block keeps its place"
    assert by["cam"]["card"] == "camera" and "opts" not in by["cam"]
    assert by["th"]["opts"] == {"entity": "climate.loft"}
    assert by["sc"]["opts"] == {"scenes": ["scene.evening"]}
    assert by["ac"]["opts"] == {"accessories": [{"entity": "light.kitchen_main"}]}
    assert by["w"]["card"] == "clock" and "when" not in by["w"] and "fallback" not in by["w"]
    assert [r["card"] for r in by["r"]["rules"]] == ["battery"]
    assert "opts" not in by["pg"]
    assert HG.layout(grid)["items"] == grid["items"], "what arrives is still a layout the screens read"
    assert mine["accessories"]["entities"] == {"light.kitchen_main": {"name": "Main"}}
    assert mine["accessories"]["rooms"] == {"kitchen": ["light.kitchen_main"]} and mine["accessories"]["pages"] == {}
    assert [c["key"] for c in mine["custom_chips"]] == ["c2"] and mine["popups"] == []
    # a person whose views can't be asked is told nothing that names a thing
    svc.features = None
    assert "camera.porch" not in json.dumps(svc.feed_payload(CHILD)) and svc.feed_payload(None)["custom_chips"]


async def test_a_childs_screen_socket_is_not_told_what_it_cannot_view(mantel):
    """SRV-4 end to end: the real subscribe a Child's screen sends, through the app's own RBAC."""
    from test_mcp import house
    house(mantel)
    _naming_house(mantel.app["settings"].store)
    await mantel.user("kid", "child")
    await mantel.sign_in("kid")
    ws = await mantel.client.ws_connect("/ws")
    try:
        await ws.send_json({"type": "read_subscribe", "id": 3, "msg": {"type": "hk_frontend/settings/subscribe"}})
        frames = [json.loads((await ws.receive(timeout=5)).data) for _ in range(2)]
    finally:
        await ws.close()
    text = json.dumps(frames)
    for secret in ("camera.porch", "Nursery Camera Secret Name", "lock.safe_room", "scene.secret"):
        assert secret not in text, secret
    items = frames[1]["event"]["boards"]["dashboard-security"]["home_grid"]["items"]
    assert [i["id"] for i in items] == ["cam", "th", "sc", "ac", "w", "r", "pg"], "every block keeps its place"


async def test_an_owners_screen_socket_is_told_everything_it_names(mantel):
    """SRV-4's other side, end to end: the Owner may view everything, so the cut takes nothing from them (a cut that
    failed closed for everyone emptied the Owner's accessory orders and pop-ups, and Edit mode never saw its save)."""
    from test_mcp import house
    house(mantel)
    _naming_house(mantel.app["settings"].store)
    await mantel.user("boss", "owner")
    await mantel.sign_in("boss")
    ws = await mantel.client.ws_connect("/ws")
    try:
        await ws.send_json({"type": "read_subscribe", "id": 3, "msg": {"type": "hk_frontend/settings/subscribe"}})
        frames = [json.loads((await ws.receive(timeout=5)).data) for _ in range(2)]
    finally:
        await ws.close()
    text = json.dumps(frames)
    for named in ("camera.porch", "Nursery Camera Secret Name", "lock.safe_room"):
        assert named in text, named


async def test_the_published_feed_is_cut_for_each_person_too(store):
    _naming_house(store)
    host = types.SimpleNamespace(hooks=types.SimpleNamespace(may_read=lambda who, kind, ids: [
        i for i in ids if who is OWNER or i == "light.kitchen_main"]), client_part=lambda identity: {})
    svc = S.SettingsService(store, S.SettingsHooks(may_configure=lambda identity, scope: True), S.load_model())
    svc.features = host
    owner_heard, child_heard = Feed(), Feed()
    svc.subscribe_feed(OWNER, owner_heard)
    svc.subscribe_feed(CHILD, child_heard)
    await svc.save(OWNER, {"type": "hk_frontend/settings/set", "changes": {"look.glass": "blur"}})
    assert len(child_heard.events) == 2 and "camera.porch" not in json.dumps(child_heard.events)
    assert "camera.porch" in json.dumps(owner_heard.events[-1])


async def test_one_stored_screen_with_a_bad_grid_does_not_take_the_feed_down(store):
    """SET-1 (audit, second pass): one stored board with a grid whose card is not a name (an unchecked write: the
    import, a restore) made board() raise inside _base_feed, which publish() ran outside its try: a save committed
    and then failed, no screen heard it, and every feed after it failed too."""
    from hk_core.settings import model as M
    svc = S.SettingsService(store, S.SettingsHooks(may_configure=lambda identity, scope: True), S.load_model())
    store.write([("board", "dashboard-ok", M.board({}))], actor=S.Actor(label="t"))
    heard = Feed()
    svc.subscribe_feed(OWNER, heard)
    store.write([("board", "dashboard-bad", {"home_style": "grid", "home_grid": {
        "v": 1, "cols": 6, "rows": 4, "frame": [1280, 800], "band": True,
        "items": [{"id": "a1", "card": [], "size": "S", "at": [0, 0]}]}})], actor=S.Actor(label="import"))
    await svc.save(OWNER, {"type": "hk_frontend/settings/set", "changes": {"look.glass": "blur"}})
    assert len(heard.events) == 2
    assert svc.feed_payload(OWNER)
